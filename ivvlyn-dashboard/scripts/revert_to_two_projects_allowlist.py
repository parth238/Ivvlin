#!/usr/bin/env python3
"""
Revert workflow nodes to intentional 2-project cohort (Miracle + One Street only / Zepto CTWA):
1. 'Check Vaani Managed WF3'
2. 'Check New Lead Project Engagement'
3. 'Vaani Engagement Router'
4. 'Is Cold Locked?'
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

CHECK_VAANI_MANAGED_WF3_CODE = """// [ivvlyn] vaani engagement gate v4 zepto-seven-projects
const raw = $('Read Leads - Reply Detection').first().json;
const lead = Array.isArray(raw) ? (raw[0] || {}) : (raw || {});
const managed = lead.vaani_managed === true || String(lead.vaani_managed).toLowerCase() === 'true';

// [ivvlyn] Vaani project allowlist: Miracle/One Street plus the seven Zepto CTWA projects
function isVaaniActiveProject(row) {
  const r = row || {};
  const text = [
    r.primary_project_name, r.property_interest, r.ad_project, r.project,
    r.project_name, r.project_slug, r.extra?.project_slug,
  ].map((v) => String(v || '').toLowerCase()).join(' ');
  const source = [r.primary_source, r.source, r.sources, r.message, r.message_body]
    .map((v) => String(v || '').toLowerCase()).join(' ');
  const isZepto = /(^|\\s)#zepto\\b/.test(source);
  const isZeptoProject = /\\bmiracle\\b|\\bnavlakha\\b|\\bone\\s*street\\b|\\bonestreet\\b|\\blig\\s*square\\b|\\bmarina\\b|\\bgrand\\s+virasat\\b|\\bvirasat\\b|\\briyasat\\b|\\bmaharaja\\b|\\bking\\s+estate\\b|\\bluxuria\\b/.test(text);
  if (isZepto && isZeptoProject) return true;
  const isNormalSource = /ctwa|meta[ _-]*lead[ _-]*form/.test(source);
  const isNormalProject = /\\bmiracle\\b|\\bnavlakha\\b|\\bone\\s*street\\b|\\bonestreet\\b|\\blig\\s*square\\b/.test(text);
  return isNormalSource && isNormalProject;
}

const engagementAllowed = isVaaniActiveProject(lead);
let manageAll = false;
try {
  manageAll = String($env.SSP_VAANI_MANAGE_ALL_INBOUND || '').trim() === '1';
} catch (e) {}
return [{ json: {
  ...lead,
  vaani_engagement_allowed: engagementAllowed,
  vaani_engagement_reason: engagementAllowed ? '' : 'project_not_vaani_active',
  vaani_managed_ok: (managed || manageAll) && engagementAllowed,
} }];
"""

CHECK_NEW_LEAD_PROJECT_ENGAGEMENT_CODE = """// [ivvlyn] Vaani project allowlist: Miracle + One Street, plus seven Zepto CTWAs
const current = $input.first().json || {};
let normalized = {};
try { normalized = $('Normalize Lead Data').first().json || {}; } catch (e) {}

// [ivvlyn] Vaani project allowlist: Miracle/One Street plus the seven Zepto CTWA projects
function isVaaniActiveProject(row) {
  const r = row || {};
  const text = [
    r.primary_project_name, r.property_interest, r.ad_project, r.project,
    r.project_name, r.project_slug, r.extra?.project_slug,
  ].map((v) => String(v || '').toLowerCase()).join(' ');
  const source = [r.primary_source, r.source, r.sources, r.message, r.message_body]
    .map((v) => String(v || '').toLowerCase()).join(' ');
  const isZepto = /(^|\\s)#zepto\\b/.test(source);
  const isZeptoProject = /\\bmiracle\\b|\\bnavlakha\\b|\\bone\\s*street\\b|\\bonestreet\\b|\\blig\\s*square\\b|\\bmarina\\b|\\bgrand\\s+virasat\\b|\\bvirasat\\b|\\briyasat\\b|\\bmaharaja\\b|\\bking\\s+estate\\b|\\bluxuria\\b/.test(text);
  if (isZepto && isZeptoProject) return true;
  const isNormalSource = /ctwa|meta[ _-]*lead[ _-]*form/.test(source);
  const isNormalProject = /\\bmiracle\\b|\\bnavlakha\\b|\\bone\\s*street\\b|\\bonestreet\\b|\\blig\\s*square\\b/.test(text);
  return isNormalSource && isNormalProject;
}

const engagementAllowed = isVaaniActiveProject({ ...normalized, ...current });
return [{ json: {
  ...current,
  vaani_engagement_allowed: engagementAllowed,
  vaani_engagement_reason: engagementAllowed ? '' : 'project_not_vaani_active',
} }];
"""

VAANI_ENGAGEMENT_ROUTER_CODE = """// [ivvlyn] vaani engagement gate v4 zepto-seven-projects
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

function normMsg(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\\bintrested\\b/g, 'interested')
    .replace(/\\bhii+\\b/g, 'hi')
    .replace(/\\s+/g, ' ')
    .trim()
    .replace(/[.!?,]+$/g, '');
}

function hashSlugsFromMsg(nt) {
  const out = [];
  const re = /#([a-z0-9][a-z0-9 _-]*)/gi;
  let m;
  while ((m = re.exec(nt))) {
    out.push(String(m[1]).toLowerCase().replace(/[^a-z0-9]/g, ''));
  }
  return out;
}
function ctwaSlugHit(nt, slug) {
  if (!slug) return false;
  const s = String(slug).toLowerCase();
  if (nt.includes('#' + s) || nt.endsWith(s)) return true;
  const norm = s.replace(/[^a-z0-9]/g, '');
  return hashSlugsFromMsg(nt).includes(norm);
}


let cfg = [
  {
    "project": "One Street",
    "slug": "onestreet",
    "prefill": "Interested in One Street, Share the brochure and location #OneStreet #Zepto"
  },
  {
    "project": "The Grand Virasat",
    "slug": "grandvirasat",
    "prefill": "Interested in Grand Virasat, Share the brochure and location #GrandVirasat #Zepto"
  },
  {
    "project": "Marina",
    "slug": "marina",
    "prefill": "Interested in Marina, Share the brochure and location #Marina #Zepto"
  },
  {
    "project": "Miracle",
    "slug": "miracle",
    "prefill": "Interested in Miracle, Share the brochure and location #Miracle #Zepto"
  },
  {
    "project": "Luxuria",
    "slug": "luxuria",
    "prefill": "Interested in Luxuria, Share the brochure and location #Luxuria #Zepto"
  },
  {
    "project": "Riyasat Mahal",
    "slug": "riyasatmahal",
    "prefill": "Interested in Riyasat Mahal, Share the brochure and location #RiyasatMahal #Zepto"
  },
  {
    "project": "Maharaja",
    "slug": "maharaja",
    "prefill": "Interested in Maharaja, Share the brochure and location #Maharaja #Zepto"
  }
];
try {
  const raw = String($env.SSP_CTWA_PREFILL_JSON || '').trim();
  if (raw) cfg = JSON.parse(raw);
} catch (e) {}

const templates = (Array.isArray(cfg) ? cfg : []).map((p) => {
  const project = String(p.project || p || '').trim();
  const slug = String(p.slug || '').trim();
  const prefill = String(p.prefill || '').trim();
  const line = prefill || ('Interested in ' + project + ', send me details #' + slug);
  return { project, slug, template: normMsg(line) };
});

let ctwaMatch = null;
const nt = normMsg(text);
for (const t of templates) {
  if (!t.project) continue;
  if (nt === t.template) { ctwaMatch = t; break; }
  if (ctwaSlugHit(nt, t.slug)) { ctwaMatch = t; break; }
  if (nt.includes('interested in') && nt.includes(normMsg(t.project))) { ctwaMatch = t; break; }
}
if (!ctwaMatch && /^(hi|hello|hey|namaste)\\b/.test(nt) && nt.length <= 80) {
  for (const t of templates) {
    if (t.project && nt.includes(normMsg(t.project))) { ctwaMatch = t; break; }
    if (t.slug && (nt.includes(t.slug) || ctwaSlugHit(nt, t.slug))) { ctwaMatch = t; break; }
  }
}

const src = String(ev.source || lead.primary_source || '').toLowerCase();
const isZeptoCtwa = /(?:^|\\s)#?zepto\\b/i.test(text);
const isMetaForm = src.includes('meta_lead_form');
const vaaniManaged = lead.vaani_managed === true || String(lead.vaani_managed).toLowerCase() === 'true';
const isBrochureClick = /(?:^|\\s)(?:brochure(?:\\s+(?:of|for)\\s+.+|\\s*(?:pdf|details))?|download\\s+brochure|view\\s+brochure|project\\s+brochure)(?:$|\\s)/i.test(nt);
const candidateProject = String(ctwaMatch?.project || ev.ad_project || ev.primary_project_name || '').toLowerCase();
const isNormalProject = /\\bmiracle\\b|\\bone\\s*street\\b|\\bonestreet\\b/.test(candidateProject);
const engagementEligible = isZeptoCtwa || ((!!ctwaMatch || isMetaForm) && isNormalProject);

let vaani_route = 'silent';
let vaani_gate_reason = 'not_vaani_cohort';

if (isZeptoCtwa) {
  vaani_route = 'lead_capture';
  vaani_gate_reason = 'zepto_ctwa_engagement';
} else if (hasLead && isBrochureClick) {
  vaani_route = 'incoming_reply';
  vaani_gate_reason = 'interakt_brochure_click_parallel';
} else if (hasLead && vaaniManaged) {
  vaani_route = 'incoming_reply';
  vaani_gate_reason = 'existing_vaani_lead';
} else if (!hasLead && (ctwaMatch || isMetaForm || isZeptoCtwa)) {
  vaani_route = 'lead_capture';
  vaani_gate_reason = engagementEligible
    ? (isZeptoCtwa ? 'zepto_ctwa_engagement' : 'normal_core_project_engagement')
    : 'crm_zoho_only';
} else if (ctwaMatch) {
  if (hasLead && vaaniManaged) {
    vaani_route = 'incoming_reply';
    vaani_gate_reason = 'ctwa_reengagement_reply';
  }
} else if (!hasLead) {
  vaani_route = 'silent';
  vaani_gate_reason = 'unknown_phone_not_ctwa';
} else if (hasLead && !vaaniManaged) {
  vaani_route = 'silent';
  vaani_gate_reason = 'legacy_lead_in_db';
}

return [{
  json: {
    ...norm,
    channel: ev.channel || 'whatsapp',
    sid: ev.sid || norm.sid,
    text,
    source: isZeptoCtwa ? '#zepto' : (ctwaMatch ? 'ctwa_whatsapp' : (ev.source || 'whatsapp_inbound')),
    ad_project: ctwaMatch ? ctwaMatch.project : (ev.ad_project || ''),
    ctwa_matched: !!ctwaMatch,
    ctwa_project_slug: ctwaMatch ? ctwaMatch.slug : '',
    primary_project_name: ctwaMatch ? ctwaMatch.project : (ev.ad_project || ev.primary_project_name || ''),
    messaging_provider: ev.messaging_provider || '',
    extra: ev.extra || {},
    vaani_route,
    vaani_gate_reason,
    vaani_managed: hasLead ? vaaniManaged : engagementEligible,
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
            print("Reverted 'Check Vaani Managed WF3' to Miracle + One Street allowlist.")
        elif name == "Check New Lead Project Engagement":
            node.setdefault("parameters", {})["jsCode"] = CHECK_NEW_LEAD_PROJECT_ENGAGEMENT_CODE
            updated += 1
            print("Reverted 'Check New Lead Project Engagement' to Miracle + One Street allowlist.")
        elif name == "Vaani Engagement Router":
            node.setdefault("parameters", {})["jsCode"] = VAANI_ENGAGEMENT_ROUTER_CODE
            updated += 1
            print("Reverted 'Vaani Engagement Router' to Zepto/2-project routing.")
        elif name == "Is Cold Locked?":
            node.setdefault("parameters", {})["conditions"] = {
                "options": {"caseSensitive": True, "leftValue": "", "typeValidation": "loose", "version": 1},
                "conditions": [
                    {
                        "id": "a8e0af0d-c4e5-4ba9-9b81-1e0f9ec727e0",
                        "leftValue": "={{ (Array.isArray($json) ? $json[0]?.cold_locked : $json.cold_locked) === true }}",
                        "rightValue": True,
                        "operator": {"type": "boolean", "operation": "equals"}
                    }
                ],
                "combinator": "and"
            }
            updated += 1
            print("Reverted 'Is Cold Locked?' condition.")
    return updated, nodes

def main():
    env = load_env()
    base_url = env.get("N8N_BASE_URL", "").rstrip("/")
    api_key = env.get("N8N_API_KEY", "")
    wid = env.get("N8N_WORKFLOW_ID", "")
    if not (base_url and api_key and wid):
        raise SystemExit("Missing N8N credentials in .env.local")

    # 1. Update local assets/Vaani.json
    local_path = ROOT / "assets" / "Vaani.json"
    if local_path.is_file():
        local_wf = json.loads(local_path.read_text())
        up_local, local_wf["nodes"] = patch_workflow_nodes(local_wf.get("nodes", []))
        local_path.write_text(json.dumps(local_wf, indent=2))
        print(f"Updated local {local_path} ({up_local} nodes reverted).")

    # 2. Update live n8n workflow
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
        print(f"REVERT DEPLOYED live to n8n workflow {wid}! UpdatedAt: {res.get('updatedAt')}")

if __name__ == "__main__":
    main()
