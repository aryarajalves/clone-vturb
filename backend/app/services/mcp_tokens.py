import hashlib
import logging
import secrets
from datetime import datetime, timezone, timedelta
from typing import Dict, List, Optional

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.mcp_token import McpAccessToken
from app.models.user import User

logger = logging.getLogger("projetovturb.mcp")

TOKEN_PREFIX = "svsl_"
# Evita uma escrita no banco a cada chamada do MCP: last_used_at só é atualizado após este intervalo
LAST_USED_UPDATE_INTERVAL = timedelta(seconds=60)

# Catálogo oficial de escopos do MCP (ordem usada na interface)
MCP_SCOPES: Dict[str, Dict[str, str]] = {
    "videos:read": {
        "label": "Ver vídeos",
        "description": "Listar vídeos e consultar as configurações completas do player.",
    },
    "videos:write": {
        "label": "Criar e editar vídeos",
        "description": "Criar vídeo por URL, alterar configurações, gerar link de upload e código de incorporação.",
    },
    "videos:delete": {
        "label": "Excluir vídeos",
        "description": "Excluir vídeos de forma permanente (ação destrutiva).",
    },
    "metrics:read": {
        "label": "Ver métricas",
        "description": "Consultar impressões, plays, retenção, CTA e horários de pico por período.",
    },
    "leads:read": {
        "label": "Ver contatos da VSL",
        "description": "Listar os leads (nome, telefone e progresso) que assistiram cada VSL.",
    },
    "users:read": {
        "label": "Ver usuários do painel",
        "description": "Listar quem tem acesso à plataforma (nome, e-mail e perfil, nunca senhas).",
    },
    "users:invite": {
        "label": "Convidar usuários",
        "description": "Gerar links de convite para novos Administradores ou Usuários do painel.",
    },
}


def hash_token(raw_token: str) -> str:
    """Gera o hash SHA-256 do token (tokens têm alta entropia, então SHA-256 é suficiente e indexável)."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_raw_token() -> str:
    return f"{TOKEN_PREFIX}{secrets.token_urlsafe(32)}"


def normalize_scopes(scopes: List[str]) -> List[str]:
    """Remove duplicados, valida contra o catálogo e mantém a ordem oficial."""
    requested = {s.strip() for s in scopes if s and s.strip()}
    invalid = sorted(requested - set(MCP_SCOPES.keys()))
    if invalid:
        raise ValueError(f"Escopos inválidos: {', '.join(invalid)}")
    if not requested:
        raise ValueError("Selecione pelo menos um escopo para o token.")
    return [scope for scope in MCP_SCOPES if scope in requested]


def _as_aware(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def token_status(token: McpAccessToken, now: Optional[datetime] = None) -> str:
    now = now or datetime.now(timezone.utc)
    if token.revoked_at is not None:
        return "revoked"
    expires_at = _as_aware(token.expires_at)
    if expires_at is not None and expires_at <= now:
        return "expired"
    return "active"


def create_mcp_token(
    db: Session,
    name: str,
    scopes: List[str],
    created_by: User,
    expires_in_days: Optional[int] = None,
) -> tuple[McpAccessToken, str]:
    """Cria o token, persiste somente o hash e devolve (registro, token_em_texto_puro)."""
    clean_name = (name or "").strip()
    if not clean_name:
        raise ValueError("Informe um nome para identificar o token.")
    if expires_in_days is not None and expires_in_days <= 0:
        raise ValueError("A validade do token deve ser maior que zero dias.")

    normalized = normalize_scopes(scopes)
    raw_token = generate_raw_token()
    expires_at = (
        datetime.now(timezone.utc) + timedelta(days=expires_in_days) if expires_in_days else None
    )

    record = McpAccessToken(
        name=clean_name[:120],
        token_hash=hash_token(raw_token),
        token_prefix=raw_token[:12],
        scopes=normalized,
        created_by_user_id=created_by.id,
        expires_at=expires_at,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    logger.info(
        f"Token MCP '{record.name}' ({record.token_prefix}…) criado por {created_by.email} "
        f"com escopos {normalized} e expiração {expires_at or 'sem expiração'}"
    )
    return record, raw_token


def is_super_admin_user(user: Optional[User]) -> bool:
    if not user:
        return False
    official_email = settings.SUPER_ADMIN_EMAIL.strip().lower()
    return bool(
        user.is_super_admin
        or user.role == "super_admin"
        or (user.email or "").strip().lower() == official_email
    )


def resolve_active_token(db: Session, raw_token: str) -> Optional[tuple[McpAccessToken, User]]:
    """Valida o token recebido no header e retorna (token, usuário criador) se estiver ativo."""
    if not raw_token or not raw_token.startswith(TOKEN_PREFIX):
        return None

    record = db.query(McpAccessToken).filter(McpAccessToken.token_hash == hash_token(raw_token)).first()
    if not record:
        return None

    now = datetime.now(timezone.utc)
    if token_status(record, now) != "active":
        logger.warning(f"Token MCP {record.token_prefix}… recusado (status: {token_status(record, now)})")
        return None

    # O token age em nome do Super Admin que o criou; se ele perdeu o acesso, o token deixa de valer
    creator = db.query(User).filter(User.id == record.created_by_user_id).first()
    if not is_super_admin_user(creator):
        logger.warning(f"Token MCP {record.token_prefix}… recusado: criador não é mais Super Admin")
        return None

    last_used = _as_aware(record.last_used_at)
    if last_used is None or now - last_used >= LAST_USED_UPDATE_INTERVAL:
        record.last_used_at = now
        db.commit()
        db.refresh(record)

    return record, creator
