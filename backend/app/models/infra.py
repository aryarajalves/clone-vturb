from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, Float, Integer, String

from app.core.database import Base


def get_utc_now():
    return datetime.now(timezone.utc)


class InfraAlertConfig(Base):
    __tablename__ = "infra_alert_configs"

    id = Column(Integer, primary_key=True, default=1)
    pool_alert_enabled = Column(Boolean, default=True, nullable=False)
    pool_threshold_percent = Column(Integer, default=75, nullable=False)
    ram_alert_enabled = Column(Boolean, default=True, nullable=False)
    ram_threshold_percent = Column(Integer, default=80, nullable=False)
    cpu_alert_enabled = Column(Boolean, default=True, nullable=False)
    cpu_threshold_percent = Column(Integer, default=85, nullable=False)
    cooldown_minutes = Column(Integer, default=15, nullable=False)
    webhook_url = Column(String(500), nullable=True)
    last_pool_alert_at = Column(DateTime(timezone=True), nullable=True)
    last_ram_alert_at = Column(DateTime(timezone=True), nullable=True)
    last_cpu_alert_at = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), default=get_utc_now, onupdate=get_utc_now)


class InfraDailyPeak(Base):
    __tablename__ = "infra_daily_peaks"

    # Data no formato YYYY-MM-DD referenciada no Horário Oficial de Brasília (America/Sao_Paulo)
    peak_date = Column(String(10), primary_key=True)
    max_ram_percent = Column(Float, default=0.0, nullable=False)
    max_ram_used_gb = Column(Float, default=0.0, nullable=False)
    max_ram_at = Column(DateTime(timezone=True), nullable=True)
    max_cpu_percent = Column(Float, default=0.0, nullable=False)
    max_cpu_at = Column(DateTime(timezone=True), nullable=True)
    max_pool_active = Column(Integer, default=0, nullable=False)
    max_pool_percent = Column(Float, default=0.0, nullable=False)
    max_pool_at = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), default=get_utc_now, onupdate=get_utc_now)
