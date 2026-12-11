import logging
import math
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import case, func, or_
from sqlalchemy.orm import Session

from app.api.auth import validate_strong_password
from app.api.deps import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.security import hash_password
from app.models.user import PasswordResetToken, User, UserInvite
from app.schemas.auth import (
    BulkDeleteRequest,
    BulkDeleteResponse,
    CreateInviteRequest,
    CreateUserRequest,
    InviteResponse,
    PaginatedInvitesResponse,
    PaginatedUsersResponse,
    ResetPasswordTriggerResponse,
    UpdateUserRequest,
    UserResponse,
)
from app.services.brevo import send_password_reset_email

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

logger = logging.getLogger("projetovturb.users")
router = APIRouter(prefix="/users", tags=["Gestão de Usuários"])

def require_strict_super_admin(current_user: User = Depends(get_current_user)) -> User:
    """Valida se o usuário autenticado é estritamente o Super Admin oficial."""
    official_email = settings.SUPER_ADMIN_EMAIL.strip().lower()
    is_official = (
        bool(current_user.is_super_admin) or
        current_user.role == "super_admin" or
        current_user.email.strip().lower() == official_email
    )
    if not is_official:
        logger.warning(f"Acesso restrito negado para {current_user.email} (requer Super Admin)")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso restrito exclusivamente ao Super Admin."
        )
    return current_user

def require_super_admin(current_user: User = Depends(get_current_user)) -> User:
    """Valida se o usuário autenticado é Super Admin oficial ou Administrador."""
    official_email = settings.SUPER_ADMIN_EMAIL.strip().lower()
    is_authorized = (
        bool(current_user.is_super_admin) or
        current_user.role in ["super_admin", "admin"] or
        current_user.email.strip().lower() == official_email
    )
    if not is_authorized:
        logger.warning(f"Acesso negado à Gestão de Usuários para {current_user.email} (não é Admin nem Super Admin)")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso restrito a Administradores e Super Admin."
        )
    return current_user


@router.post("/", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user_manual(
    payload: CreateUserRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin)
):
    """Cria manualmente um novo usuário já ativo na plataforma, sem envio de convite ou verificação por e-mail."""
    name_clean = payload.name.strip()
    if not name_clean:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="O nome do usuário é obrigatório."
        )

    email_clean = payload.email.strip().lower()
    if not EMAIL_REGEX.match(email_clean):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Informe um endereço de e-mail válido."
        )

    role_clean = payload.role.strip().lower()
    if role_clean == "super_admin":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Não é permitido criar uma conta com a função Super Admin."
        )
    if role_clean not in ["admin", "user"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Função inválida. Escolha entre 'admin' ou 'user'."
        )

    validate_strong_password(payload.password)

    existing = db.query(User).filter(func.lower(User.email) == email_clean).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Este endereço de e-mail já está cadastrado na plataforma."
        )

    phone_clean = payload.phone.strip() if payload.phone else None
    if phone_clean == "":
        phone_clean = None

    new_user = User(
        name=name_clean,
        email=email_clean,
        phone=phone_clean,
        password_hash=hash_password(payload.password),
        role=role_clean,
        is_super_admin=False,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    logger.info(
        f"Usuário criado manualmente com sucesso: {new_user.email} (role={new_user.role}) por {current_user.email}"
    )
    return new_user


@router.get("/", response_model=PaginatedUsersResponse)
def list_users(
    page: int = Query(1, ge=1, description="Página atual (mínimo 1)"),
    limit: int = Query(10, ge=1, le=100, description="Itens por página (máximo 100)"),
    role: Optional[str] = Query(default=None, description="Filtro de função: all, super_admin, admin, user"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin)
):
    """Lista usuários cadastrados com paginação real no banco, mantendo o Super Admin oficial sempre no topo."""
    official_email = settings.SUPER_ADMIN_EMAIL.strip().lower()
    is_requester_super_admin = (
        bool(current_user.is_super_admin) or
        current_user.role == "super_admin" or
        current_user.email.strip().lower() == official_email
    )

    is_super_expr = or_(
        User.is_super_admin.is_(True),
        User.role == "super_admin",
        func.lower(User.email) == official_email,
    )

    query = db.query(User)

    # Administradores comuns nunca visualizam a conta do Super Admin
    if not is_requester_super_admin:
        query = query.filter(~is_super_expr)

    # Filtro de função no WHERE com whitelist estrita
    if role is not None and role.strip() != "":
        role_clean = role.strip().lower()
        if role_clean not in ("all", "super_admin", "admin", "user"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Filtro de função inválido. Use 'all', 'super_admin', 'admin' ou 'user'."
            )
        if role_clean == "super_admin":
            query = query.filter(is_super_expr)
        elif role_clean in ("admin", "user"):
            query = query.filter(User.role == role_clean, ~is_super_expr)

    total = query.count()
    selectable_total = query.filter(~is_super_expr, User.id != current_user.id).count()
    total_pages = max(1, math.ceil(total / limit)) if total > 0 else 1

    super_admin_first = case((is_super_expr, 0), else_=1)
    users = (
        query.order_by(super_admin_first.asc(), User.created_at.desc(), User.id.asc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    items = []
    for u in users:
        resp = UserResponse.model_validate(u)
        if u.email.strip().lower() == official_email:
            resp.role = "super_admin"
            resp.is_super_admin = True
            if not resp.name:
                resp.name = "Super Admin"
        items.append(resp)

    return PaginatedUsersResponse(
        items=items,
        total=total,
        selectable_total=selectable_total,
        page=page,
        limit=limit,
        total_pages=total_pages,
    )

@router.put("/{user_id}", response_model=UserResponse)
def update_user(
    user_id: str,
    payload: UpdateUserRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin)
):
    """Edita dados de um usuário (nome, e-mail, função ou senha). O SuperAdmin não pode ser editado."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Usuário não encontrado."
        )

    official_email = settings.SUPER_ADMIN_EMAIL.strip().lower()
    if user.is_super_admin or user.role == "super_admin" or user.email.strip().lower() == official_email:
        logger.warning(f"Tentativa de editar Super Admin ({user.email}) bloqueada.")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="O Super Admin oficial não pode ser editado."
        )

    if payload.role is not None:
        role_clean = payload.role.strip().lower()
        if role_clean == "super_admin":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Não é permitido atribuir a função Super Admin."
            )
        if role_clean not in ["admin", "user"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Função inválida. Escolha entre 'admin' ou 'user'."
            )
        user.role = role_clean

    if payload.name is not None:
        user.name = payload.name.strip() or None

    if payload.phone is not None:
        user.phone = payload.phone.strip() or None

    if payload.email is not None:
        email_clean = payload.email.strip().lower()
        if email_clean != user.email.lower():
            existing = db.query(User).filter(User.email.ilike(email_clean), User.id != user.id).first()
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Este endereço de e-mail já está sendo utilizado por outro usuário."
                )
            user.email = email_clean

    if payload.password is not None and payload.password.strip():
        if len(payload.password.strip()) < 8:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A nova senha deve ter no mínimo 8 caracteres."
            )
        user.password_hash = hash_password(payload.password.strip())

    db.commit()
    db.refresh(user)
    logger.info(f"Usuário {user.email} atualizado com sucesso pelo Super Admin {current_user.email}")
    return user

@router.post("/{user_id}/reset-password", response_model=ResetPasswordTriggerResponse)
def trigger_user_password_reset(
    user_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin)
):
    """Inicia o processo de redefinição de senha para um usuário pelo Super Admin."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Usuário não encontrado."
        )

    official_email = settings.SUPER_ADMIN_EMAIL.strip().lower()
    if user.is_super_admin or user.role == "super_admin" or user.email.strip().lower() == official_email:
        logger.warning(f"Tentativa de redefinir senha do Super Admin ({user.email}) bloqueada.")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Não é permitido redefinir a senha do Super Admin oficial por este método."
        )

    # Invalida tokens anteriores pendentes deste usuário
    db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.is_used.is_(False)
    ).update({"is_used": True})

    # Cria novo token seguro
    reset_token = secrets.token_urlsafe(32)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=24)

    token_record = PasswordResetToken(
        user_id=user.id,
        token=reset_token,
        expires_at=expires_at,
        is_used=False
    )
    db.add(token_record)
    db.commit()

    reset_url = f"/reset-password?token={reset_token}"
    send_password_reset_email(to_email=user.email, reset_url=reset_url, to_name=user.name)

    logger.info(f"Redefinição de senha solicitada para {user.email} pelo Super Admin {current_user.email}")
    return ResetPasswordTriggerResponse(
        success=True,
        message=f"Instruções de redefinição de senha geradas e enviadas para {user.email}.",
        token=reset_token,
        reset_url=reset_url
    )

@router.delete("/{user_id}")
def delete_user(
    user_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin)
):
    """Exclui um usuário do sistema. O SuperAdmin NUNCA pode ser excluído."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Usuário não encontrado."
        )

    if user.is_super_admin or user.role == "super_admin":
        logger.warning(f"Tentativa bloqueada de excluir Super Admin ({user.email}) por {current_user.email}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="O Super Admin não pode ser excluído."
        )

    if user.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Você não pode excluir sua própria conta."
        )

    user_email = user.email
    db.delete(user)
    db.commit()
    logger.info(f"Usuário {user_email} excluído com sucesso por {current_user.email}")
    return {"detail": f"Usuário {user_email} excluído com sucesso."}

@router.post("/invites", response_model=InviteResponse)
def create_invite(
    payload: CreateInviteRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin)
):
    """Gera um link de convite para um novo usuário (Admin ou Usuário) com tempo de expiração."""
    role_normalized = payload.role.strip().lower()
    if role_normalized not in ["admin", "user"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Perfil de convite inválido. Apenas 'admin' e 'user' são permitidos. SuperAdmin não pode ser criado via convite."
        )

    if payload.duration_hours <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="O tempo de expiração do convite deve ser maior que zero."
        )

    token = secrets.token_urlsafe(32)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=payload.duration_hours)

    invite = UserInvite(
        token=token,
        role=role_normalized,
        expires_at=expires_at,
        is_used=False,
        created_by_user_id=current_user.id,
    )
    db.add(invite)
    db.commit()
    db.refresh(invite)

    logger.info(f"Convite gerado para role '{role_normalized}' com expiração em {expires_at} por {current_user.email}")

    response = InviteResponse.model_validate(invite)
    response.invite_url = f"/invite/{token}"
    return response

@router.get("/invites", response_model=PaginatedInvitesResponse)
def list_invites(
    page: int = Query(1, ge=1, description="Página atual (mínimo 1)"),
    limit: int = Query(10, ge=1, le=100, description="Itens por página (máximo 100)"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin)
):
    """Lista os convites gerados com paginação real no banco."""
    query = db.query(UserInvite)
    total = query.count()
    total_pages = max(1, math.ceil(total / limit)) if total > 0 else 1

    invites = (
        query.order_by(UserInvite.created_at.desc(), UserInvite.id.asc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )
    results = []
    for inv in invites:
        item = InviteResponse.model_validate(inv)
        item.invite_url = f"/invite/{inv.token}"
        results.append(item)

    return PaginatedInvitesResponse(
        items=results,
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages,
    )

@router.delete("/invites/{invite_id}")
def delete_invite(
    invite_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin)
):
    """Exclui um link de convite."""
    invite = db.query(UserInvite).filter(UserInvite.id == invite_id).first()
    if not invite:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Convite não encontrado."
        )
    db.delete(invite)
    db.commit()
    logger.info(f"Convite {invite_id} excluído com sucesso por {current_user.email}")
    return {"detail": "Convite excluído com sucesso."}

@router.post("/bulk-delete", response_model=BulkDeleteResponse)
def bulk_delete_users(
    payload: BulkDeleteRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin)
):
    """Exclui múltiplos usuários de uma só vez (por IDs ou seleção global de todas as páginas), protegendo o SuperAdmin e o usuário logado."""
    official_email = settings.SUPER_ADMIN_EMAIL.strip().lower()
    is_super_expr = or_(
        User.is_super_admin.is_(True),
        User.role == "super_admin",
        func.lower(User.email) == official_email,
    )

    if payload.select_all:
        query = db.query(User).filter(~is_super_expr, User.id != current_user.id)
        if payload.role and payload.role.strip().lower() not in ("", "all"):
            role_clean = payload.role.strip().lower()
            if role_clean not in ("super_admin", "admin", "user"):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Filtro de função inválido para exclusão em massa."
                )
            if role_clean == "super_admin":
                return BulkDeleteResponse(deleted_count=0, deleted_ids=[])
            query = query.filter(User.role == role_clean)
        if payload.excluded_ids:
            query = query.filter(~User.id.in_(payload.excluded_ids))
        users_to_delete = query.all()
    else:
        if not payload.ids:
            return BulkDeleteResponse(deleted_count=0, deleted_ids=[])
        users_to_delete = db.query(User).filter(User.id.in_(payload.ids)).all()

    deleted_ids = []
    for u in users_to_delete:
        if u.is_super_admin or u.role == "super_admin" or u.email.strip().lower() == official_email:
            continue
        if u.id == current_user.id:
            continue
        deleted_ids.append(u.id)
        db.delete(u)

    db.commit()
    logger.info(f"{len(deleted_ids)} usuários excluídos em massa por {current_user.email}")
    return BulkDeleteResponse(deleted_count=len(deleted_ids), deleted_ids=deleted_ids)

@router.post("/invites/bulk-delete", response_model=BulkDeleteResponse)
def bulk_delete_invites(
    payload: BulkDeleteRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin)
):
    """Exclui múltiplos convites de uma só vez (por IDs ou seleção global de todas as páginas)."""
    if payload.select_all:
        query = db.query(UserInvite)
        if payload.excluded_ids:
            query = query.filter(~UserInvite.id.in_(payload.excluded_ids))
        invites_to_delete = query.all()
    else:
        if not payload.ids:
            return BulkDeleteResponse(deleted_count=0, deleted_ids=[])
        invites_to_delete = db.query(UserInvite).filter(UserInvite.id.in_(payload.ids)).all()

    deleted_ids = [inv.id for inv in invites_to_delete]
    for inv in invites_to_delete:
        db.delete(inv)

    db.commit()
    logger.info(f"{len(deleted_ids)} convites excluídos em massa por {current_user.email}")
    return BulkDeleteResponse(deleted_count=len(deleted_ids), deleted_ids=deleted_ids)

