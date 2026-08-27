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


OLD_HINTS = """const PROJECT_HINTS = [
  [/Keshav|Park|Ext|keshav\\s*park\\s*ext/i, 'keshav-park-ext'],
  [/Safal|Repose|safal\\s*repose/i, 'safal-repose'],
  [/Airen|Woodlands|airen\\s*woodlands/i, 'airen-woodlands'],
  [/Akashneem|Palms|akashneem\\s*palms/i, 'akashneem-palms'],
  [/Akashneem|Vara|akashneem\\s*vara/i, 'akashneem-vara'],
  [/Sumeru|Hills|sumeru\\s*hills/i, 'sumeru-hills'],
  [/Safal|Vrindavan|safal\\s*vrindavan/i, 'safal-vrindavan'],
  [/Safal|Garden|City|safal\\s*garden\\s*city/i, 'safal-garden-city'],
];"""

NEW_HINTS = """const PROJECT_HINTS = [
  [/safal\\s*garden\\s*city|garden\\s*city/i, 'safal-garden-city'],
  [/safal\\s*vrindavan|vrindavan/i, 'safal-vrindavan'],
  [/safal\\s*repose|repose/i, 'safal-repose'],
  [/airen\\s*woodlands|woodlands?/i, 'airen-woodlands'],
  [/akashneem\\s*palms|palms/i, 'akashneem-palms'],
  [/akashneem\\s*vara|\\bvara\\b/i, 'akashneem-vara'],
  [/sumeru\\s*hills|sumeru/i, 'sumeru-hills'],
  [/keshav\\s*park\\s*ext|keshav\\s*park/i, 'keshav-park-ext'],
];"""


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

    patched_nodes = []
    for node in wf.get("nodes", []):
        params = node.get("parameters", {})
        code = params.get("jsCode", "")
        if OLD_HINTS in code:
            params["jsCode"] = code.replace(OLD_HINTS, NEW_HINTS)
            patched_nodes.append(node["name"])
        elif "/Safal|Repose" in code:
            # Replace single regexes
            code = code.replace("[/Safal|Repose|safal\\s*repose/i, 'safal-repose']", "[/safal\\s*repose|repose/i, 'safal-repose']")
            code = code.replace("[/Safal|Garden|City|safal\\s*garden\\s*city/i, 'safal-garden-city']", "[/safal\\s*garden\\s*city|garden\\s*city/i, 'safal-garden-city']")
            code = code.replace("[/Safal|Vrindavan|safal\\s*vrindavan/i, 'safal-vrindavan']", "[/safal\\s*vrindavan|vrindavan/i, 'safal-vrindavan']")
            params["jsCode"] = code
            patched_nodes.append(node["name"])

    print(f"Patched {len(patched_nodes)} nodes: {patched_nodes}")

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


if __name__ == "__main__":
    main()
