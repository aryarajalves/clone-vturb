"""
Smoke Test Dinâmico Autoatualizável (Etapa 4 da skill auditoria-plataforma):
1. Auto-descoberta de todas as rotas GET sem parâmetros via app.openapi()["paths"].
2. Seed mínimo de entidades principais para exercitar serializers/formatadores reais.
3. Garante:
   - 0 erros HTTP 500 em todas as rotas GET autenticadas como Super Admin;
   - Rotas administrativas nunca retornam HTTP 200 para um usuário comum (role='user');
   - 0 rotas duplicadas (METHOD, path) registradas no servidor.
"""
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.main import app, init_db, init_super_admin
from app.models.user import User, UserInvite
from app.models.video import Video

init_db()
init_super_admin()
client = TestClient(app)

ADMIN_ONLY_PREFIXES = (
    "/users",
    "/backups",
    "/server",
    "/settings/mcp",
)


def _get_super_admin_headers() -> dict[str, str]:
    res = client.post(
        "/auth/login",
        json={"email": settings.SUPER_ADMIN_EMAIL, "password": settings.SUPER_ADMIN_PASSWORD},
    )
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _get_common_user_headers() -> dict[str, str]:
    email = "smoke_common_user@teste.com"
    db = SessionLocal()
    try:
        if not db.query(User).filter(User.email == email).first():
            db.add(
                User(
                    email=email,
                    name="Smoke Common User",
                    password_hash=hash_password("SenhaForte2026!@#"),
                    role="user",
                    is_super_admin=False,
                )
            )
            db.commit()
    finally:
        db.close()

    res = client.post("/auth/login", json={"email": email, "password": "SenhaForte2026!@#"})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _ensure_minimal_seed() -> None:
    """Popula 1 registro mínimo de vídeo e convite caso estejam vazios para exercitar formatadores."""
    db = SessionLocal()
    try:
        if db.query(Video).count() == 0:
            db.add(
                Video(
                    title="Smoke Seed Video",
                    video_url="https://example.com/smoke.mp4",
                    duration=120,
                )
            )
        if db.query(UserInvite).count() == 0:
            db.add(
                UserInvite(
                    token="smoke-seed-invite-token-123456",
                    role="user",
                    expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
                    is_used=False,
                )
            )
        db.commit()
    finally:
        db.close()


def _discover_static_get_routes() -> list[str]:
    schema = app.openapi()
    paths = []
    for path, methods in schema.get("paths", {}).items():
        if "get" not in methods:
            continue
        if "{" in path or "}" in path:
            continue
        if path.startswith(("/docs", "/redoc", "/openapi")) or "/test-" in path:
            continue
        paths.append(path)
    return sorted(paths)


def test_smoke_zero_http_500_on_all_discovered_get_routes():
    _ensure_minimal_seed()
    headers = _get_super_admin_headers()
    routes = _discover_static_get_routes()
    assert len(routes) >= 5

    failures = []
    for path in routes:
        res = client.get(path, headers=headers)
        if res.status_code >= 500:
            failures.append(f"GET {path} -> HTTP {res.status_code}: {res.text[:200]}")

    assert not failures, "Rotas retornaram HTTP 500:\n" + "\n".join(failures)


def test_smoke_admin_routes_forbidden_for_common_user():
    common_headers = _get_common_user_headers()
    routes = _discover_static_get_routes()
    admin_routes = [p for p in routes if any(p.startswith(pref) for pref in ADMIN_ONLY_PREFIXES)]
    assert len(admin_routes) >= 4

    leaked = []
    for path in admin_routes:
        res = client.get(path, headers=common_headers)
        if res.status_code == 200:
            leaked.append(f"GET {path} retornou 200 para usuário comum!")

    assert not leaked, "Vazamento de permissão em rotas administrativas:\n" + "\n".join(leaked)


def test_smoke_zero_duplicate_routes():
    seen: dict[tuple[str, str], str] = {}
    duplicates: list[tuple[str, str]] = []
    for route in app.routes:
        methods = getattr(route, "methods", None) or []
        path = getattr(route, "path", "")
        for method in methods:
            if method in ("HEAD", "OPTIONS"):
                continue
            key = (method, path)
            if key in seen:
                duplicates.append(key)
            else:
                seen[key] = getattr(route, "name", "")
    assert not duplicates, f"Rotas duplicadas detectadas: {duplicates}"
