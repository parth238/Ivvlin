#!/usr/bin/env python3
"""Record Vaani's actual inbound-reply send time on SSP leads."""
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
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60) as response:
        workflow = json.load(response)
    node = next((n for n in workflow["nodes"] if n["name"] == "Update Lead - Enhanced"), None)
    if not node:
        raise SystemExit("Update Lead - Enhanced missing")
    body = node.get("parameters", {}).get("jsonBody", "")
    if "last_agent_response_at" not in body:
        anchor = "  patch.last_contact_at = $now.toISO();"
        if anchor not in body:
            raise SystemExit("Unexpected Update Lead - Enhanced body; refusing deploy")
        node["parameters"]["jsonBody"] = body.replace(anchor, anchor + "\n  patch.last_agent_response_at = $now.toISO();", 1)
    payload = {"name": workflow["name"], "nodes": workflow["nodes"], "connections": workflow["connections"], "settings": {"executionOrder": (workflow.get("settings") or {}).get("executionOrder", "v1")}}
    request = urllib.request.Request(url, data=json.dumps(payload).encode(), headers=headers, method="PUT")
    with urllib.request.urlopen(request, timeout=60) as response:
        result = json.load(response)
    print(json.dumps({"deployed": result.get("id"), "inbound_response_timestamp": True}))


if __name__ == "__main__":
    main()
