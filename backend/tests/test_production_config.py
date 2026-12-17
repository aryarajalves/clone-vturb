# -*- coding: utf-8 -*-
import os
import yaml
from pathlib import Path
from app.core.config import Settings, parse_expire_hours, settings
from app.main import init_db

def test_production_environment_variables_settings():
    """Valida se a classe Settings mapeia todas as variáveis de ambiente necessárias."""
    s = Settings()
    # 1. Banco de Dados
    assert hasattr(s, "DATABASE_URL")
    assert isinstance(s.DATABASE_URL, str)

    # 2. Super Admin
    assert hasattr(s, "SUPER_ADMIN_EMAIL")
    assert hasattr(s, "SUPER_ADMIN_PASSWORD")
    assert bool(s.SUPER_ADMIN_EMAIL)
    assert "@" in s.SUPER_ADMIN_EMAIL

    # 3. Autenticação JWT
    assert hasattr(s, "JWT_SECRET_KEY")
    assert hasattr(s, "JWT_ACCESS_TOKEN_EXPIRE_HOURS")
    assert isinstance(s.JWT_ACCESS_TOKEN_EXPIRE_HOURS, int)
    # O valor real vem do .env/ambiente (0 = sem expiração, padrão; produção usa 24h).
    # Não fixar 24 aqui: o teste quebrava dependendo do .env local.
    assert s.JWT_ACCESS_TOKEN_EXPIRE_HOURS >= 0

    # 4. Backblaze B2 / S3
    assert hasattr(s, "BACKBLAZE_KEY_ID")
    assert hasattr(s, "BACKBLAZE_APPLICATION_KEY")
    assert hasattr(s, "BACKBLAZE_BUCKET_NAME")
    assert hasattr(s, "BACKBLAZE_ENDPOINT_URL")
    assert hasattr(s, "BACKBLAZE_CDN_URL")

    # 5. Brevo E-mails
    assert hasattr(s, "BREVO_API_KEY")
    assert hasattr(s, "BREVO_SENDER_EMAIL")
    assert hasattr(s, "BREVO_SENDER_NAME")

    # 6. Redis Write-Behind e Worker
    assert hasattr(s, "REDIS_URL")
    assert hasattr(s, "TELEMETRY_FLUSH_INTERVAL_SECONDS")
    assert hasattr(s, "TELEMETRY_FLUSH_BATCH_SIZE")
    assert hasattr(s, "METRICS_CACHE_TTL_SECONDS")
    assert s.TELEMETRY_FLUSH_INTERVAL_SECONDS == 15

    # 7. API Key e Rate Limiting
    assert hasattr(s, "API_SECRET_KEY")
    assert hasattr(s, "RATE_LIMIT_ENABLED")

def test_init_db_runs_without_exceptions():
    """Valida se a função init_db cria/valida as tabelas com sucesso."""
    init_db()

def test_docker_compose_production_structure():
    """Valida se o docker-compose de produção contém estritamente backend e frontend."""
    # Procura compose na pasta docker/ ou no diretório do projeto
    possible_paths = [
        Path("/app/../docker/docker-compose-prod.yml"),
        Path("/docker/docker-compose-prod.yml"),
        Path(__file__).resolve().parent.parent.parent / "docker" / "docker-compose-prod.yml",
    ]
    compose_path = None
    for p in possible_paths:
        if p.exists():
            compose_path = p
            break

    if compose_path and compose_path.exists():
        with open(compose_path, "r", encoding="utf-8") as f:
            compose_data = yaml.safe_load(f)

        assert "services" in compose_data
        services = compose_data["services"]

        # Deve conter backend, frontend e worker (sem postgres local)
        assert "backend" in services
        assert "frontend" in services
        assert "worker" in services
        assert "postgres" not in services, "A stack de produção não deve conter o container postgres local."

        # Backend checks
        backend = services["backend"]
        assert "build" in backend
        assert "healthcheck" in backend
        assert backend.get("networks") == ["network_swarm_public"]
        assert backend.get("hostname") == "{{.Service.Name}}.{{.Task.Slot}}"
        assert "environment" in backend
        assert "deploy" in backend
        assert any("traefik.enable=true" in l for l in backend["deploy"].get("labels", []))

        # Frontend checks
        frontend = services["frontend"]
        assert "build" in frontend
        assert frontend.get("networks") == ["network_swarm_public"]
        assert frontend.get("hostname") == "{{.Service.Name}}.{{.Task.Slot}}"
        assert "environment" in frontend
        assert "deploy" in frontend
        assert any("traefik.enable=true" in l for l in frontend["deploy"].get("labels", []))

        # Worker checks
        worker = services["worker"]
        assert worker.get("command") == ["python", "-m", "app.worker"]
        assert "healthcheck" in worker
        assert worker["healthcheck"].get("test") == ["CMD", "python", "-m", "app.worker", "--healthcheck"]
        # Folga para o healthcheck sob contenção de CPU no servidor compartilhado
        assert worker["healthcheck"].get("timeout") == "15s"
        assert worker["healthcheck"].get("retries") == 5
        assert worker.get("stop_grace_period") == "30s"
        assert worker.get("networks") == ["network_swarm_public"]
        assert worker.get("hostname") == "{{.Service.Name}}.{{.Task.Slot}}"
        assert "environment" in worker
        assert "deploy" in worker

        # Valida que só existe 1 rede e que ela é a network_swarm_public
        assert "networks" in compose_data
        assert list(compose_data["networks"].keys()) == ["network_swarm_public"]
        assert compose_data["networks"]["network_swarm_public"].get("external") is True

        # Valida que environment do frontend e do worker contêm as mesmas variáveis do backend
        backend_env_keys = [e.split("=")[0] if isinstance(e, str) else e for e in backend["environment"]]
        frontend_env_keys = [e.split("=")[0] if isinstance(e, str) else e for e in frontend["environment"]]
        worker_env_keys = [e.split("=")[0] if isinstance(e, str) else e for e in worker["environment"]]
        assert set(backend_env_keys) == set(frontend_env_keys)
        assert set(backend_env_keys) == set(worker_env_keys)


def test_parse_jwt_expire_hours():
    """Padrão sem expiração (0) e formatos aceitos no .env ("24", "24h", "24H")."""
    assert parse_expire_hours(None) == 0
    assert parse_expire_hours("") == 0
    assert parse_expire_hours("0") == 0
    assert parse_expire_hours("24") == 24
    assert parse_expire_hours("24h") == 24
    assert parse_expire_hours(" 48H ") == 48
