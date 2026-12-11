import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.main import app as fastapi_app
from app.models.http_error import HttpErrorLog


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


def test_player_report_domain_blocked_records_403(client: TestClient, db_session):
    res = client.post(
        "/server/http-errors/player-report",
        json={
            "video_id": "vid-teste-1",
            "error_type": "domain_blocked",
            "origin_domain": "site-nao-autorizado.com",
        },
    )
    assert res.status_code == 202
    assert res.json()["status_code"] == 403

    row = db_session.query(HttpErrorLog).first()
    assert row is not None
    assert row.method == "PLAYER"
    assert row.status_code == 403
    assert row.path == "/embed/vid-teste-1"
    assert "site-nao-autorizado.com" in (row.detail or "")


def test_player_report_media_error_records_502(client: TestClient, db_session):
    res = client.post(
        "/server/http-errors/player-report",
        json={
            "video_id": "vid-teste-2",
            "error_type": "media_error",
            "origin_domain": "vendas.meusite.com",
            "media_code": 2,
            "detail": "Erro de rede ou bloqueio de provedor/firewall ao baixar mídia",
        },
    )
    assert res.status_code == 202
    assert res.json()["status_code"] == 502

    row = db_session.query(HttpErrorLog).first()
    assert row is not None
    assert row.method == "PLAYER"
    assert row.status_code == 502
    assert "código 2" in (row.detail or "")


def test_player_report_rejects_invalid_error_type(client: TestClient):
    res = client.post(
        "/server/http-errors/player-report",
        json={"video_id": "vid-3", "error_type": "outro_invalido"},
    )
    assert res.status_code == 422
