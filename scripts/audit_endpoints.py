# -*- coding: utf-8 -*-
"""
Auditoria de Endpoints, Autenticação e Rate Limiting - SmartVSL
Uso: python scripts/audit_endpoints.py
"""

import ast
import sys
from pathlib import Path
from typing import Dict, List, Set, Tuple

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

HTTP_METHODS = {"get", "post", "put", "delete", "patch"}
AUTH_DEPENDENCIES = {
    "get_current_user",
    "get_current_user_or_api_key",
    "require_super_admin",
    "require_strict_super_admin",
}

# Rotas intencionalmente públicas: (método_http, path)
PUBLIC_ROUTE_ALLOWLIST: Dict[str, Set[Tuple[str, str]]] = {
    "health.py": {("get", "/")},
    "auth.py": {
        ("post", "/login"),
        ("get", "/invite/{token}"),
        ("post", "/send-verification-code"),
        ("post", "/register-invite"),
        ("get", "/validate-reset-token"),
        ("post", "/reset-password"),
    },
    "videos.py": {
        ("get", "/{video_id}"),
        ("post", "/{video_id}/events"),
        ("post", "/lead-event"),
        ("post", "/lead-play"),
        ("post", "/{video_id}/lead-play"),
    },
    # Player embutido do visitante reporta domínio bloqueado / falha de mídia (sem login)
    "http_errors.py": {("post", "/player-report")},
    # Marca (logo/cores) lida pelas telas de login e convite antes da autenticação
    "white_label.py": {("get", "")},
}

RATE_LIMITED_ROUTES: Dict[str, Set[Tuple[str, str]]] = {
    "auth.py": {
        ("post", "/login"),
        ("get", "/invite/{token}"),
        ("post", "/send-verification-code"),
        ("post", "/register-invite"),
        ("get", "/validate-reset-token"),
        ("post", "/reset-password"),
    },
    "videos.py": {
        ("get", "/{video_id}"),
        ("post", "/{video_id}/events"),
        ("post", "/lead-event"),
        ("post", "/lead-play"),
        ("post", "/{video_id}/lead-play"),
    },
    "http_errors.py": {("post", "/player-report")},
    "backups.py": {
        ("post", "/create"),
        ("post", "/{backup_id}/restore"),
    },
}

WEBHOOK_API_KEY_ROUTES: Set[str] = {
    "/lead-event",
    "/lead-play",
    "/{video_id}/lead-play",
}


def _extract_route_decorators(func_node: ast.AST) -> List[Tuple[str, str]]:
    routes: List[Tuple[str, str]] = []
    for dec in getattr(func_node, "decorator_list", []):
        if isinstance(dec, ast.Call) and isinstance(dec.func, ast.Attribute):
            if isinstance(dec.func.value, ast.Name) and dec.func.value.id == "router":
                if dec.func.attr in HTTP_METHODS and dec.args:
                    arg0 = dec.args[0]
                    if isinstance(arg0, ast.Constant) and isinstance(arg0.value, str):
                        routes.append((dec.func.attr, arg0.value))
    return routes


def _has_limiter_decorator(func_node: ast.AST) -> bool:
    for dec in getattr(func_node, "decorator_list", []):
        if isinstance(dec, ast.Call) and isinstance(dec.func, ast.Attribute):
            if (
                isinstance(dec.func.value, ast.Name)
                and dec.func.value.id == "limiter"
                and dec.func.attr == "limit"
            ):
                return True
    return False


def _extract_depends_names(func_node: ast.AST) -> Set[str]:
    names: Set[str] = set()
    args = getattr(func_node, "args", None)
    if not args:
        return names
    for default in args.defaults:
        if isinstance(default, ast.Call) and isinstance(default.func, ast.Name) and default.func.id == "Depends":
            if default.args and isinstance(default.args[0], ast.Name):
                names.add(default.args[0].id)
    return names


def _has_request_param(func_node: ast.AST) -> bool:
    args = getattr(func_node, "args", None)
    if not args:
        return False
    return any(arg.arg == "request" for arg in args.args)


def run_check(root_dir: Path) -> int:
    api_dir = root_dir / "backend" / "app" / "api"
    if not api_dir.exists():
        print("[ERRO] Diretório backend/app/api não encontrado.")
        return 1

    errors: List[str] = []
    total_routes = 0

    for py_file in sorted(api_dir.glob("*.py")):
        if py_file.name in {"__init__.py", "deps.py"}:
            continue

        tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=str(py_file))
        public_paths = PUBLIC_ROUTE_ALLOWLIST.get(py_file.name, set())
        rate_limited_paths = RATE_LIMITED_ROUTES.get(py_file.name, set())

        for node in tree.body:
            if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                continue
            route_paths = _extract_route_decorators(node)
            if not route_paths:
                continue

            total_routes += len(route_paths)
            deps = _extract_depends_names(node)
            has_auth = bool(deps & AUTH_DEPENDENCIES)
            has_limiter = _has_limiter_decorator(node)
            has_req = _has_request_param(node)

            for method, path in route_paths:
                route_key = (method, path)
                if route_key not in public_paths and not has_auth:
                    errors.append(
                        f"{py_file.name}:{node.name} ({method.upper()} {path}) é rota privada sem dependência de autenticação."
                    )

                if route_key in rate_limited_paths:
                    if not has_limiter:
                        errors.append(
                            f"{py_file.name}:{node.name} ({method.upper()} {path}) está sem decorador @limiter.limit(...)."
                        )
                    if not has_req:
                        errors.append(
                            f"{py_file.name}:{node.name} ({method.upper()} {path}) usa @limiter.limit sem parâmetro 'request: Request'."
                        )

                if py_file.name == "videos.py" and path in WEBHOOK_API_KEY_ROUTES:
                    if "verify_webhook_api_key" not in deps:
                        errors.append(
                            f"{py_file.name}:{node.name} ({method.upper()} {path}) deve exigir Depends(verify_webhook_api_key)."
                        )

    print("\n" + "=" * 70)
    print("🌐 [6/7] AUDITORIA DE ENDPOINTS, AUTH & RATE LIMITING")
    print("=" * 70)
    print(f"• Endpoints HTTP auditados nos roteadores: {total_routes}")

    if errors:
        for err in errors:
            print(f"❌ {err}")
        return 1

    print("✅ [ENDPOINTS OK] Autenticação, API Key e Rate Limiting validados!")
    return 0


if __name__ == "__main__":
    project_root = Path(__file__).resolve().parent.parent
    sys.exit(run_check(project_root))
