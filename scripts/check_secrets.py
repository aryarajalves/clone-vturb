# -*- coding: utf-8 -*-
"""
Scanner de Segredos e Credenciais no Repositório - SmartVSL
Uso: python scripts/check_secrets.py
"""

import re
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

SECRET_PATTERNS: List[Tuple[str, re.Pattern[str]]] = [
    ("OpenAI API Key", re.compile(r"sk-proj-[A-Za-z0-9_-]{20,}")),
    ("GitHub PAT", re.compile(r"(?:ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})")),
    ("Chave Privada PEM", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")),
    ("Brevo API Key Real", re.compile(r"xkeysib-[a-f0-9]{40,}")),
    ("AWS Access Key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("Slack Webhook", re.compile(r"https://hooks\.slack\.com/services/T[A-Z0-9]+/B[A-Z0-9]+/[A-Za-z0-9]+")),
]

IGNORED_EXTENSIONS = {
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".ico",
    ".woff", ".woff2", ".ttf", ".mp4", ".webm", ".mov", ".gz", ".zip",
}


def mask_secret(value: str) -> str:
    if len(value) <= 8:
        return "****"
    return f"{value[:4]}****{value[-4:]}"


def _is_forbidden_env_file(rel_path: str) -> bool:
    norm = rel_path.replace("\\", "/")
    name = Path(norm).name
    if name.endswith(".example"):
        return False
    return name == ".env" or name.startswith(".env.")


def _should_skip_scan(rel_path: str) -> bool:
    norm = rel_path.replace("\\", "/")
    if norm.endswith(".example"):
        return True
    if norm.startswith("scripts/") or "/tests/" in norm or norm.startswith("tests/"):
        return True
    if "node_modules/" in norm or "/dist/" in norm:
        return True
    if Path(norm).suffix.lower() in IGNORED_EXTENSIONS:
        return True
    return False


def scan_text_for_secrets(content: str, rel_path: str) -> List[str]:
    findings: List[str] = []
    for label, pattern in SECRET_PATTERNS:
        for match in pattern.finditer(content):
            findings.append(f"{rel_path}: {label} detectado ({mask_secret(match.group(0))})")
    return findings


def _git_file_list(root_dir: Path, args: List[str]) -> List[str]:
    res = subprocess.run(
        ["git", *args],
        cwd=str(root_dir),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if res.returncode != 0:
        return []
    return [line.strip() for line in res.stdout.splitlines() if line.strip()]


def run_check(root_dir: Path) -> int:
    tracked = _git_file_list(root_dir, ["ls-files"])
    staged = _git_file_list(root_dir, ["diff", "--cached", "--name-only"])
    candidate_files = sorted(set(tracked) | set(staged))

    findings: List[str] = []

    for rel_path in candidate_files:
        if _is_forbidden_env_file(rel_path):
            findings.append(f"Arquivo de ambiente sensível rastreado/staged no Git: {rel_path}")
            continue
        if _should_skip_scan(rel_path):
            continue
        full_path = root_dir / rel_path
        if not full_path.is_file():
            continue
        try:
            content = full_path.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            continue
        findings.extend(scan_text_for_secrets(content, rel_path))

    print("\n" + "=" * 70)
    print("🔐 [2/7] SCANNER DE SEGREDOS E CREDENCIAIS")
    print("=" * 70)
    print(f"• Arquivos inspecionados: {len(candidate_files)}")

    if findings:
        for item in findings:
            print(f"❌ {item}")
        return 1

    print("✅ [SECRETS OK] Nenhuma credencial real ou arquivo .env sensível exposto!")
    return 0


if __name__ == "__main__":
    project_root = Path(__file__).resolve().parent.parent
    sys.exit(run_check(project_root))
