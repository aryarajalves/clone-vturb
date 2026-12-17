import os
from pathlib import Path
from dotenv import load_dotenv

# Carrega .env a partir da pasta backend/
backend_dir = Path(__file__).resolve().parent.parent.parent
env_file = backend_dir / ".env"
if env_file.exists():
    load_dotenv(dotenv_path=env_file)
else:
    load_dotenv()

def parse_expire_hours(raw: str | None) -> int:
    """Converte JWT_ACCESS_TOKEN_EXPIRE_HOURS ("24", "24h", "", None) em horas. Padrão 0 = sem expiração."""
    return int((raw or "0").lower().replace("h", "").strip() or "0")


class Settings:
    PROJECT_NAME: str = "ProjetoVturb"
    ENVIRONMENT: str = "development"
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "postgresql://vturb_user:vturb_password@localhost:5434/vturb_db"
    )
    # URL direta do PostgreSQL (sem PgBouncer) para pg_dump, restore e DDL (opcional; usa DATABASE_URL se vazia)
    DIRECT_DATABASE_URL: str = os.getenv("DIRECT_DATABASE_URL", "")

    # Configurações do pool de conexões SQLAlchemy (compatível com PgBouncer em modo transaction)
    DB_POOL_SIZE: int = int(os.getenv("DB_POOL_SIZE", "5"))
    DB_MAX_OVERFLOW: int = int(os.getenv("DB_MAX_OVERFLOW", "5"))
    DB_POOL_RECYCLE: int = int(os.getenv("DB_POOL_RECYCLE", "1800"))
    DB_POOL_TIMEOUT: int = int(os.getenv("DB_POOL_TIMEOUT", "15"))

    # Cache em memória TTL para carregamento público do embed (GET /videos/{video_id})
    EMBED_CACHE_TTL_SECONDS: int = int(os.getenv("EMBED_CACHE_TTL_SECONDS", "60"))
    EMBED_CACHE_MAX_ITEMS: int = int(os.getenv("EMBED_CACHE_MAX_ITEMS", "1000"))

    # Buffer Redis Write-Behind para telemetria e cache curto de métricas
    REDIS_URL: str = os.getenv("REDIS_URL", "")
    TELEMETRY_FLUSH_INTERVAL_SECONDS: int = int(os.getenv("TELEMETRY_FLUSH_INTERVAL_SECONDS", "15"))
    TELEMETRY_FLUSH_BATCH_SIZE: int = int(os.getenv("TELEMETRY_FLUSH_BATCH_SIZE", "500"))
    METRICS_CACHE_TTL_SECONDS: int = int(os.getenv("METRICS_CACHE_TTL_SECONDS", "30"))

    # Segurança de API Externa (API Key) e Rate Limiting
    API_SECRET_KEY: str = os.getenv("API_SECRET_KEY", "")
    RATE_LIMIT_ENABLED: bool = os.getenv("RATE_LIMIT_ENABLED", "true").strip().lower() in ("1", "true", "yes")

    # Configurações do Backblaze B2 Storage
    BACKBLAZE_KEY_ID: str = os.getenv("BACKBLAZE_KEY_ID", "")
    BACKBLAZE_APPLICATION_KEY: str = os.getenv("BACKBLAZE_APPLICATION_KEY", "")
    BACKBLAZE_BUCKET_NAME: str = os.getenv("BACKBLAZE_BUCKET_NAME", "")
    BACKBLAZE_ENDPOINT_URL: str = os.getenv("BACKBLAZE_ENDPOINT_URL", "")
    BACKBLAZE_CDN_URL: str = os.getenv("BACKBLAZE_CDN_URL", "")

    # Credenciais do Super Admin
    SUPER_ADMIN_EMAIL: str = os.getenv("SUPER_ADMIN_EMAIL", "admin@vturb.com")
    SUPER_ADMIN_PASSWORD: str = os.getenv("SUPER_ADMIN_PASSWORD", "Admin123456!")

    # Autenticação JWT
    JWT_SECRET_KEY: str = os.getenv("JWT_SECRET_KEY", "sua-chave-secreta-super-segura-vturb-jwt-2026")
    JWT_ALGORITHM: str = "HS256"
    # 0 = token sem expiração (infinito); número positivo (ex.: 24 ou 24h) = expira após X horas
    JWT_ACCESS_TOKEN_EXPIRE_HOURS: int = parse_expire_hours(os.getenv("JWT_ACCESS_TOKEN_EXPIRE_HOURS"))

    # Integração Brevo (Envio de E-mails com Código de Validação)
    BREVO_API_KEY: str = os.getenv("BREVO_API_KEY", "")
    BREVO_SENDER_EMAIL: str = os.getenv("BREVO_SENDER_EMAIL", "noreply@vturb.com")
    BREVO_SENDER_NAME: str = os.getenv("BREVO_SENDER_NAME", "Smart VSL")

    # URL pública do painel (frontend), usada pelo MCP para montar links absolutos de convite e embed
    PUBLIC_APP_URL: str = os.getenv("PUBLIC_APP_URL", "").strip().rstrip("/")

settings = Settings()
