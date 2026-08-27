#!/usr/bin/env python3
"""
Cutover gate: CTWA allowlist (8 project prefills + Hi/Hii openers) + Meta forms create Vaani leads.
Legacy / unknown phones → silent (no Workflow 1 welcome, no Workflow 3 Claude).

Env: SSP_CTWA_PREFILL_JSON — optional override array [{\"project\",\"slug\",\"prefill\"}, ...]
"""

from __future__ import annotations

import json
import re
import uuid
from copy import deepcopy
from pathlib import Path

MARKER = "[ivvlyn] vaani engagement gate v4 zepto-seven-projects"
PROJECT_PAUSE_MARKER = "[ivvlyn] Vaani project allowlist: Miracle + One Street, plus seven Zepto CTWAs"
CTWA_STRICT_MARKER = "ctwa_strict_v2"
_CFG_PATH = Path(__file__).resolve().parent / "ctwa-prefill-config.json"
DEFAULT_PREFILLS_JSON = _CFG_PATH.read_text(encoding="utf-8").strip()

CTWA_MATCH_HELPERS = """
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
"""

ROUTER_JS = rf"""// {MARKER}
const norm = $input.first().json;
const hasLead = !!norm.hasLead;
const lead = norm.leadRow || {{}};

function getEv() {{
  try {{
    const j = $('Parse Interakt Inbound').first().json;
    if (j && !j.skip && j.messaging_provider === 'interakt') return j;
  }} catch (e) {{}}
  try {{ return $('Identify Event').first().json; }} catch (e2) {{}}
  return {{}};
}}
const ev = getEv();
const text = String(ev.text || ev.message_body || '').trim();

function normMsg(s) {{
  return String(s || '')
    .toLowerCase()
    .replace(/\\bintrested\\b/g, 'interested')
    .replace(/\\bhii+\\b/g, 'hi')
    .replace(/\\s+/g, ' ')
    .trim()
    .replace(/[.!?,]+$/g, '');
}}
{CTWA_MATCH_HELPERS}

let cfg = {DEFAULT_PREFILLS_JSON};
try {{
  const raw = String($env.SSP_CTWA_PREFILL_JSON || '').trim();
  if (raw) cfg = JSON.parse(raw);
}} catch (e) {{}}

const templates = (Array.isArray(cfg) ? cfg : []).map((p) => {{
  const project = String(p.project || p || '').trim();
  const slug = String(p.slug || '').trim();
  const prefill = String(p.prefill || '').trim();
  const line = prefill || ('Interested in ' + project + ', send me details #' + slug);
  return {{ project, slug, template: normMsg(line) }};
}});

let ctwaMatch = null;
const nt = normMsg(text);
for (const t of templates) {{
  if (!t.project) continue;
  if (nt === t.template) {{ ctwaMatch = t; break; }}
  if (ctwaSlugHit(nt, t.slug)) {{ ctwaMatch = t; break; }}
  if (nt.includes('interested in') && nt.includes(normMsg(t.project))) {{ ctwaMatch = t; break; }}
}}
if (!ctwaMatch && /^(hi|hello|hey|namaste)\\b/.test(nt) && nt.length <= 80) {{
  for (const t of templates) {{
    if (t.project && nt.includes(normMsg(t.project))) {{ ctwaMatch = t; break; }}
    if (t.slug && (nt.includes(t.slug) || ctwaSlugHit(nt, t.slug))) {{ ctwaMatch = t; break; }}
  }}
}}

const src = String(ev.source || lead.primary_source || '').toLowerCase();
// A Zepto marker is the campaign authority. Match its project from the
// message/config when possible, but never leave a genuine Zepto CTWA silent.
const isZeptoCtwa = /(?:^|\s)#?zepto\b/i.test(text);
const isMetaForm = src.includes('meta_lead_form');
const vaaniManaged = lead.vaani_managed === true || String(lead.vaani_managed).toLowerCase() === 'true';
// Do not disable Interakt's bot automation.  When its brochure button is
// tapped, let the bot send its normal response and send Vaani's project-aware
// brochure/details response in parallel for any known lead.
const isBrochureClick = /(?:^|\s)(?:brochure(?:\s+(?:of|for)\s+.+|\s*(?:pdf|details))?|download\s+brochure|view\s+brochure|project\s+brochure)(?:$|\s)/i.test(nt);
const candidateProject = String(ctwaMatch?.project || ev.ad_project || ev.primary_project_name || '').toLowerCase();
const isNormalProject = /\bmiracle\b|\bone\s*street\b|\bonestreet\b/.test(candidateProject);
// Only the two normal campaign projects are Vaani cohorts. All seven listed
// projects become Vaani cohorts exclusively when the actual CTWA prefill has
// the Zepto marker.
const engagementEligible = isZeptoCtwa || ((!!ctwaMatch || isMetaForm) && isNormalProject);

let vaani_route = 'silent';
let vaani_gate_reason = 'not_vaani_cohort';

if (isZeptoCtwa) {{
  // A new Zepto campaign click is a fresh project CTA even when the same
  // phone already exists from another test/campaign. Run the complete
  // lead-capture welcome path so it receives both intro messages.
  vaani_route = 'lead_capture';
  vaani_gate_reason = 'zepto_ctwa_engagement';
}} else if (hasLead && isBrochureClick) {{
  vaani_route = 'incoming_reply';
  vaani_gate_reason = 'interakt_brochure_click_parallel';
}} else if (hasLead && vaaniManaged) {{
  vaani_route = 'incoming_reply';
  vaani_gate_reason = 'existing_vaani_lead';
}} else if (!hasLead && (ctwaMatch || isMetaForm || isZeptoCtwa)) {{
  // Persist every recognised CTWA/Meta lead and send it to Zoho. The
  // vaani_managed flag below prevents non-cohort leads from being counted or
  // receiving Vaani messages.
  vaani_route = 'lead_capture';
  vaani_gate_reason = engagementEligible
    ? (isZeptoCtwa ? 'zepto_ctwa_engagement' : 'normal_core_project_engagement')
    : 'crm_zoho_only';
}} else if (ctwaMatch) {{
  // Existing non-managed CTWA contacts are CRM-only; do not reopen them.
  if (hasLead && vaaniManaged) {{
    vaani_route = 'incoming_reply';
    vaani_gate_reason = 'ctwa_reengagement_reply';
  }}
}} else if (!hasLead) {{
  vaani_route = 'silent';
  vaani_gate_reason = 'unknown_phone_not_ctwa';
}} else if (hasLead && !vaaniManaged) {{
  vaani_route = 'silent';
  vaani_gate_reason = 'legacy_lead_in_db';
}}

return [{{
  json: {{
    ...norm,
    channel: ev.channel || 'whatsapp',
    sid: ev.sid || norm.sid,
    text,
    // Zepto campaign reporting is intentionally common across all seven project CTWAs.
    // ctwa_matched remains true so the project-specific CTWA welcome flow is retained.
    source: isZeptoCtwa ? '#zepto' : (ctwaMatch ? 'ctwa_whatsapp' : (ev.source || 'whatsapp_inbound')),
    ad_project: ctwaMatch ? ctwaMatch.project : (ev.ad_project || ''),
    ctwa_matched: !!ctwaMatch,
    ctwa_project_slug: ctwaMatch ? ctwaMatch.slug : '',
    primary_project_name: ctwaMatch ? ctwaMatch.project : (ev.ad_project || ev.primary_project_name || ''),
    messaging_provider: ev.messaging_provider || '',
    extra: ev.extra || {{}},
    vaani_route,
    vaani_gate_reason,
    vaani_managed: hasLead ? vaaniManaged : engagementEligible,
  }},
}}];
"""

LOG_LEGACY_JS = rf"""// {MARKER}
const row = $input.first().json;
return [{{
  json: {{
    ...row,
    legacy_logged: true,
    reason: row.vaani_gate_reason || 'silent',
  }},
}}];
"""

PROJECT_ENGAGEMENT_HELPER = r"""
// [ivvlyn] Vaani project allowlist: Miracle/One Street plus the seven Zepto CTWA projects
function isVaaniActiveProject(row) {
  const r = row || {};
  const text = [
    r.primary_project_name, r.property_interest, r.ad_project, r.project,
    r.project_name, r.project_slug, r.extra?.project_slug,
  ].map((v) => String(v || '').toLowerCase()).join(' ');
  const source = [r.primary_source, r.source, r.sources, r.message, r.message_body]
    .map((v) => String(v || '').toLowerCase()).join(' ');
  const isZepto = /(^|\s)#zepto\b/.test(source);
  const isZeptoProject = /\bmiracle\b|\bnavlakha\b|\bone\s*street\b|\bonestreet\b|\blig\s*square\b|\bmarina\b|\bgrand\s+virasat\b|\bvirasat\b|\briyasat\b|\bmaharaja\b|\bking\s+estate\b|\bluxuria\b/.test(text);
  if (isZepto && isZeptoProject) return true;
  const isNormalSource = /ctwa|meta[ _-]*lead[ _-]*form/.test(source);
  const isNormalProject = /\bmiracle\b|\bnavlakha\b|\bone\s*street\b|\bonestreet\b|\blig\s*square\b/.test(text);
  return isNormalSource && isNormalProject;
}
"""

WF3_GATE_JS = rf"""// {MARKER}
const raw = $('Read Leads - Reply Detection').first().json;
const lead = Array.isArray(raw) ? (raw[0] || {{}}) : (raw || {{}});
const managed = lead.vaani_managed === true || String(lead.vaani_managed).toLowerCase() === 'true';
{PROJECT_ENGAGEMENT_HELPER}
const engagementAllowed = isVaaniActiveProject(lead);
let manageAll = false;
try {{
  manageAll = String($env.SSP_VAANI_MANAGE_ALL_INBOUND || '').trim() === '1';
}} catch (e) {{}}
return [{{ json: {{
  ...lead,
  vaani_engagement_allowed: engagementAllowed,
  vaani_engagement_reason: engagementAllowed ? '' : 'project_not_vaani_active',
  vaani_managed_ok: (managed || manageAll) && engagementAllowed,
}} }}];
"""

NEW_LEAD_PROJECT_GATE_JS = rf"""// {PROJECT_PAUSE_MARKER}
const current = $input.first().json || {{}};
let normalized = {{}};
try {{ normalized = $('Normalize Lead Data').first().json || {{}}; }} catch (e) {{}}
{PROJECT_ENGAGEMENT_HELPER}
const engagementAllowed = isVaaniActiveProject({{ ...normalized, ...current }});
return [{{ json: {{
  ...current,
  vaani_engagement_allowed: engagementAllowed,
  vaani_engagement_reason: engagementAllowed ? '' : 'project_not_vaani_active',
}} }}];
"""

FOLLOWUP_POLICY_GUARD = r"""
// [ivvlyn] followup cohort guard: normal Miracle/One Street + seven Zepto CTWAs
function isVaaniEngagementLead(row) {
  const r = row || {};
  const managed = r.vaani_managed === true || String(r.vaani_managed || '').toLowerCase() === 'true';
  if (!managed) return false;
  const project = [r.primary_project_name, r.property_interest, r.project_slug]
    .map((v) => String(v || '').toLowerCase()).join(' ');
  const source = [r.primary_source, r.source, r.sources, r.message, r.message_body]
    .map((v) => String(v || '').toLowerCase()).join(' ');
  const zepto = /(^|\s)#zepto\b/.test(source);
  const zeptoProject = /\bmiracle\b|\bnavlakha\b|\bone\s*street\b|\bonestreet\b|\blig\b|\bmarina\b|\bvirasat\b|\briyasat\b|\bmaharaja\b|\bluxuria\b/.test(project);
  if (zepto && zeptoProject) return true;
  return /ctwa|meta[ _-]*lead[ _-]*form/.test(source)
    && /\bmiracle\b|\bnavlakha\b|\bone\s*street\b|\bonestreet\b|\blig\b/.test(project);
}
"""


def _node_by_name(w: dict, name: str) -> dict | None:
    for n in w.get("nodes", []):
        if n.get("name") == name:
            return n
    return None


def _set_js(w: dict, name: str, js: str) -> None:
    n = _node_by_name(w, name)
    if n:
        n.setdefault("parameters", {})["jsCode"] = js


def _ensure_code_node(w: dict, name: str, js: str, position: list[int]) -> None:
    if _node_by_name(w, name):
        _set_js(w, name, js)
        return
    w.setdefault("nodes", []).append(
        {
            "parameters": {"jsCode": js},
            "id": str(uuid.uuid4()),
            "name": name,
            "type": "n8n-nodes-base.code",
            "typeVersion": 2,
            "position": position,
        }
    )


def _ensure_if_equals(w: dict, name: str, left: str, right: str, position: list[int]) -> None:
    if _node_by_name(w, name):
        return
    w.setdefault("nodes", []).append(
        {
            "parameters": {
                "conditions": {
                    "options": {
                        "caseSensitive": True,
                        "leftValue": "",
                        "typeValidation": "loose",
                        "version": 1,
                    },
                    "conditions": [
                        {
                            "id": str(uuid.uuid4()),
                            "leftValue": left,
                            "rightValue": right,
                            "operator": {"type": "string", "operation": "equals"},
                        }
                    ],
                    "combinator": "and",
                },
                "options": {},
            },
            "id": str(uuid.uuid4()),
            "name": name,
            "type": "n8n-nodes-base.if",
            "typeVersion": 2.3,
            "position": position,
        }
    )


def _ensure_if_boolean(w: dict, name: str, left: str, position: list[int]) -> None:
    if _node_by_name(w, name):
        return
    w.setdefault("nodes", []).append(
        {
            "parameters": {
                "conditions": {
                    "options": {
                        "caseSensitive": True,
                        "leftValue": "",
                        "typeValidation": "loose",
                        "version": 1,
                    },
                    "conditions": [
                        {
                            "id": str(uuid.uuid4()),
                            "leftValue": left,
                            "rightValue": True,
                            "operator": {"type": "boolean", "operation": "true"},
                        }
                    ],
                    "combinator": "and",
                },
                "options": {},
            },
            "id": str(uuid.uuid4()),
            "name": name,
            "type": "n8n-nodes-base.if",
            "typeVersion": 2.3,
            "position": position,
        }
    )


def _ensure_noop(w: dict, name: str, position: list[int]) -> None:
    if _node_by_name(w, name):
        return
    w.setdefault("nodes", []).append(
        {
            "parameters": {},
            "id": str(uuid.uuid4()),
            "name": name,
            "type": "n8n-nodes-base.noOp",
            "typeVersion": 1,
            "position": position,
        }
    )


def _patch_persist_vaani_managed(w: dict) -> None:
    n = _node_by_name(w, "Prep Persist Lead Request")
    if not n:
        return
    js = (n.get("parameters") or {}).get("jsCode", "")
    # Lead Capture runs as a separate execution after the engagement router.
    # Preserve its explicit webhook flag first; router lookup is only a
    # fallback for paths where both nodes share an execution.
    old = "  vaani_managed: j.vaani_managed === true || String(j.vaani_managed).toLowerCase() === 'true',"
    new = "  vaani_managed: (() => { const direct = j.vaani_managed ?? j.body?.vaani_managed; if (direct === true || String(direct).toLowerCase() === 'true') return true; try { const r = $('Vaani Engagement Router').first().json || {}; return r.vaani_managed === true || String(r.vaani_managed).toLowerCase() === 'true'; } catch (e) { return false; } })(),"
    js = js.replace("  vaani_managed: true,", new).replace(old, new)
    old_persist = "if (j.ctwa_welcome_resend && j.lead_id) {\n  method = 'PATCH';"
    new_persist = (
        "if (j.existing_lead_uuid) {\n"
        "  method = 'PATCH';\n"
        "  url = supabase + '/rest/v1/leads?id=eq.' + encodeURIComponent(String(j.existing_lead_uuid));\n"
        "  body.lead_id = j.existing_lead_id || j.lead_id;\n"
        "} else if (j.ctwa_welcome_resend && j.lead_id) {\n"
        "  method = 'PATCH';"
    )
    js = js.replace(old_persist, new_persist, 1)
    js = js.replace(
        "let url = supabase + '/rest/v1/leads';",
        "let url = supabase + '/rest/v1/leads?on_conflict=client_id,phone';",
        1,
    )
    n["parameters"]["jsCode"] = js

    # A Zepto CTA is allowed to re-open an existing phone number.  Supabase
    # must therefore merge that row rather than fail the welcome execution on
    # the unique (client_id, phone) constraint.
    persist = _node_by_name(w, "Persist Lead - Supabase")
    if persist:
        params = persist.setdefault("parameters", {})
        header_params = (
            params.setdefault("headerParameters", {}).setdefault("parameters", [])
        )
        prefer = next(
            (h for h in header_params if str(h.get("name", "")).lower() == "prefer"),
            None,
        )
        if prefer is None:
            header_params.append(
                {"name": "Prefer", "value": "resolution=merge-duplicates,return=representation"}
            )
        else:
            prefer["value"] = "resolution=merge-duplicates,return=representation"


def _patch_prep_new_lead_payload(w: dict) -> None:
    n = _node_by_name(w, "Prep New Lead Payload")
    if not n:
        return
    js = (n.get("parameters") or {}).get("jsCode", "")
    marker = "  messaging_provider: ev.messaging_provider || '',\n"
    addition = marker + (
        "  vaani_managed: routed.vaani_managed === true,\n"
        "  vaani_engagement_allowed: routed.vaani_managed === true,\n"
        "  existing_lead_uuid: routed.hasLead && routed.leadRow?.id ? String(routed.leadRow.id) : '',\n"
        "  existing_lead_id: routed.hasLead && routed.leadRow?.lead_id ? String(routed.leadRow.lead_id) : '',\n"
    )
    if "vaani_engagement_allowed: routed.vaani_managed" not in js and marker in js:
        js = js.replace(marker, addition, 1)
    if "existing_lead_uuid: routed.hasLead" not in js and marker in js:
        js = js.replace(
            marker,
            marker
            + "  existing_lead_uuid: routed.hasLead && routed.leadRow?.id ? String(routed.leadRow.id) : '',\n"
            + "  existing_lead_id: routed.hasLead && routed.leadRow?.lead_id ? String(routed.leadRow.lead_id) : '',\n",
            1,
        )
    n["parameters"]["jsCode"] = js


def _patch_followup_cohort_guard(w: dict) -> None:
    n = _node_by_name(w, "Smart Action Calculator")
    if not n:
        return
    js = (n.get("parameters") or {}).get("jsCode", "")
    marker = "// [ivvlyn] followup cohort guard: normal Miracle/One Street + seven Zepto CTWAs"
    if marker in js:
        start = js.index(marker)
        end = js.index("function trackFor", start)
        js = js[:start] + FOLLOWUP_POLICY_GUARD + "\n" + js[end:]
    else:
        needle = "function trackFor(row){"
        if needle not in js:
            # Older/minimal workflow fixtures do not include the follow-up
            # calculator. It is unrelated to inbound delivery, so leave it
            # untouched instead of blocking an otherwise safe deployment.
            return
        js = js.replace(needle, FOLLOWUP_POLICY_GUARD + "\n" + needle, 1)
    js = js.replace(
        "return yes(row.follow_up_paused)||yes(row.cold_locked)||yes(row.dnd)||String(row.mode||'').toLowerCase()==='human'||",
        "return !isVaaniEngagementLead(row)||yes(row.follow_up_paused)||yes(row.cold_locked)||yes(row.dnd)||String(row.mode||'').toLowerCase()==='human'||",
        1,
    )
    n["parameters"]["jsCode"] = js


def _patch_wf0_routing(w: dict) -> None:
    _ensure_code_node(w, "Vaani Engagement Router", ROUTER_JS, [800, 6832])
    _ensure_if_equals(w, "Route Lead Capture?", "={{ $json.vaani_route }}", "lead_capture", [1024, 6768])
    _ensure_if_equals(w, "Route Incoming Reply?", "={{ $json.vaani_route }}", "incoming_reply", [1248, 6912])
    _ensure_code_node(w, "Log Legacy Inbound (Silent)", LOG_LEGACY_JS, [1248, 7088])
    _ensure_noop(w, "NoOp - Legacy Inbound", [1472, 7088])

    con = w.setdefault("connections", {})
    con["Normalize Lead Lookup"] = {
        "main": [[{"node": "Vaani Engagement Router", "type": "main", "index": 0}]]
    }
    con["Vaani Engagement Router"] = {
        "main": [[{"node": "Route Lead Capture?", "type": "main", "index": 0}]]
    }
    con["Route Lead Capture?"] = {
        "main": [
            [{"node": "Prep New Lead Payload", "type": "main", "index": 0}],
            [{"node": "Route Incoming Reply?", "type": "main", "index": 0}],
        ]
    }
    con["Route Incoming Reply?"] = {
        "main": [
            [{"node": "Prep Existing Payload", "type": "main", "index": 0}],
            [{"node": "Log Legacy Inbound (Silent)", "type": "main", "index": 0}],
        ]
    }
    con["Log Legacy Inbound (Silent)"] = {
        "main": [[{"node": "NoOp - Legacy Inbound", "type": "main", "index": 0}]]
    }
    con["New or Existing"] = {"main": [[], []]}


def _patch_wf3_gate(w: dict) -> None:
    _ensure_code_node(w, "Check Vaani Managed WF3", WF3_GATE_JS, [0, 3280])
    _ensure_if_boolean(w, "Vaani Managed OK?", "={{ $json.vaani_managed_ok }}", [224, 3280])
    _ensure_code_node(w, "Skip Reply - Not Vaani Managed", LOG_LEGACY_JS, [448, 3408])
    _ensure_noop(w, "NoOp - Not Vaani Managed", [672, 3408])

    con = w.setdefault("connections", {})
    con["Read Leads - Reply Detection"] = {
        "main": [[{"node": "Check Vaani Managed WF3", "type": "main", "index": 0}]]
    }
    con["Check Vaani Managed WF3"] = {
        "main": [[{"node": "Vaani Managed OK?", "type": "main", "index": 0}]]
    }
    con["Vaani Managed OK?"] = {
        "main": [
            [{"node": "Check Lead Found", "type": "main", "index": 0}],
            [{"node": "Skip Reply - Not Vaani Managed", "type": "main", "index": 0}],
        ]
    }
    con["Skip Reply - Not Vaani Managed"] = {
        "main": [[{"node": "NoOp - Not Vaani Managed", "type": "main", "index": 0}]]
    }


def _patch_new_lead_project_gate(w: dict) -> None:
    """Keep lead persistence/Zoho intact; enable the seven Zepto CTWA projects too."""
    _ensure_code_node(w, "Check New Lead Project Engagement", NEW_LEAD_PROJECT_GATE_JS, [1536, 5984])
    _ensure_if_boolean(w, "New Lead Project Engagement Allowed?", "={{ $json.vaani_engagement_allowed }}", [1760, 5984])
    _ensure_code_node(w, "Skip New Lead Engagement - Paused Project", LOG_LEGACY_JS, [1984, 6112])
    _ensure_noop(w, "NoOp - New Lead Engagement Paused", [2208, 6112])

    con = w.setdefault("connections", {})
    con["Enrich Lead - Budget Match"] = {
        "main": [[
            {"node": "Check New Lead Project Engagement", "type": "main", "index": 0},
            {"node": "New Lead for Notify?", "type": "main", "index": 0},
        ]]
    }
    con["Check New Lead Project Engagement"] = {
        "main": [[{"node": "New Lead Project Engagement Allowed?", "type": "main", "index": 0}]]
    }
    con["New Lead Project Engagement Allowed?"] = {
        "main": [
            [
                # Claude must run before Prepare WA Request and the first-
                # touch gate. Routing straight to the gate skips that setup
                # node and produces an empty Vaani send body.
                {"node": "Claude API - Generate Message", "type": "main", "index": 0},
                {"node": "New Lead for Notify?", "type": "main", "index": 0},
            ],
            [{"node": "Skip New Lead Engagement - Paused Project", "type": "main", "index": 0}],
        ]
    }
    con["Skip New Lead Engagement - Paused Project"] = {
        "main": [[{"node": "NoOp - New Lead Engagement Paused", "type": "main", "index": 0}]]
    }


def _ctwa_strict_block() -> str:
    helpers = CTWA_MATCH_HELPERS.replace("hashSlugsFromMsg", "_hashSlugsFromMsg").replace(
        "ctwaSlugHit", "_ctwaSlugHit"
    )
    return (
        "function _nm(s){return String(s||'').toLowerCase().replace(/\\bintrested\\b/g,'interested').replace(/\\bhii+\\b/g,'hi').replace(/\\s+/g,' ').trim().replace(/[.!?,]+$/g,'');}\n"
        + helpers
        + "\nfunction _ctwaTpl(p){const proj=String(p.project||'').trim();const slug=String(p.slug||'').trim();"
        "const pf=String(p.prefill||'').trim();return _nm(pf||('Interested in '+proj+', send me details #'+slug));}\n"
        f"const _cfg = {DEFAULT_PREFILLS_JSON};\n"
        "const _nt = _nm(text);\n"
        "let _ctwa = false;\n"
        "for (const p of _cfg) {\n"
        "  const proj = String(p.project || '').trim();\n"
        "  const slug = String(p.slug || '').trim();\n"
        "  const tpl = _ctwaTpl(p);\n"
        "  if (_nt === tpl) { _ctwa = true; break; }\n"
        "  if (_ctwaSlugHit(_nt, slug)) { _ctwa = true; break; }\n"
        "  if (_nt.includes('interested in') && _nt.includes(_nm(proj))) { _ctwa = true; break; }\n"
        "}\n"
        "if (!_ctwa && /^(hi|hello|hey|namaste)\\b/.test(_nt) && _nt.length <= 80) {\n"
        "  for (const p of _cfg) {\n"
        "    const slug = String(p.slug || '');\n"
        "    if (p.project && _nt.includes(_nm(p.project))) { _ctwa = true; break; }\n"
        "    if (slug && (_nt.includes(slug) || _ctwaSlugHit(_nt, slug))) { _ctwa = true; break; }\n"
        "  }\n"
        "}\n"
        f"if (_ctwa) source = 'ctwa_whatsapp'; // {CTWA_STRICT_MARKER}"
    )


def _patch_interakt_strict_ctwa(w: dict) -> None:
    n = _node_by_name(w, "Parse Interakt Inbound")
    if not n:
        return
    js = (n.get("parameters") or {}).get("jsCode", "")
    new_block = _ctwa_strict_block()
    old_loose = "if (hasReferral || ctwaPrefill) source = 'ctwa_whatsapp';"

    if CTWA_STRICT_MARKER in js:
        js = re.sub(
            r"function _nm\(s\).*?// " + re.escape(CTWA_STRICT_MARKER),
            lambda _m: new_block,
            js,
            count=1,
            flags=re.DOTALL,
        )
    elif "ctwa_strict_v1" in js:
        js = re.sub(
            r"function _nm\(s\).*?// ctwa_strict_v1",
            lambda _m: new_block,
            js,
            count=1,
            flags=re.DOTALL,
        )
    elif old_loose in js:
        js = js.replace(old_loose, new_block)
    else:
        return

    n["parameters"]["jsCode"] = js


def patch_vaani_engagement_gate(w: dict) -> dict:
    w = deepcopy(w)
    _set_js(w, "Vaani Engagement Router", ROUTER_JS)
    _patch_wf0_routing(w)
    _patch_wf3_gate(w)
    _patch_new_lead_project_gate(w)
    _patch_persist_vaani_managed(w)
    _patch_prep_new_lead_payload(w)
    _patch_followup_cohort_guard(w)
    _patch_interakt_strict_ctwa(w)
    return w


def main() -> None:
    import sys
    from pathlib import Path

    path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/wf-live.json")
    w = json.loads(path.read_text(encoding="utf-8"))
    w = patch_vaani_engagement_gate(w)
    sys.stdout.write(json.dumps(w))


if __name__ == "__main__":
    main()
