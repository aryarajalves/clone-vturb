from pathlib import Path
import re


PROJECT_ROOT = Path(__file__).resolve().parents[2]
NGINX_MAIN_CONF = PROJECT_ROOT / "docker" / "frontend" / "nginx-main.conf"
FRONTEND_DOCKERFILE_PROD = PROJECT_ROOT / "docker" / "frontend" / "Dockerfile.prod"
BACKEND_DOCKERFILE_PROD = PROJECT_ROOT / "docker" / "backend" / "Dockerfile.prod"
DOCKER_COMPOSE_PROD = PROJECT_ROOT / "docker" / "docker-compose-prod.yml"
ENV_PROD_EXAMPLE = PROJECT_ROOT / "docker" / ".env.production.example"
PGBOUNCER_COMPOSE = PROJECT_ROOT / "docker" / "pgbouncer.docker-compose.yml"
PGBOUNCER_ENV_EXAMPLE = PROJECT_ROOT / "docker" / ".env.pgbouncer.example"


def test_nginx_main_conf_supports_100k_connections():
    assert NGINX_MAIN_CONF.exists(), "docker/frontend/nginx-main.conf deve existir"
    content = NGINX_MAIN_CONF.read_text(encoding="utf-8")

    assert re.search(r"worker_rlimit_nofile\s+100000\s*;", content)
    assert re.search(r"worker_connections\s+100000\s*;", content)
    assert re.search(r"multi_accept\s+on\s*;", content)
    assert "include /etc/nginx/conf.d/*.conf;" in content


def test_frontend_prod_dockerfile_copies_nginx_main_conf():
    content = FRONTEND_DOCKERFILE_PROD.read_text(encoding="utf-8")

    assert "COPY docker/frontend/nginx-main.conf /etc/nginx/nginx.conf" in content
    assert "COPY docker/frontend/nginx.conf /etc/nginx/conf.d/default.conf" in content


def test_backend_prod_dockerfile_uses_configurable_uvicorn_workers_default_1():
    content = BACKEND_DOCKERFILE_PROD.read_text(encoding="utf-8")

    assert "UVICORN_WORKERS=1" in content
    assert "ulimit -n 100000" in content
    assert "exec uvicorn app.main:app" in content
    assert "--workers ${UVICORN_WORKERS:-1}" in content
    assert "--workers 4" not in content
    assert "--backlog 100000" in content
    assert "--limit-concurrency 100000" in content
    assert "--forwarded-allow-ips '*'" in content


def test_prod_compose_and_env_expose_uvicorn_workers_default_1():
    compose_content = DOCKER_COMPOSE_PROD.read_text(encoding="utf-8")
    env_content = ENV_PROD_EXAMPLE.read_text(encoding="utf-8")

    assert "UVICORN_WORKERS=${UVICORN_WORKERS:-1}" in compose_content
    assert "UVICORN_WORKERS=1" in env_content


def test_standalone_pgbouncer_stack_exists_and_is_multi_app_ready():
    assert PGBOUNCER_COMPOSE.exists(), "docker/pgbouncer.docker-compose.yml deve existir"
    assert PGBOUNCER_ENV_EXAMPLE.exists(), "docker/.env.pgbouncer.example deve existir"

    compose_content = PGBOUNCER_COMPOSE.read_text(encoding="utf-8")
    env_content = PGBOUNCER_ENV_EXAMPLE.read_text(encoding="utf-8")

    assert "edoburu/pgbouncer" in compose_content
    assert "POOL_MODE=${PGBOUNCER_POOL_MODE:-transaction}" in compose_content
    assert "DB_NAME=${PGBOUNCER_DB_NAME:-*}" in compose_content
    assert "MAX_CLIENT_CONN=${PGBOUNCER_MAX_CLIENT_CONN:-1000}" in compose_content
    assert "DEFAULT_POOL_SIZE=${PGBOUNCER_DEFAULT_POOL_SIZE:-25}" in compose_content
    assert "network_swarm_public" in compose_content
    assert "PGBOUNCER_DB_NAME=*" in env_content
    assert "PGBOUNCER_POOL_MODE=transaction" in env_content


def test_nginx_conf_uses_short_swr_cache_for_env_config_js():
    nginx_conf = PROJECT_ROOT / "docker" / "frontend" / "nginx.conf"
    content = nginx_conf.read_text(encoding="utf-8")

    assert "location = /env-config.js" in content
    assert 'Cache-Control "public, max-age=3600, stale-while-revalidate=86400"' in content
