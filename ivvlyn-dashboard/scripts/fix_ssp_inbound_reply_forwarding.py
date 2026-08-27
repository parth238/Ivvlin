#!/usr/bin/env python3
"""Remove SSP's failing HTTP self-call between Interakt ingress and Vaani reply."""
from __future__ import annotations

import json
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SSP_WORKFLOW_ID = "KJ7xHvkYnMtJ9EKe"


def env() -> dict[str, str]:
    values: dict[str, str] = {}
    for line in (ROOT / ".env.local").read_text().splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def request(url: str, key: str, method: str = "GET", body: dict | None = None) -> dict:
    headers = {"X-N8N-API-KEY": key, "Accept": "application/json"}
    data = None if body is None else json.dumps(body).encode()
    if data is not None:
        headers["Content-Type"] = "application/json"
    with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers, method=method), timeout=60) as response:
        return json.loads(response.read())


def patch(workflow: dict) -> None:
    names = {node["name"] for node in workflow["nodes"]}
    required = {"Prep Existing Payload", "Forward to Workflow 3", "Extract Phone Number"}
    missing = required - names
    if missing:
        raise SystemExit(f"SSP reply forwarding nodes missing: {sorted(missing)}")
    connections = workflow.setdefault("connections", {})
    # The prepared payload already has senderId/text/message_id in exactly the
    # shape consumed by Extract Phone Number. Direct wiring prevents a 502 on
    # the public n8n URL from silently abandoning an inbound customer reply.
    connections["Prep Existing Payload"] = {
        "main": [[{"node": "Extract Phone Number", "type": "main", "index": 0}]]
    }
    connections.pop("Forward to Workflow 3", None)
    workflow["nodes"] = [node for node in workflow["nodes"] if node["name"] != "Forward to Workflow 3"]


def main() -> None:
    values = env()
    url = values["N8N_BASE_URL"].rstrip("/") + f"/api/v1/workflows/{SSP_WORKFLOW_ID}"
    workflow = request(url, values["N8N_API_KEY"])
    patch(workflow)
    node_names = {node["name"] for node in workflow["nodes"]}
    assert "Forward to Workflow 3" not in node_names
    assert workflow["connections"]["Prep Existing Payload"]["main"][0][0]["node"] == "Extract Phone Number"
    payload = {
        "name": workflow["name"],
        "nodes": workflow["nodes"],
        "connections": workflow["connections"],
        "settings": {"executionOrder": (workflow.get("settings") or {}).get("executionOrder", "v1")},
    }
    result = request(url, values["N8N_API_KEY"], "PUT", payload)
    print(json.dumps({"deployed": result.get("id"), "removed_http_self_call": True, "direct_target": "Extract Phone Number"}))


if __name__ == "__main__":
    main()
