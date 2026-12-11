from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Float, Integer, String, Text

from app.core.database import Base


def get_utc_now():
    return datetime.now(timezone.utc)


class HttpErrorLog(Base):
    __tablename__ = "http_error_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    method = Column(String(16), nullable=False)
    path = Column(String(500), nullable=False, index=True)
    query_string = Column(String(500), nullable=True)
    status_code = Column(Integer, nullable=False, index=True)
    detail = Column(Text, nullable=True)
    client_ip = Column(String(100), nullable=True)
    user_agent = Column(String(300), nullable=True)
    duration_ms = Column(Float, default=0.0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=get_utc_now, index=True, nullable=False)
