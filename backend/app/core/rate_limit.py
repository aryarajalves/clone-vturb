import logging
from fastapi import Request
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from app.core.config import settings

logger = logging.getLogger("projetovturb.rate_limit")

_storage_uri = (settings.REDIS_URL or "").strip() or "memory://"


def get_real_client_ip(request: Request) -> str:
    """Extrai o IP real do visitante priorizando headers de proxy (Cloudflare/Traefik)."""
    cf_ip = (request.headers.get("CF-Connecting-IP") or "").strip()
    if cf_ip:
        return cf_ip

    forwarded_for = (request.headers.get("X-Forwarded-For") or "").strip()
    if forwarded_for:
        first_ip = forwarded_for.split(",")[0].strip()
        if first_ip:
            return first_ip

    real_ip = (request.headers.get("X-Real-IP") or "").strip()
    if real_ip:
        return real_ip

    return get_remote_address(request)


limiter = Limiter(
    key_func=get_real_client_ip,
    storage_uri=_storage_uri,
    enabled=settings.RATE_LIMIT_ENABLED,
)


async def rate_limit_exceeded_handler(request: Request, exc: RateLimitExceeded):
    """Retorna resposta JSON padronizada ao exceder o limite de requisições."""
    logger.warning(
        f"Rate limit excedido em {request.method} {request.url.path} para IP {get_real_client_ip(request)}: {exc.detail}"
    )
    return JSONResponse(
        status_code=429,
        content={"detail": "Muitas requisições. Tente novamente em instantes."},
    )
