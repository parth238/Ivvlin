#!/usr/bin/env python3
"""Make SSP re-engagement unconditional except explicit DND and broaden CTWA flags."""
import json
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW_ID = "KJ7xHvkYnMtJ9EKe"
SSP_ID = "370d4053-be24-4368-8f8b-68d8d9da4b03"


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
    nodes = {n["name"]: n for n in workflow["nodes"]}
    cold = nodes.get("Is Cold Locked?")
    if not cold:
        raise SystemExit("Is Cold Locked? node missing")
    cold["parameters"]["conditions"] = {
        "options": {"caseSensitive": True, "leftValue": "", "typeValidation": "loose", "version": 1},
        "conditions": [{"id": "ssp-cold-reply-disabled", "leftValue": False, "rightValue": True, "operator": {"type": "boolean", "operation": "equals"}}],
        "combinator": "and",
    }

    for name in ("Parse Interakt Inbound", "Vaani Engagement Router"):
        code = nodes[name]["parameters"].get("jsCode", "")
        old = "if (_nt.includes('interested in') && _nt.includes(_nm(proj))) { _ctwa = true; break; }"
        if old in code:
            code = code.replace(old, "if (_nt.includes(_nm(proj)) || _nt.includes(slug)) { _ctwa = true; break; }")
        old2 = "if (nt.includes('interested in') && nt.includes(normMsg(t.project))) { ctwaMatch = t; break; }"
        if old2 in code:
            code = code.replace(old2, "if (nt.includes(normMsg(t.project)) || (t.slug && nt.includes(t.slug))) { ctwaMatch = t; break; }")
        nodes[name]["parameters"]["jsCode"] = code

    payload = {"name": workflow["name"], "nodes": workflow["nodes"], "connections": workflow["connections"], "settings": {"executionOrder": (workflow.get("settings") or {}).get("executionOrder", "v1")}}
    req = urllib.request.Request(url, data=json.dumps(payload).encode(), headers=headers, method="PUT")
    with urllib.request.urlopen(req, timeout=60) as r:
        result = json.load(r)
    print(json.dumps({"deployed": result.get("id"), "ssp_client_id": SSP_ID, "cold_reply_block_disabled": True, "bare_project_ctwa_enabled": True}))


if __name__ == "__main__":
    main()
