import logging
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.api.users import require_super_admin
from app.core.database import get_db
from app.models.user import User
from app.models.white_label import WhiteLabelSettings
from app.schemas.white_label import WhiteLabelResponse, WhiteLabelUpdateRequest

logger = logging.getLogger("projetovturb.white_label")
router = APIRouter(prefix="/settings/white-label", tags=["Configurações - White Label"])

DEFAULT_BRAND_NAME = "Smart VSL"
ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
MAX_SIZE_BY_TYPE = {
    "logo_icon": 2 * 1024 * 1024,    # 2 MB
    "login_image": 5 * 1024 * 1024,  # 5 MB
}
STATIC_WHITE_LABEL_DIR = Path(__file__).resolve().parent.parent.parent / "static" / "white_label"


def _detect_image_extension(header: bytes) -> str | None:
    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if header.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WEBP":
        return ".webp"
    return None


def _get_or_default(db: Session) -> WhiteLabelResponse:
    row = db.query(WhiteLabelSettings).filter(WhiteLabelSettings.id == 1).first()
    if not row:
        return WhiteLabelResponse(
            brand_name=DEFAULT_BRAND_NAME,
            logo_icon_url=None,
            login_image_url=None,
            updated_at=None,
        )
    return WhiteLabelResponse.model_validate(row)


@router.get("", response_model=WhiteLabelResponse)
def get_white_label_settings(db: Session = Depends(get_db)):
    """Retorna as configurações de marca (endpoint público para tela de login e convite)."""
    return _get_or_default(db)


@router.put("", response_model=WhiteLabelResponse)
def update_white_label_settings(
    payload: WhiteLabelUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin),
):
    """Atualiza nome da plataforma, ícone/logo e imagem da tela de login (Admin e Super Admin)."""
    row = db.query(WhiteLabelSettings).filter(WhiteLabelSettings.id == 1).first()
    now_utc = datetime.now(timezone.utc)
    if not row:
        row = WhiteLabelSettings(
            id=1,
            brand_name=payload.brand_name,
            logo_icon_url=payload.logo_icon_url,
            login_image_url=payload.login_image_url,
            updated_at=now_utc,
        )
        db.add(row)
    else:
        row.brand_name = payload.brand_name
        row.logo_icon_url = payload.logo_icon_url
        row.login_image_url = payload.login_image_url
        row.updated_at = now_utc

    db.commit()
    db.refresh(row)
    logger.info(
        f"White Label atualizado por {current_user.email}: brand_name='{row.brand_name}'"
    )
    return WhiteLabelResponse.model_validate(row)


@router.post("/reset", response_model=WhiteLabelResponse)
def reset_white_label_settings(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin),
):
    """Restaura o White Label para o padrão Smart VSL."""
    row = db.query(WhiteLabelSettings).filter(WhiteLabelSettings.id == 1).first()
    now_utc = datetime.now(timezone.utc)
    if not row:
        row = WhiteLabelSettings(
            id=1,
            brand_name=DEFAULT_BRAND_NAME,
            logo_icon_url=None,
            login_image_url=None,
            updated_at=now_utc,
        )
        db.add(row)
    else:
        row.brand_name = DEFAULT_BRAND_NAME
        row.logo_icon_url = None
        row.login_image_url = None
        row.updated_at = now_utc

    db.commit()
    db.refresh(row)
    logger.info(f"White Label restaurado para padrão por {current_user.email}")
    return WhiteLabelResponse.model_validate(row)


@router.post("/upload")
async def upload_white_label_image(
    file: UploadFile = File(...),
    asset_type: str = Form("login_image"),
    current_user: User = Depends(require_super_admin),
):
    """Faz upload seguro de imagem PNG/JPG/WebP para o White Label (logo_icon ou login_image)."""
    if asset_type not in MAX_SIZE_BY_TYPE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tipo de imagem inválido. Use 'logo_icon' ou 'login_image'.",
        )

    orig_ext = Path(file.filename or "").suffix.lower()
    if orig_ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Formato não permitido. Envie apenas PNG, JPG ou WebP.",
        )

    max_bytes = MAX_SIZE_BY_TYPE[asset_type]
    chunks: list[bytes] = []
    total_bytes = 0
    while True:
        chunk = await file.read(64 * 1024)
        if not chunk:
            break
        total_bytes += len(chunk)
        if total_bytes > max_bytes:
            limit_mb = max_bytes // (1024 * 1024)
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"Arquivo muito grande. O limite máximo é {limit_mb} MB.",
            )
        chunks.append(chunk)

    raw_bytes = b"".join(chunks)
    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Arquivo vazio.",
        )

    detected_ext = _detect_image_extension(raw_bytes[:16])
    if not detected_ext:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Conteúdo de imagem inválido ou corrompido. Envie um PNG, JPG ou WebP válido.",
        )

    STATIC_WHITE_LABEL_DIR.mkdir(parents=True, exist_ok=True)
    safe_filename = f"{asset_type}_{uuid.uuid4().hex}{detected_ext}"
    dest = (STATIC_WHITE_LABEL_DIR / safe_filename).resolve()
    if STATIC_WHITE_LABEL_DIR.resolve() not in dest.parents:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Caminho de destino inválido.")

    dest.write_bytes(raw_bytes)
    url = f"/static/white_label/{safe_filename}"
    logger.info(
        f"Upload White Label ({asset_type}) concluído por {current_user.email}: {safe_filename} ({total_bytes} bytes)"
    )
    return {"url": url, "asset_type": asset_type}
