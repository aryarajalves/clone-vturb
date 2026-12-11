# -*- coding: utf-8 -*-
"""
Teste de Carga / Simulação de 100 Visitantes Simultâneos na VSL (Ambiente Local)
Cria um vídeo temporário, dispara 100 visitantes concorrentes (impressão, play, lead, retenção, CTA e clique),
compara exatamente Enviados vs. Gravados no banco (/metrics e /leads) e remove o vídeo temporário ao final.
"""
import asyncio
import os
import sys
import time
import uuid
from collections import Counter

import httpx

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

API_URL = os.getenv("STRESS_API_URL", "http://localhost:8003")
ADMIN_EMAIL = os.getenv("STRESS_ADMIN_EMAIL", "aryarajmarketing@gmail.com")
ADMIN_PASSWORD = os.getenv("STRESS_ADMIN_PASSWORD", "Admin123456!")
FALLBACK_EMAIL = "admin@vturb.com"


async def login(client: httpx.AsyncClient) -> str:
    for email, pwd in [
        (ADMIN_EMAIL, ADMIN_PASSWORD),
        (FALLBACK_EMAIL, "Admin123456!"),
        (ADMIN_EMAIL, "123456"),
    ]:
        res = await client.post(f"{API_URL}/auth/login", json={"email": email, "password": pwd})
        if res.status_code == 200:
            return res.json()["access_token"]
    raise RuntimeError("Não foi possível autenticar no backend local para rodar o teste de carga.")


async def simulate_single_visitor(
    client: httpx.AsyncClient,
    video_id: str,
    idx: int,
    same_ip: bool,
    status_counter: Counter,
):
    ip = "203.0.113.50" if same_ip else f"198.51.100.{(idx % 250) + 1}"
    headers = {"X-Forwarded-For": ip}
    sid = f"__stress_{uuid.uuid4().hex[:12]}"

    async def _post(path: str, payload: dict, label: str):
        try:
            r = await client.post(f"{API_URL}{path}", json=payload, headers=headers)
            status_counter[f"{label}:{r.status_code}"] += 1
            return r.status_code
        except Exception as exc:
            status_counter[f"{label}:ERR_{type(exc).__name__}"] += 1
            return 0

    # 1. Carrega metadados do vídeo (como o /embed/:id faz)
    try:
        r_get = await client.get(f"{API_URL}/videos/{video_id}", headers=headers)
        status_counter[f"get_video:{r_get.status_code}"] += 1
    except Exception as exc:
        status_counter[f"get_video:ERR_{type(exc).__name__}"] += 1

    # 2. Impression (100% dos 100 visitantes)
    await _post(
        f"/videos/{video_id}/events",
        {"event_type": "impression", "session_id": sid, "watch_time_seconds": 0.0},
        "impression",
    )

    # 3. Play + Lead (80% = primeiros 80 visitantes)
    if idx < 80:
        await _post(
            f"/videos/{video_id}/events",
            {"event_type": "play", "session_id": sid, "watch_time_seconds": 0.0},
            "play",
        )
        await _post(
            "/videos/lead-play",
            {
                "event": "vsl_play",
                "video_id": video_id,
                "name": f"Lead Stress {idx + 1}",
                "phone": f"+551199999{idx:04d}",
                "lead_id": f"stress_lead_{idx + 1}",
                "session_id": sid,
            },
            "lead_play",
        )
        # 4. Progresso 25% (60 visitantes) e 50% + CTA + Click (40 visitantes)
        if idx < 60:
            await _post(
                f"/videos/{video_id}/events",
                {"event_type": "progress_25", "session_id": sid, "watch_time_seconds": 30.0},
                "progress_25",
            )
        if idx < 40:
            await _post(
                f"/videos/{video_id}/events",
                {"event_type": "progress_50", "session_id": sid, "watch_time_seconds": 60.0},
                "progress_50",
            )
            await _post(
                f"/videos/{video_id}/events",
                {"event_type": "cta_reached", "session_id": sid, "watch_time_seconds": 60.0},
                "cta_reached",
            )
            await _post(
                f"/videos/{video_id}/events",
                {"event_type": "click", "session_id": sid, "watch_time_seconds": 65.0},
                "click",
            )


async def run_scenario(client: httpx.AsyncClient, auth_headers: dict, title: str, same_ip: bool):
    # Cria vídeo temporário
    create_res = await client.post(
        f"{API_URL}/videos/",
        headers=auth_headers,
        json={
            "title": f"__STRESS_TEMP_{uuid.uuid4().hex[:6]}__",
            "video_url": "https://example.com/stress-test.mp4",
            "duration": 120.0,
        },
    )
    assert create_res.status_code in (200, 201), f"Falha ao criar vídeo temp: {create_res.text}"
    video_id = create_res.json()["id"]

    status_counter: Counter = Counter()
    t0 = time.perf_counter()
    try:
        tasks = [
            simulate_single_visitor(client, video_id, i, same_ip, status_counter)
            for i in range(100)
        ]
        await asyncio.gather(*tasks)
        elapsed = round(time.perf_counter() - t0, 2)

        metrics_res = await client.get(
            f"{API_URL}/videos/{video_id}/metrics?period=all", headers=auth_headers
        )
        leads_res = await client.get(
            f"{API_URL}/videos/{video_id}/leads?period=all&page=1&limit=100", headers=auth_headers
        )
        metrics = metrics_res.json()
        leads = leads_res.json()

        print("=" * 72)
        print(f"CENÁRIO: {title} ({elapsed}s)")
        print("=" * 72)
        print(f"• Impressões Únicas:  esperado 100 | gravado {metrics.get('unique_impressions')}")
        print(f"• Plays Únicos:       esperado  80 | gravado {metrics.get('unique_plays')}")
        print(f"• Cliques CTA:        esperado  40 | gravado {metrics.get('total_clicks')}")
        print(f"• Leads Capturados:   esperado  80 | gravado {leads.get('total')}")
        print("• Resumo de status HTTP por operação:")
        for k, v in sorted(status_counter.items()):
            print(f"    {k}: {v}")
    finally:
        await client.delete(f"{API_URL}/videos/{video_id}", headers=auth_headers)


async def main():
    limits = httpx.Limits(max_connections=120, max_keepalive_connections=60)
    async with httpx.AsyncClient(timeout=20.0, limits=limits) as client:
        token = await login(client)
        auth_headers = {"Authorization": f"Bearer {token}"}
        await run_scenario(client, auth_headers, "A) 100 visitantes simultâneos (IPs distintos)", same_ip=False)
        await run_scenario(client, auth_headers, "B) 100 visitantes simultâneos (MESMO IP / webhook/CGNAT)", same_ip=True)


if __name__ == "__main__":
    asyncio.run(main())
