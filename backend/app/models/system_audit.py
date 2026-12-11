from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Float, Integer, JSON, String

from app.core.database import Base


def get_utc_now():
    return datetime.now(timezone.utc)


class SystemHealthAudit(Base):
    __tablename__ = "system_health_audits"

    id = Column(Integer, primary_key=True, autoincrement=True)
    trigger_type = Column(String(20), default="manual", nullable=False)  # "manual" | "scheduled"
    scope_label = Column(String(255), default="Todos os vídeos", nullable=False)
    status = Column(String(20), default="ok", nullable=False)  # "ok" | "warning" | "critical"
    triggered_by_user_id = Column(String(36), nullable=True)
    duration_ms = Column(Float, default=0.0, nullable=False)
    videos_checked = Column(Integer, default=0, nullable=False)
    videos_healthy = Column(Integer, default=0, nullable=False)
    error_count = Column(Integer, default=0, nullable=False)
    warning_count = Column(Integer, default=0, nullable=False)
    avg_db_query_ms = Column(Float, default=0.0, nullable=False)
    max_db_query_ms = Column(Float, default=0.0, nullable=False)
    total_sql_queries = Column(Integer, default=0, nullable=False)
    issues_json = Column(JSON, default=list, nullable=False)
    perf_metrics_json = Column(JSON, default=dict, nullable=False)
    created_at = Column(DateTime(timezone=True), default=get_utc_now, index=True, nullable=False)
