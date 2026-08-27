#!/usr/bin/env python3
"""
Patch live Supabase project configurations into Vaani — Airen Group (xe7QYDX1kCo32pxg).
Ensures accurate plot sizes and configurations are fetched live and enforced in Claude prompts.
"""

from __future__ import annotations

import argparse
import json
import os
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


def patch_enrich_reply_salesperson(node: dict[str, Any]) -> bool:
    code = node.get("parameters", {}).get("jsCode", "")
    if not code:
        return False

    # Ensure list mapping and catalog generation
    old_return_pattern = "return [{ json: {\n  ...lead,\n  primary_project_name: projName,"
    if "all_projects_catalog" in code:
        return False

    # Inject all_projects_catalog and configuration fields
    catalog_logic = """
const allProjectsCatalog = (Array.isArray(list) ? list : []).map((p, idx) => {
  const dname = p.display_name || p.name;
  const conf = p.configurations ? `Configurations: ${p.configurations}` : 'Plotted residential community';
  const loc = p.location_text ? `Location: ${p.location_text.trim()}` : '';
  const desc = p.description ? `Details: ${p.description.trim()}` : '';
  return `${idx + 1}) ${dname} — ${conf} | ${loc} | ${desc}`.trim();
}).join('\\n');

return [{ json: {
  ...lead,
  primary_project_name: projName,
  primary_configurations: String(matched?.configurations || lead.primary_configurations || lead.configurations || '').trim(),
  primary_description: String(matched?.description || lead.primary_description || lead.description || '').trim(),
  all_projects_catalog: allProjectsCatalog,"""

    if "return [{ json: {\n  ...lead,\n  primary_project_name: projName," in code:
        code = code.replace(
            "return [{ json: {\n  ...lead,\n  primary_project_name: projName,",
            catalog_logic
        )
    elif "return [{ json: {\n  ...lead," in code:
        code = code.replace(
            "return [{ json: {\n  ...lead,",
            catalog_logic
        )
    else:
        return False

    node["parameters"]["jsCode"] = code
    return True


def patch_claude_enhanced_reply(node: dict[str, Any]) -> bool:
    params = node.get("parameters", {})
    body_params = params.get("bodyParameters", {}).get("parameters", [])
    changed = False

    for param in body_params:
        if param.get("name") == "messages":
            val = param.get("value", "")
            # Fix snapshot project configurations & all projects catalog
            if "primary_configurations" not in val and "'Primary project: ' +" in val:
                val = val.replace(
                    "'Primary project: ' + String(lead.primary_project_name || '') + '\\n' +",
                    "'Primary project: ' + String(lead.primary_project_name || '') + '\\n' +\n"
                    "    'Project configurations (STRICT size ground truth from Supabase): ' + String(lead.primary_configurations || lead.configurations || '') + '\\n' +\n"
                    "    'Project description: ' + String(lead.primary_description || lead.description || '') + '\\n' +\n"
                    "    'All Airen Projects & Configurations (live from Supabase):\\n' + String(lead.all_projects_catalog || '') + '\\n' +"
                )
                param["value"] = val
                changed = True

        if param.get("name") == "system":
            val = param.get("value", "")
            # Fix any missing '+' in salesperson contact
            val = val.replace(
                "'\\nSalesperson contact: When confirming a site visit, ALWAYS include the salesperson FULL NAME from CRM snapshot '\n    '(Salesperson name field)",
                "'\\nSalesperson contact: When confirming a site visit, ALWAYS include the salesperson FULL NAME from CRM snapshot ' +\n    '(Salesperson name field)"
            )
            val = val.replace(
                "'\\nSalesperson contact: When confirming a site visit, ALWAYS include the salesperson FULL NAME from CRM snapshot '\n    \"(Salesperson name field)",
                "'\\nSalesperson contact: When confirming a site visit, ALWAYS include the salesperson FULL NAME from CRM snapshot ' +\n    \"(Salesperson name field)"
            )
            if "Project configurations & size accuracy (MANDATORY)" not in val:
                size_rule = (
                    "\\nProject configurations & size accuracy (MANDATORY): Always use the exact plot sizes and configurations provided in the CRM snapshot / Supabase project catalog. "
                    "Never invent or hallucinate plot sizes (e.g. NEVER quote fake small sizes like 100-500 sq ft). "
                    "For Safal Garden City the plots are 800–2,000 sq ft; for Akashneem Palms 800–1,200 sq ft; for Safal Repose 3,600–5,500 sq ft; for Airen Woodlands 5,000+ sq ft; for Safal Vrindavan 1,200–2,100 sq ft; for Keshav Park Ext 600–700 sq ft; for Sumeru Hills 800–1,200 sq ft; for Akashneem Vara 800–1,150 sq ft. "
                    "When mentioning plot sizes to the customer, quote the exact range from Supabase.' +"
                )
                val = val.replace(
                    "'\\nLanguage quality: Use natural Hindi/Hinglish grammar.",
                    size_rule + "\n    '\\nLanguage quality: Use natural Hindi/Hinglish grammar."
                )
            param["value"] = val
            changed = True

    return changed


def patch_budget_matcher_configurations(node: dict[str, Any]) -> bool:
    code = node.get("parameters", {}).get("jsCode", "")
    if not code:
        return False

    if "primary_configurations: primaryProject?.configurations" in code:
        return False

    # Attach configurations to Budget Matcher return
    if "primary_video_url: primaryVideo," in code:
        code = code.replace(
            "primary_video_url: primaryVideo,",
            "primary_video_url: primaryVideo,\n  primary_configurations: String(primaryProject?.configurations || '').trim(),\n  primary_description: String(primaryProject?.description || '').trim(),"
        )
        node["parameters"]["jsCode"] = code
        return True
    return False


def patch_workflow(wf: dict[str, Any]) -> tuple[dict[str, Any], list[str]]:
    patched = []
    nodes = {n["name"]: n for n in wf.get("nodes", [])}

    if "Enrich Reply Salesperson" in nodes and patch_enrich_reply_salesperson(nodes["Enrich Reply Salesperson"]):
        patched.append("Enrich Reply Salesperson")
    if "Claude - Enhanced Vaani Reply" in nodes and patch_claude_enhanced_reply(nodes["Claude - Enhanced Vaani Reply"]):
        patched.append("Claude - Enhanced Vaani Reply")
    if "Budget Matcher" in nodes and patch_budget_matcher_configurations(nodes["Budget Matcher"]):
        patched.append("Budget Matcher")

    return wf, patched


def main() -> None:
    parser = argparse.ArgumentParser(description="Patch live Supabase project configurations into Airen workflow")
    parser.add_argument("--deploy", action="store_true", help="Deploy changes to live n8n")
    args = parser.parse_args()

    env = load_env()
    base = env.get("N8N_BASE_URL", "https://n8n.ivvlin.com").rstrip("/")
    api_key = env.get("N8N_API_KEY", "")

    if not base or not api_key:
        raise SystemExit("Need N8N_BASE_URL and N8N_API_KEY in .env.local")

    wid = AIREN_WORKFLOW_ID
    url = f"{base}/api/v1/workflows/{wid}"
    print(f"\n--- Fetching Airen workflow {wid} ---")
    wf = request_json(url, api_key=api_key)
    print(f"Workflow: {wf.get('name')} | Nodes: {len(wf.get('nodes', []))}")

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
