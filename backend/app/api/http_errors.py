import logging
import math
import re
from typing import Any, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.api.users import require_strict_super_admin
from app.core.database import SessionLocal, get_db
from app.core.rate_limit import get_real_client_ip, limiter
from app.models.http_error import HttpErrorLog
from app.models.user import User
from app.services.infra_monitor import format_brt_datetime

logger = logging.getLogger("projetovturb.http_errors")
router = APIRouter(prefix="/server/http-errors", tags=["Erros HTTP"])

SENSITIVE_QUERY_RE = re.compile(
    r"((?:token|password|senha|api_key|key|secret)=)([^&\s]+)",
    re.IGNORECASE,
)


def _mask_sensitive(text: Optional[str], max_len: int = 500) -> Optional[str]:
    if not text:
        return None
    masked = SENSITIVE_QUERY_RE.sub(r"\1****", text)
    return masked[:max_len]


def record_http_error(
    *,
    method: str,
    path: str,
    query_string: Optional[str],
    status_code: int,
    detail: Optional[str],
    client_ip: Optional[str],
    user_agent: Optional[str],
    duration_ms: float,
) -> None:
    """Persiste silenciosamente qualquer erro HTTP (status >= 400) no banco sem impactar a requisição."""
    db = SessionLocal()
    try:
        entry = HttpErrorLog(
            method=(method or "GET")[:16].upper(),
            path=(path or "/")[:500],
            query_string=_mask_sensitive(query_string, 500),
            status_code=int(status_code),
            detail=_mask_sensitive(detail, 1000),
            client_ip=(client_ip or "")[:100] or None,
            user_agent=(user_agent or "")[:300] or None,
            duration_ms=round(float(duration_ms or 0.0), 2),
        )
        db.add(entry)
        db.commit()
    except Exception as exc:
        db.rollback()
        logger.debug(f"Falha ao registrar HttpErrorLog ({status_code} {path}): {exc}")
    finally:
        db.close()


class HttpErrorItem(BaseModel):
    id: int
    method: str
    path: str
    query_string: Optional[str] = None
    status_code: int
    detail: Optional[str] = None
    client_ip: Optional[str] = None
    user_agent: Optional[str] = None
    duration_ms: float
    created_at: Optional[str] = None
    created_at_brt: Optional[str] = None


class HttpErrorsSummary(BaseModel):
    total_all: int
    count_5xx: int
    count_429: int
    count_4xx: int


class PaginatedHttpErrorsResponse(BaseModel):
    items: list[HttpErrorItem]
    total: int
    page: int
    limit: int
    total_pages: int
    summary: HttpErrorsSummary


@router.get("/", response_model=PaginatedHttpErrorsResponse)
def list_http_errors(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    status_group: str = Query("all", description="Filtro: all, 5xx, 429, 404, 4xx"),
    search: Optional[str] = Query(default=None, max_length=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_strict_super_admin),
):
    """Lista erros HTTP registrados no banco com paginação real e filtros no WHERE (exclusivo Super Admin)."""
    group_clean = (status_group or "all").strip().lower()
    if group_clean not in ("all", "5xx", "429", "404", "4xx"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Filtro de status inválido. Use 'all', '5xx', '429', '404' ou '4xx'.",
        )

    # Resumo global via SQL COUNT
    total_all = db.query(func.count(HttpErrorLog.id)).scalar() or 0
    count_5xx = (
        db.query(func.count(HttpErrorLog.id)).filter(HttpErrorLog.status_code >= 500).scalar() or 0
    )
    count_429 = (
        db.query(func.count(HttpErrorLog.id)).filter(HttpErrorLog.status_code == 429).scalar() or 0
    )
    count_4xx = (
        db.query(func.count(HttpErrorLog.id))
        .filter(HttpErrorLog.status_code >= 400, HttpErrorLog.status_code < 500)
        .scalar()
        or 0
    )

    query = db.query(HttpErrorLog)
    if group_clean == "5xx":
        query = query.filter(HttpErrorLog.status_code >= 500)
    elif group_clean == "429":
        query = query.filter(HttpErrorLog.status_code == 429)
    elif group_clean == "404":
        query = query.filter(HttpErrorLog.status_code == 404)
    elif group_clean == "4xx":
        query = query.filter(HttpErrorLog.status_code >= 400, HttpErrorLog.status_code < 500)

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                HttpErrorLog.path.ilike(pattern),
                HttpErrorLog.detail.ilike(pattern),
                HttpErrorLog.client_ip.ilike(pattern),
                HttpErrorLog.method.ilike(pattern),
            )
        )

    total = query.count()
    total_pages = max(1, math.ceil(total / limit)) if total > 0 else 1

    rows = (
        query.order_by(HttpErrorLog.created_at.desc(), HttpErrorLog.id.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    items = [
        HttpErrorItem(
            id=r.id,
            method=r.method,
            path=r.path,
            query_string=r.query_string,
            status_code=r.status_code,
            detail=r.detail,
            client_ip=r.client_ip,
            user_agent=r.user_agent,
            duration_ms=round(float(r.duration_ms or 0.0), 2),
            created_at=r.created_at.isoformat() if r.created_at else None,
            created_at_brt=format_brt_datetime(r.created_at),
        )
        for r in rows
    ]

    return PaginatedHttpErrorsResponse(
        items=items,
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages,
        summary=HttpErrorsSummary(
            total_all=int(total_all),
            count_5xx=int(count_5xx),
            count_429=int(count_429),
            count_4xx=int(count_4xx),
        ),
    )


class BulkDeleteHttpErrorsRequest(BaseModel):
    ids: list[int] = Field(default_factory=list)
    select_all: bool = False
    excluded_ids: list[int] = Field(default_factory=list)
    status_group: str = Field(default="all", max_length=20)
    search: Optional[str] = Field(default=None, max_length=200)


def _apply_http_error_filters(query, status_group: str, search: Optional[str]):
    group_clean = (status_group or "all").strip().lower()
    if group_clean not in ("all", "5xx", "429", "404", "4xx"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Filtro de status inválido. Use 'all', '5xx', '429', '404' ou '4xx'.",
        )
    if group_clean == "5xx":
        query = query.filter(HttpErrorLog.status_code >= 500)
    elif group_clean == "429":
        query = query.filter(HttpErrorLog.status_code == 429)
    elif group_clean == "404":
        query = query.filter(HttpErrorLog.status_code == 404)
    elif group_clean == "4xx":
        query = query.filter(HttpErrorLog.status_code >= 400, HttpErrorLog.status_code < 500)

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                HttpErrorLog.path.ilike(pattern),
                HttpErrorLog.detail.ilike(pattern),
                HttpErrorLog.client_ip.ilike(pattern),
                HttpErrorLog.method.ilike(pattern),
            )
        )
    return query


@router.post("/bulk-delete")
def bulk_delete_http_errors(
    payload: BulkDeleteHttpErrorsRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_strict_super_admin),
) -> dict[str, Any]:
    """Exclui erros HTTP em massa (por IDs ou seleção global de todas as páginas respeitando filtros)."""
    if payload.select_all:
        query = _apply_http_error_filters(db.query(HttpErrorLog), payload.status_group, payload.search)
        if payload.excluded_ids:
            query = query.filter(~HttpErrorLog.id.in_(payload.excluded_ids))
        deleted_count = query.delete(synchronize_session=False)
    else:
        if not payload.ids:
            return {"deleted_count": 0, "detail": "Nenhum registro selecionado."}
        deleted_count = (
            db.query(HttpErrorLog)
            .filter(HttpErrorLog.id.in_(payload.ids))
            .delete(synchronize_session=False)
        )

    db.commit()
    logger.info(f"{deleted_count} erros HTTP excluídos em massa por {current_user.email}")
    return {
        "deleted_count": int(deleted_count),
        "detail": f"{deleted_count} registro(s) de erro excluído(s) com sucesso.",
    }


@router.delete("/{error_id}")
def delete_http_error(
    error_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_strict_super_admin),
) -> dict[str, Any]:
    """Remove um registro de erro HTTP (exclusivo Super Admin)."""
    row = db.query(HttpErrorLog).filter(HttpErrorLog.id == error_id).first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Registro de erro não encontrado.")
    db.delete(row)
    db.commit()
    return {"detail": f"Erro HTTP #{error_id} removido com sucesso."}


class PlayerClientErrorRequest(BaseModel):
    video_id: str = Field(..., min_length=1, max_length=120)
    error_type: Literal["domain_blocked", "media_error"]
    origin_domain: Optional[str] = Field(None, max_length=255)
    media_code: Optional[int] = Field(None, ge=0, le=99)
    detail: Optional[str] = Field(None, max_length=500)


@router.post("/player-report", status_code=status.HTTP_202_ACCEPTED)
@limiter.limit("120/minute")
def report_player_client_error(
    request: Request,
    payload: PlayerClientErrorRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Registra erros ocorridos no player do visitante (domínio bloqueado ou falha de mídia/rede)."""
    client_ip = get_real_client_ip(request)
    user_agent = (request.headers.get("user-agent") or "")[:300] or None
    origin = (payload.origin_domain or "").strip()[:255]

    if payload.error_type == "domain_blocked":
        status_code = 403
        msg = f"[Player] Domínio bloqueado ({origin or 'desconhecido'}) ao abrir vídeo {payload.video_id}."
    else:
        status_code = 502
        code_info = f"código {payload.media_code}" if payload.media_code is not None else "falha de rede/mídia"
        extra = f" — {payload.detail.strip()}" if payload.detail else ""
        msg = f"[Player] Erro ao carregar vídeo {payload.video_id} ({code_info}){extra}"

    entry = HttpErrorLog(
        method="PLAYER",
        path=f"/embed/{payload.video_id}"[:500],
        query_string=_mask_sensitive(f"origin={origin}" if origin else None, 500),
        status_code=status_code,
        detail=_mask_sensitive(msg, 1000),
        client_ip=(client_ip or "")[:100] or None,
        user_agent=user_agent,
        duration_ms=0.0,
    )
    db.add(entry)
    db.commit()
    logger.warning(f"Erro do player registrado ({status_code}): {msg} [IP={client_ip}]")
    return {"status": "recorded", "status_code": status_code}


@router.delete("/")
def clear_all_http_errors(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_strict_super_admin),
) -> dict[str, Any]:
    """Limpa todo o histórico de erros HTTP registrados (exclusivo Super Admin)."""
    deleted = db.query(HttpErrorLog).delete()
    db.commit()
    logger.info(f"Histórico de erros HTTP limpo ({deleted} registros) por {current_user.email}")
    return {"deleted_count": int(deleted), "detail": f"{deleted} registro(s) de erro removidos com sucesso."}
