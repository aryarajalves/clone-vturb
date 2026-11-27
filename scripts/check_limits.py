# -*- coding: utf-8 -*-
"""
Validador de Limites de Código (Clean Code: Backend <= 1000 linhas, Frontend <= 500 linhas) - SmartVSL
Uso: python scripts/check_limits.py
"""

import sys
from pathlib import Path
from typing import List, Tuple

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

BACKEND_MAX_LINES = 1000
FRONTEND_MAX_LINES = 500
FRONTEND_EXTENSIONS = {".ts", ".tsx", ".js", ".jsx", ".css"}


def count_lines(file_path: Path) -> int:
    with open(file_path, "r", encoding="utf-8", errors="replace") as f:
        return sum(1 for _ in f)


def collect_file_line_counts(root_dir: Path) -> Tuple[List[Tuple[Path, int]], List[Tuple[Path, int]]]:
    backend_dir = root_dir / "backend" / "app"
    frontend_dir = root_dir / "frontend" / "src"

    backend_files: List[Tuple[Path, int]] = []
    if backend_dir.exists():
        for py_file in backend_dir.rglob("*.py"):
            if "__pycache__" in py_file.parts:
                continue
            backend_files.append((py_file.relative_to(root_dir), count_lines(py_file)))

    frontend_files: List[Tuple[Path, int]] = []
    if frontend_dir.exists():
        for src_file in frontend_dir.rglob("*"):
            if not src_file.is_file():
                continue
            if "tests" in src_file.parts or "node_modules" in src_file.parts:
                continue
            if src_file.suffix.lower() not in FRONTEND_EXTENSIONS:
                continue
            frontend_files.append((src_file.relative_to(root_dir), count_lines(src_file)))

    backend_files.sort(key=lambda x: x[1], reverse=True)
    frontend_files.sort(key=lambda x: x[1], reverse=True)
    return backend_files, frontend_files


def run_check(root_dir: Path) -> int:
    backend_files, frontend_files = collect_file_line_counts(root_dir)

    violations: List[str] = []
    for rel, lines in backend_files:
        if lines > BACKEND_MAX_LINES:
            violations.append(f"Backend acima de {BACKEND_MAX_LINES} linhas: {rel} ({lines} linhas)")

    for rel, lines in frontend_files:
        if lines > FRONTEND_MAX_LINES:
            violations.append(f"Frontend acima de {FRONTEND_MAX_LINES} linhas: {rel} ({lines} linhas)")

    print("\n" + "=" * 70)
    print("📏 [4/7] VALIDADOR DE LIMITES DE CÓDIGO (CLEAN CODE)")
    print("=" * 70)
    if backend_files:
        top_b = ", ".join(f"{p} ({n})" for p, n in backend_files[:3])
        print(f"• Top Backend (teto {BACKEND_MAX_LINES}):  {top_b}")
    if frontend_files:
        top_f = ", ".join(f"{p} ({n})" for p, n in frontend_files[:3])
        print(f"• Top Frontend (teto {FRONTEND_MAX_LINES}): {top_f}")

    if violations:
        for v in violations:
            print(f"❌ {v}")
        return 1

    print("✅ [LIMITES OK] Todos os arquivos estão dentro dos limites de Clean Code!")
    return 0


if __name__ == "__main__":
    project_root = Path(__file__).resolve().parent.parent
    sys.exit(run_check(project_root))
