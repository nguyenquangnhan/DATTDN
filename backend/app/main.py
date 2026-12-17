"""DocuGraph RAG Backend - FastAPI Application Entry Point"""

import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import init_db
from app.services.embedding_service import _get_embeddings
from app.services.neo4j_service import init_neo4j
from app.routers import notebooks, sources, chat, graph, auth, study, groups, battle

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan: startup and shutdown events."""
    # ── Startup ──
    logger.info("🚀 Starting DocuGraph RAG Backend...")

    # Create upload directory
    upload_dir = Path(settings.UPLOAD_DIR)
    upload_dir.mkdir(parents=True, exist_ok=True)
    logger.info(f"📁 Upload directory: {upload_dir.absolute()}")

    # Initialize database
    await init_db()
    logger.info("✅ Database initialized")

    # Initialize Neo4j constraints & indices
    init_neo4j()
    logger.info("✅ Neo4j database initialized")

    # Verify Gemini API key
    if not settings.GEMINI_API_KEY or settings.GEMINI_API_KEY == "your_gemini_api_key_here":
        logger.warning("⚠️  GEMINI_API_KEY not set! AI features will not work.")
    else:
        logger.info("✅ Gemini API key configured")

    # Warm-up local fine-tuned embedding model so first request has zero cold-start delay
    if settings.EMBEDDING_PROVIDER.strip().lower() == "local":
        try:
            logger.info("🔥 Warming up local fine-tuned embedding model...")
            await asyncio.to_thread(_get_embeddings)
        except Exception as e:
            logger.warning(f"⚠️  Could not warm up local embedding model: {e}")

    logger.info("✅ DocuGraph RAG Backend ready!")

    yield

    # ── Shutdown ──
    logger.info("👋 Shutting down DocuGraph RAG Backend...")


# Create FastAPI app
app = FastAPI(
    title="DocuGraph RAG API",
    description="RAG-powered document intelligence & Knowledge Graph backend",
    version="0.1.0",
    lifespan=lifespan,
)

# CORS middleware (supports "*" via regex so credentials still work on cloud deploys)
_cors_origins = settings.cors_origins_list
if "*" in _cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=".*",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
else:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

# Include routers
app.include_router(auth.router)
app.include_router(notebooks.router)
app.include_router(sources.router)
app.include_router(chat.router)
app.include_router(graph.router)
app.include_router(study.router)
app.include_router(groups.router)
app.include_router(battle.router)


# Health check
@app.get("/api/health")
async def health_check():
    from app.services.llm_service import get_active_llm_info

    return {
        "status": "healthy",
        "service": "notebooklm-backend",
        "version": "0.1.0",
        "llm": get_active_llm_info(),
    }


@app.get("/")
async def root():
    return {
        "message": "NotebookLM Clone API",
        "docs": "/docs",
        "health": "/api/health",
    }
