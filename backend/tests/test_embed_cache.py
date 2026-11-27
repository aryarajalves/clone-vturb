import time
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.api.deps import get_current_user
from app.api.videos import embed_video_cache
from app.core.cache import InMemoryTTLCache
from app.models.user import User


client = TestClient(app)

mock_admin = User(
    id="test-admin-cache-id",
    email="admin@vturb.com",
    is_super_admin=True,
)


@pytest.fixture(autouse=True)
def override_auth_and_clear_cache():
    app.dependency_overrides[get_current_user] = lambda: mock_admin
    embed_video_cache.clear()
    yield
    embed_video_cache.clear()
    app.dependency_overrides.pop(get_current_user, None)


def test_in_memory_ttl_cache_set_get_and_expiration(monkeypatch):
    fake_now = [100.0]
    monkeypatch.setattr(time, "monotonic", lambda: fake_now[0])

    cache = InMemoryTTLCache(default_ttl_seconds=60, max_items=10)
    cache.set("v1", {"title": "VSL 1"})

    assert cache.get("v1") == {"title": "VSL 1"}

    fake_now[0] += 59.9
    assert cache.get("v1") == {"title": "VSL 1"}

    fake_now[0] += 0.2
    assert cache.get("v1") is None
    assert cache.size() == 0


def test_in_memory_ttl_cache_evicts_lru_when_full():
    cache = InMemoryTTLCache(default_ttl_seconds=60, max_items=2)
    cache.set("k1", 1)
    cache.set("k2", 2)
    # Acessa k1 para torná-lo o mais recente
    assert cache.get("k1") == 1
    # Inserir k3 deve remover k2 (menos recente)
    cache.set("k3", 3)

    assert cache.get("k1") == 1
    assert cache.get("k2") is None
    assert cache.get("k3") == 3


def test_in_memory_ttl_cache_disabled_when_ttl_zero():
    cache = InMemoryTTLCache(default_ttl_seconds=0, max_items=10)
    cache.set("k1", "value")
    assert cache.get("k1") is None
    assert cache.size() == 0


def test_get_video_embed_cache_hit_miss_and_invalidation():
    # 1. Cria vídeo
    create_res = client.post(
        "/videos/",
        json={
            "title": "VSL Cache Original",
            "video_url": "https://cdn.exemplo.com/vsl_cache.mp4",
            "duration": 120.0,
        },
    )
    assert create_res.status_code == 201
    video_id = create_res.json()["id"]

    # 2. Primeira leitura -> MISS e grava no cache
    res_1 = client.get(f"/videos/{video_id}")
    assert res_1.status_code == 200
    assert res_1.headers.get("X-Embed-Cache") == "MISS"
    assert "max-age=" in (res_1.headers.get("Cache-Control") or "")
    assert res_1.json()["title"] == "VSL Cache Original"

    # 3. Segunda leitura -> HIT direto da memória
    res_2 = client.get(f"/videos/{video_id}")
    assert res_2.status_code == 200
    assert res_2.headers.get("X-Embed-Cache") == "HIT"
    assert res_2.json()["title"] == "VSL Cache Original"

    # 4. Atualização (PUT) invalida o cache imediatamente
    put_res = client.put(f"/videos/{video_id}", json={"title": "VSL Cache Atualizado"})
    assert put_res.status_code == 200

    res_3 = client.get(f"/videos/{video_id}")
    assert res_3.status_code == 200
    assert res_3.headers.get("X-Embed-Cache") == "MISS"
    assert res_3.json()["title"] == "VSL Cache Atualizado"

    # 5. Exclusão (DELETE) invalida o cache imediatamente
    del_res = client.delete(f"/videos/{video_id}")
    assert del_res.status_code == 204
    assert client.get(f"/videos/{video_id}").status_code == 404


def test_bulk_delete_invalidates_embed_cache():
    ids = []
    for i in range(2):
        res = client.post(
            "/videos/",
            json={
                "title": f"VSL Bulk Cache {i}",
                "video_url": f"https://cdn.exemplo.com/bulk_{i}.mp4",
            },
        )
        assert res.status_code == 201
        vid = res.json()["id"]
        ids.append(vid)
        # Popula o cache
        assert client.get(f"/videos/{vid}").headers.get("X-Embed-Cache") == "MISS"
        assert client.get(f"/videos/{vid}").headers.get("X-Embed-Cache") == "HIT"

    bulk_res = client.post("/videos/bulk-delete", json={"video_ids": ids})
    assert bulk_res.status_code == 200

    for vid in ids:
        assert client.get(f"/videos/{vid}").status_code == 404
