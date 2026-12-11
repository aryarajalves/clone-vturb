from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Integer, String

from app.core.database import Base


class WhiteLabelSettings(Base):
    """Configurações globais de marca (White Label) da instância SmartVSL."""

    __tablename__ = "white_label_settings"

    id = Column(Integer, primary_key=True, default=1)
    brand_name = Column(String(80), nullable=False, default="Smart VSL")
    logo_icon_url = Column(String(1024), nullable=True)
    login_image_url = Column(String(1024), nullable=True)
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
