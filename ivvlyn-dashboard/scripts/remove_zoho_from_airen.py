#!/usr/bin/env python3
"""
Remove all Zoho nodes and connections from Airen Group workflow (xe7QYDX1kCo32pxg) only.
Preserves all Meta, WhatsApp, Brochure, Site Visit, and Claude pipelines.
"""

from __future__ import annotations

import json
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
AIREN_WORKFLOW_ID = "xe7QYDX1kCo32pxg"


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


def main():
    env = load_env()
    base = env.get("N8N_BASE_URL", "https://n8n.ivvlin.com").rstrip("/")
    api_key = env.get("N8N_API_KEY", "")

    if not base or not api_key:
        raise SystemExit("Need N8N_BASE_URL and N8N_API_KEY in .env.local")

    url = f"{base}/api/v1/workflows/{AIREN_WORKFLOW_ID}"
    wf = request_json(url, api_key=api_key)

    nodes = wf.get("nodes", [])
    conns = wf.get("connections", {})

    zoho_keywords = [
        "zoho",
        "workflow 7",
        "workflow 8",
        "trigger vaani first message",
        "prep vaani trigger",
        "create push lead",
        "skip push - already",
        "skip - already in supabase",
    ]

    nodes_to_remove = set()
    for n in nodes:
        name = n["name"]
        if any(kw in name.lower() for kw in zoho_keywords):
            nodes_to_remove.add(name)

    print(f"Found {len(nodes_to_remove)} Zoho-related nodes to remove from Airen workflow:")
    for name in sorted(nodes_to_remove):
        print(f"  - {name}")

    # Filter nodes
    new_nodes = [n for n in nodes if n["name"] not in nodes_to_remove]

    # Filter connections
    new_conns = {}
    for src, targets in conns.items():
        if src in nodes_to_remove:
            continue
        new_targets = {}
        for out_type, branches in targets.items():
            new_branches = []
            for branch in branches:
                new_branch = [dest for dest in branch if dest.get("node") not in nodes_to_remove]
                if new_branch:
                    new_branches.append(new_branch)
            if new_branches:
                new_targets[out_type] = new_branches
        if new_targets:
            new_conns[src] = new_targets

    print(f"\nRemaining nodes in Airen workflow: {len(new_nodes)} (was {len(nodes)})")
    print(f"Remaining connection sources: {len(new_conns)} (was {len(conns)})")

    payload = {
        "name": wf["name"],
        "nodes": new_nodes,
        "connections": new_conns,
        "staticData": wf.get("staticData"),
        "settings": {
            "executionOrder": (wf.get("settings") or {}).get("executionOrder", "v1")
        },
    }

    res = request_json(url, api_key=api_key, method="PUT", body=payload)
    print(f"\n✅ DEPLOYED clean Airen workflow (xe7QYDX1kCo32pxg) without Zoho! UpdatedAt: {res.get('updatedAt')}")


if __name__ == "__main__":
    main()
