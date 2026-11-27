import fnmatch
from unittest.mock import patch, MagicMock
from fastapi.testclient import TestClient

from app.main import app
from app.core.database import SessionLocal
from app.models.video import Video, VideoAnalytics, VideoLead
from app.services.telemetry_buffer import (
    TelemetryBufferService,
    EVENTS_QUEUE_KEY,
    WATCH_DIRTY_SET_KEY,
    telemetry_buffer,
)


class FakePipeline:
    def __init__(self, redis_client):
        self._redis = redis_client
        self._ops = []

    def hset(self, key, mapping=None):
        self._ops.append(lambda: self._redis.hset(key, mapping=mapping))
        return self

    def expire(self, key, ttl):
        self._ops.append(lambda: self._redis.expire(key, ttl))
        return self

    def sadd(self, key, *members):
        self._ops.append(lambda: self._redis.sadd(key, *members))
        return self

    def lpop(self, key):
        self._ops.append(lambda: self._redis.lpop(key))
        return self

    def spop(self, key):
        self._ops.append(lambda: self._redis.spop(key))
        return self

    def hgetall(self, key):
        self._ops.append(lambda: self._redis.hgetall(key))
        return self

    def lpush(self, key, value):
        self._ops.append(lambda: self._redis.lpush(key, value))
        return self

    def execute(self):
        return [op() for op in self._ops]


class FakeRedis:
    def __init__(self):
        self.kv = {}
        self.hashes = {}
        self.lists = {}
        self.sets = {}

    def pipeline(self):
        return FakePipeline(self)

    def get(self, key):
        return self.kv.get(key)

    def set(self, key, value, nx=False, ex=None):
        if nx and key in self.kv:
            return False
        self.kv[key] = value
        return True

    def delete(self, key):
        return 1 if self.kv.pop(key, None) is not None else 0

    def hget(self, key, field):
        return self.hashes.get(key, {}).get(field)

    def hset(self, key, mapping=None):
        bucket = self.hashes.setdefault(key, {})
        if mapping:
            for k, v in mapping.items():
                bucket[k] = str(v)
        return 1

    def hgetall(self, key):
        return dict(self.hashes.get(key, {}))

    def expire(self, key, ttl):
        return True

    def sadd(self, key, *members):
        s = self.sets.setdefault(key, set())
        before = len(s)
        for m in members:
            s.add(m)
        return len(s) - before

    def scard(self, key):
        return len(self.sets.get(key, set()))

    def spop(self, key):
        s = self.sets.get(key, set())
        if not s:
            return None
        return s.pop()

    def rpush(self, key, value):
        lst = self.lists.setdefault(key, [])
        lst.append(value)
        return len(lst)

    def lpush(self, key, value):
        lst = self.lists.setdefault(key, [])
        lst.insert(0, value)
        return len(lst)

    def llen(self, key):
        return len(self.lists.get(key, []))

    def lpop(self, key):
        lst = self.lists.get(key, [])
        if not lst:
            return None
        return lst.pop(0)


def test_telemetry_buffer_consolidates_watch_progress_and_flushes_to_db():
    fake_redis = FakeRedis()
    buf = TelemetryBufferService(redis_client=fake_redis)

    db = SessionLocal()
    video = Video(
        title="Video Buffer Redis Test",
        video_url="https://cdn.exemplo.com/v.mp4",
        duration=120.0,
        player_settings={"cta_time": 30, "cta_enabled": True},
    )
    db.add(video)
    db.commit()
    db.refresh(video)
    video_id = video.id

    lead = VideoLead(
        video_id=video_id,
        lead_id="lead-redis-1",
        name="Visitante Teste",
        session_id="sess-redis-1",
    )
    db.add(lead)
    db.commit()
    db.close()

    try:
        # Enfileira múltiplos pings de watch_progress (um fora de ordem menor deve ser ignorado)
        assert buf.enqueue_event(video_id, {"event_type": "impression", "session_id": "sess-redis-1"}) is True
        assert buf.enqueue_event(video_id, {"event_type": "play", "session_id": "sess-redis-1", "watch_time_seconds": 1}) is True
        assert buf.enqueue_event(video_id, {"event_type": "play", "session_id": "sess-redis-1", "watch_time_seconds": 2}) is True
        assert buf.enqueue_event(video_id, {"event_type": "watch_progress", "session_id": "sess-redis-1", "watch_time_seconds": 15}) is True
        assert buf.enqueue_event(video_id, {"event_type": "watch_progress", "session_id": "sess-redis-1", "watch_time_seconds": 45}) is True
        assert buf.enqueue_event(video_id, {"event_type": "watch_progress", "session_id": "sess-redis-1", "watch_time_seconds": 20}) is True

        assert fake_redis.llen(EVENTS_QUEUE_KEY) == 3
        assert fake_redis.scard(WATCH_DIRTY_SET_KEY) == 1

        # Executa flush em lote para o PostgreSQL
        result = buf.flush_to_postgres(SessionLocal, batch_size=100, use_lock=True)
        assert result["events_flushed"] == 2  # play duplicado no lote foi deduplicado
        assert result["progress_flushed"] == 1
        assert fake_redis.llen(EVENTS_QUEUE_KEY) == 0
        assert fake_redis.scard(WATCH_DIRTY_SET_KEY) == 0

        verify_db = SessionLocal()
        try:
            wp = (
                verify_db.query(VideoAnalytics)
                .filter(
                    VideoAnalytics.video_id == video_id,
                    VideoAnalytics.session_id == "sess-redis-1",
                    VideoAnalytics.event_type == "watch_progress",
                )
                .first()
            )
            assert wp is not None
            assert wp.watch_time_seconds == 45.0

            plays_count = (
                verify_db.query(VideoAnalytics)
                .filter(
                    VideoAnalytics.video_id == video_id,
                    VideoAnalytics.session_id == "sess-redis-1",
                    VideoAnalytics.event_type == "play",
                )
                .count()
            )
            assert plays_count == 1

            refreshed_lead = verify_db.query(VideoLead).filter(VideoLead.video_id == video_id).first()
            assert refreshed_lead.watch_time_seconds == 45.0
            assert refreshed_lead.reached_cta == 1
        finally:
            verify_db.close()
    finally:
        clean_db = SessionLocal()
        v = clean_db.query(Video).filter(Video.id == video_id).first()
        if v:
            clean_db.delete(v)
            clean_db.commit()
        clean_db.close()


def test_telemetry_buffer_restores_batch_on_db_failure():
    fake_redis = FakeRedis()
    buf = TelemetryBufferService(redis_client=fake_redis)

    db = SessionLocal()
    video = Video(title="Video Retry Test", video_url="https://cdn.exemplo.com/r.mp4", duration=60.0)
    db.add(video)
    db.commit()
    db.refresh(video)
    video_id = video.id
    db.close()

    try:
        buf.enqueue_event(video_id, {"event_type": "impression", "session_id": "sess-err"})
        buf.enqueue_event(video_id, {"event_type": "watch_progress", "session_id": "sess-err", "watch_time_seconds": 12})

        def failing_session_factory():
            real_db = SessionLocal()
            real_db.commit = MagicMock(side_effect=RuntimeError("Postgres indisponível"))
            return real_db

        res = buf.flush_to_postgres(failing_session_factory, batch_size=100, use_lock=True)
        assert "error" in res
        # Itens devem ter sido devolvidos ao Redis sem perda
        assert fake_redis.llen(EVENTS_QUEUE_KEY) == 1
        assert fake_redis.scard(WATCH_DIRTY_SET_KEY) == 1
    finally:
        clean_db = SessionLocal()
        v = clean_db.query(Video).filter(Video.id == video_id).first()
        if v:
            clean_db.delete(v)
            clean_db.commit()
        clean_db.close()


def test_track_event_endpoint_queues_when_redis_enabled():
    client = TestClient(app)
    db = SessionLocal()
    video = Video(title="Video Endpoint Queue", video_url="https://cdn.exemplo.com/q.mp4", duration=60.0)
    db.add(video)
    db.commit()
    db.refresh(video)
    video_id = video.id
    db.close()

    try:
        with patch.object(telemetry_buffer, "is_enabled", return_value=True), \
             patch.object(telemetry_buffer, "enqueue_event", return_value=True) as mock_enq:
            res = client.post(
                f"/videos/{video_id}/events",
                json={"event_type": "watch_progress", "watch_time_seconds": 25.0, "session_id": "sess-q"},
            )
            assert res.status_code == 201
            assert res.json() == {"status": "queued", "event": "watch_progress"}
            mock_enq.assert_called_once()
    finally:
        clean_db = SessionLocal()
        v = clean_db.query(Video).filter(Video.id == video_id).first()
        if v:
            clean_db.delete(v)
            clean_db.commit()
        clean_db.close()
