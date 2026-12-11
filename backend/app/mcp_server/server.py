import logging
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator, Optional

from mcp.server.mcpserver import MCPServer
from mcp.server.streamable_http_manager import StreamableHTTPASGIApp
from mcp_types import CallToolResult, ListToolsResult, TextContent

from app.mcp_server.auth import McpBearerAuthASGI
from app.mcp_server.context import TOOL_SCOPES, auth_from_request
from app.mcp_server.tools_admin import register_admin_tools
from app.mcp_server.tools_videos import register_video_tools

logger = logging.getLogger("projetovturb.mcp")

MCP_INSTRUCTIONS = (
    "Servidor MCP do Smart VSL (hospedagem e métricas de VSLs). "
    "Use listar_videos para descobrir o video_id antes de consultar métricas, contatos ou editar um vídeo. "
    "Todas as datas e períodos de métricas usam o horário de Brasília (America/Sao_Paulo). "
    "As ferramentas disponíveis dependem dos escopos do token configurado."
)


async def scope_guard_middleware(ctx: Any, call_next: Any) -> Any:
    """Esconde da listagem e bloqueia na chamada as ferramentas fora dos escopos do token."""
    auth = auth_from_request(getattr(ctx, "request", None))
    allowed = set(auth.scopes) if auth else set()

    if ctx.method == "tools/call":
        params = ctx.params or {}
        tool_name = params.get("name") if isinstance(params, dict) else None
        required = TOOL_SCOPES.get(tool_name or "")
        if required and required not in allowed:
            logger.warning(
                f"Ferramenta MCP '{tool_name}' bloqueada para o token "
                f"{auth.token_prefix if auth else 'desconhecido'}… (escopo necessário: {required})"
            )
            return CallToolResult(
                content=[
                    TextContent(
                        type="text",
                        text=f"Este token não tem permissão para usar '{tool_name}' (escopo necessário: {required}).",
                    )
                ],
                is_error=True,
            )
        if auth and tool_name:
            logger.info(f"Ferramenta MCP '{tool_name}' chamada pelo token '{auth.token_name}' ({auth.token_prefix}…)")

    result = await call_next(ctx)

    if ctx.method == "tools/list":
        if isinstance(result, ListToolsResult):
            visible = [tool for tool in result.tools if TOOL_SCOPES.get(tool.name) in allowed]
            return result.model_copy(update={"tools": visible})
        if isinstance(result, dict) and isinstance(result.get("tools"), list):
            visible = [tool for tool in result["tools"] if TOOL_SCOPES.get(tool.get("name")) in allowed]
            return {**result, "tools": visible}

    return result


mcp_server = MCPServer(
    name="smartvsl",
    title="Smart VSL",
    instructions=MCP_INSTRUCTIONS,
    version="1.0.0",
    middleware=[scope_guard_middleware],
)
register_video_tools(mcp_server)
register_admin_tools(mcp_server)


class _SessionManagerApp:
    """Encaminha as requisições ao gerenciador de sessões ativo (recriado a cada lifespan da API)."""

    def __init__(self) -> None:
        self.inner: Optional[StreamableHTTPASGIApp] = None

    async def __call__(self, scope: Any, receive: Any, send: Any) -> None:
        if self.inner is None:
            raise RuntimeError("Servidor MCP não inicializado: o lifespan da API não foi executado.")
        await self.inner(scope, receive, send)


_session_app = _SessionManagerApp()


def build_mcp_asgi_app() -> McpBearerAuthASGI:
    """App ASGI do MCP protegido por token Bearer (montado em /mcp no FastAPI)."""
    return McpBearerAuthASGI(_session_app)


@asynccontextmanager
async def mcp_lifespan() -> AsyncIterator[None]:
    """Cria e executa um novo gerenciador Streamable HTTP (stateless, resposta JSON) durante a vida da API.

    Stateless permite rodar com vários workers do Uvicorn sem depender de sessão em memória.
    Um gerenciador só pode rodar uma vez, por isso ele é recriado a cada inicialização.
    """
    mcp_server.streamable_http_app(
        streamable_http_path="/mcp",
        stateless_http=True,
        json_response=True,
        # host 0.0.0.0 desativa a proteção de DNS rebinding pensada para servidores locais (localhost)
        host="0.0.0.0",
    )
    _session_app.inner = StreamableHTTPASGIApp(mcp_server.session_manager)
    try:
        async with mcp_server.session_manager.run():
            yield
    finally:
        _session_app.inner = None
