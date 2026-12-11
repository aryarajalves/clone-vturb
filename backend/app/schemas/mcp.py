from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class McpScopeItem(BaseModel):
    key: str
    label: str
    description: str


class McpTokenCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    scopes: List[str] = Field(..., min_length=1)
    # None = token sem expiração (válido até ser revogado)
    expires_in_days: Optional[int] = Field(default=None, ge=1, le=3650)


class McpTokenResponse(BaseModel):
    id: str
    name: str
    token_prefix: str
    scopes: List[str]
    status: str  # "active", "expired" ou "revoked"
    expires_at: Optional[datetime] = None
    last_used_at: Optional[datetime] = None
    revoked_at: Optional[datetime] = None
    created_at: Optional[datetime] = None


class McpTokenCreatedResponse(McpTokenResponse):
    # Valor completo do token, exibido uma única vez logo após a criação
    token: str


class McpConnectionInfoResponse(BaseModel):
    mcp_path: str
    transport: str
    auth_header: str
    auth_scheme: str
    public_app_url_configured: bool
    scopes: List[McpScopeItem]
