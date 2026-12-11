import struct
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.main import app, init_super_admin
from app.models.user import User
from app.services.docker_logs import (
    _demux_docker_logs,
    _sanitize_log_line,
    is_smartvsl_container,
)

init_super_admin()
client = TestClient(app)


def _get_super_admin_headers():
    res = client.post(
        "/auth/login",
        json={"email": settings.SUPER_ADMIN_EMAIL, "password": settings.SUPER_ADMIN_PASSWORD},
    )
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _create_user_and_get_headers(email: str, role: str):
    db = SessionLocal()
    try:
        existing = db.query(User).filter(User.email == email).first()
        if not existing:
            db.add(
                User(
                    email=email,
                    name=f"User {role}",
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


def test_is_smartvsl_container_filters_only_project_containers():
    assert is_smartvsl_container(
        {"Names": ["/backend"], "Image": "projetovturb-backend", "Labels": {"com.docker.compose.project": "projetovturb"}}
    )
    assert is_smartvsl_container(
        {"Names": ["/vturb_worker.1.abc"], "Image": "aryalvesfernandes/clone-vturb:backend-1.1.5", "Labels": {}}
    )
    assert not is_smartvsl_container(
        {"Names": ["/postgres"], "Image": "postgres:16-alpine", "Labels": {"com.docker.compose.project": "projetovturb"}}
    )
    assert not is_smartvsl_container(
        {"Names": ["/outro-sistema-api"], "Image": "outro/app:1.0", "Labels": {"com.docker.compose.project": "outro_app"}}
    )


def test_demux_and_sanitize_masks_secrets():
    payload = b"2026-12-11T16:00:00Z INFO Authorization: Bearer secretToken12345 password=minhasenha\n"
    frame = bytes([1, 0, 0, 0]) + struct.pack(">I", len(payload)) + payload
    lines = _demux_docker_logs(frame)
    assert len(lines) == 1

    sanitized = _sanitize_log_line(lines[0])
    assert "secretToken12345" not in sanitized
    assert "minhasenha" not in sanitized
    assert "Bearer ****" in sanitized
    assert "password=****" in sanitized


def test_server_logs_endpoints_restricted_to_super_admin():
    # Sem autenticação -> 401
    assert client.get("/server/containers").status_code == 401
    assert client.get("/server/containers/backend/logs").status_code == 401

    # Admin comum -> 403
    admin_headers = _create_user_and_get_headers("admin_no_logs@teste.com", "admin")
    assert client.get("/server/containers", headers=admin_headers).status_code == 403
    assert client.get("/server/containers/backend/logs", headers=admin_headers).status_code == 403

    # Usuário comum -> 403
    user_headers = _create_user_and_get_headers("user_no_logs@teste.com", "user")
    assert client.get("/server/containers", headers=user_headers).status_code == 403


def test_server_logs_list_and_fetch_for_super_admin():
    headers = _get_super_admin_headers()
    mock_listing = {
        "docker_available": True,
        "message": None,
        "containers": [
            {
                "id": "abc123def456",
                "full_id": "abc123def456000000",
                "name": "backend",
                "service": "backend",
                "image": "projetovturb-backend",
                "state": "running",
                "status": "Up 10 minutes",
                "created_at": "2026-12-11T16:00:00+00:00",
            }
        ],
    }
    mock_logs = {
        "docker_available": True,
        "container": mock_listing["containers"][0],
        "lines": [
            {
                "timestamp": "2026-12-11T16:05:00Z",
                "level": "error",
                "message": "ERROR falha simulada",
                "raw": "2026-12-11T16:05:00Z ERROR falha simulada",
            }
        ],
        "total_lines": 1,
        "message": None,
    }

    with patch("app.api.server_logs.list_smartvsl_containers", return_value=mock_listing):
        res_list = client.get("/server/containers", headers=headers)
        assert res_list.status_code == 200
        data = res_list.json()
        assert data["docker_available"] is True
        assert len(data["containers"]) == 1
        assert data["containers"][0]["name"] == "backend"

    with patch("app.api.server_logs.fetch_container_logs", return_value=mock_logs):
        res_logs = client.get("/server/containers/abc123def456/logs?tail=100&level=error", headers=headers)
        assert res_logs.status_code == 200
        ldata = res_logs.json()
        assert ldata["total_lines"] == 1
        assert ldata["lines"][0]["level"] == "error"

    # Nível inválido -> 400
    assert client.get("/server/containers/abc123def456/logs?level=invalido", headers=headers).status_code == 400

    # Contêiner fora do SmartVSL -> 404
    not_found = {"docker_available": True, "container": None, "lines": [], "total_lines": 0, "message": "Não encontrado"}
    with patch("app.api.server_logs.fetch_container_logs", return_value=not_found):
        assert client.get("/server/containers/outro-container/logs", headers=headers).status_code == 404
