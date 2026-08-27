#!/usr/bin/env python3
"""Remove the duplicate SSP welcome send and retain Interakt request IDs in logs."""
from __future__ import annotations

import json
import os
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load_env() -> dict[str, str]:
    env = dict(os.environ)
    for line in (ROOT / ".env.local").read_text().splitlines():
        if "=" not in line or line.lstrip().startswith("#"):
            continue
        key, value = line.split("=", 1)
        env.setdefault(key.strip(), value.strip().strip('"').strip("'"))
    return env


def put_payload(workflow: dict) -> dict:
    # n8n rejects read-only workflow metadata on PUT.
    return {
        "name": workflow["name"],
        "nodes": workflow["nodes"],
        "connections": workflow["connections"],
        "settings": {
            "executionOrder": (workflow.get("settings") or {}).get("executionOrder", "v1")
        },
    }


def main() -> None:
    env = load_env()
    base = env.get("N8N_BASE_URL", "").rstrip("/")
    key = env.get("N8N_API_KEY", "")
    workflow_id = env.get("N8N_WORKFLOW_ID", "")
    if not (base and key and workflow_id):
        raise SystemExit("Need N8N_BASE_URL, N8N_API_KEY and N8N_WORKFLOW_ID")

    url = f"{base}/api/v1/workflows/{workflow_id}"
    req = urllib.request.Request(url, headers={"X-N8N-API-KEY": key})
    with urllib.request.urlopen(req, timeout=60) as response:
        workflow = json.load(response)

    nodes = {node["name"]: node for node in workflow["nodes"]}
    connections = workflow["connections"]

    # The false/non-Zepto branch used to launch Send WhatsApp to Lead directly
    # *and* through Send Intro Video Link -> cooldown -> Send WhatsApp to Lead.
    # Keep only the latter sequence, so intro_2 is sent exactly once.
    gate = connections.get("Zepto CTWA First Touch?", {}).get("main")
    if not gate or len(gate) < 2:
        raise SystemExit("Expected Zepto CTWA First Touch? to have two output branches")
    before = gate[1]
    after = [edge for edge in before if edge.get("node") != "Send WhatsApp to Lead"]
    if len(after) == len(before):
        raise SystemExit("Duplicate direct Send WhatsApp to Lead edge was not found")
    gate[1] = after

    # Preserve the provider's accepted/queued message ID.  A blank ID made
    # delivery triage impossible even on successful Interakt responses.
    changed_logs = []
    for name in ("Log Intro Video Message", "Log Outbound Message"):
        node = nodes.get(name)
        if not node:
            raise SystemExit(f"Missing required node: {name}")
        body = node.get("parameters", {}).get("jsonBody", "")
        old = "provider_message_id: ''"
        new = "provider_message_id: String(($input.first().json || {}).id || ($input.first().json || {}).message_id || '').trim()"
        if old in body:
            node["parameters"]["jsonBody"] = body.replace(old, new)
            changed_logs.append(name)
        elif "provider_message_id" not in body:
            raise SystemExit(f"{name} does not define provider_message_id")

    if "--check" in sys.argv:
        print("Would remove direct duplicate welcome edge and update:", ", ".join(changed_logs) or "already updated")
        return

    payload = json.dumps(put_payload(workflow)).encode()
    put = urllib.request.Request(
        url,
        data=payload,
        method="PUT",
        headers={"X-N8N-API-KEY": key, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(put, timeout=60) as response:
        result = json.load(response)
    print("Deployed", result.get("id", workflow_id))
    print("Removed duplicate direct welcome send; provider IDs logged by:", ", ".join(changed_logs) or "already configured")


if __name__ == "__main__":
    main()
