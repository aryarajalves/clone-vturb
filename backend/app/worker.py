import signal
import time
import logging

from app.core.config import settings
from app.core.database import SessionLocal
from app.services.telemetry_buffer import telemetry_buffer

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("projetovturb.worker")

_running = True


def _handle_stop_signal(signum, _frame):
    global _running
    logger.info(f"Sinal {signum} recebido. Encerrando worker após flush final...")
    _running = False


def run_worker_cycle() -> dict:
    """Executa um ciclo único de flush do Redis para o PostgreSQL."""
    if not telemetry_buffer.is_enabled():
        return {"events_flushed": 0, "progress_flushed": 0, "skipped": True}
    return telemetry_buffer.flush_to_postgres(
        SessionLocal,
        batch_size=settings.TELEMETRY_FLUSH_BATCH_SIZE,
        use_lock=True,
    )


def main():
    signal.signal(signal.SIGTERM, _handle_stop_signal)
    signal.signal(signal.SIGINT, _handle_stop_signal)

    interval = max(1, int(settings.TELEMETRY_FLUSH_INTERVAL_SECONDS))
    logger.info(
        f"Worker SmartVSL iniciado (flush_interval={interval}s, batch_size={settings.TELEMETRY_FLUSH_BATCH_SIZE}, redis_enabled={telemetry_buffer.is_enabled()})."
    )

    while _running:
        try:
            run_worker_cycle()
        except Exception as exc:
            logger.error(f"Erro inesperado no ciclo do worker: {exc}")

        # Sleep fracionado para responder rapidamente ao SIGTERM
        for _ in range(interval):
            if not _running:
                break
            time.sleep(1)

    # Flush final antes de encerrar o processo
    try:
        if telemetry_buffer.is_enabled():
            logger.info("Executando flush final antes de encerrar o worker...")
            run_worker_cycle()
    except Exception as exc:
        logger.error(f"Erro no flush final do worker: {exc}")

    logger.info("Worker SmartVSL encerrado com segurança.")


if __name__ == "__main__":
    main()
