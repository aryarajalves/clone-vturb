from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.main import app, init_db, init_super_admin
from app.models.user import User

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
                    name=f"Audit {role}",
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


def test_system_audit_endpoints_restricted_to_super_admin():
    assert client.post("/server/audit/run", json={}).status_code == 401
    assert client.get("/server/audit/history").status_code == 401

    admin_headers = _get_role_headers("admin_no_audit@teste.com", "admin")
    assert client.post("/server/audit/run", headers=admin_headers, json={}).status_code == 403
    assert client.get("/server/audit/history", headers=admin_headers).status_code == 403


def test_system_audit_run_attach_ui_history_and_delete():
    headers = _get_super_admin_headers()

    # 1. Executa auditoria manual (sem testar URLs externas para rapidez no teste)
    run_res = client.post(
        "/server/audit/run",
        headers=headers,
        json={"check_media_urls": False, "simulate_db_write": True},
    )
    assert run_res.status_code == 201
    audit = run_res.json()
    audit_id = audit["id"]
    assert audit["trigger_type"] == "manual"
    assert audit["perf_metrics"]["simulation"]["ok"] is True
    assert isinstance(audit["perf_metrics"]["integrations"], list)
    assert isinstance(audit["perf_metrics"]["checklist"], list)

    # 2. Anexa relatório da varredura de UI com 1 erro simulado e verifica recálculo de status
    ui_payload = {
        "duration_ms": 1450.0,
        "total_sections": 2,
        "ok_sections": 1,
        "total_buttons_tested": 6,
        "sections": [
            {
                "id": "videos",
                "label": "Meus vídeos",
                "buttons_tested": 4,
                "duration_ms": 700.0,
                "status": "ok",
                "errors": [],
            },
            {
                "id": "users",
                "label": "Gestão de Usuário",
                "buttons_tested": 2,
                "duration_ms": 750.0,
                "status": "error",
                "errors": ["HTTP 500 em /users/"],
            },
        ],
    }
    patch_res = client.patch(
        f"/server/audit/history/{audit_id}/ui-audit",
        headers=headers,
        json=ui_payload,
    )
    assert patch_res.status_code == 200
    updated = patch_res.json()
    assert updated["status"] == "critical"
    assert updated["error_count"] >= 1
    assert updated["perf_metrics"]["ui_audit"]["total_buttons_tested"] == 6
    assert any(c["key"] == "ui_audit" for c in updated["perf_metrics"]["checklist"])

    # 3. Histórico paginado retorna a auditoria criada
    hist_res = client.get("/server/audit/history?page=1&limit=10", headers=headers)
    assert hist_res.status_code == 200
    hist = hist_res.json()
    assert hist["total"] >= 1
    assert any(item["id"] == audit_id for item in hist["items"])

    # 4. Exclui o registro criado
    del_res = client.delete(f"/server/audit/history/{audit_id}", headers=headers)
    assert del_res.status_code == 200
    assert client.delete(f"/server/audit/history/{audit_id}", headers=headers).status_code == 404
