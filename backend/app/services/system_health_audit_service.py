import logging
import math
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import httpx
from sqlalchemy import event, func, text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.backup import BackupRecord, BackupSchedule
from app.models.mcp_token import McpAccessToken
from app.models.system_audit import SystemHealthAudit
from app.models.user import User, UserInvite
from app.models.video import Video, VideoAnalytics, VideoLead
from app.services.docker_logs import list_smartvsl_containers
from app.services.infra_monitor import format_brt_datetime, validate_webhook_url

logger = logging.getLogger("projetovturb.system_audit")

STATIC_ROOT = (Path(__file__).resolve().parent.parent.parent / "static").resolve()


@contextmanager
def _sql_profiler(db: Session):
    """Context manager que mede latência (ms) e quantidade de queries SQL executadas na sessão."""
    stats = {"queries": 0, "total_ms": 0.0, "max_ms": 0.0}
    engine = db.get_bind()
    starts: dict[int, float] = {}

    def before_cursor_execute(conn, cursor, statement, parameters, context, executemany):
        starts[id(cursor)] = time.perf_counter()

    def after_cursor_execute(conn, cursor, statement, parameters, context, executemany):
        t0 = starts.pop(id(cursor), None)
        if t0 is not None:
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            stats["queries"] += 1
            stats["total_ms"] += elapsed_ms
            if elapsed_ms > stats["max_ms"]:
                stats["max_ms"] = elapsed_ms

    event.listen(engine, "before_cursor_execute", before_cursor_execute)
    event.listen(engine, "after_cursor_execute", after_cursor_execute)
    try:
        yield stats
    finally:
        event.remove(engine, "before_cursor_execute", before_cursor_execute)
        event.remove(engine, "after_cursor_execute", after_cursor_execute)


def _classify_latency(ms: float) -> str:
    if ms < 50.0:
        return "fast"
    if ms < 150.0:
        return "attention"
    return "slow"


def _probe_media_url(url: Optional[str]) -> tuple[bool, Optional[float], Optional[str]]:
    """Testa acessibilidade de uma URL de vídeo/thumbnail com proteção SSRF e timeout curto."""
    cleaned = (url or "").strip()
    if not cleaned:
        return False, None, "URL de mídia ausente."

    # Arquivos locais servidos em /static/...
    if cleaned.startswith("/static/"):
        rel = cleaned[len("/static/") :].lstrip("/")
        candidate = (STATIC_ROOT / rel).resolve()
        if str(candidate).startswith(str(STATIC_ROOT)) and candidate.is_file():
            return True, 1.0, None
        return False, None, f"Arquivo local não encontrado no disco ({cleaned})."

    try:
        safe_url = validate_webhook_url(cleaned)
    except ValueError as exc:
        return False, None, f"URL bloqueada por política de segurança: {exc}"

    t0 = time.perf_counter()
    try:
        with httpx.Client(timeout=4.0, follow_redirects=True) as client:
            resp = client.head(safe_url)
            if resp.status_code in (403, 405):
                resp = client.get(safe_url, headers={"Range": "bytes=0-1"})
            ttfb_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            if 200 <= resp.status_code < 400:
                return True, ttfb_ms, None
            return False, ttfb_ms, f"Mídia respondeu HTTP {resp.status_code}."
    except Exception as exc:
        return False, None, f"Falha ao acessar mídia ({type(exc).__name__})."


def _check_integrations(db: Session) -> list[dict[str, Any]]:
    integrations: list[dict[str, Any]] = []

    # 1. PostgreSQL / Banco de Dados
    t0 = time.perf_counter()
    try:
        db.execute(text("SELECT 1"))
        db_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        integrations.append(
            {"name": "PostgreSQL / Banco", "status": "ok", "detail": f"Conectado ({db_ms} ms)"}
        )
    except Exception as exc:
        integrations.append(
            {"name": "PostgreSQL / Banco", "status": "error", "detail": f"Falha de conexão: {exc}"}
        )

    # 2. Redis Cache / Buffer
    redis_url = (getattr(settings, "REDIS_URL", "") or "").strip()
    if not redis_url:
        integrations.append(
            {"name": "Redis Cache / Buffer", "status": "warning", "detail": "Não configurado (modo memória local)"}
        )
    else:
        try:
            import redis

            r_t0 = time.perf_counter()
            r_client = redis.Redis.from_url(redis_url, socket_connect_timeout=2, socket_timeout=2)
            r_client.ping()
            r_ms = round((time.perf_counter() - r_t0) * 1000.0, 2)
            integrations.append(
                {"name": "Redis Cache / Buffer", "status": "ok", "detail": f"Conectado ({r_ms} ms)"}
            )
        except Exception:
            integrations.append(
                {"name": "Redis Cache / Buffer", "status": "error", "detail": "REDIS_URL configurada, mas sem resposta"}
            )

    # 3. Backblaze B2 Storage
    b2_ok = bool(
        (getattr(settings, "BACKBLAZE_KEY_ID", "") or "").strip()
        and (getattr(settings, "BACKBLAZE_APPLICATION_KEY", "") or "").strip()
        and (getattr(settings, "BACKBLAZE_BUCKET_NAME", "") or "").strip()
    )
    integrations.append(
        {
            "name": "Backblaze B2 Storage",
            "status": "ok" if b2_ok else "warning",
            "detail": "Credenciais B2 configuradas" if b2_ok else "Credenciais B2 ausentes (fallback local)",
        }
    )

    # 4. Provedor de E-mail (Brevo)
    brevo_ok = bool((getattr(settings, "BREVO_API_KEY", "") or "").strip())
    integrations.append(
        {
            "name": "Provedor de E-mail (Brevo)",
            "status": "ok" if brevo_ok else "warning",
            "detail": "Chave Brevo configurada" if brevo_ok else "BREVO_API_KEY não configurada",
        }
    )

    # 5. Docker Socket (Logs)
    docker_info = list_smartvsl_containers()
    docker_ok = bool(docker_info.get("docker_available"))
    count_c = len(docker_info.get("containers") or [])
    integrations.append(
        {
            "name": "Docker Socket (Logs)",
            "status": "ok" if docker_ok else "warning",
            "detail": f"Conectado ({count_c} contêineres)" if docker_ok else "Socket somente leitura não montado",
        }
    )

    return integrations


def _simulate_db_write_with_rollback(db: Session, sample_video_id: Optional[str]) -> dict[str, Any]:
    """Testa integridade de escrita dentro de savepoint e executa rollback imediato sem alterar dados reais."""
    t0 = time.perf_counter()
    try:
        savepoint = db.begin_nested()
        try:
            if sample_video_id:
                probe = VideoAnalytics(
                    video_id=sample_video_id,
                    event_type="audit_probe",
                    session_id="__audit_rollback_probe__",
                    watch_time_seconds=0,
                )
                db.add(probe)
                db.flush()
            else:
                db.execute(text("SELECT 1"))
        finally:
            savepoint.rollback()
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return {"ok": True, "duration_ms": elapsed_ms, "detail": f"OK ({elapsed_ms} ms)"}
    except Exception as exc:
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        logger.error(f"Falha na simulação de escrita com rollback na auditoria: {exc}")
        return {"ok": False, "duration_ms": elapsed_ms, "detail": f"Falha: {exc}"}


def run_system_health_audit(
    db: Session,
    *,
    triggered_by_user_id: Optional[str] = None,
    trigger_type: str = "manual",
    video_id: Optional[str] = None,
    check_media_urls: bool = True,
    simulate_db_write: bool = True,
) -> SystemHealthAudit:
    """Executa auditoria completa do backend (SQL profiler, vídeos, integrações e rollback seguro)."""
    started = time.perf_counter()
    issues: list[dict[str, Any]] = []
    video_perf: list[dict[str, Any]] = []
    ttfb_samples: list[float] = []

    all_query_times_ms: list[float] = []
    total_sql_queries = 0

    # 1. Profiler da listagem principal de vídeos
    with _sql_profiler(db) as list_stats:
        query = db.query(Video).order_by(Video.created_at.desc())
        if video_id:
            query = query.filter(Video.id == video_id)
        videos = query.all()

    vitrine_ms = round(list_stats["total_ms"], 2)
    total_sql_queries += list_stats["queries"]
    if list_stats["queries"] > 0:
        all_query_times_ms.append(list_stats["total_ms"])

    scope_label = videos[0].title if (video_id and videos) else "Todos os vídeos"
    videos_checked = len(videos)
    videos_healthy = 0

    # 2. Auditoria individual por vídeo + profiler SQL
    for vid in videos:
        with _sql_profiler(db) as v_stats:
            analytics_count = (
                db.query(func.count(VideoAnalytics.id))
                .filter(VideoAnalytics.video_id == vid.id)
                .scalar()
                or 0
            )
            leads_count = (
                db.query(func.count(VideoLead.id))
                .filter(VideoLead.video_id == vid.id)
                .scalar()
                or 0
            )

        v_ms = round(v_stats["total_ms"], 2)
        total_sql_queries += v_stats["queries"]
        if v_stats["queries"] > 0:
            all_query_times_ms.append(v_stats["total_ms"])

        vid_has_error = False
        if not (vid.video_url or "").strip():
            vid_has_error = True
            issues.append(
                {
                    "severity": "error",
                    "category": "Vídeos & Mídias",
                    "section": vid.title or vid.id,
                    "video_id": vid.id,
                    "video_title": vid.title or "Sem título",
                    "message": f"O vídeo '{vid.title}' está sem URL de mídia configurada.",
                    "recommendation": "Edite o vídeo e faça upload do arquivo ou informe uma URL válida de CDN/S3.",
                }
            )
        elif check_media_urls:
            ok_media, ttfb, err_msg = _probe_media_url(vid.video_url)
            if ttfb is not None:
                ttfb_samples.append(ttfb)
            if not ok_media:
                vid_has_error = True
                issues.append(
                    {
                        "severity": "error",
                        "category": "Vídeos & Mídias",
                        "section": vid.title or vid.id,
                        "video_id": vid.id,
                        "video_title": vid.title or "Sem título",
                        "message": f"Mídia inacessível em '{vid.title}': {err_msg}",
                        "recommendation": "Verifique se o arquivo existe no Backblaze B2/CDN ou reenvie o vídeo.",
                    }
                )

        if check_media_urls and (vid.thumbnail_url or "").strip():
            ok_thumb, thumb_ttfb, thumb_err = _probe_media_url(vid.thumbnail_url)
            if thumb_ttfb is not None:
                ttfb_samples.append(thumb_ttfb)
            if not ok_thumb:
                issues.append(
                    {
                        "severity": "warning",
                        "category": "Vídeos & Mídias",
                        "section": vid.title or vid.id,
                        "video_id": vid.id,
                        "video_title": vid.title or "Sem título",
                        "message": f"Thumbnail inacessível em '{vid.title}': {thumb_err}",
                        "recommendation": "Reenvie a imagem de capa (thumbnail) nas configurações do vídeo.",
                    }
                )

        if not vid_has_error:
            videos_healthy += 1

        video_perf.append(
            {
                "video_id": vid.id,
                "title": vid.title or "Sem título",
                "analytics_count": int(analytics_count),
                "leads_count": int(leads_count),
                "db_ms": v_ms,
                "sql_queries": v_stats["queries"],
                "status": _classify_latency(v_ms),
            }
        )

    # 3. Simulação segura no banco (savepoint + rollback)
    sample_vid_id = videos[0].id if videos else None
    sim_result = (
        _simulate_db_write_with_rollback(db, sample_vid_id)
        if simulate_db_write
        else {"ok": True, "duration_ms": 0.0, "detail": "Não executada"}
    )
    if simulate_db_write and not sim_result["ok"]:
        issues.append(
            {
                "severity": "error",
                "category": "Banco de Dados",
                "section": "Simulação de Escrita",
                "message": f"A simulação de escrita com rollback falhou: {sim_result['detail']}",
                "recommendation": "Verifique permissões de escrita, locks ou espaço em disco no PostgreSQL.",
            }
        )

    # 4. Verificações de Usuários, Backups e MCP
    total_users = db.query(func.count(User.id)).scalar() or 0
    super_admins = db.query(func.count(User.id)).filter(User.is_super_admin.is_(True)).scalar() or 0
    active_invites = db.query(func.count(UserInvite.id)).filter(UserInvite.is_used.is_(False)).scalar() or 0
    total_backups = db.query(func.count(BackupRecord.id)).scalar() or 0
    schedule = db.query(BackupSchedule).first()
    active_mcp_tokens = (
        db.query(func.count(McpAccessToken.id)).filter(McpAccessToken.revoked_at.is_(None)).scalar() or 0
    )

    if super_admins != 1:
        issues.append(
            {
                "severity": "warning",
                "category": "Segurança & Acesso",
                "section": "Gestão de Usuários",
                "message": f"Encontrados {super_admins} registros de Super Admin (esperado: 1).",
                "recommendation": "Verifique SUPER_ADMIN_EMAIL no .env e reinicie o backend para sincronizar.",
            }
        )

    # 5. Saúde das Integrações
    integrations = _check_integrations(db)
    for integ in integrations:
        if integ["status"] == "error":
            issues.append(
                {
                    "severity": "error",
                    "category": "Integrações",
                    "section": integ["name"],
                    "message": integ["detail"],
                    "recommendation": f"Revise as credenciais e conectividade de {integ['name']} no ambiente.",
                }
            )
        elif integ["status"] == "warning":
            issues.append(
                {
                    "severity": "warning",
                    "category": "Integrações",
                    "section": integ["name"],
                    "message": integ["detail"],
                    "recommendation": f"Configure {integ['name']} no .env para habilitar o recurso completo em produção.",
                }
            )

    # 6. Checklist estruturado
    checklist = [
        {
            "key": "videos_media",
            "title": "Vídeos, Mídias e Thumbnails",
            "status": "error" if videos_healthy < videos_checked else "ok",
            "detail": f"{videos_healthy}/{videos_checked} vídeos saudáveis",
        },
        {
            "key": "db_simulation",
            "title": "Simulação no Banco (Rollback)",
            "status": "ok" if sim_result["ok"] else "error",
            "detail": sim_result["detail"],
        },
        {
            "key": "users_invites",
            "title": "Usuários, Convites & Permissões",
            "status": "ok" if super_admins == 1 else "warning",
            "detail": f"{total_users} usuário(s) · {active_invites} convite(s) aberto(s)",
        },
        {
            "key": "integrations",
            "title": "Integrações (DB, Redis, B2, Brevo, Docker)",
            "status": (
                "error"
                if any(i["status"] == "error" for i in integrations)
                else "warning"
                if any(i["status"] == "warning" for i in integrations)
                else "ok"
            ),
            "detail": f"{sum(1 for i in integrations if i['status'] == 'ok')}/{len(integrations)} serviços ativos",
        },
        {
            "key": "backups",
            "title": "Backup Automático & Retenção",
            "status": "ok" if (schedule and schedule.is_active) or total_backups > 0 else "warning",
            "detail": f"{total_backups} backup(s) · rotina {'ativa' if (schedule and schedule.is_active) else 'inativa'}",
        },
        {
            "key": "mcp_server",
            "title": "Servidor MCP & Tokens",
            "status": "ok",
            "detail": f"{active_mcp_tokens} token(s) ativo(s)",
        },
    ]

    error_count = sum(1 for i in issues if i["severity"] == "error")
    warning_count = sum(1 for i in issues if i["severity"] == "warning")
    overall_status = "critical" if error_count > 0 else ("warning" if warning_count > 0 else "ok")

    avg_db_ms = round(sum(all_query_times_ms) / len(all_query_times_ms), 2) if all_query_times_ms else vitrine_ms
    max_db_ms = round(max(all_query_times_ms), 2) if all_query_times_ms else vitrine_ms
    avg_ttfb_ms = round(sum(ttfb_samples) / len(ttfb_samples), 2) if ttfb_samples else 0.0
    duration_ms = round((time.perf_counter() - started) * 1000.0, 2)

    perf_metrics = {
        "vitrine_ms": vitrine_ms,
        "avg_ttfb_ms": avg_ttfb_ms,
        "simulation": sim_result,
        "video_perf": video_perf,
        "integrations": integrations,
        "checklist": checklist,
        "ui_audit": None,
    }

    record = SystemHealthAudit(
        trigger_type=trigger_type,
        scope_label=scope_label,
        status=overall_status,
        triggered_by_user_id=triggered_by_user_id,
        duration_ms=duration_ms,
        videos_checked=videos_checked,
        videos_healthy=videos_healthy,
        error_count=error_count,
        warning_count=warning_count,
        avg_db_query_ms=avg_db_ms,
        max_db_query_ms=max_db_ms,
        total_sql_queries=total_sql_queries,
        issues_json=issues,
        perf_metrics_json=perf_metrics,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    logger.info(
        f"Auditoria #{record.id} concluída (status={record.status}, erros={error_count}, avisos={warning_count}, tempo={duration_ms}ms)."
    )
    return record


def attach_ui_audit_report(db: Session, audit_id: int, ui_report: dict[str, Any]) -> Optional[SystemHealthAudit]:
    """Anexa o relatório da varredura dinâmica de telas e botões ao registro de auditoria e recalcula o status."""
    record = db.query(SystemHealthAudit).filter(SystemHealthAudit.id == audit_id).first()
    if not record:
        return None

    perf = dict(record.perf_metrics_json or {})
    issues = list(record.issues_json or [])

    # Remove issues anteriores de UI caso seja reanexado
    issues = [i for i in issues if i.get("category") != "Telas & Botões (UI)"]

    sections = ui_report.get("sections") or []
    total_sections = len(sections)
    ok_sections = sum(1 for s in sections if s.get("status") == "ok")
    total_buttons = sum(int(s.get("buttons_tested") or 0) for s in sections)
    total_ui_errors = 0

    for sec in sections:
        for err in sec.get("errors") or []:
            total_ui_errors += 1
            issues.append(
                {
                    "severity": "error",
                    "category": "Telas & Botões (UI)",
                    "section": sec.get("label") or sec.get("id") or "Tela",
                    "message": str(err),
                    "recommendation": "Inspecione o console do navegador e o endpoint correspondente a esta tela.",
                }
            )

    perf["ui_audit"] = ui_report

    checklist = [c for c in (perf.get("checklist") or []) if c.get("key") != "ui_audit"]
    checklist.append(
        {
            "key": "ui_audit",
            "title": "Telas & Botões da Barra Lateral (UI)",
            "status": "ok" if total_ui_errors == 0 else "error",
            "detail": f"{ok_sections}/{total_sections} telas OK · {total_buttons} botões testados",
        }
    )
    perf["checklist"] = checklist

    error_count = sum(1 for i in issues if i.get("severity") == "error")
    warning_count = sum(1 for i in issues if i.get("severity") == "warning")
    overall_status = "critical" if error_count > 0 else ("warning" if warning_count > 0 else "ok")

    record.perf_metrics_json = perf
    record.issues_json = issues
    record.error_count = error_count
    record.warning_count = warning_count
    record.status = overall_status
    db.commit()
    db.refresh(record)
    return record


def serialize_audit_record(record: SystemHealthAudit) -> dict[str, Any]:
    return {
        "id": record.id,
        "trigger_type": record.trigger_type,
        "scope_label": record.scope_label,
        "status": record.status,
        "triggered_by_user_id": record.triggered_by_user_id,
        "duration_ms": round(float(record.duration_ms or 0.0), 2),
        "videos_checked": int(record.videos_checked or 0),
        "videos_healthy": int(record.videos_healthy or 0),
        "error_count": int(record.error_count or 0),
        "warning_count": int(record.warning_count or 0),
        "avg_db_query_ms": round(float(record.avg_db_query_ms or 0.0), 2),
        "max_db_query_ms": round(float(record.max_db_query_ms or 0.0), 2),
        "total_sql_queries": int(record.total_sql_queries or 0),
        "issues": record.issues_json or [],
        "perf_metrics": record.perf_metrics_json or {},
        "created_at": record.created_at.isoformat() if record.created_at else None,
        "created_at_brt": format_brt_datetime(record.created_at),
    }
