from typing import Any, Dict

from fastapi import HTTPException
from mcp.server.mcpserver import Context, MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp_types import ToolAnnotations

from app.api import users as users_api
from app.core.config import settings
from app.mcp_server.context import require_scope, run_with_db
from app.schemas.auth import CreateInviteRequest

INVITE_ALLOWED_HOURS = (1, 6, 24, 48, 168)
ROLE_LABELS = {"super_admin": "Super Admin", "admin": "Administrador", "user": "Usuário"}


def build_invite_link(relative_url: str) -> str:
    """Monta o link absoluto do convite quando PUBLIC_APP_URL está configurada."""
    if settings.PUBLIC_APP_URL:
        return f"{settings.PUBLIC_APP_URL}{relative_url}"
    return relative_url


def register_admin_tools(mcp: MCPServer) -> None:
    @mcp.tool(title="Listar usuários do painel", annotations=ToolAnnotations(read_only_hint=True))
    def listar_usuarios(ctx: Context) -> Dict[str, Any]:
        """Lista as pessoas que têm acesso ao painel do Smart VSL (nome, e-mail, perfil e data de cadastro).
        Nunca retorna senhas."""
        auth = require_scope(ctx, "users:read")

        def _run(db, actor):
            paginated = users_api.list_users(page=1, limit=100, role=None, db=db, current_user=actor)
            return {
                "total": paginated.total,
                "usuarios": [
                    {
                        "id": u.id,
                        "nome": u.name,
                        "email": u.email,
                        "telefone": u.phone,
                        "perfil": ROLE_LABELS.get(u.role, u.role),
                        "cadastrado_em": u.created_at.isoformat() if u.created_at else None,
                    }
                    for u in paginated.items
                ],
            }

        return run_with_db(auth, _run)

    @mcp.tool(title="Criar convite de acesso", annotations=ToolAnnotations(read_only_hint=False, destructive_hint=False))
    def criar_convite(ctx: Context, perfil: str = "user", validade_horas: int = 24) -> Dict[str, Any]:
        """Gera um link de convite para uma nova pessoa acessar o painel. A própria pessoa define
        e-mail e senha ao abrir o link (a senha nunca passa pelo chat).

        Args:
            perfil: "user" (Usuário) ou "admin" (Administrador). Não é possível convidar Super Admin.
            validade_horas: 1, 6, 24, 48 ou 168 (7 dias).
        """
        auth = require_scope(ctx, "users:invite")
        role = (perfil or "").strip().lower()
        if role not in ("admin", "user"):
            raise ToolError("Perfil inválido. Use 'user' (Usuário) ou 'admin' (Administrador).")
        if validade_horas not in INVITE_ALLOWED_HOURS:
            raise ToolError("Validade inválida. Use 1, 6, 24, 48 ou 168 horas.")

        def _run(db, actor):
            try:
                invite = users_api.create_invite(
                    payload=CreateInviteRequest(role=role, duration_hours=validade_horas),
                    db=db,
                    current_user=actor,
                )
            except HTTPException as exc:
                raise ToolError(str(exc.detail))
            return {
                "link_convite": build_invite_link(invite.invite_url or ""),
                "perfil": ROLE_LABELS[role],
                "expira_em": invite.expires_at.isoformat(),
                "link_absoluto": bool(settings.PUBLIC_APP_URL),
            }

        return run_with_db(auth, _run)
