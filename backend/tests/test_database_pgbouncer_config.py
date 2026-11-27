from pathlib import Path
from app.core.config import settings
from app.core.database import (
    normalize_database_url,
    get_direct_database_url,
    build_engine_kwargs,
)
from app.models.video import VideoAnalytics
from app.services.backup_manager import BackupManager


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DOCKER_COMPOSE_PROD = PROJECT_ROOT / "docker" / "docker-compose-prod.yml"
ENV_PROD_EXAMPLE = PROJECT_ROOT / "docker" / ".env.production.example"


def test_normalize_database_url_converts_legacy_postgres_prefix():
    assert normalize_database_url("postgres://user:pass@pgbouncer:6432/db") == "postgresql://user:pass@pgbouncer:6432/db"
    assert normalize_database_url("postgresql://user:pass@pgbouncer:6432/db") == "postgresql://user:pass@pgbouncer:6432/db"


def test_build_engine_kwargs_for_postgresql_uses_configured_pool_settings(monkeypatch):
    monkeypatch.setattr(settings, "DB_POOL_SIZE", 4)
    monkeypatch.setattr(settings, "DB_MAX_OVERFLOW", 6)
    monkeypatch.setattr(settings, "DB_POOL_RECYCLE", 900)
    monkeypatch.setattr(settings, "DB_POOL_TIMEOUT", 12)

    kwargs = build_engine_kwargs("postgresql://user:pass@pgbouncer:6432/vturb_db")

    assert kwargs["pool_pre_ping"] is True
    assert kwargs["pool_size"] == 4
    assert kwargs["max_overflow"] == 6
    assert kwargs["pool_recycle"] == 900
    assert kwargs["pool_timeout"] == 12
    assert "connect_args" not in kwargs


def test_build_engine_kwargs_for_psycopg3_disables_prepared_statements():
    kwargs = build_engine_kwargs("postgresql+psycopg://user:pass@pgbouncer:6432/vturb_db")

    assert kwargs["pool_pre_ping"] is True
    assert kwargs["connect_args"] == {"prepare_threshold": None}


def test_build_engine_kwargs_for_sqlite_omits_unsupported_pool_args():
    kwargs = build_engine_kwargs("sqlite:///./test.db")

    assert kwargs == {"pool_pre_ping": True}


def test_direct_database_url_prefers_direct_and_falls_back_to_database_url(monkeypatch):
    monkeypatch.setattr(settings, "DATABASE_URL", "postgresql://u:p@pgbouncer:6432/vturb_db")
    monkeypatch.setattr(settings, "DIRECT_DATABASE_URL", "postgres://u:p@postgres-direct:5432/vturb_db")

    assert get_direct_database_url() == "postgresql://u:p@postgres-direct:5432/vturb_db"
    parsed = BackupManager._parse_db_url()
    assert parsed["host"] == "postgres-direct"
    assert parsed["port"] == "5432"

    monkeypatch.setattr(settings, "DIRECT_DATABASE_URL", "")
    assert get_direct_database_url() == "postgresql://u:p@pgbouncer:6432/vturb_db"
    parsed_fallback = BackupManager._parse_db_url()
    assert parsed_fallback["host"] == "pgbouncer"
    assert parsed_fallback["port"] == "6432"


def test_video_analytics_has_scalability_indexes():
    session_col = VideoAnalytics.__table__.columns["session_id"]
    assert session_col.index is True

    index_names = {idx.name for idx in VideoAnalytics.__table__.indexes}
    assert "ix_video_analytics_video_event_created" in index_names
    assert "ix_video_analytics_video_session_event_created" in index_names


def test_prod_compose_and_env_expose_pool_and_direct_db_vars():
    compose_content = DOCKER_COMPOSE_PROD.read_text(encoding="utf-8")
    env_content = ENV_PROD_EXAMPLE.read_text(encoding="utf-8")

    for var in (
        "DIRECT_DATABASE_URL",
        "DB_POOL_SIZE",
        "DB_MAX_OVERFLOW",
        "DB_POOL_RECYCLE",
        "DB_POOL_TIMEOUT",
    ):
        assert var in compose_content
        assert var in env_content
