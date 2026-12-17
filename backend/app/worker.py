import argparse
import logging
import signal
import sys
import tempfile
import time
from pathlib import Path
from typing import Optional

from app.core.config import settings

# IMPORTANTE: não importar app.core.database, app.services.telemetry_buffer nem models
# no topo do módulo. O healthcheck (`python -m app.worker --healthcheck`) roda a cada 30s
# num processo novo e precisa ser leve: com os imports pesados ele levava ~3s e estourava
# o timeout do Swarm sob contenção de CPU, fazendo o worker receber SIGTERM.

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("projetovturb.worker")

DEFAULT_HEARTBEAT_FILE = Path(tempfile.gettempdir()) / "smartvsl_worker_heartbeat"

_running = True


def _handle_stop_signal(signum, _frame):
    global _running
    logger.info(f"Sinal {signum} recebido. Encerrando worker após flush final...")
    _running = False


def write_heartbeat(heartbeat_path: Optional[Path] = None) -> None:
    """Registra o timestamp atual no arquivo de heartbeat do worker."""
    target = heartbeat_path or DEFAULT_HEARTBEAT_FILE
    try:
        target.write_text(f"{time.time():.6f}", encoding="utf-8")
    except OSError as exc:
        logger.error(f"Erro ao gravar heartbeat do worker em {target}: {exc}")


def clear_heartbeat(heartbeat_path: Optional[Path] = None) -> None:
    """Remove o arquivo de heartbeat ao encerrar o worker."""
    target = heartbeat_path or DEFAULT_HEARTBEAT_FILE
    try:
        target.unlink(missing_ok=True)
    except OSError as exc:
        logger.error(f"Erro ao remover heartbeat do worker em {target}: {exc}")


def get_heartbeat_max_age_seconds(interval_seconds: Optional[int] = None) -> int:
    """Calcula o tempo máximo sem heartbeat antes de considerar o worker travado."""
    interval = settings.TELEMETRY_FLUSH_INTERVAL_SECONDS if interval_seconds is None else interval_seconds
    return max(max(1, int(interval)) * 3, 60)


def check_worker_health(
    heartbeat_path: Optional[Path] = None,
    max_age_seconds: Optional[int] = None,
    now: Optional[float] = None,
) -> tuple[bool, str]:
    """Valida se o heartbeat do worker existe e está dentro da janela esperada."""
    target = heartbeat_path or DEFAULT_HEARTBEAT_FILE
    if not target.exists():
        return False, "Arquivo de heartbeat não encontrado"

    try:
        last_beat = float(target.read_text(encoding="utf-8").strip())
    except (OSError, ValueError) as exc:
        return False, f"Heartbeat inválido: {exc}"

    max_age = get_heartbeat_max_age_seconds() if max_age_seconds is None else max_age_seconds
    current_time = time.time() if now is None else now
    age = current_time - last_beat
    if age > max_age:
        return False, f"Heartbeat expirado ({age:.1f}s > {max_age}s)"

    return True, f"OK (último heartbeat há {age:.1f}s)"


def run_worker_cycle() -> dict:
    """Executa um ciclo único de flush do Redis para o PostgreSQL."""
    from app.core.database import SessionLocal
    from app.services.telemetry_buffer import telemetry_buffer

    if not telemetry_buffer.is_enabled():
        return {"events_flushed": 0, "progress_flushed": 0, "skipped": True}
    return telemetry_buffer.flush_to_postgres(
        SessionLocal,
        batch_size=settings.TELEMETRY_FLUSH_BATCH_SIZE,
        use_lock=True,
    )


def main(argv: Optional[list[str]] = None) -> None:
    global _running

    parser = argparse.ArgumentParser(description="Worker SmartVSL")
    parser.add_argument(
        "--healthcheck",
        action="store_true",
        help="Verifica a saúde do worker via arquivo de heartbeat",
    )
    args = parser.parse_args(argv)

    if args.healthcheck:
        healthy, detail = check_worker_health()
        if not healthy:
            logger.error(f"Healthcheck do worker falhou: {detail}")
        sys.exit(0 if healthy else 1)

    from app.services.telemetry_buffer import telemetry_buffer

    _running = True
    signal.signal(signal.SIGTERM, _handle_stop_signal)
    signal.signal(signal.SIGINT, _handle_stop_signal)

    interval = max(1, int(settings.TELEMETRY_FLUSH_INTERVAL_SECONDS))
    write_heartbeat()
    logger.info(
        f"Worker SmartVSL iniciado (flush_interval={interval}s, batch_size={settings.TELEMETRY_FLUSH_BATCH_SIZE}, redis_enabled={telemetry_buffer.is_enabled()})."
    )

    while _running:
        try:
            run_worker_cycle()
        except Exception as exc:
            logger.error(f"Erro inesperado no ciclo do worker: {exc}")

        write_heartbeat()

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
    finally:
        clear_heartbeat()

    logger.info("Worker SmartVSL encerrado com segurança.")


if __name__ == "__main__":
    main()
