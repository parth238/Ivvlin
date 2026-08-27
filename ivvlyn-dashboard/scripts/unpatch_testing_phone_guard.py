#!/usr/bin/env python3
"""
Restore Vaani n8n workflows back to full multi-lead production mode (removes 6265447844 allowlist guard).
Run with:
  python3 scripts/unpatch_testing_phone_guard.py --deploy
"""

from __future__ import annotations

import argparse
import json
import os
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
GUARD_MARKER = "[ivvlyn] testing phone guard 6265447844 v1"


def load_env() -> dict[str, str]:
    env: dict[str, str] = {}
    p = ROOT / ".env.local"
    if p.is_file():
        for line in p.read_text().splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"')
    for k, v in os.environ.items():
        env[k] = v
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


def unpatch_node(node: dict[str, Any]) -> bool:
    params = node.get("parameters", {})
    changed = False

    # 1. jsCode nodes
    if "jsCode" in params and GUARD_MARKER in params["jsCode"]:
        code = params["jsCode"]
        # Remove guard blocks
        lines = code.splitlines()
        clean_lines = []
        skip_block = False
        for line in lines:
            if GUARD_MARKER in line:
                skip_block = True
                continue
            if skip_block:
                if line.strip().startswith("}") or line.strip() == "return results;" or line.strip().startswith("return [{") or line.strip().startswith("const items ="):
                    skip_block = False
                else:
                    continue
            clean_lines.append(line)
        params["jsCode"] = "\n".join(clean_lines)
        changed = True

    # 2. Check AI Mode condition
    if "conditions" in params:
        cond_list = params.get("conditions", {}).get("conditions", [])
        for c in cond_list:
            if GUARD_MARKER in str(c.get("leftValue", "")):
                # Restore original Check AI Mode expression
                c["leftValue"] = (
                    "={{ (() => { /* [ivvlyn] incoming reply hardening v2 empty-inbound-guard */ "
                    "const row = Array.isArray($json) ? ($json[0] || {}) : ($json || {}); "
                    "let ext = {}; try { ext = $('Extract Phone Number').first().json || {}; } catch (e) {} "
                    "if (ext.skip_ai_reply === true || String(ext.skip_ai_reply).toLowerCase() === 'true') return 'human'; "
                    "return String(row.mode || 'ai').toLowerCase(); })() }}"
                )
                changed = True

    # The original generic line-removal logic could remove the parser's
    # phone/normalizer declarations together with the guard. Restore that
    # production prelude defensively before a workflow can be deployed.
    if node.get("name") == "Parse Interakt Inbound" and "jsCode" in params:
        code = params["jsCode"]
        anchor = "const traits = customer.traits || {};\n\n"
        prelude = (
            "const clean = (v) => String(v ?? '').trim();\n"
            "const digits = (v) => clean(v).replace(/\\D/g, '');\n\n"
            "let phone = digits(customer.channel_phone_number || traits.phone || traits.phone_number || '');\n"
        )
        if "if (phone.length === 10)" in code and "let phone = digits(" not in code:
            if anchor not in code:
                raise SystemExit("Parse Interakt Inbound parser prelude anchor missing; refusing unsafe deploy")
            params["jsCode"] = code.replace(anchor, anchor + prelude, 1)
            changed = True

    return changed


def main() -> None:
    parser = argparse.ArgumentParser(description="Remove 6265447844 phone allowlist guard and restore full production mode")
    parser.add_argument("--workflow-id", help="Airen workflow ID to restore (default: Airen only)")
    parser.add_argument("--deploy", action="store_true", help="Deploy changes to live n8n")
    args = parser.parse_args()

    env = load_env()
    base = env.get("N8N_BASE_URL", "https://n8n.ivvlin.com").rstrip("/")
    api_key = env.get("N8N_API_KEY", "")

    if not base or not api_key:
        raise SystemExit("Need N8N_BASE_URL and N8N_API_KEY in .env.local")

    target_ids = [args.workflow_id] if args.workflow_id else ["xe7QYDX1kCo32pxg"]

    for wid in target_ids:
        print(f"\n--- Fetching workflow {wid} ---")
        url = f"{base}/api/v1/workflows/{wid}"
        wf = request_json(url, api_key=api_key)
        unpatched = []
        for n in wf.get("nodes", []):
            if unpatch_node(n):
                unpatched.append(n["name"])
        print(f"Unpatched {len(unpatched)} nodes in {wid}: {unpatched}")

        if args.deploy:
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
            print(f"RESTORED and deployed {wid} to all leads! UpdatedAt: {res.get('updatedAt')}")


if __name__ == "__main__":
    main()
