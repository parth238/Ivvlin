#!/usr/bin/env python3
"""
Patch testing-only phone allowlist guard into Vaani n8n workflows (Airen Group & multi-client).
Only phone ending with 6265447844 will receive any outbound message or AI reply.
All other numbers are safely routed to silent / human mode with 0 outgoing messages.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
ALLOWED_PHONE_SUFFIX = "6265447844"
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


def patch_parse_interakt_inbound(node: dict[str, Any]) -> bool:
    code = node.get("parameters", {}).get("jsCode", "")
    if not code or GUARD_MARKER in code:
        return False

    target = "let phone = digits(customer.channel_phone_number || traits.phone || traits.phone_number || '');"
    replacement = f"""// {GUARD_MARKER}
const clean = (v) => String(v ?? '').trim();
const digits = (v) => clean(v).replace(/\\D/g, '');

let phone = digits(customer.channel_phone_number || traits.phone || traits.phone_number || '');
const _isAllowedTestPhone = phone.endsWith('{ALLOWED_PHONE_SUFFIX}');
if (!_isAllowedTestPhone) {{
  // Safety: Non-test phone during testing mode -> ACK with 200 to Interakt, do not trigger AI or outbound
  return [{{ json: {{
    skip: true,
    ack_only: true,
    reason: 'testing_mode_blocked_non_test_phone',
    phone,
    interakt_type: eventType || 'message_received'
  }} }}];
}}"""

    if "const clean = (v) => String(v ?? '').trim();\nconst digits = (v) => clean(v).replace(/\\D/g, '');\n\nlet phone = digits(customer.channel_phone_number || traits.phone || traits.phone_number || '');" in code:
        node["parameters"]["jsCode"] = code.replace(
            "const clean = (v) => String(v ?? '').trim();\nconst digits = (v) => clean(v).replace(/\\D/g, '');\n\nlet phone = digits(customer.channel_phone_number || traits.phone || traits.phone_number || '');",
            replacement
        )
        return True
    elif target in code:
        node["parameters"]["jsCode"] = code.replace(target, replacement)
        return True
    return False


def patch_extract_phone_number(node: dict[str, Any]) -> bool:
    code = node.get("parameters", {}).get("jsCode", "")
    if not code or GUARD_MARKER in code:
        return False

    guard = f"""
// {GUARD_MARKER}
for (const r of (results || [])) {{
  const _digits = String((r && r.json && (r.json.phone || r.json.clean_phone)) || '').replace(/\\D/g, '');
  if (!_digits.endsWith('{ALLOWED_PHONE_SUFFIX}')) {{
    r.json.skip_ai_reply = true;
    r.json.mode = 'human';
    r.json.skip_reason = 'testing_mode_blocked_non_test_phone';
  }}
}}
"""
    if "return results;" in code:
        idx = code.rfind("return results;")
        node["parameters"]["jsCode"] = code[:idx] + guard + code[idx:]
        return True
    return False


def patch_vaani_engagement_router(node: dict[str, Any]) -> bool:
    code = node.get("parameters", {}).get("jsCode", "")
    if not code or GUARD_MARKER in code:
        return False

    guard = f"""
// {GUARD_MARKER}
const _routerPhone = String(ev.sid || norm.sid || lead.phone || '').replace(/\\D/g, '');
if (!_routerPhone.endsWith('{ALLOWED_PHONE_SUFFIX}')) {{
  vaani_route = 'silent';
  vaani_gate_reason = 'testing_mode_blocked_non_test_phone';
}}
"""
    if "return [{" in code:
        idx = code.rfind("return [{")
        node["parameters"]["jsCode"] = code[:idx] + guard + code[idx:]
        return True
    return False


def patch_check_ai_mode(node: dict[str, Any]) -> bool:
    conditions = node.get("parameters", {}).get("conditions", {})
    cond_list = conditions.get("conditions", [])
    if not cond_list:
        return False

    expr = f"""={{{{ (() => {{
  /* {GUARD_MARKER} */
  const row = Array.isArray($json) ? ($json[0] || {{}}) : ($json || {{}});
  let ext = {{}};
  try {{ ext = $('Extract Phone Number').first().json || {{}}; }} catch (e) {{}}
  if (ext.skip_ai_reply === true || String(ext.skip_ai_reply).toLowerCase() === 'true') return 'human';
  
  const phone = String(row.phone || ext.phone || '').replace(/\\D/g, '');
  if (!phone.endsWith('{ALLOWED_PHONE_SUFFIX}')) return 'human';
  
  return String(row.mode || 'ai').toLowerCase();
}})() }}}}"""

    changed = False
    for c in cond_list:
        if "leftValue" in c:
            c["leftValue"] = expr
            changed = True
    return changed


def patch_parse_enhanced_reply(node: dict[str, Any]) -> bool:
    code = node.get("parameters", {}).get("jsCode", "")
    if not code or GUARD_MARKER in code:
        return False

    # Fix literal escaped newline in comment header if present
    code = code.replace("Supabase\\n/**", "Supabase\n/**")

    guard = f"""
// {GUARD_MARKER}
const _repDigits = String(phone || (typeof lead !== 'undefined' && lead && lead.phone) || (typeof ext !== 'undefined' && ext && (ext.phone || ext.clean_phone)) || '').replace(/\\D/g, '');
if (!_repDigits.endsWith('{ALLOWED_PHONE_SUFFIX}')) {{
  text = '';
  reply_text = '';
}}
"""
    if "return [{" in code:
        idx = code.rfind("return [{")
        node["parameters"]["jsCode"] = code[:idx] + guard + code[idx:]
        return True
    return False


def patch_prepare_wa_request(node: dict[str, Any]) -> bool:
    code = node.get("parameters", {}).get("jsCode", "")
    if not code or GUARD_MARKER in code:
        return False

    guard = f"""
// {GUARD_MARKER}
const _waToDigits = String(phoneDigits || current.phone || lead.phone || '').replace(/\\D/g, '').trim();
if (!_waToDigits.endsWith('{ALLOWED_PHONE_SUFFIX}')) {{
  return [{{ json: {{ skip: true, skip_reason: 'testing_mode_blocked_non_test_phone' }} }}];
}}
"""
    if "const phoneDigits = String(current.phone || lead.phone || '').replace(/\\D/g, '').trim();" in code:
        node["parameters"]["jsCode"] = code.replace(
            "const phoneDigits = String(current.phone || lead.phone || '').replace(/\\D/g, '').trim();",
            f"const phoneDigits = String(current.phone || lead.phone || '').replace(/\\D/g, '').trim();\n{guard}"
        )
        return True
    return False


def patch_followup_calculator(node: dict[str, Any]) -> bool:
    code = node.get("parameters", {}).get("jsCode", "")
    if not code or GUARD_MARKER in code:
        return False

    guard = f"""// {GUARD_MARKER}
const _rawRows = $input.all();
const _filteredRows = _rawRows.filter((item) => {{
  const row = (item && item.json) || {{}};
  const ph = String(row.phone || '').replace(/\\D/g, '');
  return ph.endsWith('{ALLOWED_PHONE_SUFFIX}');
}});
"""
    if "const items = $input.all();" in code:
        node["parameters"]["jsCode"] = code.replace(
            "const items = $input.all();",
            f"{guard}const items = _filteredRows;"
        )
        return True
    return False


def patch_workflow(wf: dict[str, Any]) -> tuple[dict[str, Any], list[str]]:
    patched = []
    nodes = {n["name"]: n for n in wf.get("nodes", [])}

    if "Parse Interakt Inbound" in nodes and patch_parse_interakt_inbound(nodes["Parse Interakt Inbound"]):
        patched.append("Parse Interakt Inbound")
    if "Extract Phone Number" in nodes and patch_extract_phone_number(nodes["Extract Phone Number"]):
        patched.append("Extract Phone Number")
    if "Vaani Engagement Router" in nodes and patch_vaani_engagement_router(nodes["Vaani Engagement Router"]):
        patched.append("Vaani Engagement Router")
    if "Check AI Mode" in nodes and patch_check_ai_mode(nodes["Check AI Mode"]):
        patched.append("Check AI Mode")
    if "Parse Enhanced Reply" in nodes and patch_parse_enhanced_reply(nodes["Parse Enhanced Reply"]):
        patched.append("Parse Enhanced Reply")
    if "Prepare WA Request" in nodes and patch_prepare_wa_request(nodes["Prepare WA Request"]):
        patched.append("Prepare WA Request")

    for fnode in ["Calculate Follow-Up Actions", "Calculate Follow-up", "Follow-up Calculator"]:
        if fnode in nodes and patch_followup_calculator(nodes[fnode]):
            patched.append(fnode)

    return wf, patched


def main() -> None:
    parser = argparse.ArgumentParser(description="Patch 6265447844 phone allowlist guard into n8n workflows")
    parser.add_argument("--workflow-id", help="Airen workflow ID to patch (default: Airen only)")
    parser.add_argument("--deploy", action="store_true", help="Deploy changes to live n8n")
    parser.add_argument("--file", help="Local JSON file to patch")
    args = parser.parse_args()

    env = load_env()
    base = env.get("N8N_BASE_URL", "https://n8n.ivvlin.com").rstrip("/")
    api_key = env.get("N8N_API_KEY", "")

    if args.file:
        p = Path(args.file)
        wf = json.loads(p.read_text(encoding="utf-8"))
        _, patched = patch_workflow(wf)
        p.write_text(json.dumps(wf, indent=2), encoding="utf-8")
        print(f"Patched {len(patched)} nodes in {args.file}: {patched}")
        return

    if not base or not api_key:
        raise SystemExit("Need N8N_BASE_URL and N8N_API_KEY in .env.local")

    # Test guards are an Airen-only tool.  SSP must never be silenced by a
    # testing allowlist, even when this script is invoked without arguments.
    if args.workflow_id == "KJ7xHvkYnMtJ9EKe":
        raise SystemExit("Refusing to install a testing guard on SSP production workflow")
    target_ids = [args.workflow_id] if args.workflow_id else ["xe7QYDX1kCo32pxg"]

    for wid in target_ids:
        print(f"\n--- Fetching workflow {wid} ---")
        url = f"{base}/api/v1/workflows/{wid}"
        wf = request_json(url, api_key=api_key)
        wname = wf.get("name")
        wact = wf.get("active")
        print(f"Workflow: {wname} | Active: {wact} | Nodes: {len(wf.get('nodes', []))}")

        _, patched = patch_workflow(wf)
        print(f"Patched {len(patched)} nodes: {patched}")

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
            print(f"DEPLOYED successfully to {wid}! UpdatedAt: {res.get('updatedAt')}")


if __name__ == "__main__":
    main()
