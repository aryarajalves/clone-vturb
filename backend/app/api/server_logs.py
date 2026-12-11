import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel

from app.api.users import require_strict_super_admin
from app.models.user import User
from app.services.docker_logs import fetch_container_logs, list_smartvsl_containers

logger = logging.getLogger("projetovturb.server_logs")
router = APIRouter(prefix="/server", tags=["Servidor e Logs"])


class ContainerInfo(BaseModel):
    id: str
    name: str
    service: str
    image: str
    state: str
    status: str
    created_at: Optional[str] = None


class ContainerListResponse(BaseModel):
    docker_available: bool
    message: Optional[str] = None
    containers: list[ContainerInfo]


class LogLineItem(BaseModel):
    timestamp: str
    level: str
    message: str
    raw: str


class ContainerLogsResponse(BaseModel):
    docker_available: bool
    container: Optional[ContainerInfo] = None
    lines: list[LogLineItem]
    total_lines: int
    message: Optional[str] = None


@router.get("/containers", response_model=ContainerListResponse)
def get_server_containers(
    current_user: User = Depends(require_strict_super_admin),
):
    """Lista os contêineres do SmartVSL em modo somente leitura (exclusivo Super Admin)."""
    data = list_smartvsl_containers()
    containers = [
        ContainerInfo(
            id=c["id"],
            name=c["name"],
            service=c["service"],
            image=c["image"],
            state=c["state"],
            status=c["status"],
            created_at=c.get("created_at"),
        )
        for c in data["containers"]
    ]
    return ContainerListResponse(
        docker_available=data["docker_available"],
        message=data.get("message"),
        containers=containers,
    )


@router.get("/containers/{container_id}/logs", response_model=ContainerLogsResponse)
def get_server_container_logs(
    container_id: str,
    tail: int = Query(200, ge=10, le=2000, description="Quantidade de linhas recentes (10 a 2000)"),
    level: str = Query("all", description="Filtro de nível: all, error, warning, info"),
    search: Optional[str] = Query(default=None, max_length=200, description="Busca textual nos logs"),
    current_user: User = Depends(require_strict_super_admin),
):
    """Retorna os logs recentes de um contêiner do SmartVSL em modo somente leitura (exclusivo Super Admin)."""
    level_clean = level.strip().lower()
    if level_clean not in ("all", "error", "warning", "info"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nível de filtro inválido. Use 'all', 'error', 'warning' ou 'info'.",
        )

    data = fetch_container_logs(
        container_id=container_id,
        tail=tail,
        level=level_clean,
        search=search,
    )
    if data["docker_available"] and data["container"] is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=data.get("message") or "Contêiner não encontrado.",
        )

    container_info = None
    if data["container"]:
        c = data["container"]
        container_info = ContainerInfo(
            id=c["id"],
            name=c["name"],
            service=c["service"],
            image=c["image"],
            state=c["state"],
            status=c["status"],
            created_at=c.get("created_at"),
        )

    return ContainerLogsResponse(
        docker_available=data["docker_available"],
        container=container_info,
        lines=[LogLineItem(**line) for line in data["lines"]],
        total_lines=data["total_lines"],
        message=data.get("message"),
    )
