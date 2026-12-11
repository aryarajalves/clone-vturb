import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, String, DateTime, JSON

from app.core.database import Base


def get_utc_now():
    return datetime.now(timezone.utc)


class McpAccessToken(Base):
    """Token de acesso ao servidor MCP com escopos (permissões) por ferramenta."""

    __tablename__ = "mcp_access_tokens"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String(120), nullable=False)
    # Apenas o hash SHA-256 do token é persistido; o valor em texto puro é exibido uma única vez
    token_hash = Column(String(64), unique=True, nullable=False, index=True)
    # Prefixo visível (ex: "svsl_AbC1...") para identificar o token na listagem sem expor o segredo
    token_prefix = Column(String(20), nullable=False)
    scopes = Column(JSON, nullable=False, default=list)
    created_by_user_id = Column(String(36), nullable=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    last_used_at = Column(DateTime(timezone=True), nullable=True)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=get_utc_now)
