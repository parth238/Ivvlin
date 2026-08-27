#!/usr/bin/env python3
"""Undo the multi-tenant Airen follow-up patch from the SSP workflow.

Airen runs its own workflow (``Vaani — Airen Group``), so the SSP workflow must
stay single-tenant. The revert is byte-exact: every node the Airen patch touched
is restored from a baseline export, and the restore only runs when
``baseline + airen patch == live`` for those nodes, which proves no later SSP
change is being thrown away.

Usage:
  python3 scripts/revert-ssp-airen-followup-patch.py --check
  python3 scripts/revert-ssp-airen-followup-patch.py --deploy
  python3 scripts/revert-ssp-airen-followup-patch.py --check --baseline /path/to/export.json
"""

from __future__ import annotations

import argparse
import json
import os
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
SSP_CLIENT_ID = "370d4053-be24-4368-8f8b-68d8d9da4b03"
AIREN_CLIENT_ID = "1fe4e5ee-beef-493c-8b2d-4e2b64561e47"
INTEGRATION_NODE = "Fetch Follow-Up Interakt Integration"
PATCH_MARKER = "[ivvlyn] multi-tenant airen followup v1"
CODE_NODES = ("Smart Action Calculator", "Merge Client Into Lead")
DEFAULT_BASELINE = Path("/tmp/ivvlyn-followup-workflow-before-pause.json")

# The transforms below are the multi-tenant patch that was mistakenly applied to
# the SSP workflow. They are kept here only to reproduce the patched state from
# the baseline export, which is what proves the revert is not discarding any
# later SSP change.
_PATCHED_TENANT_KEY_EXPR = (
    "={{ (function(){ const k=String($('Merge Client Into Lead').item.json."
    "interakt_api_key||'').trim().replace(/[\\r\\n\\t ]+/g,''); "
    "if(!k) throw new Error('followup_missing_tenant_interakt_key'); "
    "return 'Basic '+k; })() }}"
)


def _patched_read_leads_url() -> str:
    return (
        "={{ $env.SUPABASE_URL }}/rest/v1/leads?select=*"
        f"&client_id=in.({SSP_CLIENT_ID},{AIREN_CLIENT_ID})"
        "&follow_up_step=gte.1&follow_up_step=lte.10"
        "&cold_locked=eq.false&follow_up_paused=eq.false&dnd=eq.false"
        "&status=not.in.(closed,lost)&mode=neq.human"
    )


def _set_header(parameters: dict[str, Any], name: str, value: str) -> None:
    headers = parameters.setdefault("headerParameters", {}).setdefault("parameters", [])
    for header in headers:
        if str(header.get("name", "")).lower() == name.lower():
            header["name"] = name
            header["value"] = value
            return
    headers.append({"name": name, "value": value})


def apply_reverted_patch(workflow: dict[str, Any]) -> dict[str, Any]:
    """Re-apply the patch being undone, so the live state can be verified."""
    for node in workflow["nodes"]:
        name = str(node.get("name", ""))
        parameters = node.setdefault("parameters", {})

        if name == "Read Leads - Supabase":
            parameters["url"] = _patched_read_leads_url()

        if name.startswith("Send WhatsApp - ") or name.startswith("Notify Salesperson - "):
            parameters["url"] = "https://api.interakt.ai/v1/public/message/"
            parameters["sendHeaders"] = True
            parameters["authentication"] = "none"
            _set_header(parameters, "Authorization", _PATCHED_TENANT_KEY_EXPR)
            body = parameters.get("jsonBody")
            if isinstance(body, str):
                merge = "$('Merge Client Into Lead').item.json"
                body = body.replace("$env.INTERAKT_API_KEY", f"{merge}.interakt_api_key")
                body = body.replace("$env.INTERAKT_COUNTRY_CODE", f"{merge}.interakt_country_code")
                body = body.replace("$env.INTERAKT_TEMPLATE_LANG", f"{merge}.interakt_template_lang")
                parameters["jsonBody"] = body

        if name.startswith("Update Lead - "):
            url = str(parameters.get("url", ""))
            if "/rest/v1/leads?" in url and "client_id=eq." not in url:
                parameters["url"] = (
                    url
                    + "&client_id=eq.{{ encodeURIComponent(String($('Route By Action')"
                    ".item.json.client_id)) }}"
                )

        if name.startswith("Log Followup Message - "):
            body = parameters.get("jsonBody")
            if isinstance(body, str) and "client_id:" not in body:
                parameters["jsonBody"] = body.replace(
                    "return { lead_id: uuid,",
                    "return { client_id: String(prep.client_id || "
                    "$('Route By Action').item.json.client_id || ''), lead_id: uuid,",
                    1,
                )
    return workflow


def load_env() -> None:
    path = ROOT / ".env.local"
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.lstrip().startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def request_json(
    url: str, *, api_key: str, method: str = "GET", body: dict[str, Any] | None = None
) -> dict[str, Any]:
    raw = None if body is None else json.dumps(body).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=raw,
        method=method,
        headers={"X-N8N-API-KEY": api_key, "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=90) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        detail = error.read().decode("utf-8", errors="replace")[:2000]
        raise RuntimeError(f"n8n HTTP {error.code}: {detail}") from error


def touched(name: str) -> bool:
    return (
        name.startswith("Send WhatsApp - ")
        or name.startswith("Notify Salesperson - ")
        or name.startswith("Update Lead - ")
        or name.startswith("Log Followup Message - ")
        or name in {"Read Leads - Supabase", "Smart Action Calculator", "Merge Client Into Lead"}
    )


def revert(live: dict[str, Any], baseline: dict[str, Any]) -> tuple[list[str], list[str]]:
    """Restore patched nodes from the baseline. Returns (restored, unexplained)."""
    expected = apply_reverted_patch(json.loads(json.dumps(baseline)))

    baseline_nodes = {node["name"]: node for node in baseline["nodes"]}
    expected_nodes = {node["name"]: node for node in expected["nodes"]}

    restored: list[str] = []
    unexplained: list[str] = []
    for node in live["nodes"]:
        name = node.get("name", "")
        if not touched(name) or name not in baseline_nodes:
            continue
        live_params = json.dumps(node.get("parameters"), sort_keys=True)
        base_params = json.dumps(baseline_nodes[name].get("parameters"), sort_keys=True)
        if live_params == base_params:
            continue
        # The two code nodes were replaced wholesale, so they are matched on the
        # patch marker instead of being regenerated here.
        marked = name in CODE_NODES and PATCH_MARKER in str(
            node.get("parameters", {}).get("jsCode", "")
        )
        if not marked and live_params != json.dumps(
            expected_nodes[name].get("parameters"), sort_keys=True
        ):
            unexplained.append(name)
            continue
        node["parameters"] = json.loads(json.dumps(baseline_nodes[name]["parameters"]))
        restored.append(name)

    if unexplained:
        return restored, unexplained

    live["nodes"] = [node for node in live["nodes"] if node.get("name") != INTEGRATION_NODE]
    connections = live.setdefault("connections", {})
    connections.pop(INTEGRATION_NODE, None)
    baseline_connections = baseline.get("connections", {})
    if "Fetch Client Config 2" in baseline_connections:
        connections["Fetch Client Config 2"] = json.loads(
            json.dumps(baseline_connections["Fetch Client Config 2"])
        )
    return restored, unexplained


def validate(workflow: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    nodes = {node.get("name"): node for node in workflow.get("nodes", [])}
    if INTEGRATION_NODE in nodes:
        errors.append("Airen integration node still present")

    read_url = str(nodes.get("Read Leads - Supabase", {}).get("parameters", {}).get("url", ""))
    if AIREN_CLIENT_ID in read_url:
        errors.append("Read Leads still selects Airen leads")
    if SSP_CLIENT_ID not in read_url:
        errors.append("Read Leads lost the SSP client scope")

    calc = str(nodes.get("Smart Action Calculator", {}).get("parameters", {}).get("jsCode", ""))
    if "hot-template-campaign-v1" not in calc:
        errors.append("calculator is not back on the SSP hot-template campaign")
    for prefix in ("airen_repose_", "airen_palms_", "airen_vara_", "airen_garden_", "airen_vrindavan_"):
        if prefix in calc:
            errors.append(f"calculator still maps {prefix}")

    merge = str(nodes.get("Merge Client Into Lead", {}).get("parameters", {}).get("jsCode", ""))
    if "merge client config fix v3-all-items" not in merge:
        errors.append("merge node is not back on the SSP baseline")
    if "integrations" in merge:
        errors.append("merge node still resolves tenant integrations")

    for node in workflow.get("nodes", []):
        name = str(node.get("name", ""))
        if not (name.startswith("Send WhatsApp - ") or name.startswith("Notify Salesperson - ")):
            continue
        blob = json.dumps(node.get("parameters", {}))
        if "followup_missing_tenant_interakt_key" in blob:
            errors.append(f"{name}: still uses the tenant Interakt guard")
        if "$env.INTERAKT_API_KEY" not in blob:
            errors.append(f"{name}: lost the SSP Interakt key expression")

    first = workflow.get("connections", {}).get("Fetch Client Config 2", {}).get("main", [[]])
    if not first or not first[0] or first[0][0].get("node") != "Merge Client Into Lead":
        errors.append("Fetch Client Config 2 is not wired straight into Merge Client Into Lead")
    return sorted(set(errors))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--deploy", action="store_true")
    parser.add_argument("--baseline", default=str(DEFAULT_BASELINE))
    args = parser.parse_args()
    if not args.check and not args.deploy:
        parser.error("choose --check or --deploy")

    baseline_path = Path(args.baseline)
    if not baseline_path.exists():
        raise SystemExit(f"baseline export not found: {baseline_path}")
    baseline = json.loads(baseline_path.read_text(encoding="utf-8"))
    baseline = baseline.get("data", baseline)

    load_env()
    base = os.environ.get("N8N_BASE_URL", "").rstrip("/")
    workflow_id = os.environ.get("N8N_WORKFLOW_ID", "")
    api_key = os.environ.get("N8N_API_KEY", "")
    if not base or not workflow_id or not api_key:
        raise SystemExit("Need N8N_BASE_URL, N8N_WORKFLOW_ID and N8N_API_KEY")

    url = f"{base}/api/v1/workflows/{workflow_id}"
    workflow = request_json(url, api_key=api_key)
    if AIREN_CLIENT_ID in str(workflow.get("name", "")).lower() or "airen" in str(
        workflow.get("name", "")
    ).lower():
        raise SystemExit(
            f"refusing to revert {workflow.get('name')!r}: this script only targets the SSP workflow"
        )

    before = len(workflow.get("nodes", []))
    restored, unexplained = revert(workflow, baseline)
    if unexplained:
        raise SystemExit(
            "live nodes differ from baseline in ways the Airen patch does not explain; "
            "refusing to revert:\n- " + "\n- ".join(sorted(unexplained))
        )
    errors = validate(workflow)
    if errors:
        raise SystemExit("revert validation failed:\n- " + "\n- ".join(errors))

    print(
        json.dumps(
            {
                "ok": True,
                "mode": "deploy" if args.deploy else "check",
                "workflow": workflow.get("name"),
                "workflow_id": workflow_id,
                "baseline": str(baseline_path),
                "nodes_before": before,
                "nodes_after": len(workflow.get("nodes", [])),
                "nodes_restored": len(restored),
            },
            indent=2,
        )
    )
    if not args.deploy:
        return

    payload = {
        "name": workflow["name"],
        "nodes": workflow["nodes"],
        "connections": workflow["connections"],
        "staticData": workflow.get("staticData"),
        "settings": {
            "executionOrder": (workflow.get("settings") or {}).get("executionOrder", "v1")
        },
    }
    result = request_json(url, api_key=api_key, method="PUT", body=payload)
    print(
        json.dumps(
            {
                "deployed": True,
                "id": result.get("id"),
                "active": result.get("active"),
                "updatedAt": result.get("updatedAt"),
                "nodes": len(result.get("nodes", [])),
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
