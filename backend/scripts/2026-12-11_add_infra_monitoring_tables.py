# -*- coding: utf-8 -*-
"""
Script de Migração: Criação das tabelas infra_alert_configs e infra_daily_peaks
Data: 2026-12-11
"""
import os
import sys
from pathlib import Path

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

from app.core.database import Base, engine
import app.models.infra  # noqa: F401


def run_migration():
    print("Iniciando migração para criar tabelas infra_alert_configs e infra_daily_peaks...")
    print(f"Conectando via: {engine.url}")
    Base.metadata.create_all(bind=engine)
    print("Migração concluída com sucesso.")


if __name__ == "__main__":
    run_migration()
