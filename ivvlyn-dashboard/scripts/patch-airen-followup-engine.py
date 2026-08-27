#!/usr/bin/env python3
"""Put the Airen hot-template follow-up campaign into the Airen n8n workflow.

Airen runs its own workflow (``Vaani — Airen Group``); the SSP workflow must stay
single-tenant, so this script refuses to touch anything that is not Airen.

What it changes in the follow-up branch:
- reads Airen follow-up leads for steps 1..10 (the approved sequences are 10 long);
- resolves the Airen Interakt credentials from Supabase inside the hourly branch,
  which previously only happened on the webhook branches, leaving the follow-up
  sends without a key;
- maps the five documented Airen project series to their approved
  ``airen_<series>_<step>`` templates, header images and body values, built from
  `docs/whatsapp-templates-airen-meta.md`;
- holds (never falls back to SSP templates) for projects without a mapping;
- stamps ``client_id`` on follow-up message logs and lead updates.

Usage:
  python3 scripts/patch-airen-followup-engine.py --check-live
  python3 scripts/patch-airen-followup-engine.py --deploy
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import os
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
AIREN_CLIENT_ID = "1fe4e5ee-beef-493c-8b2d-4e2b64561e47"
SSP_CLIENT_ID = "370d4053-be24-4368-8f8b-68d8d9da4b03"
AIREN_WORKFLOW_ID = "xe7QYDX1kCo32pxg"
MARKER = "[ivvlyn] airen followup hot templates v1"
CREDS_NODE = "Load Airen Interakt Creds Followup"
DELAYS_HOURS = [4, 24, 48, 48, 48, 48, 48, 72, 72, 48]

FOLLOWUP_SEND_NODES = (
    "Send WhatsApp - Properties",
    "Send WhatsApp - Urgent",
    "Send WhatsApp - Social Proof",
    "Send WhatsApp - Breakup",
    "Send WhatsApp - Email Nudge",
)

OLD_CREDS_LIST = (
    "const names=['Load Airen Interakt Creds','Load Airen Interakt Creds Reply',"
    "'Load Airen Interakt Creds LeadCap'];"
)
NEW_CREDS_LIST = (
    "try { const mk=String((($('Merge Client Into Lead').item||{}).json||{})"
    ".interakt_api_key||'').trim(); if(mk) return mk; } catch(e) {} "
    f"const names=['{CREDS_NODE}','Load Airen Interakt Creds',"
    "'Load Airen Interakt Creds Reply','Load Airen Interakt Creds LeadCap'];"
)

READ_LEADS_URL = (
    "={{ $env.SUPABASE_URL }}/rest/v1/leads?select=*"
    "&client_id=eq.{{ encodeURIComponent(String($env.AIREN_CLIENT_ID || $env.CLIENT_ID || "
    f"'{AIREN_CLIENT_ID}')) }}}}"
    "&follow_up_step=gte.1&follow_up_step=lte.10"
    "&cold_locked=eq.false&follow_up_paused=eq.false&dnd=eq.false"
    "&status=not.in.(closed,lost)&mode=neq.human"
)


def load_template_map() -> dict[str, dict[str, Any]]:
    spec = importlib.util.spec_from_file_location(
        "airen_template_map", ROOT / "scripts" / "airen_template_map.py"
    )
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module.build_map(), module.SERIES


def calculator_js() -> str:
    templates, series_meta = load_template_map()
    compact = {
        name: {"h": entry["header"], "p": entry["params"]} for name, entry in templates.items()
    }
    return f"""// {MARKER}
const AIREN = '{AIREN_CLIENT_ID}';
const DELAYS = {json.dumps(DELAYS_HOURS)};
// Approved Interakt templates, generated from docs/whatsapp-templates-airen-meta.md:
// h = header image, p = body values (slot = per-lead field, text = approved copy).
const TEMPLATES = {json.dumps(compact, ensure_ascii=False)};
const PROJECTS = {json.dumps(series_meta, ensure_ascii=False)};
const TRACKS = [
  ['repose', /repose/],
  ['palms', /palms/],
  ['vara', /\\bvara\\b/],
  ['garden', /garden\\s*city|safal\\s+garden/],
  ['vrindavan', /vrindavan/]
];
const VISIT_UPDATE = 'Site visits are currently open for interested buyers.';

function yes(v) {{ return v === true || String(v || '').toLowerCase() === 'true'; }}
function firstName(v) {{
  const x = String(v || '').trim().split(/\\s+/)[0] || 'there';
  return /^(test|demo|followup|lead|unknown|customer|user)$/i.test(x) ? 'there' : x;
}}
function projectText(row) {{
  return [row.primary_project_name, row.property_interest, row.project_slug, row.ad_project]
    .map((v) => String(v || '')).join(' ').toLowerCase();
}}
function trackFor(row) {{
  const text = projectText(row);
  for (const [series, pattern] of TRACKS) {{
    if (pattern.test(text)) return series;
  }}
  return null;
}}
function isBrokerLead(row) {{
  if (row.is_broker_lead === true) return true;
  const kind = String(row.form_kind || '').toLowerCase();
  const slug = String(row.project_slug || '').toLowerCase();
  return kind === 'brokers' || slug === 'brokers-form';
}}
function stop(row, lastContact) {{
  const stage = String(row.stage || '').toLowerCase();
  const reply = new Date(row.last_reply_at || row.last_customer_message_at || 0);
  if (stage === 'site_visit_booked' || stage === 'site_visit_completed') return true;
  if (/site_visit|callback|closed|lost/.test(stage)) return true;
  if (yes(row.follow_up_paused) || yes(row.cold_locked) || yes(row.dnd)) return true;
  if (String(row.mode || '').toLowerCase() === 'human') return true;
  if (isBrokerLead(row)) return true;
  return !!(reply.getTime() && reply > lastContact);
}}
function bodyFor(name, row, series) {{
  const meta = PROJECTS[series] || {{}};
  return (TEMPLATES[name].p || []).map((param) => {{
    let value = param.text;
    if (param.slot === 'name') value = firstName(row.name);
    else if (param.slot === 'project') value = meta.project;
    else if (param.slot === 'plot') {{
      value = String(row.plot_size || row.bhk_preference || row.property_category || '').trim()
        || 'Residential Plot';
    }} else if (param.slot === 'location') value = meta.location;
    else if (param.slot === 'update') value = VISIT_UPDATE;
    return String(value == null ? '' : value).replace(/[\\r\\n\\t]+/g, ' ').trim() || '-';
  }});
}}

const armed = String($env.AIREN_FOLLOWUP_TEMPLATES_READY || '').trim().toLowerCase() !== 'false';

for (const item of $input.all()) {{
  const row = item.json || {{}};
  const step = Number(row.follow_up_step || 0);
  const score = Number(row.score || 0);
  const oldStatus = row.status;
  const lastContact = new Date(row.last_contact_at || row.last_contact || row.created_at);
  const hours = (new Date() - lastContact) / 3600000;
  let action = 'none';
  let newStep = step;
  let hot = null;

  if (armed && String(row.client_id) === AIREN && step >= 1 && step <= 10
      && !stop(row, lastContact) && hours >= DELAYS[step - 1]) {{
    const series = trackFor(row);
    const name = series ? 'airen_' + series + '_' + step : '';
    // Projects without an approved sequence hold here on purpose: an Airen lead
    // must never be sent an SSP template or a retired generic one.
    if (name && TEMPLATES[name]) {{
      hot = {{ name: name, header: TEMPLATES[name].h, body: bodyFor(name, row, series) }};
      action = 'whatsapp_properties';
      newStep = step + 1;
    }}
  }}

  item.json.action_needed = action;
  item.json.new_step = newStep;
  item.json.new_score = score;
  item.json.new_status = oldStatus || row.status;
  item.json.old_status = oldStatus;
  item.json.notify_owner = false;
  item.json.set_cold_locked = false;
  if (hot) {{
    item.json.hot_template_name = hot.name;
    item.json.hot_template_header_url = hot.header;
    item.json.hot_template_body_values = hot.body;
  }}
}}
return $input.all();"""


CREDS_NODE_JS = f"""// {MARKER} resolve Airen Interakt credentials for the hourly follow-up branch
const AIREN_CLIENT_ID = '{AIREN_CLIENT_ID}';
const supabaseUrl = String($env.SUPABASE_URL || '').replace(/\\/$/, '');
const serviceKey = String($env.SUPABASE_SERVICE_KEY || $env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
let secrets = {{}};
let integration = null;
try {{
  if (supabaseUrl && serviceKey) {{
    integration = await this.helpers.httpRequest({{
      method: 'POST',
      url: supabaseUrl + '/rest/v1/rpc/get_client_integration',
      headers: {{
        apikey: serviceKey,
        Authorization: 'Bearer ' + serviceKey,
        'Content-Type': 'application/json',
      }},
      body: {{ p_client_id: AIREN_CLIENT_ID, p_provider: 'interakt' }},
      json: true,
    }});
    secrets = (integration && integration.secrets) || {{}};
  }}
}} catch (e) {{
  secrets = {{}};
}}
const config = (integration && integration.config) || {{}};
return $input.all().map((item) => ({{
  json: {{
    ...(item.json || {{}}),
    secrets,
    config,
    client_id: AIREN_CLIENT_ID,
    _airen_interakt_loaded: !!(secrets.interakt_api_key || secrets.api_key),
    is_active: integration ? integration.is_active : null,
  }},
}}));"""


MERGE_JS = f"""// {MARKER} merge Airen client config + tenant Interakt key into every calculated lead
const AIREN_CLIENT_ID = '{AIREN_CLIENT_ID}';
const calcItems = $('Smart Action Calculator').all();
if (!calcItems.length) return [];
const raw = $('Fetch Client Config 2').first().json || {{}};
const client = Array.isArray(raw) ? (raw[0] || {{}}) : raw;
function airenSecrets() {{
  const names = ['{CREDS_NODE}', 'Load Airen Interakt Creds',
    'Load Airen Interakt Creds Reply', 'Load Airen Interakt Creds LeadCap'];
  for (const name of names) {{
    try {{
      const j = $(name).first().json || {{}};
      const s = j.secrets || j;
      if (String(s.interakt_api_key || s.api_key || '').trim()) return {{ secrets: s, config: j.config || {{}} }};
    }} catch (e) {{}}
  }}
  return {{ secrets: {{}}, config: {{}} }};
}}
const resolved = airenSecrets();
const interaktKey = String(resolved.secrets.interakt_api_key || resolved.secrets.api_key || '').trim();
return calcItems.map((item) => {{
  const calc = item.json || {{}};
  return {{ json: {{
    ...calc,
    client,
    client_id: calc.client_id || AIREN_CLIENT_ID,
    interakt_api_key: interaktKey,
    interakt_country_code: String(resolved.config.country_code || $env.INTERAKT_COUNTRY_CODE || '+91').trim(),
    interakt_template_lang: String(resolved.config.template_lang || $env.INTERAKT_TEMPLATE_LANG || 'en').trim(),
    wa_enabled: !!interaktKey,
    sms_enabled: client.sms_enabled || false,
    ig_enabled: client.instagram_enabled || false,
    fb_enabled: client.facebook_enabled || false,
    msg91_key: client.msg91_auth_key || '',
    wa_phone_id: client.whatsapp_phone_id || '',
    wa_token: client.whatsapp_access_token || '',
    salesperson: calc.primary_salesperson_phone || '',
    primary_salesperson_name: calc.primary_salesperson_name || '',
    primary_salesperson_phone: calc.primary_salesperson_phone || '',
    system_prompt: client.system_prompt || ''
  }} }};
}});"""


HOT_TEMPLATE_OVERRIDE_JS = (
    "var __ivvHotLead = {}; "
    "try { __ivvHotLead = $('Route By Action').item.json || {}; } catch (e) { __ivvHotLead = {}; } "
    "var __ivvHotName = String(__ivvHotLead.hot_template_name || '').trim(); "
    "if (__ivvHotName) { "
    "var __ivvHotHeader = String(__ivvHotLead.hot_template_header_url || '').trim(); "
    "if (!__ivvHotHeader) throw new Error('airen_followup_missing_template_header'); "
    "var __ivvHotVals = (Array.isArray(__ivvHotLead.hot_template_body_values) "
    "? __ivvHotLead.hot_template_body_values : []) "
    ".map(function (v) { return String(v == null ? '' : v).replace(/[\\r\\n\\t]+/g, ' ').trim() || '-'; }); "
    "if (!__ivvHotVals.length) throw new Error('airen_followup_missing_template_params'); "
    "var __ivvHotKey = String(($('Merge Client Into Lead').item.json || {}).interakt_api_key || '').trim(); "
    "if (!__ivvHotKey) throw new Error('airen_followup_missing_interakt_key'); "
    "var __ivvHotDigits = String(__ivvHotLead.phone || '').replace(/\\D/g, ''); "
    "if (__ivvHotDigits.length === 10) __ivvHotDigits = '91' + __ivvHotDigits; "
    "if (!__ivvHotDigits) throw new Error('airen_followup_missing_phone'); "
    "var __ivvHotCc = String(($('Merge Client Into Lead').item.json || {}).interakt_country_code "
    "|| $env.INTERAKT_COUNTRY_CODE || '+91').trim(); "
    "if (!__ivvHotCc.startsWith('+')) __ivvHotCc = '+' + __ivvHotCc.replace(/\\D/g, ''); "
    "var __ivvHotCcDigits = __ivvHotCc.replace(/\\D/g, ''); "
    "var __ivvHotLocal = __ivvHotDigits; "
    "if (__ivvHotLocal.startsWith(__ivvHotCcDigits) && __ivvHotLocal.length > 10) "
    "__ivvHotLocal = __ivvHotLocal.slice(__ivvHotCcDigits.length); "
    "var __ivvHotLang = String(($('Merge Client Into Lead').item.json || {}).interakt_template_lang "
    "|| $env.INTERAKT_TEMPLATE_LANG || 'en').trim() || 'en'; "
    "return { countryCode: __ivvHotCc, phoneNumber: __ivvHotLocal, type: 'Template', "
    "template: { name: __ivvHotName, languageCode: __ivvHotLang, bodyValues: __ivvHotVals, "
    "headerValues: [__ivvHotHeader] } }; } "
)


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


def node_by_name(workflow: dict[str, Any], name: str) -> dict[str, Any]:
    for node in workflow.get("nodes", []):
        if node.get("name") == name:
            return node
    raise RuntimeError(f"n8n node missing: {name}")


def creds_node(after: dict[str, Any]) -> dict[str, Any]:
    position = after.get("position", [0, 0])
    return {
        "parameters": {
            "mode": "runOnceForAllItems",
            "language": "javaScript",
            "jsCode": CREDS_NODE_JS,
        },
        "id": "airen-followup-interakt-creds",
        "name": CREDS_NODE,
        "type": "n8n-nodes-base.code",
        "typeVersion": 2,
        "position": [position[0] + 220, position[1]],
        "onError": "continueRegularOutput",
    }


def patch(workflow: dict[str, Any]) -> dict[str, Any]:
    node_by_name(workflow, "Read Leads - Supabase")["parameters"]["url"] = READ_LEADS_URL
    node_by_name(workflow, "Smart Action Calculator")["parameters"]["jsCode"] = calculator_js()

    fetch_client = node_by_name(workflow, "Fetch Client Config 2")
    existing = next(
        (node for node in workflow["nodes"] if node.get("name") == CREDS_NODE), None
    )
    replacement = creds_node(fetch_client)
    if existing is None:
        workflow["nodes"].append(replacement)
    else:
        replacement["id"] = existing.get("id", replacement["id"])
        replacement["position"] = existing.get("position", replacement["position"])
        existing.clear()
        existing.update(replacement)

    connections = workflow.setdefault("connections", {})
    connections["Fetch Client Config 2"] = {
        "main": [[{"node": CREDS_NODE, "type": "main", "index": 0}]]
    }
    connections[CREDS_NODE] = {
        "main": [[{"node": "Merge Client Into Lead", "type": "main", "index": 0}]]
    }

    for node in workflow["nodes"]:
        name = str(node.get("name", ""))
        if name in {"Merge Client Into Lead", CREDS_NODE}:
            continue
        parameters = node.get("parameters") or {}
        for key, value in list(parameters.items()):
            if isinstance(value, str) and OLD_CREDS_LIST in value:
                parameters[key] = value.replace(OLD_CREDS_LIST, NEW_CREDS_LIST)
        headers = (parameters.get("headerParameters") or {}).get("parameters") or []
        for header in headers:
            value = header.get("value")
            if isinstance(value, str) and OLD_CREDS_LIST in value:
                header["value"] = value.replace(OLD_CREDS_LIST, NEW_CREDS_LIST)

    node_by_name(workflow, "Merge Client Into Lead")["parameters"]["jsCode"] = MERGE_JS

    for name in FOLLOWUP_SEND_NODES:
        parameters = node_by_name(workflow, name)["parameters"]
        body = parameters.get("jsonBody")
        if not isinstance(body, str) or "__ivvHotName" in body:
            continue
        prefix = "={{ (function(){ "
        if not body.startswith(prefix):
            raise RuntimeError(f"{name}: unexpected send body shape, refusing to patch")
        parameters["jsonBody"] = prefix + HOT_TEMPLATE_OVERRIDE_JS + body[len(prefix) :]

    for node in workflow["nodes"]:
        name = str(node.get("name", ""))
        parameters = node.setdefault("parameters", {})

        if name.startswith("Update Lead - "):
            url = str(parameters.get("url", ""))
            if "/rest/v1/leads?" in url and "client_id=eq." not in url:
                parameters["url"] = (
                    url
                    + "&client_id=eq.{{ encodeURIComponent(String($('Route By Action')"
                    f".item.json.client_id || '{AIREN_CLIENT_ID}')) }}}}"
                )

        if name.startswith("Log Followup Message - "):
            body = parameters.get("jsonBody")
            if isinstance(body, str) and "client_id:" not in body:
                parameters["jsonBody"] = body.replace(
                    "return { lead_id: uuid,",
                    "return { client_id: String(prep.client_id || "
                    f"($('Route By Action').item.json || {{}}).client_id || '{AIREN_CLIENT_ID}'), "
                    "lead_id: uuid,",
                    1,
                )

    return workflow


def validate(workflow: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    nodes = {node.get("name"): node for node in workflow.get("nodes", [])}

    read_url = str(nodes.get("Read Leads - Supabase", {}).get("parameters", {}).get("url", ""))
    if AIREN_CLIENT_ID not in read_url:
        errors.append("Read Leads is not scoped to Airen")
    if SSP_CLIENT_ID in read_url:
        errors.append("Read Leads leaks SSP leads into the Airen engine")
    if "follow_up_step=lte.10" not in read_url:
        errors.append("Read Leads does not cover follow-up steps 1..10")

    calc = str(nodes.get("Smart Action Calculator", {}).get("parameters", {}).get("jsCode", ""))
    if MARKER not in calc:
        errors.append("calculator is missing the Airen hot-template marker")
    if SSP_CLIENT_ID in calc or "ssp_hot_" in calc or "ssp_followup_" in calc:
        errors.append("calculator still references SSP templates or client id")
    for series in ("repose", "palms", "vara", "garden", "vrindavan"):
        if f"airen_{series}_1" not in calc:
            errors.append(f"calculator missing airen_{series} sequence")

    if CREDS_NODE not in nodes:
        errors.append("Airen follow-up Interakt credential node missing")
    first = workflow.get("connections", {}).get("Fetch Client Config 2", {}).get("main", [[]])
    if not first or not first[0] or first[0][0].get("node") != CREDS_NODE:
        errors.append("credential node is not wired after Fetch Client Config 2")
    after = workflow.get("connections", {}).get(CREDS_NODE, {}).get("main", [[]])
    if not after or not after[0] or after[0][0].get("node") != "Merge Client Into Lead":
        errors.append("credential node is not wired into Merge Client Into Lead")

    merge = str(nodes.get("Merge Client Into Lead", {}).get("parameters", {}).get("jsCode", ""))
    if "interakt_api_key: interaktKey" not in merge or CREDS_NODE not in merge:
        errors.append("merge node does not expose the Airen Interakt key")
    if "$env.INTERAKT_API_KEY" in merge:
        errors.append("merge node still falls back to the shared Interakt key")
    if "$('Merge Client Into Lead')" in merge:
        errors.append("merge node references itself")

    properties_body = str(
        nodes.get("Send WhatsApp - Properties", {}).get("parameters", {}).get("jsonBody", "")
    )
    for field in ("hot_template_name", "hot_template_header_url", "hot_template_body_values"):
        if field not in properties_body:
            errors.append(f"Properties send does not consume {field}")
    if "airen_followup_missing_interakt_key" not in properties_body:
        errors.append("Properties send is not fail-closed without an Airen Interakt key")

    for node in workflow.get("nodes", []):
        name = str(node.get("name", ""))
        blob = json.dumps(node.get("parameters", {}))
        if name.startswith(("Send WhatsApp - ", "Notify Salesperson - ")):
            if "$env.INTERAKT_API_KEY" in blob:
                errors.append(f"{name}: reads the shared Interakt key")
            if OLD_CREDS_LIST in blob:
                errors.append(f"{name}: does not see the follow-up Airen credentials")
        if name.startswith("Update Lead - "):
            url = str(node.get("parameters", {}).get("url", ""))
            if "/rest/v1/leads?" in url and "client_id=eq." not in url:
                errors.append(f"{name}: lead update is not client scoped")
        if name.startswith("Log Followup Message - ") and "client_id:" not in blob:
            errors.append(f"{name}: message insert missing client_id")
    return sorted(set(errors))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check-live", action="store_true")
    parser.add_argument("--deploy", action="store_true")
    args = parser.parse_args()
    if not args.check_live and not args.deploy:
        parser.error("choose --check-live or --deploy")

    load_env()
    base = os.environ.get("N8N_BASE_URL", "").rstrip("/")
    workflow_id = os.environ.get("N8N_AIREN_WORKFLOW_ID", AIREN_WORKFLOW_ID)
    api_key = os.environ.get("N8N_API_KEY", "")
    if not base or not api_key:
        raise SystemExit("Need N8N_BASE_URL and N8N_API_KEY")
    if workflow_id == os.environ.get("N8N_WORKFLOW_ID"):
        raise SystemExit("refusing to run against the SSP workflow id")

    url = f"{base}/api/v1/workflows/{workflow_id}"
    workflow = request_json(url, api_key=api_key)
    if "airen" not in str(workflow.get("name", "")).lower():
        raise SystemExit(f"refusing to patch {workflow.get('name')!r}: not the Airen workflow")

    before = len(workflow.get("nodes", []))
    patch(workflow)
    errors = validate(workflow)
    if errors:
        raise SystemExit("Airen follow-up validation failed:\n- " + "\n- ".join(errors))

    print(
        json.dumps(
            {
                "ok": True,
                "mode": "deploy" if args.deploy else "check-live",
                "workflow": workflow.get("name"),
                "workflow_id": workflow_id,
                "active": workflow.get("active"),
                "nodes_before": before,
                "nodes_after": len(workflow.get("nodes", [])),
                "series": sorted({"repose", "palms", "vara", "garden", "vrindavan"}),
                "steps": len(DELAYS_HOURS),
                "credential_source": "Supabase client_integrations (Airen only)",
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
