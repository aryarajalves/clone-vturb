import json
import uuid
import logging
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.video import Video, VideoAnalytics, VideoLead
from app.services.video_metrics import resolve_cta_time_seconds

logger = logging.getLogger("projetovturb.telemetry_buffer")

EVENTS_QUEUE_KEY = "vturb:telemetry:events"
WATCH_DIRTY_SET_KEY = "vturb:telemetry:watch_dirty"
WATCH_HASH_PREFIX = "vturb:telemetry:watch:"
FLUSH_LOCK_KEY = "vturb:telemetry:flush_lock"
WATCH_HASH_TTL_SECONDS = 86400


def sync_video_lead_progress(
    db: Session,
    video: Video,
    event_type: str,
    watch_time_seconds: float,
    lead_id: Optional[str] = None,
    phone: Optional[str] = None,
    session_id: Optional[str] = None,
    name: Optional[str] = None,
    lead_cache: Optional[Dict[Tuple[str, str, str], VideoLead]] = None,
) -> None:
    """Sincroniza progresso e alcance de oferta na tabela VideoLead."""
    if not (lead_id or session_id or phone):
        return

    video_id = video.id
    matched_lead: Optional[VideoLead] = None

    if lead_cache is not None:
        if lead_id:
            matched_lead = lead_cache.get((video_id, "lead_id", lead_id))
        if not matched_lead and phone:
            matched_lead = lead_cache.get((video_id, "phone", phone))
        if not matched_lead and session_id:
            matched_lead = lead_cache.get((video_id, "session_id", session_id))

    if matched_lead is None:
        lead_query = db.query(VideoLead).filter(VideoLead.video_id == video_id)
        if lead_id:
            matched_lead = lead_query.filter(VideoLead.lead_id == lead_id).first()
        if not matched_lead and phone:
            matched_lead = lead_query.filter(VideoLead.phone == phone).first()
        if not matched_lead and session_id:
            matched_lead = lead_query.filter(VideoLead.session_id == session_id).first()

    if not matched_lead:
        # Captura automática via EmbedPlayer: cria o lead ao receber evento 'play' com dados de identificação
        if event_type == "play" and (lead_id or phone or name):
            now_utc = datetime.now(timezone.utc)
            matched_lead = VideoLead(
                video_id=video_id,
                lead_id=lead_id,
                name=name,
                phone=phone,
                session_id=session_id,
                event="vsl_play",
                watch_time_seconds=0.0,
                max_progress_percent=0.0,
                reached_cta=0,
                play_count=1,
                first_play_at=now_utc,
                last_seen_at=now_utc,
                created_at=now_utc,
            )
            db.add(matched_lead)
        else:
            return

    if lead_cache is not None:
        if matched_lead.lead_id:
            lead_cache[(video_id, "lead_id", matched_lead.lead_id)] = matched_lead
        if matched_lead.phone:
            lead_cache[(video_id, "phone", matched_lead.phone)] = matched_lead
        if matched_lead.session_id:
            lead_cache[(video_id, "session_id", matched_lead.session_id)] = matched_lead

    now_utc = datetime.now(timezone.utc)
    matched_lead.last_seen_at = now_utc
    if name and not matched_lead.name:
        matched_lead.name = name
    if phone and not matched_lead.phone:
        matched_lead.phone = phone
    if watch_time_seconds and watch_time_seconds > (matched_lead.watch_time_seconds or 0.0):
        matched_lead.watch_time_seconds = watch_time_seconds

    dur = video.duration or 0.0
    if dur > 0 and (matched_lead.watch_time_seconds or 0.0) > 0:
        calc_prog = min(100.0, round((matched_lead.watch_time_seconds / dur) * 100.0, 1))
        if calc_prog > (matched_lead.max_progress_percent or 0.0):
            matched_lead.max_progress_percent = calc_prog

    if event_type == "progress_25" and (matched_lead.max_progress_percent or 0) < 25.0:
        matched_lead.max_progress_percent = 25.0
    elif event_type == "progress_50" and (matched_lead.max_progress_percent or 0) < 50.0:
        matched_lead.max_progress_percent = 50.0
    elif event_type == "progress_75" and (matched_lead.max_progress_percent or 0) < 75.0:
        matched_lead.max_progress_percent = 75.0
    elif event_type == "progress_100":
        matched_lead.max_progress_percent = 100.0

    cta_time_sec = resolve_cta_time_seconds(video.player_settings)
    if event_type in ("cta_reached", "pitch_reached") or (
        cta_time_sec > 0 and (matched_lead.watch_time_seconds or 0) >= cta_time_sec
    ):
        matched_lead.reached_cta = 1


class TelemetryBufferService:
    """Buffer Write-Behind em Redis para telemetria com flush periódico em lote para o PostgreSQL."""

    def __init__(self, redis_client: Optional[Any] = None):
        self._client = redis_client

    def _get_redis_url(self) -> str:
        return (settings.REDIS_URL or "").strip()

    def get_client(self) -> Optional[Any]:
        if self._client is not None:
            return self._client

        redis_url = self._get_redis_url()
        if not redis_url:
            return None

        try:
            import redis

            self._client = redis.from_url(
                redis_url,
                decode_responses=True,
                socket_connect_timeout=2,
                socket_timeout=2,
            )
            return self._client
        except Exception as exc:
            logger.warning(f"Falha ao inicializar cliente Redis ({redis_url}): {exc}")
            return None

    def is_enabled(self) -> bool:
        """Indica se o buffer Redis está configurado e pronto para uso."""
        if self._client is not None:
            return True
        return bool(self._get_redis_url())

    @staticmethod
    def _watch_member(video_id: str, session_id: str) -> str:
        return f"{video_id}|{session_id}"

    @staticmethod
    def _watch_hash_key(member: str) -> str:
        return f"{WATCH_HASH_PREFIX}{member}"

    def enqueue_event(self, video_id: str, event_payload: Dict[str, Any]) -> bool:
        """
        Enfileira um evento de telemetria no Redis.
        Para watch_progress com session_id, consolida apenas o maior watch_time_seconds no hash.
        Retorna True se gravado no Redis, False caso precise de fallback direto no PostgreSQL.
        """
        client = self.get_client()
        if client is None:
            return False

        event_type = event_payload.get("event_type") or ""
        session_id = event_payload.get("session_id")
        now_iso = datetime.now(timezone.utc).isoformat()

        try:
            if event_type == "watch_progress" and session_id:
                member = self._watch_member(video_id, session_id)
                hash_key = self._watch_hash_key(member)
                new_watch = float(event_payload.get("watch_time_seconds") or 0.0)

                current_raw = client.hget(hash_key, "watch_time_seconds")
                current_watch = float(current_raw) if current_raw is not None else 0.0
                best_watch = max(current_watch, new_watch)

                fields: Dict[str, Any] = {
                    "video_id": video_id,
                    "session_id": session_id,
                    "watch_time_seconds": str(best_watch),
                    "updated_at": now_iso,
                }
                for opt_field in ("referer", "lead_id", "name", "phone"):
                    val = event_payload.get(opt_field)
                    if val:
                        fields[opt_field] = str(val)

                pipe = client.pipeline()
                pipe.hset(hash_key, mapping=fields)
                pipe.expire(hash_key, WATCH_HASH_TTL_SECONDS)
                pipe.sadd(WATCH_DIRTY_SET_KEY, member)
                pipe.execute()
                return True

            record = {
                "video_id": video_id,
                "event_type": event_type,
                "watch_time_seconds": float(event_payload.get("watch_time_seconds") or 0.0),
                "session_id": session_id,
                "referer": event_payload.get("referer"),
                "lead_id": event_payload.get("lead_id"),
                "name": event_payload.get("name"),
                "phone": event_payload.get("phone"),
                "created_at": now_iso,
            }
            client.rpush(EVENTS_QUEUE_KEY, json.dumps(record))
            return True
        except Exception as exc:
            logger.warning(f"Erro ao enfileirar telemetria no Redis (fallback para PostgreSQL): {exc}")
            return False

    def _pop_batch(self, client: Any, batch_size: int) -> Tuple[List[str], List[str]]:
        raw_events: List[str] = []
        dirty_members: List[str] = []

        queue_len = int(client.llen(EVENTS_QUEUE_KEY) or 0)
        to_pop = min(queue_len, batch_size)
        if to_pop > 0:
            pipe = client.pipeline()
            for _ in range(to_pop):
                pipe.lpop(EVENTS_QUEUE_KEY)
            popped = pipe.execute()
            raw_events = [item for item in popped if item is not None]

        dirty_count = int(client.scard(WATCH_DIRTY_SET_KEY) or 0)
        to_spop = min(dirty_count, batch_size)
        if to_spop > 0:
            pipe = client.pipeline()
            for _ in range(to_spop):
                pipe.spop(WATCH_DIRTY_SET_KEY)
            popped_dirty = pipe.execute()
            dirty_members = [m for m in popped_dirty if m is not None]

        return raw_events, dirty_members

    def _restore_batch(self, client: Any, raw_events: List[str], dirty_members: List[str]) -> None:
        """Devolve itens ao Redis em caso de erro de gravação no PostgreSQL."""
        try:
            pipe = client.pipeline()
            if raw_events:
                for item in reversed(raw_events):
                    pipe.lpush(EVENTS_QUEUE_KEY, item)
            if dirty_members:
                pipe.sadd(WATCH_DIRTY_SET_KEY, *dirty_members)
            pipe.execute()
        except Exception as exc:
            logger.error(f"Falha ao devolver lote de telemetria ao Redis após erro: {exc}")

    def flush_to_postgres(
        self,
        db_session_factory: Callable[[], Session],
        batch_size: Optional[int] = None,
        use_lock: bool = True,
    ) -> Dict[str, Any]:
        """Drena eventos e watch_progress consolidados do Redis e grava em lote no PostgreSQL."""
        client = self.get_client()
        if client is None:
            return {"events_flushed": 0, "progress_flushed": 0, "skipped": True}

        effective_batch = max(1, int(batch_size or settings.TELEMETRY_FLUSH_BATCH_SIZE))
        lock_token = str(uuid.uuid4())
        lock_acquired = False

        if use_lock:
            lock_ttl = max(10, int(settings.TELEMETRY_FLUSH_INTERVAL_SECONDS) + 15)
            lock_acquired = bool(client.set(FLUSH_LOCK_KEY, lock_token, nx=True, ex=lock_ttl))
            if not lock_acquired:
                return {"events_flushed": 0, "progress_flushed": 0, "locked": True}

        raw_events: List[str] = []
        dirty_members: List[str] = []
        affected_video_ids: set = set()

        try:
            raw_events, dirty_members = self._pop_batch(client, effective_batch)
            if not raw_events and not dirty_members:
                return {"events_flushed": 0, "progress_flushed": 0}

            parsed_events: List[Dict[str, Any]] = []
            for raw in raw_events:
                try:
                    parsed_events.append(json.loads(raw))
                except Exception as exc:
                    logger.warning(f"Evento JSON inválido descartado da fila Redis: {exc}")

            progress_items: List[Dict[str, Any]] = []
            if dirty_members:
                pipe = client.pipeline()
                for member in dirty_members:
                    pipe.hgetall(self._watch_hash_key(member))
                hashes = pipe.execute()
                for member, hdata in zip(dirty_members, hashes):
                    if not hdata:
                        continue
                    vid = hdata.get("video_id")
                    sid = hdata.get("session_id")
                    if not vid or not sid:
                        parts = member.split("|", 1)
                        if len(parts) == 2:
                            vid, sid = parts[0], parts[1]
                    if vid and sid:
                        progress_items.append(
                            {
                                "video_id": vid,
                                "session_id": sid,
                                "watch_time_seconds": float(hdata.get("watch_time_seconds") or 0.0),
                                "referer": hdata.get("referer"),
                                "lead_id": hdata.get("lead_id"),
                                "name": hdata.get("name"),
                                "phone": hdata.get("phone"),
                            }
                        )

            all_video_ids = {ev.get("video_id") for ev in parsed_events if ev.get("video_id")} | {
                p["video_id"] for p in progress_items
            }
            if not all_video_ids:
                return {"events_flushed": 0, "progress_flushed": 0}

            db = db_session_factory()
            try:
                videos = db.query(Video).filter(Video.id.in_(list(all_video_ids))).all()
                videos_map = {v.id: v for v in videos}
                affected_video_ids = set(videos_map.keys())

                # 1. Eventos discretos em lote (com deduplicação de play por sessão dentro do lote)
                analytics_to_insert: List[VideoAnalytics] = []
                seen_plays_in_batch: set = set()
                lead_cache: Dict[Tuple[str, str, str], VideoLead] = {}

                for ev in parsed_events:
                    vid = ev.get("video_id")
                    video = videos_map.get(vid)
                    if not video:
                        continue

                    ev_type = ev.get("event_type") or ""
                    sid = ev.get("session_id")
                    if ev_type == "play" and sid:
                        play_key = (vid, sid)
                        if play_key in seen_plays_in_batch:
                            continue
                        seen_plays_in_batch.add(play_key)

                    created_at = datetime.now(timezone.utc)
                    raw_dt = ev.get("created_at")
                    if raw_dt:
                        try:
                            created_at = datetime.fromisoformat(raw_dt)
                        except Exception:
                            pass

                    w_time = float(ev.get("watch_time_seconds") or 0.0)
                    analytics_to_insert.append(
                        VideoAnalytics(
                            video_id=vid,
                            event_type=ev_type,
                            watch_time_seconds=w_time,
                            session_id=sid,
                            referer=ev.get("referer"),
                            created_at=created_at,
                        )
                    )

                    sync_video_lead_progress(
                        db=db,
                        video=video,
                        event_type=ev_type,
                        watch_time_seconds=w_time,
                        lead_id=ev.get("lead_id"),
                        phone=ev.get("phone"),
                        session_id=sid,
                        name=ev.get("name"),
                        lead_cache=lead_cache,
                    )

                if analytics_to_insert:
                    db.bulk_save_objects(analytics_to_insert)

                # 2. Upsert consolidado de watch_progress em lote
                if progress_items:
                    p_vids = list({p["video_id"] for p in progress_items if p["video_id"] in videos_map})
                    p_sids = list({p["session_id"] for p in progress_items if p["video_id"] in videos_map})
                    existing_map: Dict[Tuple[str, str], VideoAnalytics] = {}
                    if p_vids and p_sids:
                        existing_rows = (
                            db.query(VideoAnalytics)
                            .filter(
                                VideoAnalytics.event_type == "watch_progress",
                                VideoAnalytics.video_id.in_(p_vids),
                                VideoAnalytics.session_id.in_(p_sids),
                            )
                            .all()
                        )
                        for row in existing_rows:
                            existing_map[(row.video_id, row.session_id)] = row

                    new_progress_rows: List[VideoAnalytics] = []
                    for item in progress_items:
                        vid = item["video_id"]
                        video = videos_map.get(vid)
                        if not video:
                            continue

                        sid = item["session_id"]
                        w_time = item["watch_time_seconds"]
                        existing_row = existing_map.get((vid, sid))
                        if existing_row:
                            if w_time > float(existing_row.watch_time_seconds or 0.0):
                                existing_row.watch_time_seconds = w_time
                        else:
                            row = VideoAnalytics(
                                video_id=vid,
                                event_type="watch_progress",
                                watch_time_seconds=w_time,
                                session_id=sid,
                                referer=item.get("referer"),
                            )
                            existing_map[(vid, sid)] = row
                            new_progress_rows.append(row)

                        sync_video_lead_progress(
                            db=db,
                            video=video,
                            event_type="watch_progress",
                            watch_time_seconds=w_time,
                            lead_id=item.get("lead_id"),
                            phone=item.get("phone"),
                            session_id=sid,
                            name=item.get("name"),
                            lead_cache=lead_cache,
                        )

                    if new_progress_rows:
                        db.bulk_save_objects(new_progress_rows)

                db.commit()
                logger.info(
                    f"Flush Redis -> PostgreSQL concluído: {len(analytics_to_insert)} eventos, {len(progress_items)} watch_progress"
                )
                return {
                    "events_flushed": len(analytics_to_insert),
                    "progress_flushed": len(progress_items),
                    "video_ids": list(affected_video_ids),
                }
            except Exception as exc:
                db.rollback()
                self._restore_batch(client, raw_events, dirty_members)
                logger.error(f"Erro no flush Redis -> PostgreSQL (lote devolvido à fila): {exc}")
                return {
                    "events_flushed": 0,
                    "progress_flushed": 0,
                    "error": str(exc),
                }
            finally:
                db.close()
        finally:
            if use_lock and lock_acquired:
                try:
                    if client.get(FLUSH_LOCK_KEY) == lock_token:
                        client.delete(FLUSH_LOCK_KEY)
                except Exception:
                    pass


telemetry_buffer = TelemetryBufferService()
