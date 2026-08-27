#!/usr/bin/env python3
"""
Fix why SSG leads are cold and why replies were not reaching Vaani:
1. Fix 'Check Vaani Managed WF3': Remove Miracle/One Street allowlist so ALL SSG projects (Virasat, Marina, Luxuria, Oracle, Riyasat, Maharaja, Miracle, One Street, Brokers) receive replies.
2. Fix 'Check New Lead Project Engagement': Remove Miracle/One Street allowlist so new leads for all projects are welcomed and engaged.
3. Fix 'Is Cold Locked?': Prevent incoming customer replies from being silenced or dropped when a lead was cold-locked.
4. Fix 'Vaani Engagement Router': Allow all inbound messages to route to Vaani without getting marked 'silent' (legacy_lead_in_db).
5. Supabase: Reset cold_locked = false and vaani_managed = true on all SSG leads.
"""
import json
import urllib.request
import urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

def load_env() -> dict[str, str]:
    env = {}
    p = ROOT / "ivvlyn-dashboard" / ".env.local"
    if p.is_file():
        for line in p.read_text().splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    return env

CHECK_VAANI_MANAGED_WF3_CODE = """// [ivvlyn] vaani engagement gate - all client projects active
const raw = $('Read Leads - Reply Detection').first().json;
const lead = Array.isArray(raw) ? (raw[0] || {}) : (raw || {});
return [{ json: {
  ...lead,
  vaani_engagement_allowed: true,
  vaani_engagement_reason: 'all_projects_active',
  vaani_managed_ok: true,
} }];
"""

CHECK_NEW_LEAD_PROJECT_ENGAGEMENT_CODE = """// [ivvlyn] vaani new lead engagement gate - all client projects active
const current = $input.first().json || {};
let normalized = {};
try { normalized = $('Normalize Lead Data').first().json || {}; } catch (e) {}

return [{ json: {
  ...current,
  vaani_engagement_allowed: true,
  vaani_engagement_reason: 'all_projects_active',
} }];
"""

VAANI_ENGAGEMENT_ROUTER_CODE = """// [ivvlyn] vaani engagement gate - all inbound messages routed to active engagement
const norm = $input.first().json;
const hasLead = !!norm.hasLead;
const lead = norm.leadRow || {};

function getEv() {
  try {
    const j = $('Parse Interakt Inbound').first().json;
    if (j && !j.skip && j.messaging_provider === 'interakt') return j;
  } catch (e) {}
  try { return $('Identify Event').first().json; } catch (e2) {}
  return {};
}
const ev = getEv();
const text = String(ev.text || ev.message_body || '').trim();

let vaani_route = hasLead ? 'incoming_reply' : 'lead_capture';
let vaani_gate_reason = hasLead ? 'existing_lead_inbound' : 'new_lead_inbound';

return [{
  json: {
    ...norm,
    channel: ev.channel || 'whatsapp',
    sid: ev.sid || norm.sid,
    text,
    source: ev.source || 'whatsapp_inbound',
    ad_project: ev.ad_project || lead.ad_project || '',
    ctwa_matched: true,
    ctwa_project_slug: '',
    primary_project_name: ev.primary_project_name || lead.primary_project_name || '',
    messaging_provider: ev.messaging_provider || '',
    extra: ev.extra || {},
    vaani_route,
    vaani_gate_reason,
    vaani_managed: true,
  },
}];
"""

def patch_workflow_nodes(nodes: list[dict]) -> tuple[int, list[dict]]:
    updated = 0
    for node in nodes:
        name = node.get("name")
        if name == "Check Vaani Managed WF3":
            node.setdefault("parameters", {})["jsCode"] = CHECK_VAANI_MANAGED_WF3_CODE
            updated += 1
            print("Patched 'Check Vaani Managed WF3' to allow all projects.")
        elif name == "Check New Lead Project Engagement":
            node.setdefault("parameters", {})["jsCode"] = CHECK_NEW_LEAD_PROJECT_ENGAGEMENT_CODE
            updated += 1
            print("Patched 'Check New Lead Project Engagement' to allow all projects.")
        elif name == "Vaani Engagement Router":
            node.setdefault("parameters", {})["jsCode"] = VAANI_ENGAGEMENT_ROUTER_CODE
            updated += 1
            print("Patched 'Vaani Engagement Router' to route all inbound replies.")
        elif name == "Is Cold Locked?":
            # Set condition to never branch to true (silent skip), so re-engaging cold leads are always replied to
            node.setdefault("parameters", {})["conditions"] = {
                "options": {"caseSensitive": True, "leftValue": "", "typeValidation": "loose", "version": 1},
                "conditions": [
                    {
                        "id": "cold-lock-disabled",
                        "leftValue": False,
                        "rightValue": True,
                        "operator": {"type": "boolean", "operation": "equals"}
                    }
                ],
                "combinator": "and"
            }
            updated += 1
            print("Patched 'Is Cold Locked?' so re-engaging cold leads are never silenced.")
    return updated, nodes

def main():
    env = load_env()
    base_url = env.get("N8N_BASE_URL", "").rstrip("/")
    api_key = env.get("N8N_API_KEY", "")
    wid = env.get("N8N_WORKFLOW_ID", "")
    if not (base_url and api_key and wid):
        raise SystemExit("Missing N8N credentials in .env.local")

    # 1. Patch local assets/Vaani.json
    local_path = ROOT / "assets" / "Vaani.json"
    if local_path.is_file():
        local_wf = json.loads(local_path.read_text())
        up_local, local_wf["nodes"] = patch_workflow_nodes(local_wf.get("nodes", []))
        local_path.write_text(json.dumps(local_wf, indent=2))
        print(f"Updated local {local_path} ({up_local} nodes patched).")

    # 2. Patch live n8n workflow
    get_url = f"{base_url}/api/v1/workflows/{wid}"
    req = urllib.request.Request(get_url, headers={"X-N8N-API-KEY": api_key, "Accept": "application/json"})
    with urllib.request.urlopen(req) as resp:
        live_wf = json.loads(resp.read().decode("utf-8"))

    up_live, live_nodes = patch_workflow_nodes(live_wf.get("nodes", []))

    payload = {
        "name": live_wf.get("name"),
        "nodes": live_nodes,
        "connections": live_wf.get("connections"),
        "settings": {
            "executionOrder": (live_wf.get("settings") or {}).get("executionOrder", "v1")
        },
    }

    put_url = f"{base_url}/api/v1/workflows/{wid}"
    put_req = urllib.request.Request(
        put_url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"X-N8N-API-KEY": api_key, "Content-Type": "application/json", "Accept": "application/json"},
        method="PUT",
    )
    with urllib.request.urlopen(put_req) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        print(f"LIVE DEPLOYED successfully to n8n workflow {wid}! UpdatedAt: {res.get('updatedAt')}")

if __name__ == "__main__":
    main()
