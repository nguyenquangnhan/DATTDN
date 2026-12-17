"""NotebookLM Backend - Embedding Service

Supports both:
- Local fine-tuned Vietnamese Bi-Encoder model (768-dim, loaded directly via transformers + torch)
- Google Gemini Embeddings API (configurable via EMBEDDING_PROVIDER=gemini)

Embeds text chunks and stores them in Neo4j, and triggers Knowledge Graph extraction.
"""

import asyncio
import logging
from pathlib import Path
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models.notebook import Source, SourceStatus
from app.services.neo4j_service import save_chunks_to_neo4j, extract_and_save_graph

logger = logging.getLogger(__name__)
settings = get_settings()

# Lazy-load embeddings model
_embeddings_model = None
_BACKEND_DIR = Path(__file__).resolve().parent.parent.parent


class LocalVietnameseEmbedder:
    """Lightweight wrapper around AutoTokenizer + AutoModel (Mean Pooling + L2 Norm).

    Matches SentenceTransformer's pooling_mode='mean' output (768-dim) directly via
    transformers + torch without requiring scikit-learn.
    """

    def __init__(self, model_path: str, device: str = "cpu", max_length: int = 256):
        import torch
        from transformers import AutoModel, AutoTokenizer

        self.device = torch.device(device)
        self.max_length = max_length
        local_only = Path(model_path).exists()

        self.tokenizer = AutoTokenizer.from_pretrained(model_path, local_files_only=local_only)
        self.model = AutoModel.from_pretrained(model_path, local_files_only=local_only).to(self.device)
        self.model.eval()
        self.embedding_dim = int(self.model.config.hidden_size)

    def encode(self, texts: list[str], batch_size: int = 32) -> list[list[float]]:
        import torch
        import torch.nn.functional as F

        if not texts:
            return []

        all_vectors: list[list[float]] = []
        with torch.no_grad():
            for i in range(0, len(texts), batch_size):
                batch = texts[i : i + batch_size]
                encoded = self.tokenizer(
                    batch,
                    padding=True,
                    truncation=True,
                    max_length=self.max_length,
                    return_tensors="pt",
                ).to(self.device)

                outputs = self.model(**encoded)
                token_embeddings = outputs.last_hidden_state
                mask = encoded["attention_mask"].unsqueeze(-1).expand(token_embeddings.size()).float()
                sum_embeddings = torch.sum(token_embeddings * mask, dim=1)
                sum_mask = torch.clamp(mask.sum(dim=1), min=1e-9)
                pooled = sum_embeddings / sum_mask
                normalized = F.normalize(pooled, p=2, dim=1)
                all_vectors.extend(normalized.cpu().tolist())

        return all_vectors


def _resolve_local_model_path(configured_path: str) -> str:
    """Resolve local model path robustly regardless of current working directory."""
    raw = Path(configured_path)
    if raw.is_absolute() and raw.exists():
        return str(raw)

    candidates = [
        Path.cwd() / raw,
        _BACKEND_DIR / raw,
        _BACKEND_DIR.parent / raw.name,
        _BACKEND_DIR.parent / "model" / raw.name,
    ]
    for candidate in candidates:
        resolved = candidate.resolve()
        if resolved.exists():
            return str(resolved)

    return configured_path


def _get_embeddings():
    """Lazy-load the configured embeddings model (local fine-tuned or Gemini API)."""
    global _embeddings_model
    if _embeddings_model is None:
        provider = settings.EMBEDDING_PROVIDER.strip().lower()
        if provider == "local":
            model_path = _resolve_local_model_path(settings.LOCAL_EMBEDDING_MODEL_PATH)
            logger.info(
                f"Loading local fine-tuned embedding model from '{model_path}' "
                f"(device={settings.LOCAL_EMBEDDING_DEVICE})..."
            )
            _embeddings_model = LocalVietnameseEmbedder(
                model_path=model_path,
                device=settings.LOCAL_EMBEDDING_DEVICE,
            )
            logger.info(f"✅ Local embedding model loaded (dim={_embeddings_model.embedding_dim})")
        else:
            from langchain_google_genai import GoogleGenerativeAIEmbeddings

            logger.info(f"Using Gemini API embedding model: {settings.EMBEDDING_MODEL}")
            _embeddings_model = GoogleGenerativeAIEmbeddings(
                model=settings.EMBEDDING_MODEL,
                google_api_key=settings.GEMINI_API_KEY,
                output_dimensionality=768,
            )
    return _embeddings_model


async def embed_documents(texts: list[str]) -> list[list[float]]:
    """Embed a batch of document texts into 768-dim vectors."""
    if not texts:
        return []
    embeddings_model = _get_embeddings()
    if settings.EMBEDDING_PROVIDER.strip().lower() == "local":
        return await asyncio.to_thread(embeddings_model.encode, texts)
    return await embeddings_model.aembed_documents(texts)


async def embed_and_store_chunks(
    db: AsyncSession,
    source_id: UUID,
    chunks: list[str],
    page_numbers: list[int | None] | None = None,
) -> int:
    """Embed text chunks and store them in Neo4j (along with Knowledge Graph).

    Args:
        db: Database session
        source_id: The source document ID
        chunks: List of text chunks to embed
        page_numbers: Optional page number per chunk for citation

    Returns:
        Number of chunks successfully embedded
    """
    if not chunks:
        logger.warning(f"No chunks to embed for source {source_id}")
        return 0

    try:
        # Retrieve source from postgres to get notebook_id and original_name
        source = await db.get(Source, source_id)
        if not source:
            raise ValueError(f"Source {source_id} not found in database")

        # Batch embed all chunks
        logger.info(
            f"Embedding {len(chunks)} chunks for source {source_id} "
            f"(provider={settings.EMBEDDING_PROVIDER})"
        )
        vectors = await embed_documents(chunks)

        # Store chunks with embeddings in Neo4j
        await save_chunks_to_neo4j(
            notebook_id=str(source.notebook_id),
            source_id=str(source_id),
            source_name=source.original_name,
            chunks=chunks,
            embeddings=vectors,
            source_type=source.file_type.value if source.file_type else "pdf",
            page_numbers=page_numbers,
        )

        # Extract entities and relationships and save to Neo4j
        await extract_and_save_graph(str(source_id), chunks)

        # Update source status in postgres to ready
        source.status = SourceStatus.READY
        source.content_preview = chunks[0][:200] if chunks else None
        await db.commit()

        logger.info(f"Successfully stored {len(chunks)} chunks and graph data for source {source_id}")
        return len(chunks)

    except Exception as e:
        logger.error(f"Error embedding chunks/graph for source {source_id}: {e}")
        # Update source status to error
        source = await db.get(Source, source_id)
        if source:
            source.status = SourceStatus.ERROR
            source.error_message = str(e)[:500]
            await db.commit()
        raise


async def embed_query(query: str) -> list[float]:
    """Embed a single query string for similarity search.

    Args:
        query: The search query

    Returns:
        Embedding vector (768-dim)
    """
    embeddings_model = _get_embeddings()
    if settings.EMBEDDING_PROVIDER.strip().lower() == "local":
        vectors = await asyncio.to_thread(embeddings_model.encode, [query])
        return vectors[0]
    return await embeddings_model.aembed_query(query)
