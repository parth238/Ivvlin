#!/usr/bin/env python3
"""
Patch Process Visit Action to use this.helpers.httpRequest with live client_integrations and beautiful emoji formatting.
"""

from __future__ import annotations

import json
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]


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


def build_process_visit_action_code() -> str:
    return """// [ivvlyn] visit action processor with this.helpers.httpRequest v5
function toDisplayFirstName(raw) {
  var n = String(raw || '').trim().replace(/\\s+/g, ' ');
  if (!n) return '';
  var low = n.toLowerCase();
  if (/^(test|followup|follow-up|whatsapp lead|unknown|user|lead|na|n\\/a|there|customer|test user|test lead|demo|whatsapp)$/.test(low)) return '';
  var first = n.split(/\\s+/)[0] || '';
  if (/^(test|followup|demo)$/i.test(first)) return '';
  return first;
}

function ivvFormatIst(iso) {
  var d = new Date(String(iso || ''));
  if (isNaN(d.getTime())) return String(iso || '');
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata'
  }).format(d);
}

function ivvInteraktAddr(to) {
  var cc = String($env.INTERAKT_COUNTRY_CODE || '+91').trim();
  if (!cc.startsWith('+')) cc = '+' + cc.replace(/\\D/g, '');
  var local = String(to || '').replace(/\\D/g, '');
  var ccDigits = cc.replace(/\\D/g, '');
  if (local.startsWith(ccDigits) && local.length > 10) local = local.slice(ccDigits.length);
  return { cc, local };
}

function ivvInteraktText(to, body) {
  var a = ivvInteraktAddr(to);
  return {
    countryCode: a.cc,
    phoneNumber: a.local,
    type: 'Text',
    data: { message: String(body || '').substring(0, 4096) }
  };
}

function ivvMetaText(to, body) {
  return {
    messaging_product: 'whatsapp',
    to: to,
    type: 'text',
    text: { body: String(body || '').substring(0, 4096) }
  };
}

const inputObj = $input.first().json;
const body = inputObj.body || inputObj;
const action = String(body.action || '').toLowerCase().trim();
const vid = String(body.visit_id || '').trim();
let lid = String(body.lead_id || '').trim();
const sendMessage = body.send_message !== false;

const supabaseUrl = String($env.SUPABASE_URL || '').replace(/\\/$/, '');
const key = $env.SUPABASE_SERVICE_KEY;
const hdr = {
  apikey: key,
  Authorization: 'Bearer ' + key,
  'Content-Type': 'application/json',
  Accept: 'application/json',
};

// 1. Fetch site_visit row
let visit = {};
if (vid) {
  try {
    const visitRows = await this.helpers.httpRequest({
      url: `${supabaseUrl}/rest/v1/site_visits?id=eq.${encodeURIComponent(vid)}&select=*&limit=1`,
      method: 'GET',
      headers: hdr,
      json: true,
    });
    visit = Array.isArray(visitRows) ? (visitRows[0] || {}) : (visitRows || {});
  } catch (e) {}
}

if (!lid && visit.lead_id) lid = visit.lead_id;
if (!lid) throw new Error('missing_lead_id');

// 2. Fetch Lead row
let leadRows = [];
try {
  leadRows = await this.helpers.httpRequest({
    url: `${supabaseUrl}/rest/v1/leads?lead_id=eq.${encodeURIComponent(lid)}&select=*&limit=1`,
    method: 'GET',
    headers: hdr,
    json: true,
  });
} catch (e) {}

if (!leadRows || (Array.isArray(leadRows) && !leadRows.length)) {
  try {
    leadRows = await this.helpers.httpRequest({
      url: `${supabaseUrl}/rest/v1/leads?id=eq.${encodeURIComponent(lid)}&select=*&limit=1`,
      method: 'GET',
      headers: hdr,
      json: true,
    });
  } catch (e) {}
}
const lead = Array.isArray(leadRows) ? (leadRows[0] || {}) : (leadRows || {});
if (!lead.id && !lead.lead_id) throw new Error('lead_not_found');

const clientId = String(visit.client_id || lead.client_id || '').trim();

// 3. Fetch Client row
let client = {};
if (clientId) {
  try {
    const clientRows = await this.helpers.httpRequest({
      url: `${supabaseUrl}/rest/v1/clients?id=eq.${clientId}&limit=1&select=*`,
      method: 'GET',
      headers: hdr,
      json: true,
    });
    client = Array.isArray(clientRows) ? (clientRows[0] || {}) : (clientRows || {});
  } catch (e) {}
}

// 4. Fetch Client Integrations (Interakt / Meta) from Supabase
let interaktKey = '';
if (clientId) {
  try {
    const intRows = await this.helpers.httpRequest({
      url: `${supabaseUrl}/rest/v1/client_integrations?client_id=eq.${clientId}&provider=eq.interakt&select=secrets,config,is_active&limit=1`,
      method: 'GET',
      headers: hdr,
      json: true,
    });
    const intRow = Array.isArray(intRows) ? intRows[0] : intRows;
    interaktKey = String(intRow?.secrets?.interakt_api_key || intRow?.secrets?.api_key || '').trim();
  } catch (e) {}
}

if (!interaktKey) {
  interaktKey = String(client.interakt_api_key || $env.INTERAKT_API_KEY || '').trim();
}

const waPhoneId = String(client.whatsapp_phone_id || $env.SSP_WA_PHONE_ID || $env.WA_PHONE_ID || '').trim();
const waToken = String(client.whatsapp_access_token || $env.SSP_WA_TOKEN || $env.WA_TOKEN || '').trim();
const useInterakt = !!interaktKey || (String(client.messaging_provider || '').toLowerCase() === 'interakt');

function phoneTo() {
  let to = String(lead.phone || '').replace(/\\D/g, '');
  if (to.length === 10) to = '91' + to;
  return to;
}

// 5. Project & Salesperson details
const projectName = String(visit.project_name || lead.primary_project_name || lead.ad_project || lead.property_interest || 'the property').trim();
const spName = String(lead.primary_salesperson_name || lead.assigned_to || client.salesperson_name || 'Adarsh').trim();
let spPhone = String(lead.primary_salesperson_phone || lead.salesperson_phone || client.salesperson_phone || '916200800300').replace(/\\D/g, '');
if (spPhone.length === 12 && spPhone.startsWith('91')) spPhone = spPhone.slice(2);
if (spPhone.length === 10) spPhone = spPhone.slice(0, 5) + ' ' + spPhone.slice(5);

async function claudeText(userPrompt) {
  const res = await this.helpers.httpRequest({
    url: 'https://api.anthropic.com/v1/messages',
    method: 'POST',
    headers: {
      'x-api-key': $env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: {
      model: String(client.claude_model || 'claude-haiku-4-5-20251001'),
      max_tokens: 400,
      system: 'You are Vaani, the warm, polite, concise, and charming AI property advisor from Airen Group. Keep responses attractive, concise (3-4 lines max), and use minimal tasteful emojis (📅✨, 🏡, 📍, 📞, 😊). Output ONLY the final WhatsApp message text in natural Hinglish.',
      messages: [{ role: 'user', content: userPrompt }],
    },
    json: true,
  });
  const text = String(res?.content?.[0]?.text || '').trim();
  if (!text) throw new Error('claude_empty');
  return text;
}

async function sendWaText(msg) {
  const to = phoneTo();
  if (!to) throw new Error('missing_phone');
  if (useInterakt) {
    return await this.helpers.httpRequest({
      url: 'https://api.interakt.ai/v1/public/message/',
      method: 'POST',
      headers: { Authorization: `Basic ${interaktKey}`, 'Content-Type': 'application/json' },
      body: ivvInteraktText(to, msg),
      json: true,
    });
  }
  if (!waToken || !waPhoneId) throw new Error('missing_wa_creds');
  return await this.helpers.httpRequest({
    url: `https://graph.facebook.com/v18.0/${waPhoneId}/messages`,
    method: 'POST',
    headers: { Authorization: `Bearer ${waToken}`, 'Content-Type': 'application/json' },
    body: ivvMetaText(to, msg),
    json: true,
  });
}

async function logOutbound(text) {
  if (!lead.id) return;
  try {
    await this.helpers.httpRequest({
      url: `${supabaseUrl}/rest/v1/messages`,
      method: 'POST',
      headers: { ...hdr, Prefer: 'return=minimal' },
      body: {
        lead_id: lead.id,
        channel: 'whatsapp',
        sender_type: 'vaani_ai',
        message_body: text,
        direction: 'outbound',
        created_at: new Date().toISOString(),
      },
      json: true,
    });
  } catch (e) {}
}

let waSent = false;
let waBody = '';

if (action === 'reschedule') {
  const newAt = String(body.scheduled_at || '').trim();
  if (!newAt) throw new Error('scheduled_at_required');
  const count = Number(visit.reschedule_count || 0) + 1;
  const prevAt = String(visit.scheduled_at || '').trim();
  let history = Array.isArray(visit.reschedule_history) ? visit.reschedule_history.slice() : [];
  if (prevAt && prevAt !== newAt) {
    const dup = history.some((h) => h && h.to === newAt && h.from === prevAt);
    if (!dup) {
      history.push({
        from: prevAt,
        to: newAt,
        at: new Date().toISOString(),
        source: String(body.source || 'dashboard'),
      });
    }
  }

  if (visit.id) {
    try {
      await this.helpers.httpRequest({
        url: `${supabaseUrl}/rest/v1/site_visits?id=eq.${encodeURIComponent(visit.id)}`,
        method: 'PATCH',
        headers: hdr,
        body: {
          status: 'confirmed',
          scheduled_at: newAt,
          rescheduled_at: new Date().toISOString(),
          reschedule_count: count,
          reschedule_history: history,
          no_show_message_sent: false,
          updated_at: new Date().toISOString(),
        },
        json: true,
      });
    } catch (e) {}
  }

  try {
    await this.helpers.httpRequest({
      url: `${supabaseUrl}/rest/v1/leads?id=eq.${encodeURIComponent(lead.id)}`,
      method: 'PATCH',
      headers: hdr,
      body: { stage: 'site_visit_booked', next_follow_up: newAt, last_contact_at: new Date().toISOString() },
      json: true,
    });
  } catch (e) {}

  if (sendMessage) {
    const slotIst = ivvFormatIst(newAt);
    const firstName = toDisplayFirstName(lead.name) || 'Ji';
    
    try {
      waBody = await claudeText.call(this,
        `Write a warm, attractive, and concise WhatsApp message confirming the rescheduled site visit for ${firstName} at *${projectName}*.\nNew confirmed slot: ${slotIst}.\nInclude:\n- Cheerful confirmation of the new rescheduled date/time (${slotIst}) 📅✨\n- Sales Head contact: *${spName}* (📞 +91 ${spPhone}) who will assist them at site\n- Location: ${lead.primary_location_text || projectName} 📍\n- Warm sign-off: Aapka intezaar rahega! 😊\nKeep it 3-4 lines, attractive with tasteful minimal emojis. Return ONLY the message.`
      );
    } catch (e) {
      waBody = `Perfect, ${firstName}! 📅✨\\n\\nAapka rescheduled site visit *${projectName}* ke liye *${slotIst}* confirm ho gaya hai. 🏡\\n\\nHamari Sales Head *${spName}* aapko site par attend karenge aur prime plots guide karenge.\\n\\n📍 Location: ${lead.primary_location_text || projectName}\\n📞 +91 ${spPhone}\\n\\nAapka intezaar rahega! 😊`;
    }

    await sendWaText.call(this, waBody);
    await logOutbound.call(this, waBody);
    waSent = true;
  }
} else if (action === 'no_show' || action === 'demo_no_show') {
  if (visit.id) {
    try {
      await this.helpers.httpRequest({
        url: `${supabaseUrl}/rest/v1/site_visits?id=eq.${encodeURIComponent(visit.id)}`,
        method: 'PATCH',
        headers: hdr,
        body: { status: 'no_show', no_show_at: new Date().toISOString(), updated_at: new Date().toISOString() },
        json: true,
      });
    } catch (e) {}
  }
  try {
    await this.helpers.httpRequest({
      url: `${supabaseUrl}/rest/v1/leads?id=eq.${encodeURIComponent(lead.id)}`,
      method: 'PATCH',
      headers: hdr,
      body: { stage: 'site_visit_no_show', follow_up_step: 1, last_contact_at: new Date().toISOString() },
      json: true,
    });
  } catch (e) {}

  if (sendMessage) {
    const firstName = toDisplayFirstName(lead.name) || 'Ji';
    try {
      waBody = await claudeText.call(this,
        `Write an empathetic, attractive WhatsApp message to ${firstName} who missed their scheduled property visit today for *${projectName}*.\nTone: Understanding, zero pressure, polite, and caring.\nOffer to reschedule at their convenience.\nUse 2-3 tasteful emojis (🏡, 📅, 😊).\nUnder 60 words. Return ONLY the message.`
      );
    } catch (e) {
      waBody = `Namaste ${firstName}! 😊\\n\\nAap aaj *${projectName}* ke site visit par nahi aa paaye, koi baat nahi!\\n\\nAap jab bhi free hon, hum aapke convenience ke hisaab se visit reschedule kar denge. 🏡✨\\n\\nAap kab aana prefer karenge?`;
    }

    await sendWaText.call(this, waBody);
    await logOutbound.call(this, waBody);
    waSent = true;
  }
} else if (action === 'complete') {
  if (visit.id) {
    try {
      await this.helpers.httpRequest({
        url: `${supabaseUrl}/rest/v1/site_visits?id=eq.${encodeURIComponent(visit.id)}`,
        method: 'PATCH',
        headers: hdr,
        body: { status: 'completed', completed_at: new Date().toISOString(), updated_at: new Date().toISOString() },
        json: true,
      });
    } catch (e) {}
  }
  try {
    await this.helpers.httpRequest({
      url: `${supabaseUrl}/rest/v1/leads?id=eq.${encodeURIComponent(lead.id)}`,
      method: 'PATCH',
      headers: hdr,
      body: { stage: 'site_visit_completed', last_contact_at: new Date().toISOString() },
      json: true,
    });
  } catch (e) {}
}

return [{ json: { ok: true, action, visit_id: visit.id || vid, lead_id: lead.lead_id || lid, message_sent: waSent, message_preview: waBody.slice(0, 150) } }];
"""


def main():
    env = load_env()
    base = env.get("N8N_BASE_URL", "https://n8n.ivvlin.com").rstrip("/")
    api_key = env.get("N8N_API_KEY", "")

    if not base or not api_key:
        raise SystemExit("Need N8N_BASE_URL and N8N_API_KEY in .env.local")

    target_ids = ["xe7QYDX1kCo32pxg", "KJ7xHvkYnMtJ9EKe"]
    code = build_process_visit_action_code()

    for wid in target_ids:
        print(f"\n--- Patching workflow {wid} ---")
        url = f"{base}/api/v1/workflows/{wid}"
        wf = request_json(url, api_key=api_key)
        nodes = {n["name"]: n for n in wf.get("nodes", [])}

        if "Process Visit Action" in nodes:
            nodes["Process Visit Action"]["parameters"]["jsCode"] = code
            print(f"Updated 'Process Visit Action' node in {wid}")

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
