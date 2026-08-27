#!/usr/bin/env python3
"""SSP: do not let a stale vaani_managed flag suppress an active AI lead."""
import json
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW_ID = "KJ7xHvkYnMtJ9EKe"


def main() -> None:
    env = {}
    for line in (ROOT / ".env.local").read_text().splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
    url = env["N8N_BASE_URL"].rstrip("/") + f"/api/v1/workflows/{WORKFLOW_ID}"
    headers = {"X-N8N-API-KEY": env["N8N_API_KEY"], "Content-Type": "application/json"}
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60) as r:
        workflow = json.load(r)
    node = next((n for n in workflow["nodes"] if n["name"] == "Check Vaani Managed WF3"), None)
    if not node:
        raise SystemExit("Check Vaani Managed WF3 missing")
    code = node["parameters"].get("jsCode", "")
    old = "const managed = lead.vaani_managed !== false && String(lead.vaani_managed).toLowerCase() !== 'false';"
    if old not in code:
        raise SystemExit("Unexpected gate code; refusing to deploy")
    code = code.replace(old, "// SSP production: active AI mode is authoritative; legacy flags can be stale.\nconst managed = true;")
    node["parameters"]["jsCode"] = code
    payload = {"name": workflow["name"], "nodes": workflow["nodes"], "connections": workflow["connections"], "settings": {"executionOrder": (workflow.get("settings") or {}).get("executionOrder", "v1")}}
    req = urllib.request.Request(url, data=json.dumps(payload).encode(), headers=headers, method="PUT")
    with urllib.request.urlopen(req, timeout=60) as r:
        result = json.load(r)
    print(json.dumps({"deployed": result.get("id"), "active_ai_not_suppressed_by_legacy_flag": True}))


if __name__ == "__main__":
    main()
