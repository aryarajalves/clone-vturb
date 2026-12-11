import io

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.security import create_access_token, hash_password
from app.main import app as fastapi_app
from app.models.user import User
import app.models.white_label  # noqa: F401


@pytest.fixture
def db_session():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    session = TestingSession()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture
def client(db_session):
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    fastapi_app.dependency_overrides[get_db] = override_get_db
    with TestClient(fastapi_app) as test_client:
        yield test_client
    fastapi_app.dependency_overrides.clear()


def _create_user_token(db_session, email: str, role: str, is_super_admin: bool = False) -> str:
    user = User(
        email=email,
        name=email.split("@")[0],
        password_hash=hash_password("TesteForte@1234"),
        role=role,
        is_super_admin=is_super_admin,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return create_access_token({"sub": str(user.id)})


def test_white_label_public_get_returns_defaults(client: TestClient):
    res = client.get("/settings/white-label")
    assert res.status_code == 200
    data = res.json()
    assert data["brand_name"] == "Smart VSL"
    assert data["logo_icon_url"] is None
    assert data["login_image_url"] is None


def test_white_label_update_allows_admin_and_blocks_normal_user(client: TestClient, db_session):
    user_token = _create_user_token(db_session, "comum_wl@test.com", role="user", is_super_admin=False)
    admin_token = _create_user_token(db_session, "admin_wl@test.com", role="admin", is_super_admin=False)

    # Sem autenticação -> 401
    res_unauth = client.put("/settings/white-label", json={"brand_name": "Hack"})
    assert res_unauth.status_code == 401

    # Usuário comum -> 403
    res_user = client.put(
        "/settings/white-label",
        json={"brand_name": "Nao Pode"},
        headers={"Authorization": f"Bearer {user_token}"},
    )
    assert res_user.status_code == 403

    # Admin -> 200
    res_admin = client.put(
        "/settings/white-label",
        json={
            "brand_name": "Minha VSL Pro",
            "logo_icon_url": "https://cdn.exemplo.com/logo.png",
            "login_image_url": "/static/white_label/hero.jpg",
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res_admin.status_code == 200
    assert res_admin.json()["brand_name"] == "Minha VSL Pro"
    assert res_admin.json()["logo_icon_url"] == "https://cdn.exemplo.com/logo.png"

    # Leitura pública reflete a alteração
    res_get = client.get("/settings/white-label")
    assert res_get.status_code == 200
    assert res_get.json()["brand_name"] == "Minha VSL Pro"

    # Reset restaura padrão
    res_reset = client.post(
        "/settings/white-label/reset",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res_reset.status_code == 200
    assert res_reset.json()["brand_name"] == "Smart VSL"
    assert res_reset.json()["logo_icon_url"] is None
    assert res_reset.json()["login_image_url"] is None


def test_white_label_rejects_xss_urls_and_invalid_uploads(client: TestClient, db_session):
    admin_token = _create_user_token(db_session, "super_wl@test.com", role="super_admin", is_super_admin=True)
    headers = {"Authorization": f"Bearer {admin_token}"}

    # URL javascript: bloqueada
    res_xss = client.put(
        "/settings/white-label",
        json={"brand_name": "Marca", "logo_icon_url": "javascript:alert(1)"},
        headers=headers,
    )
    assert res_xss.status_code == 422

    # Upload SVG bloqueado
    res_svg = client.post(
        "/settings/white-label/upload",
        data={"asset_type": "logo_icon"},
        files={"file": ("evil.svg", io.BytesIO(b"<svg></svg>"), "image/svg+xml")},
        headers=headers,
    )
    assert res_svg.status_code == 400

    # Upload PNG com magic bytes falsos bloqueado
    res_fake = client.post(
        "/settings/white-label/upload",
        data={"asset_type": "logo_icon"},
        files={"file": ("fake.png", io.BytesIO(b"not a real png"), "image/png")},
        headers=headers,
    )
    assert res_fake.status_code == 400

    # Upload PNG válido funciona
    valid_png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    res_ok = client.post(
        "/settings/white-label/upload",
        data={"asset_type": "login_image"},
        files={"file": ("hero.png", io.BytesIO(valid_png), "image/png")},
        headers=headers,
    )
    assert res_ok.status_code == 200
    assert res_ok.json()["url"].startswith("/static/white_label/login_image_")
    assert res_ok.json()["url"].endswith(".png")
