# -*- coding: utf-8 -*-
"""
Validador de Esquema de Banco de Dados (Models SQLAlchemy vs main.py) - SmartVSL
Uso: python scripts/check_db_schema.py
"""

import ast
import sys
from pathlib import Path
from typing import List, Set

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass


def extract_model_modules_and_indexes(models_dir: Path) -> tuple[List[str], Set[str]]:
    modules: List[str] = []
    declared_indexes: Set[str] = set()

    for py_file in sorted(models_dir.glob("*.py")):
        if py_file.name == "__init__.py":
            continue
        modules.append(f"app.models.{py_file.stem}")
        tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=str(py_file))
        for node in ast.walk(tree):
            if isinstance(node, ast.Call):
                func_name = ""
                if isinstance(node.func, ast.Name):
                    func_name = node.func.id
                elif isinstance(node.func, ast.Attribute):
                    func_name = node.func.attr
                if func_name == "Index" and node.args:
                    first_arg = node.args[0]
                    if isinstance(first_arg, ast.Constant) and isinstance(first_arg.value, str):
                        declared_indexes.add(first_arg.value)

    return modules, declared_indexes


def run_check(root_dir: Path) -> int:
    models_dir = root_dir / "backend" / "app" / "models"
    main_file = root_dir / "backend" / "app" / "main.py"

    if not models_dir.exists() or not main_file.exists():
        print("[ERRO] Diretório de models ou backend/app/main.py não encontrado.")
        return 1

    modules, declared_indexes = extract_model_modules_and_indexes(models_dir)
    main_source = main_file.read_text(encoding="utf-8")

    errors: List[str] = []

    if "Base.metadata.create_all" not in main_source:
        errors.append("init_db() em main.py não executa Base.metadata.create_all.")

    for mod in modules:
        if mod not in main_source:
            errors.append(f"Modelo '{mod}' não está importado em init_db() de backend/app/main.py.")

    for idx_name in sorted(declared_indexes):
        if idx_name not in main_source:
            errors.append(
                f"Índice '{idx_name}' declarado nos models não possui CREATE INDEX IF NOT EXISTS em main.py."
            )

    print("\n" + "=" * 70)
    print("🔍 [1/7] VALIDADOR DE SCHEMA DO BANCO DE DADOS")
    print("=" * 70)
    print(f"• Módulos de modelo encontrados: {', '.join(modules)}")
    print(f"• Índices compostos declarados: {len(declared_indexes)}")

    if errors:
        for err in errors:
            print(f"❌ {err}")
        return 1

    print("✅ [DB SCHEMA OK] Todos os modelos e índices estão sincronizados no init_db()!")
    return 0


if __name__ == "__main__":
    project_root = Path(__file__).resolve().parent.parent
    sys.exit(run_check(project_root))
