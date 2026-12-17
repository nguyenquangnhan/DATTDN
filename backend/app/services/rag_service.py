"""NotebookLM Backend - RAG Service

Retrieval-Augmented Generation service using Neo4j for semantic vector search
and Knowledge Graph context, and Google Gemini for chat completions.
"""

import json
import logging
import re
from uuid import UUID
from typing import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.services.embedding_service import embed_query
from app.services.llm_service import generate_chat_completion, stream_chat_completion
from app.services.neo4j_service import get_neo4j_driver

logger = logging.getLogger(__name__)
settings = get_settings()


# ── System Prompt ─────────────────────────────────────────────────────────────

SYSTEM_PROMPT = """You are a helpful AI assistant that answers questions based on the provided source documents and knowledge graph.

Instructions:
- Answer ONLY based on the provided context (document chunks and knowledge graph).
- If the context doesn't contain enough information to answer, say so clearly.
- Cite the source by mentioning the document name and page number (if provided, e.g., [tên_file.pdf - Trang 3]) when referencing information.
- Be concise but thorough in your answers.
- Use markdown formatting for better readability.
- If asked about something not in the sources, politely redirect to what's available.

Context from uploaded documents:
{context}

{graph_context}
"""


# ── Semantic Search & Graph Traversal ──────────────────────────────────────────

def _sanitize_lucene_query(query: str) -> str:
    """Sanitize user query for Neo4j Lucene full-text index to avoid syntax errors."""
    cleaned = re.sub(r"[^\w\s]", " ", query, flags=re.UNICODE)
    tokens = [t for t in cleaned.split() if len(t) >= 2]
    return " ".join(tokens[:20])


def _format_source_label(chunk: dict) -> str:
    """Format chunk source label with optional page number for clear citations."""
    page_num = chunk.get("page_number")
    if page_num is not None:
        return f"[{chunk['source_name']} - Trang {page_num}]"
    return f"[{chunk['source_name']}]"


async def search_similar_chunks(
    db: AsyncSession,
    notebook_id: UUID,
    query: str,
    top_k: int = None,
) -> list[dict]:
    """Hybrid search combining Neo4j Vector Search + Full-Text Keyword Search via RRF.

    Args:
        db: Database session (unused but kept for API compatibility)
        notebook_id: Filter chunks by notebook
        query: The search query
        top_k: Number of results to return

    Returns:
        List of dicts with chunk content, source info, page_number, and similarity score
    """
    top_k = top_k or settings.RAG_TOP_K
    candidate_k = max(top_k * 3, 15)

    # Embed the query
    query_embedding = await embed_query(query)
    lucene_query = _sanitize_lucene_query(query)

    driver = get_neo4j_driver()
    vector_hits: list[dict] = []
    fulltext_hits: list[dict] = []

    with driver.session() as session:
        # 1. Semantic Vector Search (fine-tuned Vietnamese embedding)
        vec_result = session.run(
            """
            CALL db.index.vector.queryNodes('chunk_vector_index', $candidate_k, $query_vector)
            YIELD node, score
            MATCH (node)-[:PART_OF]->(s:Source)-[:BELONGS_TO]->(n:Notebook {id: $notebook_id})
            RETURN
                node.id AS id,
                node.content AS content,
                node.index AS chunk_index,
                node.page_number AS page_number,
                s.id AS source_id,
                s.name AS source_name,
                coalesce(s.type, 'pdf') AS source_type,
                score AS similarity
            LIMIT $candidate_k
            """,
            {
                "notebook_id": str(notebook_id),
                "query_vector": query_embedding,
                "candidate_k": candidate_k,
            },
        )
        for row in vec_result:
            vector_hits.append({
                "id": row["id"],
                "content": row["content"],
                "chunk_index": row["chunk_index"],
                "page_number": row["page_number"],
                "source_id": str(row["source_id"]),
                "source_name": row["source_name"],
                "source_type": row["source_type"],
                "similarity": float(row["similarity"]),
            })

        # 2. Full-Text Keyword Search (exact codes, names, IDs)
        if lucene_query:
            try:
                ft_result = session.run(
                    """
                    CALL db.index.fulltext.queryNodes('chunk_fulltext_index', $lucene_query, {limit: $candidate_k})
                    YIELD node, score
                    MATCH (node)-[:PART_OF]->(s:Source)-[:BELONGS_TO]->(n:Notebook {id: $notebook_id})
                    RETURN
                        node.id AS id,
                        node.content AS content,
                        node.index AS chunk_index,
                        node.page_number AS page_number,
                        s.id AS source_id,
                        s.name AS source_name,
                        coalesce(s.type, 'pdf') AS source_type,
                        score AS ft_score
                    LIMIT $candidate_k
                    """,
                    {
                        "notebook_id": str(notebook_id),
                        "lucene_query": lucene_query,
                        "candidate_k": candidate_k,
                    },
                )
                for row in ft_result:
                    fulltext_hits.append({
                        "id": row["id"],
                        "content": row["content"],
                        "chunk_index": row["chunk_index"],
                        "page_number": row["page_number"],
                        "source_id": str(row["source_id"]),
                        "source_name": row["source_name"],
                        "source_type": row["source_type"],
                        "similarity": 0.0,
                    })
            except Exception as ft_err:
                logger.warning(f"Full-text search skipped (fallback to vector only): {ft_err}")

    # 3. Reciprocal Rank Fusion (RRF: 0.7 semantic vector + 0.3 keyword full-text)
    rrf_k = 60
    fused_scores: dict[str, float] = {}
    chunk_map: dict[str, dict] = {}

    for rank, hit in enumerate(vector_hits, start=1):
        cid = hit["id"]
        chunk_map[cid] = hit
        fused_scores[cid] = fused_scores.get(cid, 0.0) + 0.7 / (rrf_k + rank)

    for rank, hit in enumerate(fulltext_hits, start=1):
        cid = hit["id"]
        if cid not in chunk_map:
            chunk_map[cid] = hit
        fused_scores[cid] = fused_scores.get(cid, 0.0) + 0.3 / (rrf_k + rank)

    ranked_ids = sorted(fused_scores.keys(), key=lambda cid: fused_scores[cid], reverse=True)[:top_k]
    chunks = [chunk_map[cid] for cid in ranked_ids]

    logger.info(
        f"Hybrid search in notebook {notebook_id}: "
        f"{len(vector_hits)} vector + {len(fulltext_hits)} fulltext -> top {len(chunks)} chunks"
    )
    return chunks


def get_graph_context(chunk_ids: list[str]) -> str:
    """Retrieve entities and relations linked to the retrieved chunks for structural context."""
    if not chunk_ids:
        return ""

    driver = get_neo4j_driver()
    relations = []

    with driver.session() as session:
        result = session.run(
            """
            MATCH (c:Chunk) WHERE c.id IN $chunk_ids
            MATCH (e)-[:MENTIONED_IN]->(c)
            OPTIONAL MATCH (e)-[r]->(target)
            RETURN e.name AS entity_name, type(r) AS rel_type, target.name AS target_name
            LIMIT 25
            """,
            {"chunk_ids": chunk_ids}
        )

        for row in result:
            if row["rel_type"] and row["target_name"]:
                relations.append(f"- ({row['entity_name']}) -[{row['rel_type']}]-> ({row['target_name']})")
            else:
                relations.append(f"- Entity: {row['entity_name']}")

    if relations:
        return "Knowledge Graph Relationships:\n" + "\n".join(relations)
    return ""


# ── RAG Chat ──────────────────────────────────────────────────────────────────

async def generate_rag_response(
    db: AsyncSession,
    notebook_id: UUID,
    user_message: str,
    chat_history: list[dict] | None = None,
) -> dict:
    """Generate a RAG response: search → build context → call LLM.

    Args:
        db: Database session
        notebook_id: The notebook to search in
        user_message: The user's question
        chat_history: Optional previous chat messages

    Returns:
        dict with answer and sources
    """
    # 1. Search for relevant chunks
    relevant_chunks = await search_similar_chunks(db, notebook_id, user_message)

    if not relevant_chunks:
        return {
            "answer": "Tôi không tìm thấy thông tin liên quan trong các tài liệu đã upload. "
                      "Hãy thử upload thêm tài liệu hoặc đặt câu hỏi khác.",
            "sources": [],
        }

    # 2. Build context and graph context
    context_parts = []
    sources_used = []
    seen_sources = set()
    chunk_ids = []

    for chunk in relevant_chunks:
        chunk_ids.append(chunk["id"])
        source_label = _format_source_label(chunk)
        context_parts.append(f"{source_label}:\n{chunk['content']}")

        if chunk["source_id"] not in seen_sources:
            seen_sources.add(chunk["source_id"])
            sources_used.append({
                "source_id": chunk["source_id"],
                "source_name": chunk["source_name"],
                "source_type": chunk["source_type"],
                "page_number": chunk.get("page_number"),
                "similarity": chunk["similarity"],
            })

    context = "\n\n---\n\n".join(context_parts)
    graph_context = get_graph_context(chunk_ids)

    # 3. Build messages for LLM
    system_content = SYSTEM_PROMPT.format(context=context, graph_context=graph_context)
    messages = [("system", system_content)]

    # Add chat history if available (last 6 messages for context)
    if chat_history:
        for msg in chat_history[-6:]:
            messages.append((msg["role"], msg["content"]))

    messages.append(("human", user_message))

    # 4. Call LLM (Gemini / Groq / OpenAI with auto-fallback)
    answer_text = await generate_chat_completion(messages, temperature=0.3, max_tokens=4096)

    return {
        "answer": answer_text,
        "sources": sources_used,
    }


async def generate_rag_response_stream(
    db: AsyncSession,
    notebook_id: UUID,
    user_message: str,
    chat_history: list[dict] | None = None,
) -> AsyncGenerator[str, None]:
    """Generate a streaming RAG response using Server-Sent Events format.

    Yields SSE-formatted strings with either content chunks or source info.
    """
    # 1. Search for relevant chunks
    relevant_chunks = await search_similar_chunks(db, notebook_id, user_message)

    if not relevant_chunks:
        yield f"data: {json.dumps({'type': 'content', 'content': 'Tôi không tìm thấy thông tin liên quan trong các tài liệu đã upload. Hãy thử upload thêm tài liệu hoặc đặt câu hỏi khác.'})}\n\n"
        yield f"data: {json.dumps({'type': 'done'})}\n\n"
        return

    # 2. Build context
    context_parts = []
    sources_used = []
    seen_sources = set()
    chunk_ids = []

    for chunk in relevant_chunks:
        chunk_ids.append(chunk["id"])
        source_label = _format_source_label(chunk)
        context_parts.append(f"{source_label}:\n{chunk['content']}")

        if chunk["source_id"] not in seen_sources:
            seen_sources.add(chunk["source_id"])
            sources_used.append({
                "source_id": chunk["source_id"],
                "source_name": chunk["source_name"],
                "source_type": chunk["source_type"],
                "page_number": chunk.get("page_number"),
                "similarity": chunk["similarity"],
            })

    context = "\n\n---\n\n".join(context_parts)
    graph_context = get_graph_context(chunk_ids)

    # 3. Build messages
    system_content = SYSTEM_PROMPT.format(context=context, graph_context=graph_context)
    messages = [("system", system_content)]

    if chat_history:
        for msg in chat_history[-6:]:
            messages.append((msg["role"], msg["content"]))

    messages.append(("human", user_message))

    # 4. Stream response (Gemini / Groq / OpenAI with auto-fallback)
    full_response = ""

    async for token in stream_chat_completion(messages, temperature=0.3, max_tokens=4096):
        if token:
            full_response += token
            yield f"data: {json.dumps({'type': 'content', 'content': token})}\n\n"

    # 5. Send sources info
    yield f"data: {json.dumps({'type': 'sources', 'sources': sources_used})}\n\n"
    yield f"data: {json.dumps({'type': 'done', 'full_response': full_response})}\n\n"
