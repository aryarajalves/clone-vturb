import logging
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.users import require_strict_super_admin
from app.core.config import settings
from app.core.database import get_db
from app.models.mcp_token import McpAccessToken
from app.models.user import User
from app.schemas.mcp import (
    McpConnectionInfoResponse,
    McpScopeItem,
    McpTokenCreateRequest,
    McpTokenCreatedResponse,
    McpTokenResponse,
)
from app.services.mcp_tokens import MCP_SCOPES, create_mcp_token, token_status

logger = logging.getLogger("projetovturb.mcp")
router = APIRouter(prefix="/settings/mcp", tags=["Configurações - MCP"])


def _to_response(token: McpAccessToken) -> McpTokenResponse:
    return McpTokenResponse(
        id=token.id,
        name=token.name,
        token_prefix=token.token_prefix,
        scopes=list(token.scopes or []),
        status=token_status(token),
        expires_at=token.expires_at,
        last_used_at=token.last_used_at,
        revoked_at=token.revoked_at,
        created_at=token.created_at,
    )


@router.get("/info", response_model=McpConnectionInfoResponse)
def get_mcp_connection_info(current_user: User = Depends(require_strict_super_admin)):
    """Dados de conexão do MCP exibidos na tela de Configuração (exclusivo do Super Admin)."""
    return McpConnectionInfoResponse(
        mcp_path="/mcp",
        transport="Streamable HTTP",
        auth_header="Authorization",
        auth_scheme="Bearer",
        public_app_url_configured=bool(settings.PUBLIC_APP_URL),
        scopes=[McpScopeItem(key=key, **meta) for key, meta in MCP_SCOPES.items()],
    )


@router.get("/tokens", response_model=List[McpTokenResponse])
def list_mcp_tokens(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_strict_super_admin),
):
    tokens = db.query(McpAccessToken).order_by(McpAccessToken.created_at.desc()).limit(200).all()
    return [_to_response(t) for t in tokens]


@router.post("/tokens", response_model=McpTokenCreatedResponse, status_code=status.HTTP_201_CREATED)
def create_token(
    payload: McpTokenCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_strict_super_admin),
):
    try:
        record, raw_token = create_mcp_token(
            db=db,
            name=payload.name,
            scopes=payload.scopes,
            created_by=current_user,
            expires_in_days=payload.expires_in_days,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    base = _to_response(record)
    return McpTokenCreatedResponse(**base.model_dump(), token=raw_token)


@router.post("/tokens/{token_id}/revoke", response_model=McpTokenResponse)
def revoke_token(
    token_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_strict_super_admin),
):
    token = db.query(McpAccessToken).filter(McpAccessToken.id == token_id).first()
    if not token:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Token não encontrado.")

    if token.revoked_at is None:
        token.revoked_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(token)
        logger.info(f"Token MCP '{token.name}' ({token.token_prefix}…) revogado por {current_user.email}")

    return _to_response(token)
