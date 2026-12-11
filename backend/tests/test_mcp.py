import json
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.main import app
from app.models.mcp_token import McpAccessToken
from app.models.user import User
from app.models.video import Video

MCP_HEADERS_BASE = {"Accept": "application/json, text/event-stream", "Content-Type": "application/json"}
ALL_SCOPES = [
    "videos:read",
    "videos:write",
    "videos:delete",
    "metrics:read",
    "leads:read",
    "users:read",
    "users:invite",
]


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="module")
def admin_headers(client):
    res = client.post(
        "/auth/login",
        json={"email": settings.SUPER_ADMIN_EMAIL, "password": settings.SUPER_ADMIN_PASSWORD},
    )
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def create_token(client, admin_headers, scopes, name="Teste MCP", expires_in_days=None):
    res = client.post(
        "/settings/mcp/tokens",
        headers=admin_headers,
        json={"name": name, "scopes": scopes, "expires_in_days": expires_in_days},
    )
    assert res.status_code == 201, res.text
    return res.json()


def mcp_call(client, token, method, params=None, request_id=1):
    headers = dict(MCP_HEADERS_BASE)
    if token:
        headers["Authorization"] = f"Bearer {token}"
    body = {"jsonrpc": "2.0", "id": request_id, "method": method}
    if params is not None:
        body["params"] = params
    return client.post("/mcp", headers=headers, json=body)


def call_tool(client, token, name, arguments=None):
    res = mcp_call(client, token, "tools/call", {"name": name, "arguments": arguments or {}})
    assert res.status_code == 200, res.text
    result = res.json()["result"]
    payload = result.get("structuredContent")
    if isinstance(payload, dict) and set(payload.keys()) == {"result"}:
        payload = payload["result"]
    if payload is None and result.get("content"):
        text = result["content"][0].get("text", "")
        try:
            payload = json.loads(text)
        except ValueError:
            payload = text
    return result, payload


# ---------------------------------------------------------------------------
# API de configuração (tela "Configuração")
# ---------------------------------------------------------------------------

def test_settings_routes_require_authentication(client):
    assert client.get("/settings/mcp/tokens").status_code == 401
    assert client.get("/settings/mcp/info").status_code == 401


def test_settings_routes_blocked_for_common_admin(client):
    email = f"admin_mcp_{uuid.uuid4().hex[:8]}@teste.com"
    password = "SenhaForte!2026x"
    db = SessionLocal()
    try:
        db.add(User(email=email, name="Admin Comum", password_hash=hash_password(password), role="admin"))
        db.commit()
    finally:
        db.close()

    login = client.post("/auth/login", json={"email": email, "password": password})
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    assert client.get("/settings/mcp/tokens", headers=headers).status_code == 403
    res = client.post("/settings/mcp/tokens", headers=headers, json={"name": "x", "scopes": ["videos:read"]})
    assert res.status_code == 403


def test_info_lists_all_scopes(client, admin_headers):
    res = client.get("/settings/mcp/info", headers=admin_headers)
    assert res.status_code == 200
    data = res.json()
    assert data["mcp_path"] == "/mcp"
    assert data["transport"] == "Streamable HTTP"
    assert [s["key"] for s in data["scopes"]] == ALL_SCOPES


def test_create_token_returns_secret_once_and_stores_only_hash(client, admin_headers):
    created = create_token(client, admin_headers, ["videos:read", "metrics:read"], name="OpenBot")
    assert created["token"].startswith("svsl_")
    assert created["token"].startswith(created["token_prefix"])
    assert created["status"] == "active"
    assert created["expires_at"] is None

    listed = client.get("/settings/mcp/tokens", headers=admin_headers).json()
    item = next(t for t in listed if t["id"] == created["id"])
    assert "token" not in item
    assert item["scopes"] == ["videos:read", "metrics:read"]

    db = SessionLocal()
    try:
        record = db.query(McpAccessToken).filter(McpAccessToken.id == created["id"]).first()
        assert record.token_hash != created["token"]
        assert len(record.token_hash) == 64
    finally:
        db.close()


def test_create_token_validates_scopes_and_expiration(client, admin_headers):
    res = client.post(
        "/settings/mcp/tokens", headers=admin_headers, json={"name": "x", "scopes": ["backups:restore"]}
    )
    assert res.status_code == 400
    assert "Escopos inválidos" in res.json()["detail"]

    res = client.post("/settings/mcp/tokens", headers=admin_headers, json={"name": "x", "scopes": []})
    assert res.status_code == 422

    res = client.post(
        "/settings/mcp/tokens",
        headers=admin_headers,
        json={"name": "x", "scopes": ["videos:read"], "expires_in_days": 0},
    )
    assert res.status_code == 422

    created = create_token(client, admin_headers, ["videos:read"], expires_in_days=30)
    expires_at = datetime.fromisoformat(created["expires_at"].replace("Z", "+00:00"))
    assert timedelta(days=29) < expires_at - datetime.now(timezone.utc) <= timedelta(days=30)


# ---------------------------------------------------------------------------
# Autenticação do endpoint /mcp
# ---------------------------------------------------------------------------

def test_mcp_requires_valid_bearer_token(client):
    assert mcp_call(client, None, "tools/list").status_code == 401
    assert mcp_call(client, "svsl_token_inexistente", "tools/list").status_code == 401
    assert mcp_call(client, "token-sem-prefixo", "tools/list").status_code == 401


def test_revoked_token_is_rejected(client, admin_headers):
    created = create_token(client, admin_headers, ["videos:read"])
    assert mcp_call(client, created["token"], "tools/list").status_code == 200

    res = client.post(f"/settings/mcp/tokens/{created['id']}/revoke", headers=admin_headers)
    assert res.status_code == 200
    assert res.json()["status"] == "revoked"
    assert mcp_call(client, created["token"], "tools/list").status_code == 401


def test_expired_token_is_rejected(client, admin_headers):
    created = create_token(client, admin_headers, ["videos:read"], expires_in_days=1)
    db = SessionLocal()
    try:
        record = db.query(McpAccessToken).filter(McpAccessToken.id == created["id"]).first()
        record.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()
    finally:
        db.close()

    assert mcp_call(client, created["token"], "tools/list").status_code == 401
    listed = client.get("/settings/mcp/tokens", headers=admin_headers).json()
    assert next(t for t in listed if t["id"] == created["id"])["status"] == "expired"


def test_successful_call_updates_last_used(client, admin_headers):
    created = create_token(client, admin_headers, ["videos:read"])
    assert mcp_call(client, created["token"], "tools/list").status_code == 200
    listed = client.get("/settings/mcp/tokens", headers=admin_headers).json()
    assert next(t for t in listed if t["id"] == created["id"])["last_used_at"] is not None


# ---------------------------------------------------------------------------
# Escopos por ferramenta
# ---------------------------------------------------------------------------

def test_tools_list_only_shows_tools_allowed_by_scopes(client, admin_headers):
    created = create_token(client, admin_headers, ["videos:read", "users:read"])
    res = mcp_call(client, created["token"], "tools/list")
    assert res.status_code == 200
    names = sorted(tool["name"] for tool in res.json()["result"]["tools"])
    assert names == ["listar_usuarios", "listar_videos", "ver_video"]


def test_full_scope_token_lists_all_tools(client, admin_headers):
    created = create_token(client, admin_headers, ALL_SCOPES)
    names = {tool["name"] for tool in mcp_call(client, created["token"], "tools/list").json()["result"]["tools"]}
    assert names == {
        "listar_videos",
        "ver_video",
        "criar_video",
        "atualizar_video",
        "gerar_link_upload",
        "gerar_codigo_embed",
        "excluir_video",
        "metricas_do_video",
        "listar_contatos_da_vsl",
        "listar_usuarios",
        "criar_convite",
    }


def test_calling_tool_outside_scope_is_blocked(client, admin_headers):
    created = create_token(client, admin_headers, ["videos:read"])
    result, payload = call_tool(client, created["token"], "excluir_video", {"video_id": "qualquer"})
    assert result["isError"] is True
    assert "videos:delete" in payload


# ---------------------------------------------------------------------------
# Ferramentas
# ---------------------------------------------------------------------------

def test_video_tools_full_flow(client, admin_headers):
    token = create_token(client, admin_headers, ["videos:read", "videos:write", "videos:delete", "metrics:read", "leads:read"])["token"]
    title = f"VSL MCP {uuid.uuid4().hex[:6]}"

    result, created = call_tool(
        client, token, "criar_video", {"titulo": title, "video_url": "https://cdn.exemplo.com/vsl.mp4"}
    )
    assert not result.get("isError"), created
    video_id = created["id"]
    assert created["title"] == title

    _, listed = call_tool(client, token, "listar_videos", {"busca": title})
    assert [v["id"] for v in listed["videos"]] == [video_id]

    result, updated = call_tool(
        client,
        token,
        "atualizar_video",
        {
            "video_id": video_id,
            "configuracoes_player": {"cta_enabled": True, "cta_time": 135, "smart_autoplay": {"enabled": True}},
        },
    )
    assert not result.get("isError"), updated
    settings_after = updated["player_settings"]
    assert settings_after["cta_enabled"] is True
    assert settings_after["cta_time"] == 135
    assert settings_after["smart_autoplay"]["enabled"] is True
    # Campos não enviados são preservados (merge)
    assert settings_after["primary_color"] == "#6366f1"

    result, error = call_tool(
        client, token, "atualizar_video", {"video_id": video_id, "configuracoes_player": {"cta_time": "abc"}}
    )
    assert result["isError"] is True
    assert "cta_time" in error

    result, metrics = call_tool(client, token, "metricas_do_video", {"video_id": video_id, "periodo": "30d"})
    assert not result.get("isError"), metrics
    assert metrics["video_id"] == video_id
    assert metrics["total_plays"] == 0

    result, error = call_tool(client, token, "metricas_do_video", {"video_id": video_id, "periodo": "semana"})
    assert result["isError"] is True

    result, leads = call_tool(client, token, "listar_contatos_da_vsl", {"video_id": video_id})
    assert not result.get("isError"), leads
    assert leads["total_leads"] == 0

    result, deleted = call_tool(client, token, "excluir_video", {"video_id": video_id})
    assert deleted["excluido"] is True

    db = SessionLocal()
    try:
        assert db.query(Video).filter(Video.id == video_id).first() is None
    finally:
        db.close()

    result, error = call_tool(client, token, "ver_video", {"video_id": video_id})
    assert result["isError"] is True
    assert "não encontrado" in error


def test_embed_tool_requires_public_app_url(client, admin_headers, monkeypatch):
    token = create_token(client, admin_headers, ["videos:read", "videos:write"])["token"]
    _, created = call_tool(client, token, "criar_video", {"titulo": "Embed MCP", "video_url": "https://x.com/v.mp4"})

    monkeypatch.setattr(settings, "PUBLIC_APP_URL", "")
    result, error = call_tool(client, token, "gerar_codigo_embed", {"video_id": created["id"]})
    assert result["isError"] is True
    assert "PUBLIC_APP_URL" in error

    monkeypatch.setattr(settings, "PUBLIC_APP_URL", "https://painel.exemplo.com")
    result, embed = call_tool(client, token, "gerar_codigo_embed", {"video_id": created["id"]})
    assert not result.get("isError"), embed
    assert embed["embed_url"] == f"https://painel.exemplo.com/embed/{created['id']}"
    assert 'allow="autoplay *; fullscreen *; encrypted-media *"' in embed["codigo_iframe"]


def test_user_tools_list_without_secrets_and_create_invite(client, admin_headers, monkeypatch):
    token = create_token(client, admin_headers, ["users:read", "users:invite"])["token"]

    _, users = call_tool(client, token, "listar_usuarios")
    assert users["total"] >= 1
    assert users["usuarios"][0]["perfil"] == "Super Admin"
    assert all("password_hash" not in u for u in users["usuarios"])

    monkeypatch.setattr(settings, "PUBLIC_APP_URL", "https://painel.exemplo.com")
    result, invite = call_tool(client, token, "criar_convite", {"perfil": "admin", "validade_horas": 48})
    assert not result.get("isError"), invite
    assert invite["link_convite"].startswith("https://painel.exemplo.com/invite/")
    assert invite["perfil"] == "Administrador"

    result, error = call_tool(client, token, "criar_convite", {"perfil": "super_admin"})
    assert result["isError"] is True

    result, error = call_tool(client, token, "criar_convite", {"perfil": "user", "validade_horas": 5})
    assert result["isError"] is True
