"""
Migração idempotente: cria a tabela white_label_settings para personalização de marca (White Label).
Compatível com PostgreSQL e SQLite.
"""
import logging
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import text

from app.core.database import Base, engine
import app.models.white_label  # noqa: F401

logger = logging.getLogger("projetovturb.migration")
logging.basicConfig(level=logging.INFO)


def run_migration():
    Base.metadata.create_all(bind=engine)
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                CREATE TABLE IF NOT EXISTS white_label_settings (
                    id INTEGER PRIMARY KEY,
                    brand_name VARCHAR(80) NOT NULL DEFAULT 'Smart VSL',
                    logo_icon_url VARCHAR(1024),
                    login_image_url VARCHAR(1024),
                    updated_at TIMESTAMP
                )
                """
            )
        )
    logger.info("Migração white_label_settings aplicada com sucesso!")


if __name__ == "__main__":
    run_migration()
