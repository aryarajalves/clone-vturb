import base64
from types import SimpleNamespace
from unittest.mock import patch
from fastapi.testclient import TestClient

from app.main import app
from app.core.config import settings
from app.core.database import SessionLocal
from app.core.rate_limit import get_real_client_ip
from app.models.video import Video, VideoLead

client = TestClient(app)


def _basic_auth_header(username: str, password: str) -> dict:
    token = base64.b64encode(f"{username}:{password}".encode("utf-8")).decode("ascii")
    return {"Authorization": f"Basic {token}"}


def test_rate_limit_blocks_excessive_requests():
    """Valida que rotas protegidas por @limiter.limit retornam HTTP 429 ao exceder o limite."""
    # send-verification-code tem limite de 3/minuto
    for _ in range(3):
        res = client.post(
            "/auth/send-verification-code",
            json={"token": "token-inexistente", "email": "teste@exemplo.com", "name": "Teste"},
        )
        assert res.status_code in (400, 404)

    blocked = client.post(
        "/auth/send-verification-code",
        json={"token": "token-inexistente", "email": "teste@exemplo.com", "name": "Teste"},
    )
    assert blocked.status_code == 429
    assert "Muitas requisições" in blocked.json()["detail"]


def test_api_key_grants_access_to_videos_metrics_leads_and_webhooks_only():
    """Valida que X-API-Key dá acesso a vídeos/métricas/leads/webhooks, mas NÃO a /users/ nem /backups/."""
    db = SessionLocal()
    video = Video(
        title="Video API Key Test",
        video_url="https://cdn.exemplo.com/apikey.mp4",
        duration=120.0,
    )
    db.add(video)
    db.commit()
    db.refresh(video)
    video_id = video.id
    db.close()

    try:
        with patch.object(settings, "API_SECRET_KEY", "minha-chave-api-super-secreta-2026"):
            # 1. Sem header ou com chave errada nas rotas protegidas -> 401
            assert client.get("/videos/").status_code == 401
            assert client.get("/videos/", headers={"X-API-Key": "errada"}).status_code == 401

            # 2. Chave correta em vídeos, métricas e leads -> 200
            valid_headers = {"X-API-Key": "minha-chave-api-super-secreta-2026"}
            assert client.get("/videos/", headers=valid_headers).status_code == 200
            assert client.get(f"/videos/{video_id}/metrics", headers=valid_headers).status_code == 200
            assert client.get(f"/videos/{video_id}/leads", headers=valid_headers).status_code == 200

            # 3. Webhook externo /videos/lead-event exige X-API-Key válida
            webhook_payload = {
                "event": "vsl_play",
                "video_id": video_id,
                "name": "Lead Webhook",
                "phone": "+5511999998888",
                "lead_id": "wh-lead-1",
            }
            assert client.post("/videos/lead-event", json=webhook_payload).status_code == 401
            assert (
                client.post(
                    "/videos/lead-event",
                    json=webhook_payload,
                    headers={"X-API-Key": "errada"},
                ).status_code
                == 401
            )
            res_ok = client.post("/videos/lead-event", json=webhook_payload, headers=valid_headers)
            assert res_ok.status_code == 201
            assert res_ok.json()["lead_id"] == "wh-lead-1"

            # 4. X-API-Key NÃO pode acessar /users/ nem /backups/
            assert client.get("/users/", headers=valid_headers).status_code == 401
            assert client.get("/backups/", headers=valid_headers).status_code == 401
    finally:
        clean_db = SessionLocal()
        v = clean_db.query(Video).filter(Video.id == video_id).first()
        if v:
            clean_db.delete(v)
            clean_db.commit()
        clean_db.close()


def test_embed_player_captures_lead_via_events_without_api_key():
    """Mesmo com API_SECRET_KEY ativa, o EmbedPlayer captura leads pelo fluxo público /events sem expor chave."""
    db = SessionLocal()
    video = Video(
        title="Video Embed Lead Capture",
        video_url="https://cdn.exemplo.com/embed.mp4",
        duration=100.0,
    )
    db.add(video)
    db.commit()
    db.refresh(video)
    video_id = video.id
    db.close()

    try:
        with patch.object(settings, "API_SECRET_KEY", "chave-ativa-producao"):
            res = client.post(
                f"/videos/{video_id}/events",
                json={
                    "event_type": "play",
                    "session_id": "sess-embed-lead-1",
                    "lead_id": "embed-lead-1",
                    "name": "Maria Embed",
                    "phone": "+5511988887777",
                },
            )
            assert res.status_code == 201

        verify_db = SessionLocal()
        try:
            lead = (
                verify_db.query(VideoLead)
                .filter(VideoLead.video_id == video_id, VideoLead.lead_id == "embed-lead-1")
                .first()
            )
            assert lead is not None
            assert lead.name == "Maria Embed"
            assert lead.phone == "+5511988887777"
        finally:
            verify_db.close()
    finally:
        clean_db = SessionLocal()
        v = clean_db.query(Video).filter(Video.id == video_id).first()
        if v:
            clean_db.delete(v)
            clean_db.commit()
        clean_db.close()


def test_docs_redoc_and_openapi_require_super_admin_basic_auth():
    """Valida que /docs, /redoc e /openapi.json exigem login Basic Auth do Super Admin."""
    from app.main import init_super_admin
    init_super_admin()

    # Sem credenciais -> 401 com header WWW-Authenticate: Basic
    for path in ("/docs", "/redoc", "/openapi.json"):
        res_unauth = client.get(path)
        assert res_unauth.status_code == 401
        assert "Basic" in res_unauth.headers.get("WWW-Authenticate", "")

        # Senha errada -> 401
        res_bad = client.get(
            path,
            headers=_basic_auth_header(settings.SUPER_ADMIN_EMAIL, "SenhaErrada!"),
        )
        assert res_bad.status_code == 401

        # Credenciais do Super Admin -> 200
        res_ok = client.get(
            path,
            headers=_basic_auth_header(settings.SUPER_ADMIN_EMAIL, settings.SUPER_ADMIN_PASSWORD),
        )
        assert res_ok.status_code == 200


def test_get_real_client_ip_priority_headers():
    """Valida ordem de prioridade: CF-Connecting-IP > X-Forwarded-For > X-Real-IP > client.host."""
    req_cf = SimpleNamespace(
        headers={
            "CF-Connecting-IP": "177.82.10.45",
            "X-Forwarded-For": "200.10.20.30, 172.68.10.1",
            "X-Real-IP": "10.0.1.3",
        },
        client=SimpleNamespace(host="127.0.0.1"),
    )
    assert get_real_client_ip(req_cf) == "177.82.10.45"

    req_xff = SimpleNamespace(
        headers={
            "X-Forwarded-For": " 200.10.20.30 , 172.68.10.1 ",
            "X-Real-IP": "10.0.1.3",
        },
        client=SimpleNamespace(host="127.0.0.1"),
    )
    assert get_real_client_ip(req_xff) == "200.10.20.30"

    req_real = SimpleNamespace(
        headers={"X-Real-IP": " 189.40.50.60 "},
        client=SimpleNamespace(host="127.0.0.1"),
    )
    assert get_real_client_ip(req_real) == "189.40.50.60"

    req_direct = SimpleNamespace(
        headers={},
        client=SimpleNamespace(host="191.1.2.3"),
    )
    assert get_real_client_ip(req_direct) == "191.1.2.3"


def test_rate_limit_isolates_visitors_by_real_ip_behind_proxy():
    """Dois visitantes atrás do mesmo proxy com CF-Connecting-IP distintos não compartilham o limite."""
    visitor_a_headers = {"CF-Connecting-IP": "177.82.10.10"}
    visitor_b_headers = {"CF-Connecting-IP": "177.82.10.20"}
    payload = {"token": "token-inexistente-proxy", "email": "teste@exemplo.com", "name": "Teste"}

    # Visitante A esgota as 3 tentativas permitidas por minuto e toma 429
    for _ in range(3):
        res_a = client.post("/auth/send-verification-code", json=payload, headers=visitor_a_headers)
        assert res_a.status_code in (400, 404)

    blocked_a = client.post("/auth/send-verification-code", json=payload, headers=visitor_a_headers)
    assert blocked_a.status_code == 429

    # Visitante B (outro IP real atrás do mesmo proxy) continua passando normalmente
    res_b = client.post("/auth/send-verification-code", json=payload, headers=visitor_b_headers)
    assert res_b.status_code in (400, 404)
