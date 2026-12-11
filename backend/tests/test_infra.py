from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.main import app, init_db, init_super_admin
from app.models.user import User
from app.services.infra_monitor import build_universal_webhook_payload, validate_webhook_url

init_db()
init_super_admin()
client = TestClient(app)


def _get_super_admin_headers():
    res = client.post(
        "/auth/login",
        json={"email": settings.SUPER_ADMIN_EMAIL, "password": settings.SUPER_ADMIN_PASSWORD},
    )
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _get_role_headers(email: str, role: str):
    db = SessionLocal()
    try:
        if not db.query(User).filter(User.email == email).first():
            db.add(
                User(
                    email=email,
                    name=f"Infra {role}",
                    password_hash=hash_password("SenhaForte2026!@#"),
                    role=role,
                    is_super_admin=False,
                )
            )
            db.commit()
    finally:
        db.close()

    res = client.post("/auth/login", json={"email": email, "password": "SenhaForte2026!@#"})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_webhook_url_ssrf_protection():
    for bad in [
        "http://localhost:8000/hook",
        "http://127.0.0.1/hook",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.5/hook",
        "http://192.168.1.10/hook",
        "ftp://example.com/hook",
    ]:
        with pytest.raises(ValueError):
            validate_webhook_url(bad)

    assert validate_webhook_url("https://webhook.site/abc-123") == "https://webhook.site/abc-123"
    assert validate_webhook_url("") == ""


def test_universal_webhook_payload_has_discord_slack_and_n8n_fields():
    payload = build_universal_webhook_payload(
        event="infra_alert",
        severity="warning",
        metric="ram",
        value=82.5,
        threshold=80.0,
        summary_text="Alerta RAM",
        details={"ram": 82.5},
    )
    assert "content" in payload
    assert "text" in payload
    assert payload["project"] == "SmartVSL"
    assert payload["metric"] == "ram"
    assert "Horário de Brasília" in payload["timestamp_brt"]


def test_infra_endpoints_restricted_to_super_admin():
    assert client.get("/server/infra/metrics").status_code == 401
    assert client.get("/server/infra/alerts").status_code == 401

    admin_headers = _get_role_headers("admin_no_infra@teste.com", "admin")
    assert client.get("/server/infra/metrics", headers=admin_headers).status_code == 403
    assert client.get("/server/infra/alerts", headers=admin_headers).status_code == 403
    assert client.put("/server/infra/alerts", headers=admin_headers, json={}).status_code == 403


def test_infra_metrics_and_alert_config_flow():
    headers = _get_super_admin_headers()

    # 1. Métricas completas (RAM, CPU, PostgreSQL, Picos de hoje em BRT)
    res_metrics = client.get("/server/infra/metrics", headers=headers)
    assert res_metrics.status_code == 200
    data = res_metrics.json()
    assert data["hardware"]["ram_total_gb"] > 0
    assert data["hardware"]["cpu_cores"] >= 1
    assert data["database"]["pool_max_simultaneous"] >= 1
    assert "project_size_human" in data["database"]
    assert "max_ram_percent" in data["peaks_today"]
    assert data["peaks_today"]["max_ram_at_brt"] is not None

    # 2. Atualiza configuração de alertas
    put_res = client.put(
        "/server/infra/alerts",
        headers=headers,
        json={
            "pool_alert_enabled": True,
            "pool_threshold_percent": 70,
            "ram_alert_enabled": True,
            "ram_threshold_percent": 80,
            "cpu_alert_enabled": False,
            "cpu_threshold_percent": 90,
            "cooldown_minutes": 30,
            "webhook_url": "https://webhook.site/test-smartvsl",
        },
    )
    assert put_res.status_code == 200
    saved = put_res.json()
    assert saved["webhook_active"] is True
    assert saved["pool_threshold_percent"] == 70
    assert saved["cooldown_minutes"] == 30

    # 3. Bloqueia SSRF no PUT
    bad_put = client.put(
        "/server/infra/alerts",
        headers=headers,
        json={"webhook_url": "http://169.254.169.254/latest/meta-data/"},
    )
    assert bad_put.status_code == 400

    # 4. Teste de Webhook (mockando envio HTTP externo)
    with patch("app.api.infra.dispatch_webhook", return_value=(True, "Webhook entregue com sucesso (HTTP 200).")):
        test_res = client.post(
            "/server/infra/alerts/test-webhook",
            headers=headers,
            json={"webhook_url": "https://webhook.site/test-smartvsl"},
        )
        assert test_res.status_code == 200
        assert test_res.json()["success"] is True

    # Limpa URL de teste para deixar limpo
    client.put("/server/infra/alerts", headers=headers, json={"webhook_url": ""})
