import ipaddress
import logging
import os
import socket
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from urllib.parse import urlparse

import httpx
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.infra import InfraAlertConfig, InfraDailyPeak

try:
    import psutil
except ImportError:  # pragma: no cover
    psutil = None  # type: ignore

try:
    from zoneinfo import ZoneInfo

    BRT_TZ = ZoneInfo("America/Sao_Paulo")
except Exception:  # pragma: no cover
    BRT_TZ = timezone(timedelta(hours=-3))

logger = logging.getLogger("projetovturb.infra")


def get_now_brt() -> datetime:
    return datetime.now(BRT_TZ)


def format_brt_datetime(dt: Optional[datetime]) -> Optional[str]:
    if not dt:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(BRT_TZ).strftime("%d/%m/%Y %H:%M:%S")


def format_bytes_human(num_bytes: int) -> str:
    if num_bytes < 1024:
        return f"{num_bytes} B"
    kb = num_bytes / 1024
    if kb < 1024:
        return f"{kb:.1f} KB"
    mb = kb / 1024
    if mb < 1024:
        return f"{mb:.0f} MB" if mb >= 10 else f"{mb:.1f} MB"
    gb = mb / 1024
    return f"{gb:.2f} GB"


def validate_webhook_url(url: str) -> str:
    """Valida URL de webhook contra SSRF: exige http(s) e bloqueia IPs privados/loopback/metadata."""
    cleaned = (url or "").strip()
    if not cleaned:
        return ""
    if len(cleaned) > 500:
        raise ValueError("A URL do Webhook deve ter no máximo 500 caracteres.")

    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("A URL do Webhook deve iniciar com http:// ou https:// e possuir domínio válido.")

    host = parsed.hostname.strip().lower()
    if host in ("localhost", "localhost.localdomain") or host.endswith(".local"):
        raise ValueError("URLs locais (localhost) não são permitidas por segurança.")

    def _check_ip(ip_str: str) -> None:
        ip_obj = ipaddress.ip_address(ip_str)
        if (
            ip_obj.is_private
            or ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_multicast
            or ip_obj.is_reserved
            or ip_obj.is_unspecified
        ):
            raise ValueError("Endereços IP privados, locais ou de metadados de nuvem não são permitidos.")

    try:
        _check_ip(host)
    except ValueError as exc:
        # Se for realmente IP inválido de rede privada, propaga; se for hostname, resolve DNS
        if "não são permitidos" in str(exc):
            raise
        try:
            infos = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80))
            for info in infos:
                _check_ip(info[4][0])
        except socket.gaierror:
            # Permite salvar domínio mesmo se DNS temporariamente indisponível em ambiente isolado
            pass

    return cleaned


def get_or_create_alert_config(db: Session) -> InfraAlertConfig:
    config = db.query(InfraAlertConfig).filter(InfraAlertConfig.id == 1).first()
    if not config:
        config = InfraAlertConfig(
            id=1,
            pool_alert_enabled=True,
            pool_threshold_percent=75,
            ram_alert_enabled=True,
            ram_threshold_percent=80,
            cpu_alert_enabled=True,
            cpu_threshold_percent=85,
            cooldown_minutes=15,
            webhook_url=None,
        )
        db.add(config)
        db.commit()
        db.refresh(config)
    return config


def _collect_hardware_metrics() -> dict[str, Any]:
    if psutil is None:
        return {
            "ram_used_gb": 0.0,
            "ram_total_gb": 0.0,
            "ram_free_gb": 0.0,
            "ram_percent": 0.0,
            "api_container_ram_mb": 0.0,
            "cpu_percent": 0.0,
            "cpu_cores": os.cpu_count() or 1,
        }

    vm = psutil.virtual_memory()
    ram_total_gb = round(vm.total / (1024**3), 2)
    ram_used_gb = round((vm.total - vm.available) / (1024**3), 2)
    ram_free_gb = round(vm.available / (1024**3), 2)
    ram_percent = round(float(vm.percent), 1)

    try:
        api_ram_mb = round(psutil.Process(os.getpid()).memory_info().rss / (1024**2), 1)
    except Exception:
        api_ram_mb = 0.0

    cpu_percent = round(float(psutil.cpu_percent(interval=0.05)), 1)
    cpu_cores = psutil.cpu_count(logical=True) or os.cpu_count() or 1

    return {
        "ram_used_gb": ram_used_gb,
        "ram_total_gb": ram_total_gb,
        "ram_free_gb": ram_free_gb,
        "ram_percent": ram_percent,
        "api_container_ram_mb": api_ram_mb,
        "cpu_percent": cpu_percent,
        "cpu_cores": int(cpu_cores),
    }


def _collect_database_metrics(db: Session) -> dict[str, Any]:
    workers = max(1, int(getattr(settings, "UVICORN_WORKERS", 1) or 1))
    pool_per_worker = max(1, int(getattr(settings, "DB_POOL_SIZE", 5) or 5))
    overflow_per_worker = max(0, int(getattr(settings, "DB_MAX_OVERFLOW", 5) or 5))

    pool_base_total = workers * pool_per_worker
    overflow_total = workers * overflow_per_worker
    max_simultaneous = pool_base_total + overflow_total

    project_active = 1
    project_idle = 0
    project_total = 1
    global_total = 1
    global_active = 1
    global_idle = 0
    project_db_bytes = 0
    cluster_db_bytes = 0
    database_name = "sqlite"

    dialect = db.bind.dialect.name if db.bind is not None else "postgresql"
    if dialect == "postgresql":
        try:
            row = db.execute(
                text(
                    """
                    SELECT
                        current_database() AS db_name,
                        pg_database_size(current_database()) AS db_bytes,
                        (SELECT COALESCE(SUM(pg_database_size(datname)), 0) FROM pg_database WHERE datistemplate = false) AS cluster_bytes
                    """
                )
            ).mappings().first()
            if row:
                database_name = str(row["db_name"] or "postgresql")
                project_db_bytes = int(row["db_bytes"] or 0)
                cluster_db_bytes = int(row["cluster_bytes"] or project_db_bytes)

            conn_row = db.execute(
                text(
                    """
                    SELECT
                        COUNT(*) FILTER (WHERE datname = current_database()) AS proj_total,
                        COUNT(*) FILTER (WHERE datname = current_database() AND state = 'active') AS proj_active,
                        COUNT(*) FILTER (WHERE datname = current_database() AND state = 'idle') AS proj_idle,
                        COUNT(*) AS glob_total,
                        COUNT(*) FILTER (WHERE state = 'active') AS glob_active,
                        COUNT(*) FILTER (WHERE state = 'idle') AS glob_idle
                    FROM pg_stat_activity
                    """
                )
            ).mappings().first()
            if conn_row:
                project_total = int(conn_row["proj_total"] or 0)
                project_active = int(conn_row["proj_active"] or 0)
                project_idle = int(conn_row["proj_idle"] or 0)
                global_total = int(conn_row["glob_total"] or 0)
                global_active = int(conn_row["glob_active"] or 0)
                global_idle = int(conn_row["glob_idle"] or 0)
        except Exception as exc:
            logger.error(f"Erro ao consultar métricas do PostgreSQL: {exc}")

    pool_percent = round((project_active / max_simultaneous) * 100.0, 1) if max_simultaneous > 0 else 0.0

    return {
        "database_name": database_name,
        "pool_active": project_active,
        "pool_idle": project_idle,
        "pool_project_open": project_total,
        "pool_max_simultaneous": max_simultaneous,
        "pool_percent": pool_percent,
        "uvicorn_workers": workers,
        "pool_base_total": pool_base_total,
        "pool_base_per_worker": pool_per_worker,
        "overflow_total": overflow_total,
        "overflow_per_worker": overflow_per_worker,
        "global_connections_total": global_total,
        "global_connections_active": global_active,
        "global_connections_idle": global_idle,
        "project_size_bytes": project_db_bytes,
        "project_size_human": format_bytes_human(project_db_bytes),
        "cluster_size_bytes": cluster_db_bytes,
        "cluster_size_human": format_bytes_human(cluster_db_bytes),
    }


def _update_daily_peaks(
    db: Session,
    ram_percent: float,
    ram_used_gb: float,
    cpu_percent: float,
    pool_active: int,
    pool_percent: float,
) -> InfraDailyPeak:
    now_utc = datetime.now(timezone.utc)
    today_brt = get_now_brt().strftime("%Y-%m-%d")

    peak = db.query(InfraDailyPeak).filter(InfraDailyPeak.peak_date == today_brt).first()
    if not peak:
        peak = InfraDailyPeak(
            peak_date=today_brt,
            max_ram_percent=ram_percent,
            max_ram_used_gb=ram_used_gb,
            max_ram_at=now_utc,
            max_cpu_percent=cpu_percent,
            max_cpu_at=now_utc,
            max_pool_active=pool_active,
            max_pool_percent=pool_percent,
            max_pool_at=now_utc,
        )
        db.add(peak)
        db.commit()
        db.refresh(peak)
        return peak

    changed = False
    if ram_percent >= (peak.max_ram_percent or 0.0):
        if ram_percent > (peak.max_ram_percent or 0.0) or peak.max_ram_at is None:
            peak.max_ram_percent = ram_percent
            peak.max_ram_used_gb = ram_used_gb
            peak.max_ram_at = now_utc
            changed = True

    if cpu_percent >= (peak.max_cpu_percent or 0.0):
        if cpu_percent > (peak.max_cpu_percent or 0.0) or peak.max_cpu_at is None:
            peak.max_cpu_percent = cpu_percent
            peak.max_cpu_at = now_utc
            changed = True

    if pool_active >= (peak.max_pool_active or 0):
        if pool_active > (peak.max_pool_active or 0) or peak.max_pool_at is None:
            peak.max_pool_active = pool_active
            peak.max_pool_percent = pool_percent
            peak.max_pool_at = now_utc
            changed = True

    if changed:
        db.commit()
        db.refresh(peak)
    return peak


def build_universal_webhook_payload(
    *,
    event: str,
    severity: str,
    metric: str,
    value: float,
    threshold: float,
    summary_text: str,
    details: dict[str, Any],
) -> dict[str, Any]:
    """Payload JSON universal compatível com Discord (content), Slack (text), n8n e WhatsApp."""
    timestamp_brt = f"{format_brt_datetime(datetime.now(timezone.utc))} (Horário de Brasília)"
    formatted = f"{summary_text}\nHorário: {timestamp_brt}"
    return {
        "content": formatted,
        "text": formatted,
        "project": "SmartVSL",
        "event": event,
        "severity": severity,
        "metric": metric,
        "value": value,
        "threshold": threshold,
        "timestamp_brt": timestamp_brt,
        "details": details,
    }


def dispatch_webhook(url: str, payload: dict[str, Any]) -> tuple[bool, str]:
    """Envia payload JSON para a URL de webhook validada contra SSRF."""
    validated_url = validate_webhook_url(url)
    if not validated_url:
        return False, "Informe uma URL de Webhook válida antes de testar."

    try:
        with httpx.Client(timeout=5.0, follow_redirects=False) as client:
            resp = client.post(validated_url, json=payload)
            if 200 <= resp.status_code < 300:
                return True, f"Webhook entregue com sucesso (HTTP {resp.status_code})."
            return False, f"O servidor do Webhook respondeu HTTP {resp.status_code}."
    except Exception as exc:
        logger.error(f"Erro ao disparar Webhook de infraestrutura: {exc}")
        return False, "Falha de conexão ao enviar o Webhook. Verifique se a URL está acessível."


def _maybe_dispatch_alerts(
    db: Session,
    config: InfraAlertConfig,
    hw: dict[str, Any],
    db_metrics: dict[str, Any],
) -> None:
    if not (config.webhook_url or "").strip():
        return

    now_utc = datetime.now(timezone.utc)
    cooldown = timedelta(minutes=max(1, config.cooldown_minutes or 15))
    checks = [
        (
            "ram",
            config.ram_alert_enabled,
            hw["ram_percent"],
            float(config.ram_threshold_percent),
            "last_ram_alert_at",
            f"🚨 [SmartVSL] Alerta de Memória RAM: {hw['ram_percent']}% ({hw['ram_used_gb']} GB / {hw['ram_total_gb']} GB) — limite {config.ram_threshold_percent}%.",
        ),
        (
            "cpu",
            config.cpu_alert_enabled,
            hw["cpu_percent"],
            float(config.cpu_threshold_percent),
            "last_cpu_alert_at",
            f"🚨 [SmartVSL] Alerta de CPU: {hw['cpu_percent']}% ({hw['cpu_cores']} vCPUs) — limite {config.cpu_threshold_percent}%.",
        ),
        (
            "pool",
            config.pool_alert_enabled,
            db_metrics["pool_percent"],
            float(config.pool_threshold_percent),
            "last_pool_alert_at",
            f"🚨 [SmartVSL] Alerta de Conexões do Banco: {db_metrics['pool_active']}/{db_metrics['pool_max_simultaneous']} ({db_metrics['pool_percent']}%) — limite {config.pool_threshold_percent}%.",
        ),
    ]

    updated = False
    for metric_name, enabled, value, threshold, last_col, summary in checks:
        if not enabled or value < threshold:
            continue
        last_sent = getattr(config, last_col)
        if last_sent is not None:
            if last_sent.tzinfo is None:
                last_sent = last_sent.replace(tzinfo=timezone.utc)
            if (now_utc - last_sent) < cooldown:
                continue

        payload = build_universal_webhook_payload(
            event="infra_alert",
            severity="critical" if value >= 90 else "warning",
            metric=metric_name,
            value=value,
            threshold=threshold,
            summary_text=summary,
            details={"hardware": hw, "database": db_metrics},
        )
        ok, msg = dispatch_webhook(config.webhook_url, payload)
        if ok:
            setattr(config, last_col, now_utc)
            updated = True
            logger.info(f"Alerta de infraestrutura ({metric_name}) enviado via Webhook.")
        else:
            logger.warning(f"Falha ao enviar alerta de infraestrutura ({metric_name}): {msg}")

    if updated:
        db.commit()


def collect_infra_snapshot(db: Session, evaluate_alerts: bool = True) -> dict[str, Any]:
    """Coleta snapshot completo de hardware, PostgreSQL, picos diários (BRT) e status de alertas."""
    config = get_or_create_alert_config(db)
    hw = _collect_hardware_metrics()
    db_metrics = _collect_database_metrics(db)
    peak = _update_daily_peaks(
        db=db,
        ram_percent=hw["ram_percent"],
        ram_used_gb=hw["ram_used_gb"],
        cpu_percent=hw["cpu_percent"],
        pool_active=db_metrics["pool_active"],
        pool_percent=db_metrics["pool_percent"],
    )

    if evaluate_alerts:
        _maybe_dispatch_alerts(db, config, hw, db_metrics)

    webhook_active = bool(
        (config.webhook_url or "").strip()
        and (config.pool_alert_enabled or config.ram_alert_enabled or config.cpu_alert_enabled)
    )

    return {
        "hardware": hw,
        "database": db_metrics,
        "peaks_today": {
            "peak_date": peak.peak_date,
            "max_ram_percent": round(float(peak.max_ram_percent or 0.0), 1),
            "max_ram_used_gb": round(float(peak.max_ram_used_gb or 0.0), 2),
            "max_ram_at_brt": format_brt_datetime(peak.max_ram_at),
            "max_cpu_percent": round(float(peak.max_cpu_percent or 0.0), 1),
            "max_cpu_at_brt": format_brt_datetime(peak.max_cpu_at),
            "max_pool_active": int(peak.max_pool_active or 0),
            "max_pool_percent": round(float(peak.max_pool_percent or 0.0), 1),
            "max_pool_at_brt": format_brt_datetime(peak.max_pool_at),
        },
        "alerts_summary": {
            "webhook_active": webhook_active,
            "pool_alert_enabled": bool(config.pool_alert_enabled),
            "pool_threshold_percent": int(config.pool_threshold_percent),
            "ram_alert_enabled": bool(config.ram_alert_enabled),
            "ram_threshold_percent": int(config.ram_threshold_percent),
            "cpu_alert_enabled": bool(config.cpu_alert_enabled),
            "cpu_threshold_percent": int(config.cpu_threshold_percent),
            "cooldown_minutes": int(config.cooldown_minutes),
            "webhook_url": config.webhook_url or "",
        },
        "collected_at_brt": format_brt_datetime(datetime.now(timezone.utc)),
    }
