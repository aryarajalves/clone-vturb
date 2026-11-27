import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.api.deps import get_current_user
from app.core.database import SessionLocal
from app.models.user import User
from app.models.video import VideoAnalytics

client = TestClient(app)

mock_admin = User(
    id="test-vsl-parts-admin",
    email="admin@vturb.com",
    is_super_admin=True,
)


@pytest.fixture(autouse=True)
def override_auth_dependency():
    app.dependency_overrides[get_current_user] = lambda: mock_admin
    yield
    app.dependency_overrides.pop(get_current_user, None)


def _create_video_with_parts():
    payload = {
        "title": "VSL Partes Teste",
        "video_url": "https://cdn.exemplo.com/vsl-partes.mp4",
        "duration": 300.0,
        "player_settings": {
            "primary_color": "#4f46e5",
            "autoplay": False,
            "show_controls": True,
            "cta_enabled": True,
            "cta_time": 240,
            "cta_text": "Comprar",
            "cta_link": "https://checkout.exemplo.com",
            "vsl_parts": [
                {"id": "p-oferta", "name": "Oferta", "start_seconds": 240, "is_offer": True, "color": "#f59e0b"},
                {"id": "p-lead", "name": "Lead", "start_seconds": 0, "is_offer": False, "color": "#22c55e"},
                {"id": "p-conteudo", "name": "Conteúdo", "start_seconds": 150, "is_offer": False, "color": "#a855f7"},
                {"id": "p-historia", "name": "História", "start_seconds": 60, "is_offer": False, "color": "#38bdf8"},
            ],
        },
    }
    res = client.post("/videos/", json=payload)
    assert res.status_code == 201
    return res.json()["id"]


def test_watch_progress_upsert_keeps_single_row_with_max_time():
    video_id = _create_video_with_parts()

    try:
        for sec in (12.0, 65.0, 40.0, 155.0):
            ev = client.post(
                f"/videos/{video_id}/events",
                json={
                    "event_type": "watch_progress",
                    "watch_time_seconds": sec,
                    "session_id": "sess_upsert_1",
                },
            )
            assert ev.status_code == 201

        db = SessionLocal()
        try:
            rows = (
                db.query(VideoAnalytics)
                .filter(
                    VideoAnalytics.video_id == video_id,
                    VideoAnalytics.session_id == "sess_upsert_1",
                    VideoAnalytics.event_type == "watch_progress",
                )
                .all()
            )
            assert len(rows) == 1
            assert rows[0].watch_time_seconds == 155.0
        finally:
            db.close()
    finally:
        client.delete(f"/videos/{video_id}")


def test_vsl_parts_metrics_order_intervals_retention_and_smart_autoplay_guard():
    video_id = _create_video_with_parts()

    try:
        # Sessão 1: deu play e chegou até 250s (passou por todas as 4 partes, incluindo Oferta em 240s)
        client.post(f"/videos/{video_id}/events", json={"event_type": "play", "session_id": "s1"})
        client.post(f"/videos/{video_id}/events", json={"event_type": "watch_progress", "watch_time_seconds": 250.0, "session_id": "s1"})

        # Sessão 2: deu play e parou em 160s (Lead, História e Conteúdo)
        client.post(f"/videos/{video_id}/events", json={"event_type": "play", "session_id": "s2"})
        client.post(f"/videos/{video_id}/events", json={"event_type": "watch_progress", "watch_time_seconds": 160.0, "session_id": "s2"})

        # Sessão 3: deu play e parou em 70s (Lead e História)
        client.post(f"/videos/{video_id}/events", json={"event_type": "play", "session_id": "s3"})
        client.post(f"/videos/{video_id}/events", json={"event_type": "watch_progress", "watch_time_seconds": 70.0, "session_id": "s3"})

        # Sessão 4: deu play e saiu em 20s (só Lead)
        client.post(f"/videos/{video_id}/events", json={"event_type": "play", "session_id": "s4"})
        client.post(f"/videos/{video_id}/events", json={"event_type": "watch_progress", "watch_time_seconds": 20.0, "session_id": "s4"})

        # Sessão 5 (Smart Autoplay mudo sem play): NÃO deve contar na audiência das partes
        client.post(f"/videos/{video_id}/events", json={"event_type": "impression", "session_id": "s_muted"})
        client.post(f"/videos/{video_id}/events", json={"event_type": "watch_progress", "watch_time_seconds": 290.0, "session_id": "s_muted"})

        metrics_res = client.get(f"/videos/{video_id}/metrics")
        assert metrics_res.status_code == 200
        data = metrics_res.json()

        assert data["unique_plays"] == 4
        parts = data["vsl_parts_metrics"]
        assert [p["name"] for p in parts] == ["Lead", "História", "Conteúdo", "Oferta"]

        # Fim automático calculado pelo início da próxima parte (e duração total na última)
        assert [(p["start_seconds"], p["end_seconds"]) for p in parts] == [
            (0, 60),
            (60, 150),
            (150, 240),
            (240, 300),
        ]

        # Retenção geral (% sobre unique_plays = 4)
        assert parts[0]["audience_reached"] == 4 and parts[0]["retention_percent"] == 100.0
        assert parts[1]["audience_reached"] == 3 and parts[1]["retention_percent"] == 75.0
        assert parts[2]["audience_reached"] == 2 and parts[2]["retention_percent"] == 50.0
        assert parts[3]["audience_reached"] == 1 and parts[3]["retention_percent"] == 25.0
        assert parts[3]["is_offer"] is True

        # cta_metric sincronizado com a parte marcada como Oferta
        assert data["cta_metric"]["cta_time_seconds"] == 240
        assert data["cta_metric"]["audience_reached"] == 1
        assert data["cta_metric"]["retention_percent"] == 25.0
    finally:
        client.delete(f"/videos/{video_id}")


def test_vsl_parts_metrics_legacy_progress_fallback():
    video_id = _create_video_with_parts()

    try:
        # Sessão antiga só enviou play e progress_50 (150s em vídeo de 300s) sem watch_time_seconds
        client.post(f"/videos/{video_id}/events", json={"event_type": "play", "session_id": "s_legacy"})
        client.post(
            f"/videos/{video_id}/events",
            json={"event_type": "progress_50", "watch_time_seconds": 0.0, "session_id": "s_legacy"},
        )

        metrics_res = client.get(f"/videos/{video_id}/metrics")
        assert metrics_res.status_code == 200
        parts = metrics_res.json()["vsl_parts_metrics"]

        # progress_50 (150s) cobre Lead (0s), História (60s) e Conteúdo (150s), mas não Oferta (240s)
        assert parts[0]["audience_reached"] == 1
        assert parts[1]["audience_reached"] == 1
        assert parts[2]["audience_reached"] == 1
        assert parts[3]["audience_reached"] == 0
    finally:
        client.delete(f"/videos/{video_id}")
