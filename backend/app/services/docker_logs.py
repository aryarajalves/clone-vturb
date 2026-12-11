import logging
import os
import re
import struct
from datetime import datetime, timezone
from typing import Any, Optional

import httpx

logger = logging.getLogger("projetovturb.server_logs")
# Evita poluir os logs do backend com as chamadas internas de leitura ao Docker socket
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)

DOCKER_SOCKET_PATH = "/var/run/docker.sock"
SMARTVSL_PROJECT_KEYWORDS = ("projetovturb", "projeto-vturb", "vturb", "smartvsl", "clone-vturb")
SMARTVSL_LOCAL_NAMES = {"backend", "frontend", "worker"}
EXCLUDED_SERVICE_KEYWORDS = ("postgres", "postgresql", "pgbouncer", "redis")
SERVICE_SORT_ORDER = {"backend": 0, "worker": 1, "frontend": 2}

ANSI_ESCAPE_RE = re.compile(r"\x1b\[[0-9;]*[a-zA-Z]")
BEARER_SECRET_RE = re.compile(r"(Bearer\s+)([A-Za-z0-9\-._~+/]+=*)", re.IGNORECASE)
URL_PASSWORD_RE = re.compile(r"(postgresql(?:\+\w+)?://[^:\s]+:)([^@\s]+)(@)", re.IGNORECASE)
KEY_VALUE_SECRET_RE = re.compile(
    r"((?:password|secret|api_key|token|application_key)\s*[=:]\s*)([^\s,;\"']+)",
    re.IGNORECASE,
)


def _sanitize_log_line(line: str) -> str:
    """Remove códigos ANSI e mascara segredos/tokens acidentais antes de exibir no painel."""
    cleaned = ANSI_ESCAPE_RE.sub("", line).rstrip("\r\n")
    cleaned = BEARER_SECRET_RE.sub(r"\1****", cleaned)
    cleaned = URL_PASSWORD_RE.sub(r"\1****\3", cleaned)
    cleaned = KEY_VALUE_SECRET_RE.sub(r"\1****", cleaned)
    return cleaned


def _detect_log_level(text: str) -> str:
    """Classifica o nível da linha de log para destaque visual e filtragem."""
    upper = text.upper()
    if any(tok in upper for tok in ("ERROR", "CRITICAL", "FATAL", "TRACEBACK", "EXCEPTION")):
        return "error"
    if any(tok in upper for tok in ("WARN", "WARNING")):
        return "warning"
    return "info"


def _parse_docker_log_line(raw_line: str) -> dict[str, str]:
    """Extrai timestamp RFC3339 (quando presente no início da linha) e classifica o nível."""
    sanitized = _sanitize_log_line(raw_line)
    timestamp = ""
    message = sanitized
    # Formato padrão do Docker com timestamps=1: 2026-12-11T16:50:01.123456789Z mensagem...
    parts = sanitized.split(" ", 1)
    if len(parts) == 2 and re.match(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}", parts[0]):
        timestamp = parts[0]
        message = parts[1]
    return {
        "timestamp": timestamp,
        "level": _detect_log_level(message),
        "message": message,
        "raw": sanitized,
    }


def _demux_docker_logs(raw_bytes: bytes) -> list[str]:
    """Decodifica o stream multiplexado do Docker (frames de 8 bytes) ou texto plano (TTY)."""
    if not raw_bytes:
        return []

    # Verifica se inicia com cabeçalho válido do Docker stream (1=stdout, 2=stderr + 3 bytes zero)
    if len(raw_bytes) >= 8 and raw_bytes[0] in (1, 2) and raw_bytes[1:4] == b"\x00\x00\x00":
        chunks: list[str] = []
        idx = 0
        total_len = len(raw_bytes)
        while idx + 8 <= total_len:
            stream_type = raw_bytes[idx]
            if stream_type not in (0, 1, 2) or raw_bytes[idx + 1 : idx + 4] != b"\x00\x00\x00":
                # Fallback para texto plano caso o stream não siga multiplexação até o fim
                chunks.append(raw_bytes[idx:].decode("utf-8", errors="replace"))
                break
            frame_size = struct.unpack(">I", raw_bytes[idx + 4 : idx + 8])[0]
            idx += 8
            chunks.append(raw_bytes[idx : idx + frame_size].decode("utf-8", errors="replace"))
            idx += frame_size
        combined = "".join(chunks)
    else:
        combined = raw_bytes.decode("utf-8", errors="replace")

    return [line for line in combined.splitlines() if line.strip()]


def _infer_service_name(name: str, labels: dict[str, str], image: str) -> str:
    """Identifica o nome amigável do serviço (backend, frontend, worker, postgres)."""
    compose_service = (labels.get("com.docker.compose.service") or "").strip().lower()
    if compose_service:
        return compose_service

    swarm_service = (labels.get("com.docker.swarm.service.name") or "").strip().lower()
    if swarm_service:
        for svc in ("worker", "backend", "frontend", "postgres"):
            if svc in swarm_service:
                return svc
        return swarm_service

    lower_name = name.lower()
    for svc in ("worker", "backend", "frontend", "postgres"):
        if lower_name == svc or lower_name.startswith(f"{svc}.") or f"_{svc}" in lower_name or f"-{svc}" in lower_name:
            return svc

    lower_image = image.lower()
    for svc in ("worker", "backend", "frontend", "postgres"):
        if svc in lower_image:
            return svc
    return lower_name


def is_smartvsl_container(container: dict[str, Any]) -> bool:
    """Retorna True somente se o contêiner for um serviço de aplicação do SmartVSL (exclui postgres/banco)."""
    names = [n.lstrip("/") for n in (container.get("Names") or [])]
    primary_name = names[0] if names else ""
    labels = container.get("Labels") or {}
    image = str(container.get("Image") or "")

    compose_service = str(labels.get("com.docker.compose.service") or "").lower()
    compose_project = str(labels.get("com.docker.compose.project") or "").lower()
    swarm_namespace = str(labels.get("com.docker.stack.namespace") or "").lower()
    swarm_service = str(labels.get("com.docker.swarm.service.name") or "").lower()

    identity_check = " ".join([primary_name.lower(), compose_service, swarm_service, image.lower()])
    if any(ex in identity_check for ex in EXCLUDED_SERVICE_KEYWORDS):
        return False

    haystack = " ".join([compose_project, swarm_namespace, swarm_service, image.lower(), primary_name.lower()])
    if any(kw in haystack for kw in SMARTVSL_PROJECT_KEYWORDS):
        return True

    if primary_name.lower() in SMARTVSL_LOCAL_NAMES:
        return True

    return False


def _build_docker_client() -> httpx.Client:
    """Cria cliente HTTP síncrono conectado ao Unix socket do Docker (somente leitura)."""
    transport = httpx.HTTPTransport(uds=DOCKER_SOCKET_PATH)
    return httpx.Client(transport=transport, base_url="http://docker", timeout=6.0)


def list_smartvsl_containers() -> dict[str, Any]:
    """Lista os contêineres pertencentes ao SmartVSL via Docker Engine API (somente leitura)."""
    if not os.path.exists(DOCKER_SOCKET_PATH):
        return {
            "docker_available": False,
            "message": (
                "Socket do Docker (/var/run/docker.sock) não está montado no contêiner do backend. "
                "Monte '/var/run/docker.sock:/var/run/docker.sock:ro' para visualizar logs dos contêineres."
            ),
            "containers": [],
        }

    try:
        with _build_docker_client() as client:
            resp = client.get("/containers/json", params={"all": "1"})
            resp.raise_for_status()
            raw_containers = resp.json()
    except Exception as exc:
        logger.error(f"Erro ao consultar contêineres via Docker socket: {exc}")
        return {
            "docker_available": False,
            "message": "Não foi possível consultar a API do Docker. Verifique as permissões do socket somente leitura.",
            "containers": [],
        }

    filtered = []
    for c in raw_containers:
        if not is_smartvsl_container(c):
            continue
        names = [n.lstrip("/") for n in (c.get("Names") or [])]
        name = names[0] if names else str(c.get("Id", ""))[:12]
        labels = c.get("Labels") or {}
        image = str(c.get("Image") or "")
        service = _infer_service_name(name, labels, image)
        created_ts = c.get("Created")
        created_iso = (
            datetime.fromtimestamp(created_ts, tz=timezone.utc).isoformat()
            if isinstance(created_ts, (int, float))
            else None
        )
        filtered.append(
            {
                "id": str(c.get("Id", ""))[:12],
                "full_id": str(c.get("Id", "")),
                "name": name,
                "service": service,
                "image": image,
                "state": str(c.get("State") or "unknown"),
                "status": str(c.get("Status") or ""),
                "created_at": created_iso,
            }
        )

    filtered.sort(key=lambda item: (SERVICE_SORT_ORDER.get(item["service"], 99), item["name"]))
    return {
        "docker_available": True,
        "message": None,
        "containers": filtered,
    }


def fetch_container_logs(
    container_id: str,
    tail: int = 200,
    level: str = "all",
    search: Optional[str] = None,
) -> dict[str, Any]:
    """Lê os logs de um contêiner específico do SmartVSL em modo somente leitura."""
    listing = list_smartvsl_containers()
    if not listing["docker_available"]:
        return {
            "docker_available": False,
            "container": None,
            "lines": [],
            "total_lines": 0,
            "message": listing["message"],
        }

    target = next(
        (
            c
            for c in listing["containers"]
            if c["id"] == container_id or c["full_id"] == container_id or c["name"] == container_id
        ),
        None,
    )
    if not target:
        return {
            "docker_available": True,
            "container": None,
            "lines": [],
            "total_lines": 0,
            "message": "Contêiner não encontrado ou não pertence ao SmartVSL.",
        }

    try:
        with _build_docker_client() as client:
            resp = client.get(
                f"/containers/{target['full_id']}/logs",
                params={
                    "stdout": "1",
                    "stderr": "1",
                    "timestamps": "1",
                    "tail": str(tail),
                },
            )
            resp.raise_for_status()
            raw_lines = _demux_docker_logs(resp.content)
    except Exception as exc:
        logger.error(f"Erro ao ler logs do contêiner {target['name']}: {exc}")
        return {
            "docker_available": True,
            "container": target,
            "lines": [],
            "total_lines": 0,
            "message": f"Erro ao ler logs do contêiner {target['name']}.",
        }

    parsed = [_parse_docker_log_line(line) for line in raw_lines]

    level_clean = (level or "all").strip().lower()
    if level_clean in ("error", "warning", "info"):
        parsed = [item for item in parsed if item["level"] == level_clean]

    search_clean = (search or "").strip().lower()
    if search_clean:
        parsed = [item for item in parsed if search_clean in item["raw"].lower()]

    return {
        "docker_available": True,
        "container": target,
        "lines": parsed,
        "total_lines": len(parsed),
        "message": None,
    }
