from dataclasses import dataclass
from typing import Any, Callable, List, Optional, TypeVar

from mcp.server.mcpserver.exceptions import ToolError
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models.user import User

T = TypeVar("T")

# Chave usada no scope ASGI para transportar o token autenticado até as ferramentas
MCP_AUTH_STATE_KEY = "mcp_auth"

# Escopo exigido por cada ferramenta MCP (fonte única usada pelo filtro de listagem e pela checagem de chamada)
TOOL_SCOPES = {
    "listar_videos": "videos:read",
    "ver_video": "videos:read",
    "criar_video": "videos:write",
    "atualizar_video": "videos:write",
    "gerar_link_upload": "videos:write",
    "gerar_codigo_embed": "videos:write",
    "excluir_video": "videos:delete",
    "metricas_do_video": "metrics:read",
    "listar_contatos_da_vsl": "leads:read",
    "listar_usuarios": "users:read",
    "criar_convite": "users:invite",
}


@dataclass(frozen=True)
class McpAuth:
    token_id: str
    token_name: str
    token_prefix: str
    scopes: List[str]
    user_id: str
    user_email: str


def auth_from_request(request: Any) -> Optional[McpAuth]:
    """Lê os dados do token gravados pelo middleware ASGI no scope da requisição HTTP."""
    scope = getattr(request, "scope", None)
    if not isinstance(scope, dict):
        return None
    state = scope.get("state") or {}
    auth = state.get(MCP_AUTH_STATE_KEY) if isinstance(state, dict) else None
    return auth if isinstance(auth, McpAuth) else None


def require_scope(ctx: Any, scope: str) -> McpAuth:
    """Garante (dentro da ferramenta) que o token da requisição possui o escopo exigido."""
    request = getattr(getattr(ctx, "request_context", None), "request", None)
    auth = auth_from_request(request)
    if auth is None:
        raise ToolError("Token MCP ausente ou inválido.")
    if scope not in auth.scopes:
        raise ToolError(f"Este token não tem permissão para esta ação (escopo necessário: {scope}).")
    return auth


def run_with_db(auth: McpAuth, fn: Callable[[Session, User], T]) -> T:
    """Abre uma sessão do banco, carrega o Super Admin dono do token e executa a função."""
    db = SessionLocal()
    try:
        actor = db.query(User).filter(User.id == auth.user_id).first()
        if actor is None:
            raise ToolError("O usuário dono deste token não existe mais.")
        return fn(db, actor)
    finally:
        db.close()
