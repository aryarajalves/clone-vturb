from datetime import datetime
from typing import Optional
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _validate_asset_url(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if cleaned.startswith("/"):
        if ".." in cleaned or cleaned.startswith("//"):
            raise ValueError("Caminho de imagem inválido.")
        return cleaned
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("A URL da imagem deve começar com http://, https:// ou /static/.")
    return cleaned


class WhiteLabelResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    brand_name: str = "Smart VSL"
    logo_icon_url: Optional[str] = None
    login_image_url: Optional[str] = None
    updated_at: Optional[datetime] = None


class WhiteLabelUpdateRequest(BaseModel):
    brand_name: str = Field(..., min_length=1, max_length=80)
    logo_icon_url: Optional[str] = Field(None, max_length=1024)
    login_image_url: Optional[str] = Field(None, max_length=1024)

    @field_validator("brand_name")
    @classmethod
    def validate_brand_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("O nome da plataforma não pode ficar em branco.")
        return cleaned

    @field_validator("logo_icon_url", "login_image_url")
    @classmethod
    def validate_urls(cls, v: Optional[str]) -> Optional[str]:
        return _validate_asset_url(v)
