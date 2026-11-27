from datetime import timezone
from typing import Any, Callable, Dict, List, Optional, Tuple
from sqlalchemy import func
from app.models.video import Video, VideoAnalytics
from app.schemas.video import VslPartMetric, HourlyMetric, PeakHour


def format_mm_ss(seconds: int) -> str:
    """Formata segundos inteiros como MM:SS."""
    safe = max(0, int(seconds))
    mins = safe // 60
    secs = safe % 60
    return f"{mins:02d}:{secs:02d}"


def normalize_vsl_parts(raw_parts: Any) -> List[Dict[str, Any]]:
    """Normaliza, ordena por tempo inicial e garante no máximo 1 parte marcada como Oferta."""
    if not isinstance(raw_parts, list):
        return []

    cleaned: List[Dict[str, Any]] = []
    offer_seen = False

    for idx, item in enumerate(raw_parts):
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "").strip()
        if not name:
            continue
        try:
            start_sec = max(0, int(item.get("start_seconds") or 0))
        except (TypeError, ValueError):
            start_sec = 0

        is_offer = bool(item.get("is_offer")) and not offer_seen
        if is_offer:
            offer_seen = True

        part_id = str(item.get("id") or f"part-{idx + 1}")
        color = str(item.get("color")) if item.get("color") else None

        cleaned.append(
            {
                "id": part_id,
                "name": name,
                "start_seconds": start_sec,
                "is_offer": is_offer,
                "color": color,
            }
        )

    cleaned.sort(key=lambda p: p["start_seconds"])
    return cleaned


def resolve_cta_time_seconds(player_settings: Optional[Dict[str, Any]]) -> int:
    """Resolve o segundo da oferta priorizando parte marcada como is_offer, depois cta_time e pitch_delay."""
    if not isinstance(player_settings, dict):
        return 0

    parts = normalize_vsl_parts(player_settings.get("vsl_parts"))
    for part in parts:
        if part["is_offer"] and part["start_seconds"] > 0:
            return int(part["start_seconds"])

    cta_time = int(player_settings.get("cta_time") or 0)
    if cta_time > 0:
        return cta_time

    if isinstance(player_settings.get("pitch_delay"), dict):
        return int(player_settings["pitch_delay"].get("time") or 0)

    return 0


def count_audience_at_second(
    base_query: Any,
    count_unique_sessions_fn: Callable[[Any], int],
    target_sec: int,
    duration: float,
    aud_base: int,
    include_cta_events: bool = False,
) -> Tuple[int, float]:
    """Calcula espectadores únicos e retenção geral (%) que alcançaram target_sec."""
    if aud_base <= 0:
        return 0, 0.0

    if target_sec <= 0:
        return int(aud_base), 100.0

    eligible_events: List[str] = []
    if include_cta_events:
        eligible_events.extend(["cta_reached", "pitch_reached"])

    if duration > 0:
        if duration * 0.25 >= target_sec:
            eligible_events.append("progress_25")
        if duration * 0.50 >= target_sec:
            eligible_events.append("progress_50")
        if duration * 0.75 >= target_sec:
            eligible_events.append("progress_75")
        if duration >= target_sec:
            eligible_events.append("progress_100")

    time_filter = VideoAnalytics.watch_time_seconds >= target_sec
    if eligible_events:
        legacy_filter = VideoAnalytics.event_type.in_(eligible_events) & (
            (VideoAnalytics.watch_time_seconds >= target_sec)
            | (VideoAnalytics.watch_time_seconds == 0)
            | (VideoAnalytics.watch_time_seconds.is_(None))
        )
        audience_reached = count_unique_sessions_fn(base_query.filter(time_filter | legacy_filter))
    else:
        audience_reached = count_unique_sessions_fn(base_query.filter(time_filter))

    audience_reached = min(int(aud_base), int(audience_reached))
    retention_pct = min(100.0, round((audience_reached / aud_base * 100.0), 2))
    return audience_reached, retention_pct


def compute_vsl_parts_metrics(
    video: Video,
    base_query: Any,
    count_unique_sessions_fn: Callable[[Any], int],
    aud_base: int,
) -> List[VslPartMetric]:
    """Calcula a retenção geral e intervalo automático (fim = início da próxima parte) de cada parte da VSL."""
    parts = normalize_vsl_parts((video.player_settings or {}).get("vsl_parts"))
    if not parts:
        return []

    duration = float(video.duration or 0.0)
    results: List[VslPartMetric] = []

    for idx, part in enumerate(parts):
        start_sec = int(part["start_seconds"])
        if idx + 1 < len(parts):
            end_sec: Optional[int] = int(parts[idx + 1]["start_seconds"])
        elif duration > 0:
            end_sec = max(start_sec, int(round(duration)))
        else:
            end_sec = None

        audience_reached, retention_pct = count_audience_at_second(
            base_query=base_query,
            count_unique_sessions_fn=count_unique_sessions_fn,
            target_sec=start_sec,
            duration=duration,
            aud_base=aud_base,
            include_cta_events=bool(part["is_offer"]),
        )

        results.append(
            VslPartMetric(
                id=part["id"],
                name=part["name"],
                start_seconds=start_sec,
                end_seconds=end_sec,
                start_formatted=format_mm_ss(start_sec),
                end_formatted=format_mm_ss(end_sec) if end_sec is not None else None,
                is_offer=bool(part["is_offer"]),
                color=part["color"],
                audience_reached=audience_reached,
                retention_percent=retention_pct,
            )
        )

    return results


def compute_hourly_distribution(
    db: Any,
    base_query: Any,
    brt_tz: Any,
) -> Tuple[List[HourlyMetric], Optional[PeakHour]]:
    """
    Calcula distribuição horária (00h–23h BRT) e horário de pico.
    Em PostgreSQL agrega diretamente via SQL para evitar carregar milhares/milhões de linhas na RAM.
    """
    hourly_data = {h: {"impressions": 0, "plays": 0, "clicks": 0} for h in range(24)}
    target_events = ["impression", "play", "click"]

    dialect_name = getattr(getattr(db, "bind", None), "dialect", None)
    is_postgres = getattr(dialect_name, "name", "") == "postgresql"

    if is_postgres:
        hour_expr = func.extract("hour", func.timezone("America/Sao_Paulo", VideoAnalytics.created_at))
        rows = (
            base_query.filter(VideoAnalytics.event_type.in_(target_events))
            .with_entities(hour_expr.label("hr"), VideoAnalytics.event_type, func.count(VideoAnalytics.id))
            .group_by(hour_expr, VideoAnalytics.event_type)
            .all()
        )
        for hr_val, ev_type, cnt in rows:
            if hr_val is None:
                continue
            h = int(hr_val) % 24
            if ev_type == "impression":
                hourly_data[h]["impressions"] += int(cnt or 0)
            elif ev_type == "play":
                hourly_data[h]["plays"] += int(cnt or 0)
            elif ev_type == "click":
                hourly_data[h]["clicks"] += int(cnt or 0)
    else:
        rows = (
            base_query.filter(VideoAnalytics.event_type.in_(target_events))
            .with_entities(VideoAnalytics.created_at, VideoAnalytics.event_type)
            .all()
        )
        for ev_dt, ev_type in rows:
            if ev_dt:
                if ev_dt.tzinfo is None:
                    ev_dt = ev_dt.replace(tzinfo=timezone.utc)
                h = ev_dt.astimezone(brt_tz).hour
                if ev_type == "impression":
                    hourly_data[h]["impressions"] += 1
                elif ev_type == "play":
                    hourly_data[h]["plays"] += 1
                elif ev_type == "click":
                    hourly_data[h]["clicks"] += 1

    hourly_distribution: List[HourlyMetric] = []
    max_activity = -1
    peak_h: Optional[int] = None

    for h in range(24):
        impr = hourly_data[h]["impressions"]
        ply = hourly_data[h]["plays"]
        clk = hourly_data[h]["clicks"]
        activity = impr + ply
        if activity > max_activity and activity > 0:
            max_activity = activity
            peak_h = h
        hourly_distribution.append(
            HourlyMetric(
                hour=h,
                label=f"{h:02d}:00",
                impressions=impr,
                plays=ply,
                clicks=clk,
            )
        )

    peak_hour: Optional[PeakHour] = None
    if peak_h is not None:
        next_h = (peak_h + 1) % 24
        peak_hour = PeakHour(
            hour=peak_h,
            label=f"{peak_h:02d}:00 - {next_h:02d}:00",
            impressions=hourly_data[peak_h]["impressions"],
            plays=hourly_data[peak_h]["plays"],
            total_activity=max_activity,
        )

    return hourly_distribution, peak_hour
