"""DocuGraph RAG - Study Assistant Router (Smart Summary & AI Quiz)"""

from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.user import User
from app.routers.auth import get_current_user
from app.services.notebook_service import get_notebook
from app.services.study_service import (
    generate_notebook_quiz,
    generate_notebook_summary,
    get_cached_summary,
    get_latest_quiz,
    user_can_access_notebook,
)

router = APIRouter(prefix="/api/notebooks/{notebook_id}/study", tags=["study"])


class SummaryRequest(BaseModel):
    force_regenerate: bool = False


class QuizGenerateRequest(BaseModel):
    num_questions: int = 5
    force_regenerate: bool = False


async def _verify_access(db: AsyncSession, notebook_id: UUID, current_user: User):
    notebook = await get_notebook(db, notebook_id)
    if not notebook:
        raise HTTPException(status_code=404, detail="Notebook not found")
    if not await user_can_access_notebook(db, notebook, current_user.id):
        raise HTTPException(status_code=403, detail="Bạn không có quyền truy cập notebook này")
    return notebook


@router.get("/summary")
async def get_summary_endpoint(
    notebook_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _verify_access(db, notebook_id, current_user)
    cached = await get_cached_summary(db, notebook_id)
    return cached or {"notebook_id": str(notebook_id), "exists": False}


@router.post("/summary")
async def generate_summary_endpoint(
    notebook_id: UUID,
    data: SummaryRequest = SummaryRequest(),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _verify_access(db, notebook_id, current_user)
    try:
        return await generate_notebook_summary(db, notebook_id, force_regenerate=data.force_regenerate)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi sinh tóm tắt: {e}")


@router.get("/quiz")
async def get_quiz_endpoint(
    notebook_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _verify_access(db, notebook_id, current_user)
    cached = await get_latest_quiz(db, notebook_id)
    return cached or {"notebook_id": str(notebook_id), "exists": False}


@router.post("/quiz")
async def generate_quiz_endpoint(
    notebook_id: UUID,
    data: QuizGenerateRequest = QuizGenerateRequest(),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _verify_access(db, notebook_id, current_user)
    try:
        return await generate_notebook_quiz(
            db,
            notebook_id,
            num_questions=data.num_questions,
            force_regenerate=data.force_regenerate,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi sinh câu hỏi trắc nghiệm: {e}")
