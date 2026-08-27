#!/usr/bin/env python3
"""
Deploy organic routing and dynamic tenant resolution to live n8n workflow and update assets/Vaani.json.
"""

from __future__ import annotations

import json
import urllib.request
from pathlib import Path
from patch_vaani_organic_and_tenant_routing import patch_workflow

ROOT = Path(__file__).resolve().parents[1]
WF_PATH = ROOT.parent / "assets" / "Vaani.json"
WORKFLOW_ID = "KJ7xHvkYnMtJ9EKe"


def load_env() -> dict[str, str]:
    env: dict[str, str] = {}
    p = ROOT / ".env.local"
    if p.is_file():
        for line in p.read_text().splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def request_json(url: str, *, api_key: str, method: str = "GET", body: dict | None = None) -> dict:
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


def main() -> None:
    env = load_env()
    base = env.get("N8N_BASE_URL", "https://n8n.ivvlin.com").rstrip("/")
    api_key = env.get("N8N_API_KEY", "")

    if not base or not api_key:
        raise SystemExit("Need N8N_BASE_URL and N8N_API_KEY in .env.local")

    url = f"{base}/api/v1/workflows/{WORKFLOW_ID}"
    print(f"Fetching latest live workflow {WORKFLOW_ID}...")
    wf = request_json(url, api_key=api_key)
    print(f"Fetched workflow: {wf['name']} with {len(wf.get('nodes', []))} nodes.")

    # Save pre-deploy snapshot
    Path("/tmp/wf-live-before-organic-routing.json").write_text(json.dumps(wf, indent=2), encoding="utf-8")

    # Apply patch
    patched = patch_workflow(wf)
    print(f"Patched workflow successfully. Node count: {len(patched['nodes'])}")

    # Update local assets/Vaani.json
    WF_PATH.write_text(json.dumps(patched, indent=2) + "\n", encoding="utf-8")
    print(f"Updated local file: {WF_PATH}")

    # Prepare PUT payload
    payload = {
        "name": patched["name"],
        "nodes": patched["nodes"],
        "connections": patched["connections"],
        "staticData": patched.get("staticData"),
        "settings": {
            "executionOrder": (patched.get("settings") or {}).get("executionOrder", "v1")
        },
    }

    print(f"Deploying to live n8n workflow {WORKFLOW_ID}...")
    res = request_json(url, api_key=api_key, method="PUT", body=payload)
    print(f"✓ Deployed successfully! UpdatedAt: {res.get('updatedAt')}, Active: {res.get('active')}")

    # Save post-deploy snapshot
    Path("/tmp/wf-live-after-organic-routing.json").write_text(json.dumps(res, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
