from __future__ import annotations

import json
import urllib.request
import uuid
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


def main() -> None:
    env = load_env()
    base = env.get("N8N_BASE_URL", "https://n8n.ivvlin.com").rstrip("/")
    api_key = env.get("N8N_API_KEY", "")

    if not base or not api_key:
        raise SystemExit("Need N8N_BASE_URL and N8N_API_KEY in .env.local")

    wid = AIREN_WORKFLOW_ID
    url = f"{base}/api/v1/workflows/{wid}"
    print(f"\n--- Fetching Airen workflow {wid} ---")
    wf = request_json(url, api_key=api_key)

    nodes = wf.get("nodes", [])
    node_names = {n["name"] for n in nodes}

    wait_node_name = "Wait for Intro 1 Delivery"
    if wait_node_name not in node_names:
        wait_node = {
            "parameters": {
                "amount": 4,
                "unit": "seconds"
            },
            "id": f"wait-intro1-{uuid.uuid4().hex[:8]}",
            "name": wait_node_name,
            "type": "n8n-nodes-base.wait",
            "typeVersion": 1.1,
            "position": [5700, 4400]
        }
        nodes.append(wait_node)
        print(f"Added '{wait_node_name}' node.")

    connections = wf.get("connections", {})

    # Rewire Outbound Cooldown Skip? - Welcome -> Wait for Intro 1 Delivery -> Send WhatsApp to Lead
    skip_node_conns = connections.get("Outbound Cooldown Skip? - Welcome", {}).get("main", [[], []])
    if len(skip_node_conns) > 1:
        # Output 1 connects to false branch (send welcome)
        output_1 = skip_node_conns[1]
        has_send_wa = any(c.get("node") == "Send WhatsApp to Lead" for c in output_1)
        if has_send_wa:
            # Replace Send WhatsApp to Lead target with Wait for Intro 1 Delivery
            new_output_1 = [c for c in output_1 if c.get("node") != "Send WhatsApp to Lead"]
            new_output_1.append({"node": wait_node_name, "type": "main", "index": 0})
            skip_node_conns[1] = new_output_1
            connections["Outbound Cooldown Skip? - Welcome"]["main"] = skip_node_conns
            print("Rewired 'Outbound Cooldown Skip? - Welcome' -> 'Wait for Intro 1 Delivery'")

    # Connect Wait for Intro 1 Delivery -> Send WhatsApp to Lead
    connections[wait_node_name] = {
        "main": [
            [
                {
                    "node": "Send WhatsApp to Lead",
                    "type": "main",
                    "index": 0
                }
            ]
        ]
    }
    print("Connected 'Wait for Intro 1 Delivery' -> 'Send WhatsApp to Lead'")

    payload = {
        "name": wf["name"],
        "nodes": nodes,
        "connections": connections,
        "staticData": wf.get("staticData"),
        "settings": {
            "executionOrder": (wf.get("settings") or {}).get("executionOrder", "v1")
        },
    }
    res = request_json(url, api_key=api_key, method="PUT", body=payload)
    print(f"DEPLOYED successfully to {wid}! UpdatedAt: {res.get('updatedAt')}")


if __name__ == "__main__":
    main()
