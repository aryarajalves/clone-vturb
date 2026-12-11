import logging
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.users import require_strict_super_admin
from app.core.database import get_db
from app.models.user import User
from app.services.infra_monitor import (
    build_universal_webhook_payload,
    collect_infra_snapshot,
    dispatch_webhook,
    get_or_create_alert_config,
    validate_webhook_url,
)

logger = logging.getLogger("projetovturb.infra")
router = APIRouter(prefix="/server/infra", tags=["Infraestrutura e Recursos"])


class InfraAlertConfigUpdate(BaseModel):
    pool_alert_enabled: bool = True
    pool_threshold_percent: int = Field(default=75, ge=20, le=95)
    ram_alert_enabled: bool = True
    ram_threshold_percent: int = Field(default=80, ge=50, le=95)
    cpu_alert_enabled: bool = True
    cpu_threshold_percent: int = Field(default=85, ge=50, le=95)
    cooldown_minutes: int = Field(default=15, ge=1, le=1440)
    webhook_url: Optional[str] = Field(default="", max_length=500)


class InfraAlertConfigResponse(BaseModel):
    webhook_active: bool
    pool_alert_enabled: bool
    pool_threshold_percent: int
    ram_alert_enabled: bool
    ram_threshold_percent: int
    cpu_alert_enabled: bool
    cpu_threshold_percent: int
    cooldown_minutes: int
    webhook_url: str


class WebhookTestRequest(BaseModel):
    webhook_url: Optional[str] = Field(default=None, max_length=500)


class WebhookTestResponse(BaseModel):
    success: bool
    message: str


@router.get("/metrics")
def get_infra_metrics(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_strict_super_admin),
) -> dict[str, Any]:
    """Retorna métricas de RAM, CPU, conexões/tamanho do PostgreSQL e picos do dia (exclusivo Super Admin)."""
    return collect_infra_snapshot(db, evaluate_alerts=True)


@router.get("/alerts", response_model=InfraAlertConfigResponse)
def get_infra_alert_config(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_strict_super_admin),
):
    """Retorna a configuração de alertas e webhook de infraestrutura (exclusivo Super Admin)."""
    config = get_or_create_alert_config(db)
    webhook_active = bool(
        (config.webhook_url or "").strip()
        and (config.pool_alert_enabled or config.ram_alert_enabled or config.cpu_alert_enabled)
    )
    return InfraAlertConfigResponse(
        webhook_active=webhook_active,
        pool_alert_enabled=bool(config.pool_alert_enabled),
        pool_threshold_percent=int(config.pool_threshold_percent),
        ram_alert_enabled=bool(config.ram_alert_enabled),
        ram_threshold_percent=int(config.ram_threshold_percent),
        cpu_alert_enabled=bool(config.cpu_alert_enabled),
        cpu_threshold_percent=int(config.cpu_threshold_percent),
        cooldown_minutes=int(config.cooldown_minutes),
        webhook_url=config.webhook_url or "",
    )


@router.put("/alerts", response_model=InfraAlertConfigResponse)
def update_infra_alert_config(
    payload: InfraAlertConfigUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_strict_super_admin),
):
    """Atualiza limites de alerta (Pool, RAM, CPU), cooldown e URL do Webhook (exclusivo Super Admin)."""
    try:
        validated_url = validate_webhook_url(payload.webhook_url or "")
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    config = get_or_create_alert_config(db)
    config.pool_alert_enabled = payload.pool_alert_enabled
    config.pool_threshold_percent = payload.pool_threshold_percent
    config.ram_alert_enabled = payload.ram_alert_enabled
    config.ram_threshold_percent = payload.ram_threshold_percent
    config.cpu_alert_enabled = payload.cpu_alert_enabled
    config.cpu_threshold_percent = payload.cpu_threshold_percent
    config.cooldown_minutes = payload.cooldown_minutes
    config.webhook_url = validated_url or None
    db.commit()
    db.refresh(config)

    logger.info(f"Configurações de alertas de infraestrutura atualizadas por {current_user.email}")
    webhook_active = bool(
        (config.webhook_url or "").strip()
        and (config.pool_alert_enabled or config.ram_alert_enabled or config.cpu_alert_enabled)
    )
    return InfraAlertConfigResponse(
        webhook_active=webhook_active,
        pool_alert_enabled=bool(config.pool_alert_enabled),
        pool_threshold_percent=int(config.pool_threshold_percent),
        ram_alert_enabled=bool(config.ram_alert_enabled),
        ram_threshold_percent=int(config.ram_threshold_percent),
        cpu_alert_enabled=bool(config.cpu_alert_enabled),
        cpu_threshold_percent=int(config.cpu_threshold_percent),
        cooldown_minutes=int(config.cooldown_minutes),
        webhook_url=config.webhook_url or "",
    )


@router.post("/alerts/test-webhook", response_model=WebhookTestResponse)
def test_infra_webhook(
    payload: WebhookTestRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_strict_super_admin),
):
    """Dispara uma notificação de teste no formato JSON universal para validar o Webhook configurado."""
    config = get_or_create_alert_config(db)
    target_url = (payload.webhook_url if payload.webhook_url is not None else (config.webhook_url or "")).strip()

    try:
        validated_url = validate_webhook_url(target_url)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    if not validated_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Informe uma URL de Webhook antes de testar.",
        )

    test_payload = build_universal_webhook_payload(
        event="infra_alert_test",
        severity="info",
        metric="test",
        value=0.0,
        threshold=0.0,
        summary_text="✅ [SmartVSL] Teste de Webhook de Infraestrutura realizado com sucesso!",
        details={"triggered_by": current_user.email},
    )
    ok, msg = dispatch_webhook(validated_url, test_payload)
    if not ok:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg)
    return WebhookTestResponse(success=True, message=msg)
