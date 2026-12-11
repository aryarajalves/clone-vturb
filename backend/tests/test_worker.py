import time
import pytest

from app import worker


def test_write_heartbeat_and_check_health_ok(tmp_path):
    hb_file = tmp_path / "worker_hb"
    now = time.time()

    worker.write_heartbeat(hb_file)
    healthy, detail = worker.check_worker_health(hb_file, max_age_seconds=60, now=now + 5)

    assert healthy is True
    assert detail.startswith("OK")


def test_check_worker_health_missing_file(tmp_path):
    hb_file = tmp_path / "missing_hb"

    healthy, detail = worker.check_worker_health(hb_file)

    assert healthy is False
    assert "não encontrado" in detail


def test_check_worker_health_expired_heartbeat(tmp_path):
    hb_file = tmp_path / "expired_hb"
    hb_file.write_text("1000.0", encoding="utf-8")

    healthy, detail = worker.check_worker_health(hb_file, max_age_seconds=60, now=1065.0)

    assert healthy is False
    assert "expirado" in detail


def test_check_worker_health_invalid_content(tmp_path):
    hb_file = tmp_path / "invalid_hb"
    hb_file.write_text("nao-e-numero", encoding="utf-8")

    healthy, detail = worker.check_worker_health(hb_file)

    assert healthy is False
    assert "inválido" in detail


def test_clear_heartbeat_removes_existing_and_ignores_missing(tmp_path):
    hb_file = tmp_path / "clear_hb"
    hb_file.write_text("1234.5", encoding="utf-8")

    worker.clear_heartbeat(hb_file)
    assert not hb_file.exists()

    # Não deve lançar erro se o arquivo já não existir
    worker.clear_heartbeat(hb_file)


def test_get_heartbeat_max_age_seconds():
    assert worker.get_heartbeat_max_age_seconds(15) == 60
    assert worker.get_heartbeat_max_age_seconds(60) == 180


def test_main_healthcheck_cli_exit_codes(tmp_path, monkeypatch):
    hb_file = tmp_path / "cli_hb"
    monkeypatch.setattr(worker, "DEFAULT_HEARTBEAT_FILE", hb_file)

    with pytest.raises(SystemExit) as exc_missing:
        worker.main(["--healthcheck"])
    assert exc_missing.value.code == 1

    worker.write_heartbeat(hb_file)
    with pytest.raises(SystemExit) as exc_ok:
        worker.main(["--healthcheck"])
    assert exc_ok.value.code == 0
