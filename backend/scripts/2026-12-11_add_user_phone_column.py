# -*- coding: utf-8 -*-
"""
Script de Migração: Adição da coluna opcional 'phone' na tabela users e índices de paginação
Data: 2026-12-11
"""
import os
import sys
from pathlib import Path

from sqlalchemy import text

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

os.environ["PYTHONUTF8"] = "1"

backend_dir = Path(__file__).resolve().parent.parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from app.core.database import engine


def run_migration():
    print("Iniciando migração para adicionar coluna 'phone' em users e índices de paginação...")
    print(f"Conectando via: {engine.url}")
    dialect = engine.dialect.name

    with engine.begin() as conn:
        if dialect == "sqlite":
            cols = {row[1] for row in conn.execute(text("PRAGMA table_info(users)")).fetchall()}
            if "phone" not in cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN phone VARCHAR(50)"))
        else:
            conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(50) NULL"))

        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_users_role_created_at ON users (role, created_at)"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_user_invites_created_at ON user_invites (created_at)"))

    print("Migração concluída com sucesso.")


if __name__ == "__main__":
    run_migration()
