import logging
import math
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.users import require_strict_super_admin
from app.core.database import get_db
from app.models.system_audit import SystemHealthAudit
from app.models.user import User
from app.services.system_health_audit_service import (
    attach_ui_audit_report,
    run_system_health_audit,
    serialize_audit_record,
)

logger = logging.getLogger("projetovturb.system_audit")
router = APIRouter(prefix="/server/audit", tags=["Auditoria da Plataforma"])


class RunAuditRequest(BaseModel):
    video_id: Optional[str] = Field(default=None, max_length=64)
    check_media_urls: bool = True
    simulate_db_write: bool = True


class UiAuditSectionPayload(BaseModel):
    id: str = Field(..., min_length=1, max_length=100)
    label: str = Field(..., min_length=1, max_length=150)
    buttons_tested: int = Field(default=0, ge=0, le=500)
    duration_ms: float = Field(default=0.0, ge=0.0)
    status: str = Field(default="ok", pattern="^(ok|error)$")
    errors: list[str] = Field(default_factory=list, max_length=100)


class UiAuditReportPayload(BaseModel):
    duration_ms: float = Field(default=0.0, ge=0.0)
    total_sections: int = Field(default=0, ge=0)
    ok_sections: int = Field(default=0, ge=0)
    total_buttons_tested: int = Field(default=0, ge=0)
    sections: list[UiAuditSectionPayload] = Field(default_factory=list, max_length=100)


class PaginatedAuditHistoryResponse(BaseModel):
    items: list[dict[str, Any]]
    total: int
    page: int
    limit: int
    total_pages: int


@router.post("/run", status_code=status.HTTP_201_CREATED)
def run_platform_audit(
    payload: RunAuditRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_strict_super_admin),
) -> dict[str, Any]:
    """Executa auditoria manual de integridade, SQL profiler e integrações (exclusivo Super Admin)."""
    record = run_system_health_audit(
        db,
        triggered_by_user_id=current_user.id,
        trigger_type="manual",
        video_id=(payload.video_id or "").strip() or None,
        check_media_urls=payload.check_media_urls,
        simulate_db_write=payload.simulate_db_write,
    )
    return serialize_audit_record(record)


@router.patch("/history/{audit_id}/ui-audit")
def attach_ui_audit(
    audit_id: int,
    payload: UiAuditReportPayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_strict_super_admin),
) -> dict[str, Any]:
    """Anexa o relatório da varredura dinâmica de telas e botões a uma auditoria existente (exclusivo Super Admin)."""
    updated = attach_ui_audit_report(db, audit_id, payload.model_dump())
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Registro de auditoria não encontrado.",
        )
    return serialize_audit_record(updated)


@router.get("/history", response_model=PaginatedAuditHistoryResponse)
def get_audit_history(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_strict_super_admin),
):
    """Lista histórico paginado de auditorias (ORDER BY created_at DESC, id DESC)."""
    query = db.query(SystemHealthAudit)
    total = query.count()
    total_pages = max(1, math.ceil(total / limit)) if total > 0 else 1

    records = (
        query.order_by(SystemHealthAudit.created_at.desc(), SystemHealthAudit.id.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )
    return PaginatedAuditHistoryResponse(
        items=[serialize_audit_record(r) for r in records],
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages,
    )


@router.delete("/history/{audit_id}")
def delete_audit_record(
    audit_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_strict_super_admin),
) -> dict[str, str]:
    """Remove um registro do histórico de auditorias (exclusivo Super Admin)."""
    record = db.query(SystemHealthAudit).filter(SystemHealthAudit.id == audit_id).first()
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Registro de auditoria não encontrado.",
        )
    db.delete(record)
    db.commit()
    logger.info(f"Auditoria #{audit_id} removida por {current_user.email}")
    return {"detail": f"Auditoria #{audit_id} excluída com sucesso."}
