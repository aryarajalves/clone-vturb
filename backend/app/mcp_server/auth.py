import json
import logging
from typing import Any, Awaitable, Callable, Dict, Optional

import anyio.to_thread

from app.core.database import SessionLocal
from app.mcp_server.context import MCP_AUTH_STATE_KEY, McpAuth
from app.services.mcp_tokens import resolve_active_token

logger = logging.getLogger("projetovturb.mcp")

ASGIApp = Callable[[Dict[str, Any], Callable, Callable], Awaitable[None]]


def _extract_bearer(scope: Dict[str, Any]) -> Optional[str]:
    for key, value in scope.get("headers") or []:
        if key.lower() == b"authorization":
            raw = value.decode("latin-1").strip()
            if raw.lower().startswith("bearer "):
                return raw[7:].strip()
            return None
    return None


def _load_auth(raw_token: str) -> Optional[McpAuth]:
    db = SessionLocal()
    try:
        resolved = resolve_active_token(db, raw_token)
        if not resolved:
            return None
        token, creator = resolved
        return McpAuth(
            token_id=token.id,
            token_name=token.name,
            token_prefix=token.token_prefix,
            scopes=list(token.scopes or []),
            user_id=creator.id,
            user_email=creator.email,
        )
    except Exception as exc:
        logger.error(f"Erro ao validar token MCP: {exc}")
        return None
    finally:
        db.close()


async def _send_unauthorized(send: Callable, detail: str) -> None:
    body = json.dumps({"detail": detail}).encode("utf-8")
    await send(
        {
            "type": "http.response.start",
            "status": 401,
            "headers": [
                (b"content-type", b"application/json"),
                (b"www-authenticate", b'Bearer realm="smartvsl-mcp"'),
                (b"content-length", str(len(body)).encode()),
            ],
        }
    )
    await send({"type": "http.response.body", "body": body})


class McpBearerAuthASGI:
    """Exige `Authorization: Bearer svsl_...` válido antes de repassar a requisição ao servidor MCP."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Dict[str, Any], receive: Callable, send: Callable) -> None:
        if scope.get("type") != "http":
            await self.app(scope, receive, send)
            return

        raw_token = _extract_bearer(scope)
        if not raw_token:
            await _send_unauthorized(send, "Token MCP ausente. Envie o cabeçalho Authorization: Bearer <token>.")
            return

        auth = await anyio.to_thread.run_sync(_load_auth, raw_token)
        if auth is None:
            await _send_unauthorized(send, "Token MCP inválido, expirado ou revogado.")
            return

        state = scope.setdefault("state", {})
        state[MCP_AUTH_STATE_KEY] = auth
        await self.app(scope, receive, send)
