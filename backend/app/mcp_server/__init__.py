"""Servidor MCP (Model Context Protocol) do Smart VSL exposto em /mcp via Streamable HTTP."""

from app.mcp_server.server import build_mcp_asgi_app, mcp_lifespan, mcp_server

__all__ = ["build_mcp_asgi_app", "mcp_lifespan", "mcp_server"]
