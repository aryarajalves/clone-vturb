import logging
from pathlib import Path
from fastapi import FastAPI, Request, Depends, HTTPException, status
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from fastapi.openapi.docs import get_swagger_ui_html, get_redoc_html
from sqlalchemy.orm import Session
from contextlib import asynccontextmanager
from slowapi.errors import RateLimitExceeded
from starlette.routing import Route
from app.core.config import settings
from app.core.database import SessionLocal, get_db
from app.core.rate_limit import limiter, rate_limit_exceeded_handler
from app.models.user import User
from app.core.security import hash_password, verify_password
from app.api.health import router as health_router
from app.api.videos import router as videos_router
from app.api.auth import router as auth_router
from app.api.users import router as users_router
from app.api.backups import router as backups_router
from app.api.mcp_settings import router as mcp_settings_router
from app.mcp_server import build_mcp_asgi_app, mcp_lifespan

logger = logging.getLogger("projetovturb")
logging.basicConfig(level=logging.INFO)

def init_super_admin():
    """Garante que a conta de Super Admin configurada no .env exista e esteja atualizada."""
    email = settings.SUPER_ADMIN_EMAIL.strip().lower()
    password = settings.SUPER_ADMIN_PASSWORD
    if not email or not password:
        logger.warning("SUPER_ADMIN_EMAIL ou SUPER_ADMIN_PASSWORD não configurados no .env")
        return

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email.ilike(email)).first()
        if not user:
            logger.info(f"Criando conta inicial de Super Admin: {email}")
            user = User(
                email=email,
                name="Super Admin",
                password_hash=hash_password(password),
                role="super_admin",
                is_super_admin=True
            )
            db.add(user)
            db.commit()
            logger.info("Conta de Super Admin criada com sucesso!")
        else:
            # Sincroniza senha se mudou no .env
            if not verify_password(password, user.password_hash):
                logger.info(f"Atualizando credenciais do Super Admin: {email}")
                user.password_hash = hash_password(password)
            user.role = "super_admin"
            user.is_super_admin = True
            if not user.name:
                user.name = "Super Admin"
            db.commit()
            logger.info("Credenciais do Super Admin sincronizadas com sucesso!")
    except Exception as exc:
        logger.error(f"Erro ao inicializar conta de Super Admin: {exc}")
        db.rollback()
    finally:
        db.close()

def init_db():
    """Garante que todas as tabelas e índices mapeados no SQLAlchemy existam no banco de dados."""
    direct_engine = None
    try:
        from sqlalchemy import text
        from app.core.database import Base, engine, create_direct_engine
        import app.models.video  # noqa: F401
        import app.models.user   # noqa: F401
        import app.models.backup # noqa: F401
        import app.models.mcp_token  # noqa: F401

        target_engine = engine
        if (settings.DIRECT_DATABASE_URL or "").strip():
            direct_engine = create_direct_engine()
            target_engine = direct_engine

        Base.metadata.create_all(bind=target_engine)

        # Auto-migração idempotente de colunas adicionadas após criação inicial (PostgreSQL e SQLite)
        dialect = target_engine.dialect.name
        with target_engine.begin() as conn:
            if dialect == "sqlite":
                cols = {row[1] for row in conn.execute(text("PRAGMA table_info(users)")).fetchall()}
                if "phone" not in cols:
                    conn.execute(text("ALTER TABLE users ADD COLUMN phone VARCHAR(50)"))
            else:
                conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(50) NULL"))

        # Garante índices de performance em bases já existentes (idempotente)
        index_statements = [
            "CREATE INDEX IF NOT EXISTS ix_video_analytics_session_id ON video_analytics (session_id)",
            "CREATE INDEX IF NOT EXISTS ix_video_analytics_video_event_created ON video_analytics (video_id, event_type, created_at)",
            "CREATE INDEX IF NOT EXISTS ix_video_analytics_video_session_event_created ON video_analytics (video_id, session_id, event_type, created_at)",
            "CREATE INDEX IF NOT EXISTS ix_video_leads_video_lead_id ON video_leads (video_id, lead_id)",
            "CREATE INDEX IF NOT EXISTS ix_video_leads_video_phone ON video_leads (video_id, phone)",
            "CREATE INDEX IF NOT EXISTS ix_video_leads_video_session ON video_leads (video_id, session_id)",
            "CREATE INDEX IF NOT EXISTS ix_video_leads_video_last_seen ON video_leads (video_id, last_seen_at)",
            "CREATE INDEX IF NOT EXISTS ix_video_leads_video_first_play ON video_leads (video_id, first_play_at)",
            "CREATE INDEX IF NOT EXISTS ix_users_role_created_at ON users (role, created_at)",
            "CREATE INDEX IF NOT EXISTS ix_user_invites_created_at ON user_invites (created_at)",
        ]
        with target_engine.begin() as conn:
            for stmt in index_statements:
                conn.execute(text(stmt))

        logger.info("Tabelas e índices do banco de dados verificados e inicializados com sucesso.")
    except Exception as exc:
        logger.error(f"Erro ao inicializar tabelas do banco de dados: {exc}")
    finally:
        if direct_engine is not None:
            direct_engine.dispose()

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    init_super_admin()
    # Gerenciador de sessões do servidor MCP (Streamable HTTP) precisa rodar durante a vida da API
    async with mcp_lifespan():
        logger.info("Servidor MCP disponível em /mcp (Streamable HTTP, autenticação por token Bearer).")
        yield

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="API do ProjetoVturb desenvolvida com FastAPI e PostgreSQL",
    version="0.1.0",
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, rate_limit_exceeded_handler)

docs_basic_auth = HTTPBasic(auto_error=False)


def verify_docs_super_admin(
    credentials: HTTPBasicCredentials = Depends(docs_basic_auth),
    db: Session = Depends(get_db),
) -> User:
    """Exige credenciais do Super Admin para acessar /docs, /redoc e /openapi.json."""
    if not credentials or not credentials.username or not credentials.password:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autenticação de Super Admin necessária para acessar a documentação.",
            headers={"WWW-Authenticate": "Basic"},
        )

    email_clean = credentials.username.strip().lower()
    official_email = settings.SUPER_ADMIN_EMAIL.strip().lower()
    user = db.query(User).filter(User.email.ilike(email_clean)).first()

    is_super = bool(
        user
        and (
            bool(user.is_super_admin)
            or user.role == "super_admin"
            or user.email.strip().lower() == official_email
        )
    )
    if not is_super or not verify_password(credentials.password, user.password_hash):
        logger.warning(f"Tentativa não autorizada de acesso ao /docs com usuário: {email_clean}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciais de Super Admin inválidas.",
            headers={"WWW-Authenticate": "Basic"},
        )
    return user

# Exception Handler Global (regra obrigatória)
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Erro inesperado em {request.method} {request.url.path}: {exc}")
    return JSONResponse(
        status_code=500,
        content={"detail": "Erro interno do servidor. Tente novamente mais tarde."}
    )

# CORS setup
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Static files directory
static_dir = Path(__file__).resolve().parent.parent / "static"
static_dir.mkdir(parents=True, exist_ok=True)
app.mount("/static", StaticFiles(directory=str(static_dir)), name="static")

app.include_router(health_router)
app.include_router(auth_router)
app.include_router(videos_router)
app.include_router(users_router)
app.include_router(backups_router, prefix="/backups", tags=["Backups"])
app.include_router(mcp_settings_router)

# Servidor MCP (Model Context Protocol) protegido por token Bearer com escopos
mcp_asgi_app = build_mcp_asgi_app()
app.router.routes.append(Route("/mcp", endpoint=mcp_asgi_app))

@app.get("/")
def root():
    return {
        "message": f"Bem-vindo à API do {settings.PROJECT_NAME}",
        "docs": "/docs",
        "health": "/health/"
    }


@app.get("/openapi.json", include_in_schema=False)
def get_protected_openapi(_admin: User = Depends(verify_docs_super_admin)):
    return JSONResponse(app.openapi())


@app.get("/docs", include_in_schema=False)
def get_protected_docs(_admin: User = Depends(verify_docs_super_admin)):
    return get_swagger_ui_html(
        openapi_url="/openapi.json",
        title=f"{settings.PROJECT_NAME} - Documentação API",
    )


@app.get("/redoc", include_in_schema=False)
def get_protected_redoc(_admin: User = Depends(verify_docs_super_admin)):
    return get_redoc_html(
        openapi_url="/openapi.json",
        title=f"{settings.PROJECT_NAME} - ReDoc",
    )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
