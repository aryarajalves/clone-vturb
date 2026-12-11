import os
import math
import shutil
import uuid
from typing import List, Optional
from pathlib import Path
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status, UploadFile, File, Query

BRT_TZ = ZoneInfo("America/Sao_Paulo")

import logging
from sqlalchemy.orm import Session
from sqlalchemy import func, and_, or_, case

from app.core.config import settings
from app.core.cache import InMemoryTTLCache
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.models.video import Video, VideoAnalytics, VideoLead
from app.models.user import User
from app.api.deps import get_current_user_or_api_key, verify_webhook_api_key
from app.services.storage import storage_service, ALLOWED_UPLOAD_EXTENSIONS
from app.services.telemetry_buffer import telemetry_buffer, sync_video_lead_progress
from app.services.video_metrics import (
    compute_hourly_distribution,
    compute_vsl_parts_metrics,
    count_audience_at_second,
    format_mm_ss,
    resolve_cta_time_seconds,
)
from app.schemas.video import (
    VideoCreate,
    VideoUpdate,
    VideoResponse,
    AnalyticsEventCreate,
    VideoMetricsResponse,
    HourlyMetric,
    PeakHour,
    CtaMetric,
    BulkDeleteRequest,
    BulkDeleteResponse,
    VideoLeadPlayPayload,
    VideoLeadItemResponse,
    VideoLeadsListResponse,
    PresignedUploadRequest,
    PresignedUploadResponse,
)

logger = logging.getLogger("projetovturb")

router = APIRouter(prefix="/videos", tags=["Videos"])

embed_video_cache = InMemoryTTLCache(
    default_ttl_seconds=settings.EMBED_CACHE_TTL_SECONDS,
    max_items=settings.EMBED_CACHE_MAX_ITEMS,
)
metrics_cache = InMemoryTTLCache(
    default_ttl_seconds=settings.METRICS_CACHE_TTL_SECONDS,
    max_items=500,
)


def _invalidate_video_metrics_cache(video_id: str) -> None:
    metrics_cache.delete_prefix(f"{video_id}:")


def _get_video_meta_cached(db: Session, video_id: str) -> VideoResponse:
    """Obtém metadados do vídeo reutilizando o embed_video_cache para evitar SELECTs repetidos em eventos."""
    cached = embed_video_cache.get(video_id)
    if cached is not None:
        return cached

    video = db.query(Video).filter(Video.id == video_id).first()
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vídeo não encontrado.")

    payload = VideoResponse(
        id=video.id,
        title=video.title,
        video_url=video.video_url,
        thumbnail_url=video.thumbnail_url,
        duration=video.duration or 0.0,
        plays_count=get_single_plays_count(db, video.id),
        player_settings=video.player_settings or {},
        created_at=video.created_at,
        updated_at=video.updated_at,
    )
    embed_video_cache.set(video_id, payload)
    return payload


def get_plays_count_map(db: Session) -> dict:
    rows = (
        db.query(VideoAnalytics.video_id, func.count(VideoAnalytics.id))
        .filter(VideoAnalytics.event_type == "play")
        .group_by(VideoAnalytics.video_id)
        .all()
    )
    return {row[0]: row[1] for row in rows}


def get_single_plays_count(db: Session, video_id: str) -> int:
    return (
        db.query(func.count(VideoAnalytics.id))
        .filter(VideoAnalytics.video_id == video_id, VideoAnalytics.event_type == "play")
        .scalar()
        or 0
    )


@router.get("/", response_model=List[VideoResponse])
def list_videos(
    skip: Optional[int] = Query(0, ge=0),
    limit: Optional[int] = Query(None, ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_or_api_key),
):
    query = db.query(Video).order_by(Video.created_at.desc())
    if skip:
        query = query.offset(skip)
    if limit:
        query = query.limit(limit)
    videos = query.all()
    plays_map = get_plays_count_map(db)
    return [
        VideoResponse(
            id=v.id,
            title=v.title,
            video_url=v.video_url,
            thumbnail_url=v.thumbnail_url,
            duration=v.duration or 0.0,
            plays_count=plays_map.get(v.id, 0),
            player_settings=v.player_settings or {},
            created_at=v.created_at,
            updated_at=v.updated_at,
        )
        for v in videos
    ]


@router.post("/", response_model=VideoResponse, status_code=status.HTTP_201_CREATED)
def create_video(
    payload: VideoCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_or_api_key),
):
    video = Video(
        title=payload.title,
        video_url=payload.video_url,
        thumbnail_url=payload.thumbnail_url,
        duration=payload.duration or 0.0,
        player_settings=payload.player_settings.model_dump() if payload.player_settings else {
            "primary_color": "#6366f1",
            "autoplay": False,
            "show_controls": True,
            "cta_enabled": False,
            "cta_time": 0,
            "cta_text": "Comprar Agora",
            "cta_link": "https://example.com"
        }
    )
    db.add(video)
    db.commit()
    db.refresh(video)
    video.plays_count = 0
    return video


@router.post("/upload")
def upload_video_file(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user_or_api_key),
):
    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_UPLOAD_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Formato de arquivo não suportado: {ext}. Utilize MP4, WebM, MOV, PNG ou JPG."
        )

    file_url = storage_service.upload_file(
        file_obj=file.file,
        original_filename=file.filename,
        content_type=file.content_type
    )

    return {
        "filename": file.filename,
        "url": file_url
    }


@router.post("/upload/presign", response_model=PresignedUploadResponse)
def create_presigned_upload_url(
    payload: PresignedUploadRequest,
    current_user: User = Depends(get_current_user_or_api_key),
):
    ext = Path(payload.filename).suffix.lower()
    if ext not in ALLOWED_UPLOAD_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Formato de arquivo não suportado: {ext}. Utilize MP4, WebM, MOV, PNG ou JPG."
        )

    presigned = storage_service.create_presigned_upload(
        original_filename=payload.filename,
        content_type=payload.content_type,
    )
    if presigned:
        return PresignedUploadResponse(direct_upload=True, **presigned)

    return PresignedUploadResponse(direct_upload=False)


@router.post("/bulk-delete", response_model=BulkDeleteResponse)
def bulk_delete_videos(
    payload: BulkDeleteRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_or_api_key),
):
    if not payload.video_ids:
        return BulkDeleteResponse(deleted_count=0, deleted_ids=[])

    videos = db.query(Video).filter(Video.id.in_(payload.video_ids)).all()
    deleted_ids = [v.id for v in videos]

    for video in videos:
        db.delete(video)
    db.commit()
    embed_video_cache.delete_many(deleted_ids)
    for vid in deleted_ids:
        _invalidate_video_metrics_cache(vid)

    return BulkDeleteResponse(
        deleted_count=len(deleted_ids),
        deleted_ids=deleted_ids
    )


@router.get("/{video_id}", response_model=VideoResponse)
@limiter.limit("600/minute")
def get_video(request: Request, video_id: str, response: Response, db: Session = Depends(get_db)):
    ttl = embed_video_cache.default_ttl_seconds
    cached = embed_video_cache.get(video_id)
    if cached is not None:
        response.headers["X-Embed-Cache"] = "HIT"
        if ttl > 0:
            response.headers["Cache-Control"] = f"public, max-age={ttl}"
        return cached

    video = db.query(Video).filter(Video.id == video_id).first()
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vídeo não encontrado.")

    payload = VideoResponse(
        id=video.id,
        title=video.title,
        video_url=video.video_url,
        thumbnail_url=video.thumbnail_url,
        duration=video.duration or 0.0,
        plays_count=get_single_plays_count(db, video.id),
        player_settings=video.player_settings or {},
        created_at=video.created_at,
        updated_at=video.updated_at,
    )
    embed_video_cache.set(video_id, payload)
    response.headers["X-Embed-Cache"] = "MISS"
    if ttl > 0:
        response.headers["Cache-Control"] = f"public, max-age={ttl}"
    return payload


@router.put("/{video_id}", response_model=VideoResponse)
def update_video(
    video_id: str,
    payload: VideoUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_or_api_key),
):
    video = db.query(Video).filter(Video.id == video_id).first()
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vídeo não encontrado.")

    if payload.title is not None:
        video.title = payload.title
    if payload.video_url is not None:
        video.video_url = payload.video_url
    if payload.thumbnail_url is not None:
        video.thumbnail_url = payload.thumbnail_url
    if payload.duration is not None:
        video.duration = payload.duration
    if payload.player_settings is not None:
        video.player_settings = payload.player_settings.model_dump()

    db.commit()
    db.refresh(video)
    embed_video_cache.delete(video_id)
    _invalidate_video_metrics_cache(video_id)
    video.plays_count = get_single_plays_count(db, video.id)
    return video


@router.delete("/{video_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_video(
    video_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_or_api_key),
):
    video = db.query(Video).filter(Video.id == video_id).first()
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vídeo não encontrado.")

    db.delete(video)
    db.commit()
    embed_video_cache.delete(video_id)
    _invalidate_video_metrics_cache(video_id)
    return None


def process_lead_play(db: Session, payload: VideoLeadPlayPayload) -> VideoLead:
    video = db.query(Video).filter(Video.id == payload.video_id).first()
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vídeo não encontrado.")

    lead: Optional[VideoLead] = None
    if payload.lead_id:
        lead = db.query(VideoLead).filter(
            VideoLead.video_id == payload.video_id,
            VideoLead.lead_id == payload.lead_id
        ).first()
    if not lead and payload.phone:
        lead = db.query(VideoLead).filter(
            VideoLead.video_id == payload.video_id,
            VideoLead.phone == payload.phone
        ).first()

    cta_time_sec = 0
    if video.player_settings:
        cta_time_sec = int(video.player_settings.get("cta_time") or 0)
        if cta_time_sec <= 0 and isinstance(video.player_settings.get("pitch_delay"), dict):
            cta_time_sec = int(video.player_settings.get("pitch_delay", {}).get("time") or 0)

    dur = video.duration or 0.0
    w_time = float(payload.watch_time_seconds or 0.0)
    prog_pct = float(payload.progress_percent or 0.0)
    if prog_pct == 0.0 and dur > 0 and w_time > 0:
        prog_pct = min(100.0, round((w_time / dur) * 100.0, 1))

    is_cta_reached = 1 if (cta_time_sec > 0 and w_time >= cta_time_sec) else 0
    now_utc = datetime.now(timezone.utc)

    if lead:
        if payload.name:
            lead.name = payload.name
        if payload.phone:
            lead.phone = payload.phone
        if payload.lead_id:
            lead.lead_id = payload.lead_id
        if payload.session_id:
            lead.session_id = payload.session_id

        lead.play_count = (lead.play_count or 1) + 1
        if w_time > (lead.watch_time_seconds or 0.0):
            lead.watch_time_seconds = w_time
        if prog_pct > (lead.max_progress_percent or 0.0):
            lead.max_progress_percent = prog_pct
        if is_cta_reached:
            lead.reached_cta = 1
        lead.last_seen_at = now_utc
    else:
        lead = VideoLead(
            video_id=payload.video_id,
            lead_id=payload.lead_id,
            name=payload.name,
            phone=payload.phone,
            session_id=payload.session_id,
            event=payload.event or "vsl_play",
            watch_time_seconds=w_time,
            max_progress_percent=prog_pct,
            reached_cta=is_cta_reached,
            play_count=1,
            first_play_at=now_utc,
            last_seen_at=now_utc,
            created_at=now_utc
        )
        db.add(lead)

    # Registra o evento de 'play' no VideoAnalytics para consistência métrica geral
    s_id = payload.session_id or payload.lead_id
    recent_cutoff = now_utc - timedelta(seconds=1)
    existing_analytic_play = None
    if s_id:
        existing_analytic_play = (
            db.query(VideoAnalytics)
            .filter(
                VideoAnalytics.video_id == payload.video_id,
                VideoAnalytics.session_id == s_id,
                VideoAnalytics.event_type == "play",
                VideoAnalytics.created_at >= recent_cutoff,
            )
            .first()
        )
    if not existing_analytic_play:
        record = VideoAnalytics(
            video_id=payload.video_id,
            event_type="play",
            watch_time_seconds=w_time,
            session_id=s_id,
            referer=None
        )
        db.add(record)

    db.commit()
    db.refresh(lead)
    _invalidate_video_metrics_cache(lead.video_id)
    logger.info(f"Lead play registrado: video_id={lead.video_id}, nome={lead.name}, phone={lead.phone}, lead_id={lead.lead_id}")
    return lead


@router.post("/lead-event", status_code=status.HTTP_201_CREATED)
@router.post("/lead-play", status_code=status.HTTP_201_CREATED)
@router.post("/{video_id}/lead-play", status_code=status.HTTP_201_CREATED)
@limiter.limit("1000/minute")
def record_lead_play(
    request: Request,
    payload: VideoLeadPlayPayload,
    video_id: Optional[str] = None,
    db: Session = Depends(get_db),
    _: None = Depends(verify_webhook_api_key),
):
    if video_id and not payload.video_id:
        payload.video_id = video_id
    lead = process_lead_play(db, payload)
    return {
        "status": "ok",
        "lead_id": lead.lead_id,
        "video_id": lead.video_id,
        "name": lead.name,
        "phone": lead.phone,
        "play_count": lead.play_count,
        "watch_time_seconds": lead.watch_time_seconds,
        "max_progress_percent": lead.max_progress_percent,
        "reached_cta": bool(lead.reached_cta)
    }


def resolve_period_range(
    period: Optional[str] = "all",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> tuple[Optional[datetime], Optional[datetime], str]:
    now_brt = datetime.now(BRT_TZ)
    start_dt: Optional[datetime] = None
    end_dt: Optional[datetime] = None

    if period == "today":
        start_brt = now_brt.replace(hour=0, minute=0, second=0, microsecond=0)
        end_brt = now_brt
        start_dt = start_brt.astimezone(timezone.utc)
        end_dt = end_brt.astimezone(timezone.utc)
    elif period == "yesterday":
        yesterday_brt = now_brt - timedelta(days=1)
        start_brt = yesterday_brt.replace(hour=0, minute=0, second=0, microsecond=0)
        end_brt = yesterday_brt.replace(hour=23, minute=59, second=59, microsecond=999999)
        start_dt = start_brt.astimezone(timezone.utc)
        end_dt = end_brt.astimezone(timezone.utc)
    elif period in ("7d", "1week"):
        start_brt = now_brt - timedelta(days=7)
        end_brt = now_brt
        start_dt = start_brt.astimezone(timezone.utc)
        end_dt = end_brt.astimezone(timezone.utc)
    elif period in ("30d", "1month"):
        start_brt = now_brt - timedelta(days=30)
        end_brt = now_brt
        start_dt = start_brt.astimezone(timezone.utc)
        end_dt = end_brt.astimezone(timezone.utc)
    elif period in ("1y", "1year"):
        start_brt = now_brt - timedelta(days=365)
        end_brt = now_brt
        start_dt = start_brt.astimezone(timezone.utc)
        end_dt = end_brt.astimezone(timezone.utc)
    elif start_date or end_date:
        period = "custom"
        if start_date:
            try:
                if "T" in start_date:
                    parsed_s = datetime.fromisoformat(start_date)
                    start_brt = parsed_s if parsed_s.tzinfo else parsed_s.replace(tzinfo=BRT_TZ)
                else:
                    start_brt = datetime.fromisoformat(f"{start_date}T00:00:00").replace(tzinfo=BRT_TZ)
                start_dt = start_brt.astimezone(timezone.utc)
            except Exception:
                start_dt = None
        if end_date:
            try:
                if "T" in end_date:
                    parsed_e = datetime.fromisoformat(end_date)
                    end_brt = parsed_e if parsed_e.tzinfo else parsed_e.replace(tzinfo=BRT_TZ)
                else:
                    end_brt = datetime.fromisoformat(f"{end_date}T23:59:59.999999").replace(tzinfo=BRT_TZ)
                end_dt = end_brt.astimezone(timezone.utc)
            except Exception:
                end_dt = None
    else:
        period = "all"

    return start_dt, end_dt, period


@router.get("/{video_id}/leads", response_model=VideoLeadsListResponse)
def get_video_leads(
    video_id: str,
    period: Optional[str] = Query("all", description="today, yesterday, 7d, 30d, 1y, all, custom"),
    start_date: Optional[str] = Query(None, description="YYYY-MM-DD ou ISO"),
    end_date: Optional[str] = Query(None, description="YYYY-MM-DD ou ISO"),
    page: Optional[int] = Query(None, ge=1, description="Página opcional (1..N)"),
    page_size: Optional[int] = Query(None, ge=1, le=200, description="Itens por página opcional"),
    search: Optional[str] = Query(None, description="Filtro opcional por nome, telefone ou lead_id"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_or_api_key),
):
    video = db.query(Video).filter(Video.id == video_id).first()
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vídeo não encontrado.")

    start_dt, end_dt, _ = resolve_period_range(period, start_date, end_date)

    leads_query = db.query(VideoLead).filter(VideoLead.video_id == video_id)
    if start_dt:
        leads_query = leads_query.filter(
            or_(
                VideoLead.first_play_at >= start_dt,
                and_(VideoLead.first_play_at.is_(None), VideoLead.created_at >= start_dt),
            )
        )
    if end_dt:
        leads_query = leads_query.filter(
            or_(
                VideoLead.first_play_at <= end_dt,
                and_(VideoLead.first_play_at.is_(None), VideoLead.created_at <= end_dt),
            )
        )
    if search and search.strip():
        term = f"%{search.strip()}%"
        leads_query = leads_query.filter(
            or_(
                VideoLead.name.ilike(term),
                VideoLead.phone.ilike(term),
                VideoLead.lead_id.ilike(term),
            )
        )

    agg_row = leads_query.with_entities(
        func.count(VideoLead.id),
        func.coalesce(func.sum(case((VideoLead.reached_cta != 0, 1), else_=0)), 0),
        func.coalesce(func.avg(VideoLead.max_progress_percent), 0.0),
    ).first()
    total_leads = int((agg_row[0] if agg_row else 0) or 0)
    leads_reached_cta = int((agg_row[1] if agg_row else 0) or 0)
    avg_retention_percent = round(float((agg_row[2] if agg_row else 0.0) or 0.0), 1)

    ordered_query = leads_query.order_by(VideoLead.last_seen_at.desc())
    total_pages: Optional[int] = None
    if page is not None or page_size is not None:
        eff_page = page or 1
        eff_size = page_size or 20
        total_pages = max(1, math.ceil(total_leads / eff_size)) if total_leads > 0 else 1
        leads = ordered_query.offset((eff_page - 1) * eff_size).limit(eff_size).all()
    else:
        eff_page = None
        eff_size = None
        leads = ordered_query.all()

    return VideoLeadsListResponse(
        video_id=video_id,
        total_leads=total_leads,
        leads_reached_cta=leads_reached_cta,
        page=eff_page,
        page_size=eff_size,
        total_pages=total_pages,
        avg_retention_percent=avg_retention_percent,
        leads=[
            VideoLeadItemResponse(
                id=l.id,
                video_id=l.video_id,
                lead_id=l.lead_id,
                name=l.name,
                phone=l.phone,
                session_id=l.session_id,
                event=l.event or "vsl_play",
                watch_time_seconds=float(l.watch_time_seconds or 0.0),
                max_progress_percent=float(l.max_progress_percent or 0.0),
                reached_cta=bool(l.reached_cta),
                play_count=l.play_count or 1,
                first_play_at=l.first_play_at,
                last_seen_at=l.last_seen_at,
                created_at=l.created_at,
            )
            for l in leads
        ]
    )


@router.post("/{video_id}/events", status_code=status.HTTP_201_CREATED)
@limiter.limit("1000/minute")
def track_event(request: Request, video_id: str, event: AnalyticsEventCreate, db: Session = Depends(get_db)):
    video = _get_video_meta_cached(db, video_id)

    if telemetry_buffer.is_enabled():
        if telemetry_buffer.enqueue_event(video_id, event.model_dump()):
            return {"status": "queued", "event": event.event_type}

    # Prevenção de duplicação por disparo simultâneo ou StrictMode da mesma sessão (debounce de 1s para play)
    if event.session_id and event.event_type == "play":
        recent_cutoff = datetime.now(timezone.utc) - timedelta(seconds=1)
        existing = (
            db.query(VideoAnalytics)
            .filter(
                VideoAnalytics.video_id == video_id,
                VideoAnalytics.session_id == event.session_id,
                VideoAnalytics.event_type == "play",
                VideoAnalytics.created_at >= recent_cutoff,
            )
            .first()
        )
        if existing:
            return {"status": "ignored_duplicate", "event": event.event_type}

    # Upsert leve de progresso contínuo por sessão (mantém apenas 1 linha watch_progress por sessão)
    if event.event_type == "watch_progress" and event.session_id:
        existing_progress = (
            db.query(VideoAnalytics)
            .filter(
                VideoAnalytics.video_id == video_id,
                VideoAnalytics.session_id == event.session_id,
                VideoAnalytics.event_type == "watch_progress",
            )
            .first()
        )
        new_watch = float(event.watch_time_seconds or 0.0)
        if existing_progress:
            if new_watch > float(existing_progress.watch_time_seconds or 0.0):
                existing_progress.watch_time_seconds = new_watch
        else:
            db.add(
                VideoAnalytics(
                    video_id=video_id,
                    event_type="watch_progress",
                    watch_time_seconds=new_watch,
                    session_id=event.session_id,
                    referer=event.referer,
                )
            )
    else:
        record = VideoAnalytics(
            video_id=video_id,
            event_type=event.event_type,
            watch_time_seconds=event.watch_time_seconds or 0.0,
            session_id=event.session_id,
            referer=event.referer
        )
        db.add(record)

    sync_video_lead_progress(
        db=db,
        video=video,
        event_type=event.event_type,
        watch_time_seconds=float(event.watch_time_seconds or 0.0),
        lead_id=event.lead_id,
        phone=event.phone,
        session_id=event.session_id,
        name=event.name,
    )

    db.commit()
    _invalidate_video_metrics_cache(video_id)
    return {"status": "ok", "event": event.event_type}


@router.get("/{video_id}/metrics", response_model=VideoMetricsResponse)
def get_video_metrics(
    video_id: str,
    period: Optional[str] = Query("all", description="today, yesterday, 7d, 30d, 1y, all, custom"),
    start_date: Optional[str] = Query(None, description="YYYY-MM-DD ou ISO"),
    end_date: Optional[str] = Query(None, description="YYYY-MM-DD ou ISO"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_or_api_key),
):
    video = db.query(Video).filter(Video.id == video_id).first()
    if not video:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vídeo não encontrado.")

    start_dt, end_dt, period = resolve_period_range(period, start_date, end_date)
    cache_key = f"{video_id}:{period}:{start_date or ''}:{end_date or ''}"
    cached_metrics = metrics_cache.get(cache_key)
    if cached_metrics is not None:
        return cached_metrics

    base_query = db.query(VideoAnalytics).filter(VideoAnalytics.video_id == video_id)
    if start_dt:
        base_query = base_query.filter(VideoAnalytics.created_at >= start_dt)
    if end_dt:
        base_query = base_query.filter(VideoAnalytics.created_at <= end_dt)

    impressions = base_query.filter(VideoAnalytics.event_type == "impression").count()
    unique_impressions = (
        base_query.filter(
            VideoAnalytics.event_type == "impression",
            VideoAnalytics.session_id.isnot(None),
        )
        .with_entities(func.count(func.distinct(VideoAnalytics.session_id)))
        .scalar()
        or 0
    )

    plays = base_query.filter(VideoAnalytics.event_type == "play").count()
    unique_plays = (
        base_query.filter(
            VideoAnalytics.event_type == "play",
            VideoAnalytics.session_id.isnot(None),
        )
        .with_entities(func.count(func.distinct(VideoAnalytics.session_id)))
        .scalar()
        or 0
    )

    clicks = base_query.filter(VideoAnalytics.event_type == "click").count()

    play_sessions_subq = (
        base_query.filter(
            VideoAnalytics.event_type == "play",
            VideoAnalytics.session_id.isnot(None),
        )
        .with_entities(VideoAnalytics.session_id)
        .distinct()
    )

    def _count_unique_sessions(q) -> int:
        scoped_q = q
        if unique_plays > 0:
            scoped_q = scoped_q.filter(VideoAnalytics.session_id.in_(play_sessions_subq))
        with_sid = (
            scoped_q.filter(VideoAnalytics.session_id.isnot(None))
            .with_entities(func.count(func.distinct(VideoAnalytics.session_id)))
            .scalar()
            or 0
        )
        without_sid = (
            0
            if unique_plays > 0
            else q.filter(VideoAnalytics.session_id.is_(None)).count()
        )
        return int(with_sid + without_sid)

    prog_25 = _count_unique_sessions(base_query.filter(VideoAnalytics.event_type == "progress_25"))
    prog_50 = _count_unique_sessions(base_query.filter(VideoAnalytics.event_type == "progress_50"))
    prog_75 = _count_unique_sessions(base_query.filter(VideoAnalytics.event_type == "progress_75"))
    prog_100 = _count_unique_sessions(base_query.filter(VideoAnalytics.event_type == "progress_100"))

    avg_watch_time = (
        base_query.filter(VideoAnalytics.watch_time_seconds > 0)
        .with_entities(func.avg(VideoAnalytics.watch_time_seconds))
        .scalar()
        or 0.0
    )

    play_rate = round((plays / impressions * 100), 2) if impressions > 0 else 0.0
    ctr = round((clicks / plays * 100), 2) if plays > 0 else 0.0

    # Distribuição Horária no Fuso Horário Oficial de Brasília (00h às 23h BRT) via agregação SQL
    hourly_distribution, peak_hour = compute_hourly_distribution(db, base_query, BRT_TZ)

    start_date_iso = start_dt.astimezone(BRT_TZ).isoformat() if start_dt else None
    end_date_iso = end_dt.astimezone(BRT_TZ).isoformat() if end_dt else None

    # Métrica da Oferta (CTA / Pitch) configurada no vídeo (sempre por pessoa única / session_id)
    aud_base = unique_plays if unique_plays > 0 else plays
    cta_metric: Optional[CtaMetric] = None
    cta_time_sec = resolve_cta_time_seconds(video.player_settings)

    if cta_time_sec > 0:
        audience_reached, ret_pct = count_audience_at_second(
            base_query=base_query,
            count_unique_sessions_fn=_count_unique_sessions,
            target_sec=cta_time_sec,
            duration=float(video.duration or 0.0),
            aud_base=aud_base,
            include_cta_events=True,
        )

        cta_metric = CtaMetric(
            cta_time_seconds=cta_time_sec,
            cta_time_formatted=format_mm_ss(cta_time_sec),
            audience_reached=audience_reached,
            retention_percent=ret_pct,
        )

    vsl_parts_metrics = compute_vsl_parts_metrics(
        video=video,
        base_query=base_query,
        count_unique_sessions_fn=_count_unique_sessions,
        aud_base=aud_base,
    )

    metrics_payload = VideoMetricsResponse(
        video_id=video_id,
        period=period,
        start_date=start_date_iso,
        end_date=end_date_iso,
        timezone="America/Sao_Paulo (Horário de Brasília / UTC-3)",
        total_impressions=impressions,
        unique_impressions=unique_impressions,
        total_plays=plays,
        unique_plays=unique_plays,
        play_rate=play_rate,
        total_clicks=clicks,
        ctr=ctr,
        avg_watch_time_seconds=round(float(avg_watch_time), 2),
        retention={
            "25%": prog_25,
            "50%": prog_50,
            "75%": prog_75,
            "100%": prog_100,
        },
        hourly_distribution=hourly_distribution,
        peak_hour=peak_hour,
        cta_metric=cta_metric,
        vsl_parts_metrics=vsl_parts_metrics,
    )
    metrics_cache.set(cache_key, metrics_payload)
    return metrics_payload
