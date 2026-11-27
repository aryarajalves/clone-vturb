import secrets
from typing import Optional
from fastapi import Depends, HTTPException, status, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import decode_access_token
from app.models.user import User

security_scheme = HTTPBearer(auto_error=False)

def get_current_user(
    request: Request,
    auth_header: Optional[HTTPAuthorizationCredentials] = Depends(security_scheme),
    db: Session = Depends(get_db)
) -> User:
    """Valida o token JWT (via header Authorization ou query parameter ?token=) e injeta o usuário autenticado na requisição."""
    raw_token: Optional[str] = None
    if auth_header and auth_header.credentials:
        raw_token = auth_header.credentials
    elif request is not None and request.query_params.get("token"):
        raw_token = request.query_params.get("token")

    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autenticação necessária. Token não fornecido.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(raw_token)
    if not payload or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token inválido ou expirado. Faça login novamente.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id = payload["sub"]
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuário associado ao token não foi encontrado.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return user


def _is_valid_api_key(provided_key: str) -> bool:
    configured_key = (settings.API_SECRET_KEY or "").strip()
    if not configured_key or not provided_key:
        return False
    return secrets.compare_digest(provided_key, configured_key)


def get_current_user_or_api_key(
    request: Request,
    auth_header: Optional[HTTPAuthorizationCredentials] = Depends(security_scheme),
    db: Session = Depends(get_db),
) -> User:
    """
    Autentica via X-API-Key (para integrações externas em rotas de vídeos/métricas/leads)
    ou via JWT Bearer padrão do painel. Nunca autoriza rotas de /users ou /backups.
    """
    provided_key = (request.headers.get("X-API-Key") or "").strip() if request is not None else ""
    if provided_key:
        if not _is_valid_api_key(provided_key):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="API Key inválida.",
            )
        return User(
            id="api-key-integration",
            email="integration@api-key.local",
            name="API Integration",
            role="api_key",
            is_super_admin=False,
        )

    override = request.app.dependency_overrides.get(get_current_user) if request is not None else None
    if override is not None:
        return override()

    return get_current_user(request=request, auth_header=auth_header, db=db)


def verify_webhook_api_key(request: Request) -> None:
    """
    Exige header X-API-Key nos webhooks externos (lead-event / lead-play) quando API_SECRET_KEY está configurada.
    """
    configured_key = (settings.API_SECRET_KEY or "").strip()
    if not configured_key:
        return

    provided_key = (request.headers.get("X-API-Key") or "").strip() if request is not None else ""
    if not _is_valid_api_key(provided_key):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="API Key obrigatória ou inválida para este webhook.",
        )
