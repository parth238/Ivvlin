#!/usr/bin/env python3
"""
Patch Vaani workflow for:
1. Dynamic Client ID resolution from query parameter (?client_id=...) / WABA number / fallback.
2. Organic Inbound Routing: Ensure new organic leads sending 'Hi', 'Hello', etc. route to lead_capture (onboarding) instead of silent drop.
3. Returning Lead Routing: Ensure existing AI-mode leads route to incoming_reply (Claude/Vaani AI reply).
4. WF3 Reply Gate: Ensure all active AI-mode leads are allowed to receive AI replies.
"""

from __future__ import annotations

import json
import sys
from copy import deepcopy
from pathlib import Path


def _node_by_name(workflow: dict, name: str) -> dict:
    matches = [n for n in workflow.get("nodes", []) if n.get("name") == name]
    if not matches:
        raise SystemExit(f"missing node: {name}")
    if len(matches) > 1:
        raise SystemExit(f"duplicate node name: {name}")
    return matches[0]


def patch_workflow(workflow: dict) -> dict:
    patched = deepcopy(workflow)

    # 1. Patch Parse Interakt Inbound
    parse_node = _node_by_name(patched, "Parse Interakt Inbound")
    
    new_parse_code = """// [ivvlyn] interakt integration v3 multi-tenant & organic
const raw = $input.first()?.json || {};
const body = raw.body || raw;

const eventType = String(body.type || raw.type || '').trim();
const data = body.data || raw.data || {};

// Ignore delivery/status webhooks — Interakt requires 200 within 3s
const customerTypes = new Set(['message_received']);
if (!customerTypes.has(eventType)) {
  return [{ json: { skip: true, ack_only: true, interakt_type: eventType || 'unknown' } }];
}

const customer = data.customer || {};
const msg = data.message || {};
const traits = customer.traits || {};

// [ivvlyn] testing phone guard multi v2
const clean = (v) => String(v ?? '').trim();
const digits = (v) => clean(v).replace(/\\D/g, '');

let phone = digits(customer.channel_phone_number || traits.phone || traits.phone_number || '');
const _isAllowedTestPhone = ['6265447844', '8872803566', '8319555230'].some(s => phone.endsWith(s));
if (!_isAllowedTestPhone) {
  return [{ json: {
    skip: true,
    ack_only: true,
    reason: 'testing_mode_blocked_non_test_phone',
    phone,
    interakt_type: eventType || 'message_received'
  } }];
}
if (phone.length === 10) phone = '91' + phone;

const text = clean(msg.message || '');
const name = clean(traits.name || traits.full_name || customer.name || '');

const meta = msg.meta_data || {};
const campaignId = clean(msg.campaign_id || meta.campaign_id || meta.campaignId || '');

// Resolve Tenant / Client ID:
// 1. Query parameter on webhook URL (?client_id=...)
// 2. Business WhatsApp number mapping
// 3. Default SSP client ID
let clientId = clean(raw.query?.client_id || body.query?.client_id || '');
const wabaApiNumber = digits(data.whatsapp_api_number || '');
if (!clientId) {
  if (wabaApiNumber === '919644326000') {
    clientId = '370d4053-be24-4368-8f8b-68d8d9da4b03'; // Sarthak Singapore Group
  } else {
    clientId = '370d4053-be24-4368-8f8b-68d8d9da4b03'; // Default to SSP for this workflow
  }
}

// CTWA hints: referral metadata, campaign on first message, or ad pre-fill text
const ctwaPrefill = /\\b(interested in|i am interested|i saw your ad|from your ad|please share brochure)\\b/i.test(text);
const hasReferral = !!(
  meta.referral ||
  meta.source_type === 'ad' ||
  meta.ctwa ||
  meta.source === 'ad' ||
  campaignId
);

let source = 'interakt_inbound';
function _nm(s){return String(s||'').toLowerCase().replace(/\\bintrested\\b/g,'interested').replace(/\\bhii+\\b/g,'hi').replace(/\\s+/g,' ').trim().replace(/[.!?,]+$/g,'');}

function _hashSlugsFromMsg(nt) {
  const out = [];
  const re = /#([a-z0-9][a-z0-9 _-]*)/gi;
  let m;
  while ((m = re.exec(nt))) {
    out.push(String(m[1]).toLowerCase().replace(/[^a-z0-9]/g, ''));
  }
  return out;
}
function _ctwaSlugHit(nt, slug) {
  if (!slug) return false;
  const s = String(slug).toLowerCase();
  if (nt.includes('#' + s) || nt.endsWith(s)) return true;
  const norm = s.replace(/[^a-z0-9]/g, '');
  return _hashSlugsFromMsg(nt).includes(norm);
}

function _ctwaTpl(p){const proj=String(p.project||'').trim();const slug=String(p.slug||'').trim();const pf=String(p.prefill||'').trim();return _nm(pf||('Interested in '+proj+', send me details #'+slug));}
const _cfg = [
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
const _nt = _nm(text);
let _ctwa = false;
for (const p of _cfg) {
  const proj = String(p.project || '').trim();
  const slug = String(p.slug || '').trim();
  const tpl = _ctwaTpl(p);
  if (_nt === tpl) { _ctwa = true; break; }
  if (_ctwaSlugHit(_nt, slug)) { _ctwa = true; break; }
  if (_nt.includes('interested in') && _nt.includes(_nm(proj))) { _ctwa = true; break; }
}
if (!_ctwa && /^(hi|hello|hey|namaste)\\b/.test(_nt) && _nt.length <= 80) {
  for (const p of _cfg) {
    const slug = String(p.slug || '');
    if (p.project && _nt.includes(_nm(p.project))) { _ctwa = true; break; }
    if (slug && (_nt.includes(slug) || _ctwaSlugHit(_nt, slug))) { _ctwa = true; break; }
  }
}
if (_ctwa) source = 'ctwa_whatsapp';

let ad_project = '';
const projMatch = text.match(/interested in\\s+(.+?)(?:\\.|$|,)/i);
if (projMatch) ad_project = clean(projMatch[1]);

const interaktMessageId = clean(msg.id || '');

return [{
  json: {
    channel: 'whatsapp',
    sid: phone,
    text,
    pid: '',
    name: name || 'WhatsApp Lead',
    source,
    ad_project,
    ctwa_detected: source === 'ctwa_whatsapp',
    messaging_provider: 'interakt',
    client_id: clientId,
    extra: {
      name,
      interakt_message_id: interaktMessageId,
      interakt_contact_id: clean(customer.id || ''),
      interakt_meta_data: meta,
      campaign_id: campaignId,
      messaging_provider: 'interakt',
      wamid: interaktMessageId,
      whatsapp_api_number: wabaApiNumber,
    },
    raw: body,
    skip: !phone || !text,
  },
}];
"""
    parse_node["parameters"]["jsCode"] = new_parse_code

    # 2. Patch Build Filter
    build_filter_node = _node_by_name(patched, "Build Filter")
    new_build_filter_code = """// [ivvlyn] dynamic multi-client lead filter v3
const ev = $input.first().json;
let filter = '';
const enc = (x) => encodeURIComponent(String(x));
const clientId = String(ev.client_id || '370d4053-be24-4368-8f8b-68d8d9da4b03').trim();

if (ev.channel === 'whatsapp') {
  const digitsOnly = (s) => String(s || '').replace(/\\D/g, '');
  let d = digitsOnly(ev.sid);
  if (d.length === 10) d = '91' + d;
  while (d.startsWith('0') && d.length > 10) d = d.replace(/^0+/, '');
  const variants = new Set([d, '+' + d, ev.sid]);
  if (d.length > 10 && d.startsWith('91')) variants.add(d.slice(2));
  const orExpr = [...variants].filter(Boolean).map((v) => `phone.eq.${enc(v)}`).join(',');
  filter = `and=(or(${orExpr}),client_id.eq.${enc(clientId)})`;
} else if (ev.channel.startsWith('instagram')) {
  filter = `and=(instagram_psid.eq.${enc(ev.sid)},client_id.eq.${enc(clientId)})`;
} else if (ev.channel.startsWith('facebook')) {
  filter = `and=(facebook_psid.eq.${enc(ev.sid)},client_id.eq.${enc(clientId)})`;
}
return [{ json: { ...ev, filter, client_id: clientId } }];
"""
    build_filter_node["parameters"]["jsCode"] = new_build_filter_code

    # 3. Patch Vaani Engagement Router
    router_node = _node_by_name(patched, "Vaani Engagement Router")
    new_router_code = """// [ivvlyn] vaani engagement gate v5 organic-and-ctwa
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

const isZeptoCtwa = /(?:^|\\s)#?zepto\\b/i.test(text);
const isMetaForm = String(ev.source || '').includes('meta_lead_form');
const isBrochureClick = /(?:^|\\s)(?:brochure(?:\\s+(?:of|for)\\s+.+|\\s*(?:pdf|details))?|download\\s+brochure|view\\s+brochure|project\\s+brochure)(?:$|\\s)/i.test(nt);

// [ivvlyn] duplicate inbound guard
const providerMessageId = String(
  ev.extra?.wamid ||
  ev.extra?.interakt_message_id ||
  ev.message_id ||
  ev.whatsapp_message_id ||
  ''
).trim();
let duplicateInbound = false;
let duplicateReason = '';

const enc = (v) => encodeURIComponent(String(v ?? ''));
const trimSlash = (u) => String(u || '').replace(/\\/$/, '');

async function hasOlderLoggedProviderMessage(leadUuid, providerId) {
  const supabaseUrl = trimSlash($env.SUPABASE_URL || '');
  const key = String($env.SUPABASE_SERVICE_KEY || $env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!supabaseUrl || !key || !leadUuid || !providerId) return false;
  const cutoff = new Date(Date.now() - 8000).toISOString();
  try {
    const rows = await this.helpers.httpRequest({
      method: 'GET',
      url: `${supabaseUrl}/rest/v1/messages?lead_id=eq.${enc(leadUuid)}&provider_message_id=eq.${enc(providerId)}&created_at=lt.${enc(cutoff)}&select=id&limit=1`,
      headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/json' },
      json: true,
      timeout: 8000,
    });
    return Array.isArray(rows) && rows.length > 0;
  } catch (e) {
    return false;
  }
}

async function claimRouterInbound(providerId) {
  const supabaseUrl = trimSlash($env.SUPABASE_URL || '');
  const key = String($env.SUPABASE_SERVICE_KEY || $env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!supabaseUrl || !key || !providerId) return { claimed: true, reason: 'missing_key' };
  try {
    await this.helpers.httpRequest({
      method: 'POST',
      url: `${supabaseUrl}/rest/v1/webhook_idempotency`,
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: {
        provider: 'vaani',
        event_id: `router:reply:${providerId}`,
        payload: { path: 'interakt-router', sid: ev.sid || '', source: ev.source || '' },
        processed_at: new Date().toISOString(),
      },
    });
    return { claimed: true, reason: 'claimed' };
  } catch (e) {
    const sc = Number(e.statusCode || e.httpCode || e.status || 0);
    const msg = String(e?.message || e);
    if (sc === 409 || /409|23505|duplicate key|already exists/i.test(msg)) {
      return { claimed: false, reason: 'duplicate' };
    }
    return { claimed: true, reason: 'claim_error' };
  }
}

if (hasLead && providerMessageId) {
  if (await hasOlderLoggedProviderMessage.call(this, lead.id, providerMessageId)) {
    duplicateInbound = true;
    duplicateReason = 'duplicate_provider_message_logged';
  } else {
    const routerClaim = await claimRouterInbound.call(this, providerMessageId);
    if (!routerClaim.claimed && routerClaim.reason === 'duplicate') {
      duplicateInbound = true;
      duplicateReason = 'duplicate_provider_message_claim';
    }
  }
}

let vaani_route = 'silent';
let vaani_gate_reason = 'not_vaani_cohort';

if (hasLead) {
  // Existing lead in DB
  const mode = String(lead.mode || 'ai').toLowerCase();
  if (mode === 'human') {
    vaani_route = 'silent';
    vaani_gate_reason = 'human_mode_lead';
  } else {
    // Normal AI lead or re-engagement
    vaani_route = 'incoming_reply';
    vaani_gate_reason = isBrochureClick ? 'interakt_brochure_click_parallel' : 'existing_vaani_lead';
  }
} else {
  // Brand NEW lead (not yet in DB)
  // All new inbound messages on this business line should capture lead and onboard!
  vaani_route = 'lead_capture';
  if (isZeptoCtwa) {
    vaani_gate_reason = 'zepto_ctwa_engagement';
  } else if (ctwaMatch) {
    vaani_gate_reason = 'ctwa_campaign_lead';
  } else if (isMetaForm) {
    vaani_gate_reason = 'meta_form_lead';
  } else {
    vaani_gate_reason = 'organic_inbound_lead'; // e.g. "Hii", "Hello", "pricing", "brochure", etc.
  }
}

if (duplicateInbound && vaani_route === 'incoming_reply') {
  vaani_route = 'silent';
  vaani_gate_reason = duplicateReason || 'duplicate_provider_message';
}

const resolvedSource = hasLead
  ? (lead.source || lead.primary_source || 'whatsapp_inbound')
  : (isZeptoCtwa ? '#zepto' : (ctwaMatch ? 'ctwa_whatsapp' : (isMetaForm ? 'meta_lead_form' : (ev.source || 'whatsapp_inbound'))));

const resolvedProject = ctwaMatch
  ? ctwaMatch.project
  : (ev.ad_project || lead.primary_project_name || lead.property_interest || (isZeptoCtwa ? 'Singapore Miracle' : 'Singapore Miracle'));

return [{
  json: {
    ...norm,
    channel: ev.channel || 'whatsapp',
    sid: ev.sid || norm.sid,
    text,
    source: resolvedSource,
    ad_project: resolvedProject,
    ctwa_matched: !!ctwaMatch,
    ctwa_project_slug: ctwaMatch ? ctwaMatch.slug : '',
    primary_project_name: resolvedProject,
    messaging_provider: ev.messaging_provider || '',
    extra: ev.extra || {},
    client_id: norm.client_id || ev.client_id || lead.client_id || '370d4053-be24-4368-8f8b-68d8d9da4b03',
    vaani_route,
    vaani_gate_reason,
    vaani_managed: true,
  },
}];
"""
    router_node["parameters"]["jsCode"] = new_router_code

    # 4. Patch Check Vaani Managed WF3
    wf3_managed_node = _node_by_name(patched, "Check Vaani Managed WF3")
    new_wf3_managed_code = """// [ivvlyn] vaani engagement gate v5 organic-and-ctwa
const raw = $('Read Leads - Reply Detection').first().json;
const lead = Array.isArray(raw) ? (raw[0] || {}) : (raw || {});

// For all active AI-mode leads, engagement is allowed
const mode = String(lead.mode || 'ai').toLowerCase();
const managed = lead.vaani_managed !== false && String(lead.vaani_managed).toLowerCase() !== 'false';
const isHuman = mode === 'human';

return [{ json: {
  ...lead,
  vaani_engagement_allowed: !isHuman,
  vaani_engagement_reason: isHuman ? 'human_mode' : '',
  vaani_managed_ok: !isHuman && managed,
} }];
"""
    wf3_managed_node["parameters"]["jsCode"] = new_wf3_managed_code

    # 5. Patch Prep New Lead Payload to safely resolve client_id
    prep_new_node = _node_by_name(patched, "Prep New Lead Payload")
    new_prep_new_code = """const ev = (() => {
  try {
    const j = $('Parse Interakt Inbound').first().json;
    if (j && j.messaging_provider === 'interakt') return j;
  } catch (e) { /* not interakt path */ }
  return $('Identify Event').first().json;
})();
const routed = (() => {
  try { return $('Vaani Engagement Router').first().json || {}; } catch (e) { return {}; }
})();
const isIG = ev.channel.startsWith('instagram');
const isFB = ev.channel.startsWith('facebook');
const isWA = ev.channel === 'whatsapp';
let phone = '';
if (isWA) {
  let d = String(ev.sid || '').replace(/\\D/g, '');
  if (d.length === 10) d = '91' + d;
  phone = d;
}
const src = routed.source || ev.source || (isWA ? 'whatsapp_inbound' : 'meta_router');
const displayName = ev.name || routed.name || (isWA ? 'WhatsApp Lead' : 'Social Media Lead');
const project = routed.primary_project_name || routed.ad_project || ev.ad_project || 'Singapore Miracle';
const clientId = routed.client_id || ev.client_id || '370d4053-be24-4368-8f8b-68d8d9da4b03';

return [{ json: {
  channel: ev.channel,
  senderId: ev.sid,
  text: ev.text,
  extra: ev.extra,
  source: src,
  name: displayName,
  message: ev.text,
  phone,
  email: ev.extra?.email || '',
  instagram_psid: isIG ? ev.sid : '',
  facebook_psid: isFB ? ev.sid : '',
  preferred_channel: ev.channel,
  comment_id: ev.extra?.comment_id || '',
  primary_project_name: project,
  property_interest: project,
  ad_project: project,
  ctwa_matched: !!routed.ctwa_matched,
  ctwa_project_slug: routed.ctwa_project_slug || '',
  messaging_provider: ev.messaging_provider || '',
  client_id: clientId,
  vaani_managed: true,
  vaani_engagement_allowed: true,
  existing_lead_uuid: routed.hasLead && routed.leadRow?.id ? String(routed.leadRow.id) : '',
  existing_lead_id: routed.hasLead && routed.leadRow?.lead_id ? String(routed.leadRow.lead_id) : '',
} }];
"""
    prep_new_node["parameters"]["jsCode"] = new_prep_new_code

    # 6. Patch Prep Existing Payload
    prep_exist_node = _node_by_name(patched, "Prep Existing Payload")
    new_prep_exist_code = """const ev = (() => {
  try {
    const j = $('Parse Interakt Inbound').first().json;
    if (j && j.messaging_provider === 'interakt') return j;
  } catch (e) { /* not interakt path */ }
  return $('Identify Event').first().json;
})();
const norm = $('Normalize Lead Lookup').first().json;
const lead = (norm && norm.leadRow) || {};
const routed = (() => {
  try { return $('Vaani Engagement Router').first().json || {}; } catch (e) { return {}; }
})();
const wamid = (ev.extra && ev.extra.wamid) ? String(ev.extra.wamid) : '';
const src = ev.source || routed.source || 'whatsapp_inbound';
const project = routed.primary_project_name || routed.ad_project || ev.ad_project || lead.primary_project_name || lead.property_interest || 'Singapore Miracle';
const clientId = lead.client_id || routed.client_id || ev.client_id || '370d4053-be24-4368-8f8b-68d8d9da4b03';

return [{ json: {
  channel: ev.channel,
  senderId: ev.sid,
  text: ev.text,
  extra: ev.extra,
  source: src,
  existingLead: lead,
  lead_id: lead.lead_id || '',
  client_id: clientId,
  instagram_psid: ev.channel.startsWith('instagram') ? ev.sid : '',
  facebook_psid: ev.channel.startsWith('facebook') ? ev.sid : '',
  message_body: ev.text,
  comment_id: ev.extra?.comment_id || '',
  whatsapp_message_id: wamid,
  message_id: wamid,
  phone: ev.channel === 'whatsapp' ? ev.sid : (lead.phone || ''),
  messaging_provider: ev.messaging_provider || '',
  ctwa_matched: !!routed.ctwa_matched,
  ctwa_project_slug: routed.ctwa_project_slug || '',
  ad_project: project,
  primary_project_name: project,
  property_interest: project || lead.property_interest || lead.primary_project_name || '',
  vaani_gate_reason: routed.vaani_gate_reason || '',
} }];
"""
    prep_exist_node["parameters"]["jsCode"] = new_prep_exist_code

    return patched


def main() -> None:
    if len(sys.argv) not in (2, 3):
        raise SystemExit("usage: patch_vaani_organic_and_tenant_routing.py <input.json> [output.json]")
    src = Path(sys.argv[1])
    dst = Path(sys.argv[2]) if len(sys.argv) == 3 else None
    workflow = json.loads(src.read_text(encoding="utf-8"))
    patched = patch_workflow(workflow)
    payload = json.dumps(patched, indent=2)
    if dst:
        dst.write_text(payload + "\n", encoding="utf-8")
        print(f"Wrote patched workflow to {dst}")
    else:
        sys.stdout.write(payload)


if __name__ == "__main__":
    main()
