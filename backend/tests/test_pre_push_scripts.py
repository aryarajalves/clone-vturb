import sys
from pathlib import Path

root_dir = Path(__file__).resolve().parent.parent.parent
if str(root_dir) not in sys.path:
    sys.path.insert(0, str(root_dir))

import pytest

try:
    from scripts.check_db_schema import run_check as check_db_schema_run
    from scripts.check_secrets import run_check as check_secrets_run, scan_text_for_secrets, mask_secret
    from scripts.check_env_sync import run_check as check_env_sync_run
    from scripts.check_limits import run_check as check_limits_run
    from scripts.audit_endpoints import run_check as audit_endpoints_run
    from scripts.check_db_optimization import run_check as check_db_opt_run
except ModuleNotFoundError:
    check_db_schema_run = None

if check_db_schema_run is None:
    pytest.skip("Módulos scripts.* não disponíveis no ambiente atual", allow_module_level=True)


def test_check_db_schema_passes():
    assert check_db_schema_run(root_dir) == 0


def test_check_secrets_passes_and_masks_findings():
    assert check_secrets_run(root_dir) == 0

    fake_openai = "sk-proj-1234567890abcdefghijklmnop"
    findings = scan_text_for_secrets(f"KEY={fake_openai}", "fake.py")
    assert len(findings) == 1
    assert fake_openai not in findings[0]
    assert mask_secret(fake_openai) == "sk-p****mnop"


def test_check_env_sync_passes():
    assert check_env_sync_run(root_dir) == 0


def test_check_limits_passes():
    assert check_limits_run(root_dir) == 0


def test_audit_endpoints_passes():
    assert audit_endpoints_run(root_dir) == 0


def test_check_db_optimization_passes():
    assert check_db_opt_run(root_dir) == 0
