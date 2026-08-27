#!/usr/bin/env python3
"""
Patch n8n workflows and Supabase so that booked/completed site visits ALWAYS get 100 score (Hot).
"""

from __future__ import annotations

import json
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]


def load_env() -> dict[str, str]:
    env: dict[str, str] = {}
    p = ROOT / ".env.local"
    if p.is_file():
        for line in p.read_text().splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"')
    return env


def request_json(url: str, *, api_key: str, method: str = "GET", body: dict[str, Any] | None = None) -> dict[str, Any]:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {
        "X-N8N-API-KEY": api_key,
        "Accept": "application/json",
    }
    if body is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode("utf-8"))


def patch_supabase_lead(supabase_url: str, service_key: str, lead_id: str, score: int = 100, status: str = "hot"):
    url = f"{supabase_url.rstrip('/')}/rest/v1/leads?lead_id=eq.{lead_id}"
    req = urllib.request.Request(
        url,
        data=json.dumps({"score": score, "status": status}).encode("utf-8"),
        headers={
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
            "Content-Type": "application/json",
            "Prefer": "return=representation"
        },
        method="PATCH"
    )
    with urllib.request.urlopen(req) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        print(f"Updated lead {lead_id} in Supabase -> score: {score}, status: {status}")
        return res


def patch_workflow(base: str, api_key: str, wid: str):
    print(f"\n--- Patching scoring in workflow {wid} ---")
    url = f"{base}/api/v1/workflows/{wid}"
    wf = request_json(url, api_key=api_key)
    nodes = {n["name"]: n for n in wf.get("nodes", [])}

    # 1. Patch Rule-Based Scoring Engine
    if "Rule-Based Scoring Engine" in nodes:
        code = nodes["Rule-Based Scoring Engine"]["parameters"]["jsCode"]
        # Replace the scoring thresholds
        code = code.replace(
            "if (lead.stage === 'site_visit_booked') score = Math.max(score, 70);",
            "if (lead.stage === 'site_visit_booked' || lead.stage === 'site_visit_completed') score = 100;"
        )
        code = code.replace(
            "if (lead.stage === 'site_visit_completed') score = Math.max(score, 80);",
            "if (signals.site_visit_requested && signals.positive_visit_reply) score = Math.max(score, 100);"
        )
        nodes["Rule-Based Scoring Engine"]["parameters"]["jsCode"] = code
        print("Updated 'Rule-Based Scoring Engine' with 100 score for site visits")

    # 2. Patch Process Visit Action
    if "Process Visit Action" in nodes:
        code = nodes["Process Visit Action"]["parameters"]["jsCode"]
        code = code.replace(
            "body: { stage: 'site_visit_booked', next_follow_up: newAt, last_contact_at: new Date().toISOString() },",
            "body: { stage: 'site_visit_booked', score: 100, status: 'hot', next_follow_up: newAt, last_contact_at: new Date().toISOString() },"
        )
        code = code.replace(
            "body: { stage: 'site_visit_completed', last_contact_at: new Date().toISOString() },",
            "body: { stage: 'site_visit_completed', score: 100, status: 'hot', last_contact_at: new Date().toISOString() },"
        )
        nodes["Process Visit Action"]["parameters"]["jsCode"] = code
        print("Updated 'Process Visit Action' with 100 score for site visits")

    # 3. Patch Create Site Visit Record (if present)
    if "Create Site Visit Record" in nodes:
        code = nodes["Create Site Visit Record"]["parameters"].get("jsCode", "")
        if "body: { stage: 'site_visit_booked'" in code and "score:" not in code:
            code = code.replace(
                "body: { stage: 'site_visit_booked',",
                "body: { stage: 'site_visit_booked', score: 100, status: 'hot',"
            )
            nodes["Create Site Visit Record"]["parameters"]["jsCode"] = code
            print("Updated 'Create Site Visit Record' with 100 score")

    # 4. Patch Mark Visit Rescheduled / Mark Visit Complete (if present)
    for name in ["Mark Visit Rescheduled", "Mark Visit Complete"]:
        if name in nodes:
            code = nodes[name]["parameters"].get("jsCode", "")
            if "body: { stage: 'site_visit_booked'" in code and "score:" not in code:
                code = code.replace(
                    "body: { stage: 'site_visit_booked',",
                    "body: { stage: 'site_visit_booked', score: 100, status: 'hot',"
                )
                nodes[name]["parameters"]["jsCode"] = code
                print(f"Updated '{name}' with 100 score")

    payload = {
        "name": wf["name"],
        "nodes": wf["nodes"],
        "connections": wf["connections"],
        "staticData": wf.get("staticData"),
        "settings": {
            "executionOrder": (wf.get("settings") or {}).get("executionOrder", "v1")
        },
    }
    res = request_json(url, api_key=api_key, method="PUT", body=payload)
    print(f"DEPLOYED successfully to {wid}! UpdatedAt: {res.get('updatedAt')}")


def main():
    env = load_env()
    base = env.get("N8N_BASE_URL", "https://n8n.ivvlin.com").rstrip("/")
    api_key = env.get("N8N_API_KEY", "")
    supabase_url = env.get("NEXT_PUBLIC_SUPABASE_URL", "")
    service_key = env.get("SUPABASE_SERVICE_ROLE_KEY", "")

    if not base or not api_key:
        raise SystemExit("Need N8N_BASE_URL and N8N_API_KEY in .env.local")

    # Update demo lead
    patch_supabase_lead(supabase_url, service_key, "L-242021", 100, "hot")

    # Patch workflows
    for wid in ["xe7QYDX1kCo32pxg", "KJ7xHvkYnMtJ9EKe"]:
        patch_workflow(base, api_key, wid)


if __name__ == "__main__":
    main()
