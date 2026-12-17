"""NotebookLM Backend - Database Setup"""

from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy import text

from app.config import get_settings


settings = get_settings()


def _build_async_db_config(raw_url: str) -> tuple[str, dict]:
    """Normalize PostgreSQL URLs (including Neon/Supabase SSL URLs) for asyncpg."""
    url = raw_url.strip()
    if url.startswith("postgres://"):
        url = "postgresql+asyncpg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://"):
        url = "postgresql+asyncpg://" + url[len("postgresql://") :]

    parsed = urlsplit(url)
    query_params = dict(parse_qsl(parsed.query, keep_blank_values=True))

    sslmode = query_params.pop("sslmode", None)
    query_params.pop("channel_binding", None)

    connect_args: dict = {}
    if sslmode in ("require", "verify-ca", "verify-full") or (
        parsed.hostname and "neon.tech" in parsed.hostname
    ):
        connect_args["ssl"] = "require"

    clean_url = urlunsplit(
        (parsed.scheme, parsed.netloc, parsed.path, urlencode(query_params), parsed.fragment)
    )
    return clean_url, connect_args


_db_url, _connect_args = _build_async_db_config(settings.DATABASE_URL)

engine = create_async_engine(
    _db_url,
    echo=False,
    pool_size=10,
    max_overflow=20,
    pool_pre_ping=True,
    pool_recycle=300,
    connect_args=_connect_args,
)

async_session = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    """Base class for all SQLAlchemy models."""
    pass


async def get_db() -> AsyncSession:
    """Dependency to get database session."""
    async with async_session() as session:
        try:
            yield session
        finally:
            await session.close()


async def init_db():
    """Initialize database: create tables and perform column migrations."""
    # Ensure all ORM models are registered on Base.metadata before create_all
    import app.models.user  # noqa: F401
    import app.models.notebook  # noqa: F401
    import app.models.study  # noqa: F401

    async with engine.begin() as conn:
        # Create all tables
        await conn.run_sync(Base.metadata.create_all)
        # Migration: Add user_id column to notebooks if it doesn't exist
        await conn.execute(
            text(
                "ALTER TABLE notebooks ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;"
            )
        )
        # Migration: Ensure 'DOCX' value exists on PostgreSQL filetype enum
        try:
            await conn.execute(text("ALTER TYPE filetype ADD VALUE IF NOT EXISTS 'DOCX';"))
        except Exception:
            pass
