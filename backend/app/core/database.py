from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from sqlalchemy.pool import NullPool
from app.core.config import settings


def normalize_database_url(url: str) -> str:
    """Normaliza prefixo legado postgres:// para postgresql://."""
    cleaned = (url or "").strip()
    if cleaned.startswith("postgres://"):
        return cleaned.replace("postgres://", "postgresql://", 1)
    return cleaned


def get_direct_database_url() -> str:
    """Retorna DIRECT_DATABASE_URL (sem PgBouncer) quando configurada, ou fallback para DATABASE_URL."""
    direct = (settings.DIRECT_DATABASE_URL or "").strip()
    return normalize_database_url(direct if direct else settings.DATABASE_URL)


def build_engine_kwargs(url: str) -> dict:
    """Monta parâmetros de pool compatíveis com PostgreSQL + PgBouncer e SQLite (testes)."""
    kwargs: dict = {"pool_pre_ping": True}

    if not url.startswith("sqlite"):
        kwargs.update(
            {
                "pool_size": settings.DB_POOL_SIZE,
                "max_overflow": settings.DB_MAX_OVERFLOW,
                "pool_recycle": settings.DB_POOL_RECYCLE,
                "pool_timeout": settings.DB_POOL_TIMEOUT,
            }
        )
        # Compatibilidade com PgBouncer em modo transaction caso use driver psycopg v3
        if url.startswith("postgresql+psycopg://"):
            kwargs["connect_args"] = {"prepare_threshold": None}

    return kwargs


def create_direct_engine():
    """Cria uma engine temporária sem pool (NullPool) na URL direta para DDL/restore."""
    direct_url = get_direct_database_url()
    return create_engine(direct_url, poolclass=NullPool, pool_pre_ping=True)


db_url = normalize_database_url(settings.DATABASE_URL)

engine = create_engine(
    db_url,
    **build_engine_kwargs(db_url),
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
