import sys
import logging
from pathlib import Path
from sqlalchemy import text

# Garante que backend/ esteja no PYTHONPATH
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.core.database import create_direct_engine  # noqa: E402

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("projetovturb.migration")

INDEX_STATEMENTS = [
    "CREATE INDEX IF NOT EXISTS ix_video_leads_video_lead_id ON video_leads (video_id, lead_id)",
    "CREATE INDEX IF NOT EXISTS ix_video_leads_video_phone ON video_leads (video_id, phone)",
    "CREATE INDEX IF NOT EXISTS ix_video_leads_video_session ON video_leads (video_id, session_id)",
    "CREATE INDEX IF NOT EXISTS ix_video_leads_video_last_seen ON video_leads (video_id, last_seen_at)",
    "CREATE INDEX IF NOT EXISTS ix_video_leads_video_first_play ON video_leads (video_id, first_play_at)",
]


def apply_indexes():
    engine = create_direct_engine()
    try:
        with engine.begin() as conn:
            for stmt in INDEX_STATEMENTS:
                logger.info(f"Aplicando índice: {stmt}")
                conn.execute(text(stmt))
        logger.info("Índices compostos de escalabilidade em video_leads aplicados com sucesso.")
    finally:
        engine.dispose()


if __name__ == "__main__":
    apply_indexes()
