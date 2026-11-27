# -*- coding: utf-8 -*-
"""
Sincronizador de Variáveis de Ambiente (os.getenv vs backend/.env.example) - SmartVSL
Uso: python scripts/check_env_sync.py
"""

import ast
import sys
from pathlib import Path
from typing import Set

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass


def extract_env_vars_from_code(app_dir: Path) -> Set[str]:
    found: Set[str] = set()
    for py_file in sorted(app_dir.rglob("*.py")):
        tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=str(py_file))
        for node in ast.walk(tree):
            if not isinstance(node, ast.Call):
                continue
            is_getenv = (
                isinstance(node.func, ast.Attribute)
                and node.func.attr == "getenv"
                and isinstance(node.func.value, ast.Name)
                and node.func.value.id == "os"
            )
            is_environ_get = (
                isinstance(node.func, ast.Attribute)
                and node.func.attr == "get"
                and isinstance(node.func.value, ast.Attribute)
                and node.func.value.attr == "environ"
                and isinstance(node.func.value.value, ast.Name)
                and node.func.value.value.id == "os"
            )
            if (is_getenv or is_environ_get) and node.args:
                arg0 = node.args[0]
                if isinstance(arg0, ast.Constant) and isinstance(arg0.value, str):
                    found.add(arg0.value.strip())
    return found


def extract_env_keys_from_example(env_example_path: Path) -> Set[str]:
    keys: Set[str] = set()
    for line in env_example_path.read_text(encoding="utf-8").splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        key = stripped.split("=", 1)[0].strip()
        if key:
            keys.add(key)
    return keys


def run_check(root_dir: Path) -> int:
    app_dir = root_dir / "backend" / "app"
    env_example = root_dir / "backend" / ".env.example"

    if not app_dir.exists() or not env_example.exists():
        print("[ERRO] backend/app ou backend/.env.example não encontrado.")
        return 1

    code_vars = extract_env_vars_from_code(app_dir)
    example_vars = extract_env_keys_from_example(env_example)
    missing = sorted(code_vars - example_vars)

    print("\n" + "=" * 70)
    print("⚙️  [3/7] SINCRONIZADOR DE VARIÁVEIS DE AMBIENTE (.env.example)")
    print("=" * 70)
    print(f"• Variáveis lidas no backend/app: {len(code_vars)}")
    print(f"• Variáveis documentadas em backend/.env.example: {len(example_vars)}")

    if missing:
        print("❌ Variáveis ausentes no backend/.env.example:")
        for var in missing:
            print(f"   - {var}")
        return 1

    print("✅ [ENV SYNC OK] Todas as variáveis de ambiente estão documentadas no .env.example!")
    return 0


if __name__ == "__main__":
    project_root = Path(__file__).resolve().parent.parent
    sys.exit(run_check(project_root))
