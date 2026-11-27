# -*- coding: utf-8 -*-
"""
Orquestrador da Esteira de Validação Pré-Push (GitHub) - SmartVSL
Uso:
  python scripts/pre_push_check.py
  python scripts/pre_push_check.py --with-tests
"""

import argparse
import os
import subprocess
import sys
from pathlib import Path
from typing import List, Tuple

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

os.environ["PYTHONUTF8"] = "1"
os.environ["PYTHONIOENCODING"] = "utf-8"


def _run_step(name: str, cmd: List[str], cwd: Path, use_shell: bool = False) -> Tuple[str, int]:
    res = subprocess.run(
        cmd,
        cwd=str(cwd),
        env=os.environ.copy(),
        shell=use_shell,
    )
    return name, res.returncode


def main() -> int:
    parser = argparse.ArgumentParser(description="Executa a esteira pré-push do SmartVSL.")
    parser.add_argument(
        "--with-tests",
        action="store_true",
        help="Executa também pytest (backend), vitest e npm run build (frontend).",
    )
    args = parser.parse_args()

    root_dir = Path(__file__).resolve().parent.parent
    py = sys.executable

    steps: List[Tuple[str, List[str], Path, bool]] = [
        ("1. Schema DB vs main.py", [py, "scripts/check_db_schema.py"], root_dir, False),
        ("2. Scanner de Segredos", [py, "scripts/check_secrets.py"], root_dir, False),
        ("3. Sincronia .env.example", [py, "scripts/check_env_sync.py"], root_dir, False),
        ("4. Limites de Código", [py, "scripts/check_limits.py"], root_dir, False),
        ("5. Segurança Dependências", [py, "scripts/audit_security.py"], root_dir, False),
        ("6. Endpoints/Auth/RateLimit", [py, "scripts/audit_endpoints.py"], root_dir, False),
        ("7. Otimização DB/Pool/FK", [py, "scripts/check_db_optimization.py"], root_dir, False),
    ]

    if args.with_tests:
        npm_cmd = "npm.cmd" if os.name == "nt" else "npm"
        host_only_backend_tests = [
            "tests/test_docker_scalability_config.py",
            "tests/test_database_pgbouncer_config.py",
            "tests/test_audit.py",
            "tests/test_pre_push_scripts.py",
        ]
        steps.extend([
            (
                "8. Testes Backend API (Docker)",
                [
                    "docker",
                    "exec",
                    "backend",
                    "pytest",
                    "-q",
                    "--tb=short",
                    "tests/",
                    *[f"--ignore={t}" for t in host_only_backend_tests],
                ],
                root_dir,
                False,
            ),
            (
                "9. Testes Infra/Scripts (Host)",
                [py, "-m", "pytest", "-q", "--tb=short", *host_only_backend_tests],
                root_dir / "backend",
                False,
            ),
            ("10. Testes Frontend (Vitest)", [npm_cmd, "test", "--", "--run"], root_dir / "frontend", os.name == "nt"),
            ("11. Build Frontend (Vite)", [npm_cmd, "run", "build"], root_dir / "frontend", os.name == "nt"),
        ])

    results: List[Tuple[str, int]] = []
    for name, cmd, cwd, use_shell in steps:
        results.append(_run_step(name, cmd, cwd, use_shell=use_shell))

    print("\n" + "=" * 70)
    print("📋 RESUMO FINAL DA ESTEIRA PRÉ-PUSH (SMART VSL)")
    print("=" * 70)
    failed = 0
    for name, code in results:
        status = "✅ PASSOU" if code == 0 else "❌ FALHOU"
        if code != 0:
            failed += 1
        print(f"• {name:<32} {status}")
    print("=" * 70)

    return 1 if failed > 0 else 0


if __name__ == "__main__":
    sys.exit(main())
