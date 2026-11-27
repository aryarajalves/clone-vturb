# -*- coding: utf-8 -*-
"""
Auditoria de Otimização de Conexões e Banco de Dados - SmartVSL
Verifica:
  1. Connection Pooling em database.py
  2. Índices explícitos em 100% das ForeignKeys nos models
  3. Ausência de vazamento de sessões manuais (SessionLocal()) sem try/finally: close()
Uso: python scripts/check_db_optimization.py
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


def check_connection_pooling(database_file: Path) -> List[str]:
    errors: List[str] = []
    if not database_file.exists():
        return ["backend/app/core/database.py não encontrado."]

    content = database_file.read_text(encoding="utf-8")
    required_tokens = ["pool_pre_ping", "pool_size", "max_overflow", "pool_recycle", "pool_timeout"]
    for token in required_tokens:
        if token not in content:
            errors.append(f"Parâmetro de pool '{token}' ausente em backend/app/core/database.py.")
    return errors


def check_foreign_key_indexes(models_dir: Path) -> tuple[int, List[str]]:
    fk_count = 0
    errors: List[str] = []

    for py_file in sorted(models_dir.glob("*.py")):
        if py_file.name == "__init__.py":
            continue

        tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=str(py_file))
        for cls in [n for n in tree.body if isinstance(n, ast.ClassDef)]:
            composite_indexed_cols: Set[str] = set()
            for stmt in cls.body:
                if isinstance(stmt, ast.Assign):
                    for target in stmt.targets:
                        if isinstance(target, ast.Name) and target.id == "__table_args__":
                            for sub in ast.walk(stmt.value):
                                if isinstance(sub, ast.Call):
                                    fn = sub.func.id if isinstance(sub.func, ast.Name) else getattr(sub.func, "attr", "")
                                    if fn == "Index" and len(sub.args) >= 2:
                                        col_arg = sub.args[1]
                                        if isinstance(col_arg, ast.Constant) and isinstance(col_arg.value, str):
                                            composite_indexed_cols.add(col_arg.value)

            for stmt in cls.body:
                if not isinstance(stmt, ast.Assign):
                    continue
                if not any(isinstance(t, ast.Name) for t in stmt.targets):
                    continue
                col_name = stmt.targets[0].id
                if not isinstance(stmt.value, ast.Call):
                    continue
                fn = stmt.value.func.id if isinstance(stmt.value.func, ast.Name) else getattr(stmt.value.func, "attr", "")
                if fn != "Column":
                    continue

                has_fk = any(
                    isinstance(arg, ast.Call)
                    and (
                        (isinstance(arg.func, ast.Name) and arg.func.id == "ForeignKey")
                        or (isinstance(arg.func, ast.Attribute) and arg.func.attr == "ForeignKey")
                    )
                    for arg in stmt.value.args
                )
                if not has_fk:
                    continue

                fk_count += 1
                has_index_kw = any(
                    kw.arg == "index" and isinstance(kw.value, ast.Constant) and kw.value.value is True
                    for kw in stmt.value.keywords
                )
                if not has_index_kw and col_name not in composite_indexed_cols:
                    errors.append(
                        f"{py_file.name}:{cls.name}.{col_name} possui ForeignKey sem index=True."
                    )

    return fk_count, errors


def check_session_leaks(app_dir: Path) -> List[str]:
    errors: List[str] = []
    for py_file in sorted(app_dir.rglob("*.py")):
        if py_file.name == "database.py":
            continue
        source = py_file.read_text(encoding="utf-8")
        tree = ast.parse(source, filename=str(py_file))

        for node in ast.walk(tree):
            if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                continue
            calls_session_local = any(
                isinstance(sub, ast.Call)
                and isinstance(sub.func, ast.Name)
                and sub.func.id == "SessionLocal"
                for sub in ast.walk(node)
            )
            if not calls_session_local:
                continue

            has_try_finally_close = False
            for sub in ast.walk(node):
                if isinstance(sub, ast.Try) and sub.finalbody:
                    for fin_node in ast.walk(ast.Module(body=sub.finalbody, type_ignores=[])):
                        if (
                            isinstance(fin_node, ast.Call)
                            and isinstance(fin_node.func, ast.Attribute)
                            and fin_node.func.attr == "close"
                        ):
                            has_try_finally_close = True
                            break
            if not has_try_finally_close:
                errors.append(
                    f"{py_file.relative_to(app_dir.parent.parent)}:{node.name} chama SessionLocal() sem try/finally: .close()."
                )
    return errors


def run_check(root_dir: Path) -> int:
    app_dir = root_dir / "backend" / "app"
    database_file = app_dir / "core" / "database.py"
    models_dir = app_dir / "models"

    pool_errors = check_connection_pooling(database_file)
    fk_count, fk_errors = check_foreign_key_indexes(models_dir)
    leak_errors = check_session_leaks(app_dir)

    all_errors = pool_errors + fk_errors + leak_errors

    print("\n" + "=" * 70)
    print("⚡ [7/7] AUDITORIA DE OTIMIZAÇÃO DE BANCO E CONEXÕES")
    print("=" * 70)
    print(f"• ForeignKeys verificadas: {fk_count}")

    if all_errors:
        for err in all_errors:
            print(f"❌ {err}")
        return 1

    print("✅ [DB OPTIMIZATION OK] Pool, índices de FK e fechamento de sessões íntegros!")
    return 0


if __name__ == "__main__":
    project_root = Path(__file__).resolve().parent.parent
    sys.exit(run_check(project_root))
