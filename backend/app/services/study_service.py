"""DocuGraph RAG - Study Assistant Service

Generates multi-layer smart summaries (TL;DR + Key Takeaways + Key Terms + Study Tips)
and multiple-choice AI quizzes from notebook chunks stored in Neo4j, with PostgreSQL
caching for Zero-Token sharing.
"""

import asyncio
import json
import logging
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models.study import NotebookQuiz, NotebookSummary, StudyGroupMember, StudyGroupNotebook
from app.models.notebook import Notebook
from app.services.llm_service import generate_json_completion
from app.services.neo4j_service import get_neo4j_driver

logger = logging.getLogger(__name__)
settings = get_settings()


# ── Structured Output Schemas ─────────────────────────────────────────────────


class KeyTakeaway(BaseModel):
    title: str
    detail: str
    page_ref: str = ""


class KeyTerm(BaseModel):
    term: str
    definition: str


class SmartSummarySchema(BaseModel):
    tldr: str
    key_takeaways: list[KeyTakeaway]
    key_terms: list[KeyTerm]
    study_tips: list[str]


class QuizQuestionSchema(BaseModel):
    question: str
    options: list[str]
    correct_index: int
    explanation: str
    page_ref: str = ""


class QuizListSchema(BaseModel):
    title: str
    questions: list[QuizQuestionSchema]


# ── Helpers ───────────────────────────────────────────────────────────────────


async def user_can_access_notebook(db: AsyncSession, notebook: Notebook, user_id: UUID) -> bool:
    """Allow owner OR any member of a StudyGroup where this notebook is shared."""
    if not notebook.user_id or notebook.user_id == user_id:
        return True
    stmt = (
        select(StudyGroupNotebook.id)
        .join(StudyGroupMember, StudyGroupMember.group_id == StudyGroupNotebook.group_id)
        .where(
            StudyGroupNotebook.notebook_id == notebook.id,
            StudyGroupMember.user_id == user_id,
        )
        .limit(1)
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none() is not None


def fetch_notebook_context_text(notebook_id: str, max_chars: int = 24000) -> str:
    """Fetch ordered chunks from Neo4j for a notebook to feed into summary/quiz generation."""
    driver = get_neo4j_driver()
    parts: list[str] = []
    total = 0

    with driver.session() as session:
        result = session.run(
            """
            MATCH (c:Chunk)-[:PART_OF]->(s:Source)-[:BELONGS_TO]->(n:Notebook {id: $notebook_id})
            RETURN s.name AS source_name, c.page_number AS page_number, c.index AS idx, c.content AS content
            ORDER BY s.name, c.index
            LIMIT 60
            """,
            {"notebook_id": str(notebook_id)},
        )
        for row in result:
            content = (row["content"] or "").strip()
            if not content:
                continue
            page_str = f" - Trang {row['page_number']}" if row["page_number"] is not None else ""
            header = f"[{row['source_name']}{page_str}]"
            block = f"{header}\n{content}"
            if total + len(block) > max_chars:
                break
            parts.append(block)
            total += len(block)

    return "\n\n---\n\n".join(parts)


# ── Smart Multi-Layer Summary ─────────────────────────────────────────────────


async def get_cached_summary(db: AsyncSession, notebook_id: UUID) -> dict | None:
    stmt = select(NotebookSummary).where(NotebookSummary.notebook_id == notebook_id)
    res = await db.execute(stmt)
    row = res.scalar_one_or_none()
    if not row:
        return None
    return {
        "notebook_id": str(notebook_id),
        "cached": True,
        "updated_at": row.updated_at.isoformat(),
        **row.summary_json,
    }


async def generate_notebook_summary(
    db: AsyncSession,
    notebook_id: UUID,
    force_regenerate: bool = False,
) -> dict:
    if not force_regenerate:
        cached = await get_cached_summary(db, notebook_id)
        if cached:
            return cached

    context_text = await asyncio.to_thread(fetch_notebook_context_text, str(notebook_id))
    if not context_text.strip():
        raise ValueError("Notebook chưa có nội dung tài liệu nào sẵn sàng để tóm tắt.")

    prompt = f"""Bạn là trợ lý học tập thông minh (DocuGraph AI).
Dựa hoàn toàn vào nội dung tài liệu bên dưới, hãy tạo bản TÓM TẮT ĐA TẦNG bằng tiếng Việt chuẩn học thuật:
1. tldr: Tóm tắt ngắn gọn (3-4 câu) bao quát toàn bộ chủ đề cốt lõi.
2. key_takeaways: 5 đến 7 luận điểm quan trọng nhất (mỗi mục gồm title ngắn gọn, detail giải thích rõ ràng 2-3 câu, và page_ref ghi tên file/số trang nếu có).
3. key_terms: 5 đến 8 thuật ngữ / khái niệm quan trọng nhất kèm định nghĩa ngắn gọn.
4. study_tips: 2 đến 3 gợi ý trọng tâm để ôn tập / ghi nhớ nhanh tài liệu này.

NỘI DUNG TÀI LIỆU:
{context_text}
"""

    summary_data = await generate_json_completion(
        prompt=prompt,
        schema=SmartSummarySchema,
        temperature=0.3,
    )

    # Upsert cache in PostgreSQL
    stmt = select(NotebookSummary).where(NotebookSummary.notebook_id == notebook_id)
    res = await db.execute(stmt)
    existing = res.scalar_one_or_none()
    if existing:
        existing.summary_json = summary_data
        record = existing
    else:
        record = NotebookSummary(notebook_id=notebook_id, summary_json=summary_data)
        db.add(record)

    await db.commit()
    await db.refresh(record)

    return {
        "notebook_id": str(notebook_id),
        "cached": False,
        "updated_at": record.updated_at.isoformat(),
        **summary_data,
    }


# ── AI Multiple-Choice Quiz Generator ─────────────────────────────────────────


async def get_latest_quiz(db: AsyncSession, notebook_id: UUID) -> dict | None:
    stmt = (
        select(NotebookQuiz)
        .where(NotebookQuiz.notebook_id == notebook_id)
        .order_by(NotebookQuiz.created_at.desc())
        .limit(1)
    )
    res = await db.execute(stmt)
    row = res.scalar_one_or_none()
    if not row:
        return None
    return {
        "id": str(row.id),
        "notebook_id": str(notebook_id),
        "title": row.title,
        "questions": row.questions_json,
        "created_at": row.created_at.isoformat(),
        "cached": True,
    }


async def generate_notebook_quiz(
    db: AsyncSession,
    notebook_id: UUID,
    num_questions: int = 5,
    force_regenerate: bool = False,
) -> dict:
    num_questions = max(3, min(10, num_questions))

    if not force_regenerate:
        cached = await get_latest_quiz(db, notebook_id)
        if cached and len(cached["questions"]) >= num_questions:
            return cached

    context_text = await asyncio.to_thread(fetch_notebook_context_text, str(notebook_id))
    if not context_text.strip():
        raise ValueError("Notebook chưa có nội dung tài liệu nào sẵn sàng để tạo trắc nghiệm.")

    prompt = f"""Bạn là giảng viên chuyên ra đề trắc nghiệm học thuật.
Dựa hoàn toàn vào nội dung tài liệu bên dưới, hãy tạo đúng {num_questions} câu hỏi trắc nghiệm bằng tiếng Việt.

Yêu cầu nghiêm ngặt:
- Mỗi câu hỏi có ĐÚNG 4 phương án trả lời trong mảng options (không cần ghi chữ A., B., C., D. ở đầu).
- correct_index là chỉ số đáp án đúng từ 0 đến 3.
- explanation giải thích rõ ràng vì sao đáp án đó đúng dựa trên tài liệu (1-2 câu).
- page_ref ghi tên file và số trang chứa đáp án (nếu có trong ngoặc vuông).
- Câu hỏi phải rõ ràng, thực tế, không quá mơ hồ và chỉ có 1 đáp án đúng duy nhất.

NỘI DUNG TÀI LIỆU:
{context_text}
"""

    parsed = await generate_json_completion(
        prompt=prompt,
        schema=QuizListSchema,
        temperature=0.4,
    )
    raw_questions = parsed.get("questions", [])
    clean_questions = []
    for q in raw_questions:
        opts = q.get("options", [])
        c_idx = int(q.get("correct_index", 0))
        if len(opts) >= 4 and 0 <= c_idx < 4:
            clean_questions.append({
                "question": q.get("question", "").strip(),
                "options": [str(o).strip() for o in opts[:4]],
                "correct_index": c_idx,
                "explanation": q.get("explanation", "").strip(),
                "page_ref": q.get("page_ref", "").strip(),
            })

    if not clean_questions:
        raise ValueError("Không thể sinh câu hỏi trắc nghiệm hợp lệ từ tài liệu này.")

    quiz = NotebookQuiz(
        notebook_id=notebook_id,
        title=parsed.get("title") or "Trắc nghiệm ôn tập AI",
        questions_json=clean_questions,
    )
    db.add(quiz)
    await db.commit()
    await db.refresh(quiz)

    return {
        "id": str(quiz.id),
        "notebook_id": str(notebook_id),
        "title": quiz.title,
        "questions": quiz.questions_json,
        "created_at": quiz.created_at.isoformat(),
        "cached": False,
    }
