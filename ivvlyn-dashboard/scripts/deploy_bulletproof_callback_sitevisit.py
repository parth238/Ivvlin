#!/usr/bin/env python3
"""
Deploy bulletproof callback vs site visit disambiguation and scoring to n8n workflows.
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


def request_json(
    url: str,
    *,
    api_key: str,
    method: str = "GET",
    body: dict[str, Any] | None = None,
) -> dict[str, Any]:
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


def build_stage_calculator_code() -> str:
    return """
let lead = {};
try {
  lead = $('Rule-Based Scoring Engine').first().json || {};
} catch (e) {
  lead = ($json && typeof $json === 'object') ? $json : {};
}

// Stage enrich salesperson merge
try {
  const en = $('Enrich Reply Salesperson').first().json || {};
  if (en.primary_salesperson_name) lead.primary_salesperson_name = en.primary_salesperson_name;
  if (en.primary_salesperson_phone) lead.primary_salesperson_phone = en.primary_salesperson_phone;
  if (en.salesperson_phone) lead.salesperson_phone = en.salesperson_phone;
  if (en.primary_project_name) lead.primary_project_name = en.primary_project_name;
  if (en.primary_location_text && !lead.primary_location_text) lead.primary_location_text = en.primary_location_text;
  if (en.primary_map_link && !lead.primary_map_link) lead.primary_map_link = en.primary_map_link;
} catch (e) {}

let threadText = '';
try {
  threadText = String($('Format Thread for Claude').first().json.thread_transcript || '').toLowerCase();
} catch (e) {}

const signals = lead.signals || {};
const currentStage = lead.stage || 'new';
const intent = lead.intent || 'other';

let __visitMessage = String(lead.message_body || lead.message || '').trim();
try {
  const __latestInbound = $('Extract Phone Number').first().json || {};
  if (String(__latestInbound.message_body || '').trim()) __visitMessage = String(__latestInbound.message_body).trim();
} catch (e) {}
const __msgLow = __visitMessage.toLowerCase();

// Explicit callback detection
const __hasCallbackInbound = /\\b(call\\s*back|callback|call\\s*me|phone\\s*karo|phone\\s*kar(?:wa|va|a|o)?\\s*do|call\\s*karo|call\\s*kar(?:wa|va|a|o)?\\s*do|call\\s*krwa\\s*do|call\\s*kra\\s*do|call\\s*chahiye|call\\s*back\\s*chahiye|baat\\s*kar(?:wa|va|a|o)?\\s*do|baat\\s*karni\\s*hai|baat\\s*karna\\s*hai|sales(?:\\s*person|\\s*executive|\\s*team|\\s*head|\\s*guy)?\\s*se\\s*baat|connect\\s*(?:to|with)?\\s*sales|speak\\s*to\\s*sales|talk\\s*to\\s*sales|sales\\s*(?:se|team\\s*se)\\s*(?:call|baat)|human\\s*agent|connect\\s*agent|call\\s*lagao|call\\s*karwao)\\b/i.test(__msgLow) ||
  /^(call|call\\.|call!|callback)\\s*$/i.test(__visitMessage) ||
  /\\b(?:i\\s*(?:am|'m)\\s*)?(?:free|available)\\s*(?:abhi|now|right\\s*now|hu|hoon|hun)?\\b/i.test(__msgLow) ||
  /(?:अभी|abhi)\\s*(?:भी\\s*)?(?:फ्री|free|available)/i.test(__msgLow) ||
  /(?:कॉल\\s*बैक|कॉल\\s*करो|बात\\s*कर(?:वा)?\\s*दो|बात\\s*करनी\\s*है)/i.test(__visitMessage);

const __isCallbackThread = __hasCallbackInbound ||
  (lead.callback_time && !lead.callback_time.includes('cancelled')) ||
  /\\b(callback|call\\s*back|call\\s*arrange|arrange\\s*a\\s*call|call\\s*karein|call\\s*karenge|sales\\s*team\\s*call|sales\\s*head\\s*ko|kaun-sa\\s*time\\s*best|kaunsa\\s*time\\s*best)\\b/i.test(threadText);

const __explicitVisitCommitment = /\\b(site\\s*visit|visit\\s*the\\s*site|schedule\\s*visit|book\\s*visit|site\\s*dekhna\\s*hai|site\\s*dekh|plot\\s*dekh|flat\\s*dekh|property\\s*dekh|kab\\s*aa\\s*sakte|when\\s*can\\s*i\\s*visit|come\\s*and\\s*see|site\\s*par|site\\s*pe|visit\\s*karenge|visit\\s*karna)\\b/i.test(__msgLow);

const __visitDay = /\\b(today|tomorrow|day after tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|aaj|kal|parso|somwar|mangalwar|budhwar|guruwar|shukrwar|shanivar|ravivar|\\d{1,2}(?:st|nd|rd|th)?\\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))\\b/i.test(__msgLow);
const __visitTime = /\\b([01]?\\d|2[0-3])(?::[0-5]\\d)?\\s*(?:am|pm|baje|baj)\\b/i.test(__msgLow) || /\\b(dopahar|afternoon|subah|morning|shaam|evening)\\b/i.test(__msgLow);

let nextStage = currentStage || 'new';

if (signals.remove_requested || signals.spam_or_abuse) {
  nextStage = 'blocked';
} else if (intent === 'not_interested' && signals.not_interested) {
  nextStage = 'lost';
} else if (!__isCallbackThread && __visitDay && __visitTime && (__explicitVisitCommitment || /\\b(site\\s*visit\\s*schedule|site\\s*dekhne\\s*kab|visit\\s*ke\\s*liye\\s*kab)\\b/i.test(threadText))) {
  nextStage = 'site_visit_booked';
} else if (!__isCallbackThread && signals.site_visit_requested && __explicitVisitCommitment) {
  nextStage = currentStage === 'visit_time_collected' ? 'visit_time_collected' : 'visit_day_collected';
} else if (__isCallbackThread || signals.callback_requested) {
  nextStage = 'qualified';
} else if (currentStage === 'new') {
  nextStage = 'intro_sent';
} else if (currentStage === 'intro_sent' && signals.budget_shared) {
  nextStage = 'budget_received';
} else if (currentStage === 'budget_received') {
  nextStage = 'configuration_sent';
} else if (signals.budget_shared || signals.configuration_shared) {
  nextStage = 'qualified';
}

function __ivvBrochureSendOk(j) {
  if (!j || typeof j !== 'object') return false;
  if (j.brochure_wa_failed || j.brochure_send_skipped) return false;
  if (j.error) return false;
  if (j.brochure_document_sent || j.brochure_link_sent) return true;
  if (j.brochure_send_mode && j.brochure_send_mode !== 'none' && j.brochure_send_mode !== 'link_in_text') {
    if (j.brochure_send_mode === 'document' || j.brochure_send_mode === 'link_fallback' || j.brochure_send_mode === 'document_partial_link_fallback') {
      return j.brochure_document_sent || j.brochure_link_sent || j.result === true;
    }
  }
  if (j.result === true) return true;
  if (j.id && String(j.id).length > 4) return true;
  const mids = j.messages;
  if (Array.isArray(mids) && mids[0] && mids[0].id) return true;
  return false;
}

let gateWants = false;
let isAlternate = false;
let brochureJustSent = false;
try {
  const _bg = $('Brochure Gate').item.json;
  gateWants = _bg.should_send_brochure || false;
  isAlternate = _bg.is_alternate_brochure || false;
  if (gateWants) {
    const rows = $('Send Brochure via WhatsApp').all();
    for (const row of rows) {
      if (__ivvBrochureSendOk(row.json || {})) {
        brochureJustSent = true;
        break;
      }
    }
  }
} catch (e) {
  gateWants = false;
  isAlternate = false;
}

try {
  const _rd = $('Reply Brochure Dual Send').first().json || {};
  if (__ivvBrochureSendOk(_rd) || _rd.brochure_document_sent || (_rd.brochure_send_mode === 'link_in_text' && Array.isArray(_rd.reply_brochure_urls) && _rd.reply_brochure_urls.length)) {
    if (_rd.brochure_document_sent || _rd.brochure_link_sent || (_rd.reply_brochure_urls || []).length) {
      brochureJustSent = true;
    }
  }
} catch (e2) {}

return [{json:{
  ...lead,
  next_stage: nextStage,
  brochure_sent: brochureJustSent ? true : (lead.brochure_sent || false),
  alternate_brochure_sent: (brochureJustSent && isAlternate) ? true : (lead.alternate_brochure_sent || false),
  preferred_language: lead.detected_language || lead.preferred_language || 'en'
}}];
"""


def build_update_lead_enhanced_code() -> str:
    return """(() => {
function __ivvDbStage(s){
  const m={intro_sent:'contacted',configuration_sent:'qualified',budget_received:'interested',visit_push:'follow_up',visit_day_collected:'follow_up',visit_time_collected:'follow_up',visit_scheduled:'site_visit_booked',visited:'site_visit_completed',negotiating:'negotiation',closed_won:'won',closed_lost:'lost',blocked:'dnd'};
  const x=String(s||'new').toLowerCase();
  return m[x]||x;
}
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const IST_TZ = 'Asia/Kolkata';
function istDateParts(d) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: IST_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
  return {
    y: Number(p.find((x) => x.type === 'year').value),
    mo: Number(p.find((x) => x.type === 'month').value),
    day: Number(p.find((x) => x.type === 'day').value),
  };
}
function istWeekday(d) {
  const w = new Intl.DateTimeFormat('en-US', { timeZone: IST_TZ, weekday: 'short' }).format(d);
  return ({ Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 })[w.slice(0, 3)] ?? 0;
}
function istAddDays(y, mo, day, add) {
  const ms = Date.UTC(y, mo - 1, day + add, 12, 0, 0);
  return istDateParts(new Date(ms));
}
function istWallToUtcIso(y, mo, day, h24, mi) {
  return new Date(Date.UTC(y, mo - 1, day, h24, mi, 0, 0) - IST_OFFSET_MS).toISOString();
}
function istNowTime(d) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: IST_TZ, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
  return {
    h: Number(p.find((x) => x.type === 'hour').value),
    m: Number(p.find((x) => x.type === 'minute').value),
  };
}
function parseVisitSchedule(st) {
  const days = { sunday:0, monday:1, tuesday:2, wednesday:3, thursday:4, friday:5, saturday:6,
    somwar:1, mangalwar:2, budhwar:3, guruwar:4, brihaspativar:4, shukrwar:5, shanivar:6, ravivar:0 };
  function parseHour(text) {
    const t = String(text || '').toLowerCase();
    const b = t.match(/(\\d{1,2})(?::(\\d{2}))?\\s*(?:baje|bje|baj)/);
    if (b) {
      let h = parseInt(b[1], 10);
      const min = b[2] ? parseInt(b[2], 10) : 0;
      const afternoon = /\\b(din\\s*me|dopahar|afternoon|shaam|sham|evening)\\b/.test(t);
      if (afternoon && h >= 1 && h <= 11) h += 12;
      if (h >= 1 && h <= 7 && !/\\b(subah|morning)\\b/.test(t)) h += 12;
      return { h, m: min };
    }
    const c = t.match(/(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)/);
    if (c) {
      let h = parseInt(c[1], 10);
      const min = c[2] ? parseInt(c[2], 10) : 0;
      if (c[3] === 'pm' && h < 12) h += 12;
      if (c[3] === 'am' && h === 12) h = 0;
      return { h, m: min };
    }
    if (/\\b(dopahar|afternoon)\\b/.test(t)) return { h: 14, m: 0 };
    if (/\\b(subah|morning)\\b/.test(t)) return { h: 10, m: 0 };
    if (/\\b(shaam|sham|evening)\\b/.test(t)) return { h: 17, m: 0 };
    return null;
  }
  function parseDow(text) {
    const t = String(text || '').toLowerCase();
    for (const k in days) { if (new RegExp('\\\\b' + k + '\\\\b', 'i').test(t)) return days[k]; }
    return null;
  }
  const blob = String(st.message_body || st.message || st.message_text || '').trim();
  const blobLow = blob.toLowerCase();
  const dow = parseDow(blob);
  const hm = parseHour(blob);
  const hasRelative = /\\b(tomorrow|today|kal|parso)\\b/.test(blobLow);
  if (dow == null && !hm && !hasRelative) return null;
  const anchor = new Date();
  let { y, mo, day } = istDateParts(anchor);
  if (/\\btomorrow\\b|\\bkal\\b/.test(blobLow)) {
    ({ y, mo, day } = istAddDays(y, mo, day, 1));
  } else if (/\\bparso\\b/.test(blobLow)) {
    ({ y, mo, day } = istAddDays(y, mo, day, 2));
  } else if (dow != null) {
    const cur = istWeekday(anchor);
    let delta = (dow - cur + 7) % 7;
    if (delta === 0 && hm) {
      const now = istNowTime(anchor);
      const nowM = now.h * 60 + now.m;
      const slotM = hm.h * 60 + hm.m;
      if (slotM <= nowM) delta = 7;
    }
    if (delta === 0 && !hm) delta = 7;
    ({ y, mo, day } = istAddDays(y, mo, day, delta));
  }
  const h24 = hm ? hm.h : 11;
  const mi = hm ? hm.m : 0;
  return istWallToUtcIso(y, mo, day, h24, mi);
}

const st = $('Stage Calculator').item.json || {};
const rb = $('Rule-Based Scoring Engine').first().json || {};
const inboundMsg = String(rb.message_body || rb.text || '').trim();
const realCustomerReply = !!inboundMsg;

let threadText = '';
try {
  threadText = String($('Format Thread for Claude').first().json.thread_transcript || '').toLowerCase();
} catch (e) {}

const __msgLow = inboundMsg.toLowerCase();
const __hasCallbackInbound = /\\b(call\\s*back|callback|call\\s*me|phone\\s*karo|phone\\s*kar(?:wa|va|a|o)?\\s*do|call\\s*karo|call\\s*kar(?:wa|va|a|o)?\\s*do|call\\s*krwa\\s*do|call\\s*kra\\s*do|call\\s*chahiye|call\\s*back\\s*chahiye|baat\\s*kar(?:wa|va|a|o)?\\s*do|baat\\s*karni\\s*hai|baat\\s*karna\\s*hai|sales(?:\\s*person|\\s*executive|\\s*team|\\s*head|\\s*guy)?\\s*se\\s*baat|connect\\s*(?:to|with)?\\s*sales|speak\\s*to\\s*sales|talk\\s*to\\s*sales|sales\\s*(?:se|team\\s*se)\\s*(?:call|baat)|human\\s*agent|connect\\s*agent|call\\s*lagao|call\\s*karwao)\\b/i.test(__msgLow) ||
  /^(call|call\\.|call!|callback)\\s*$/i.test(inboundMsg) ||
  /\\b(?:i\\s*(?:am|'m)\\s*)?(?:free|available)\\s*(?:abhi|now|right\\s*now|hu|hoon|hun)?\\b/i.test(__msgLow) ||
  /(?:अभी|abhi)\\s*(?:भी\\s*)?(?:फ्री|free|available)/i.test(__msgLow) ||
  /(?:कॉल\\s*बैक|कॉल\\s*करो|बात\\s*कर(?:वा)?\\s*दो|बात\\s*करनी\\s*है)/i.test(inboundMsg);

const __isCallbackThread = __hasCallbackInbound ||
  (rb.callback_time && !rb.callback_time.includes('cancelled')) ||
  /\\b(callback|call\\s*back|call\\s*arrange|arrange\\s*a\\s*call|call\\s*karein|call\\s*karenge|sales\\s*team\\s*call|sales\\s*head\\s*ko|kaun-sa\\s*time\\s*best|kaunsa\\s*time\\s*best)\\b/i.test(threadText);

const hasTimeOrDay = /\\b(baje|bje|am|pm|subah|morning|dopahar|afternoon|shaam|sham|evening|\\d{1,2}:\\d{2}|today|tomorrow|kal|parso|sunday|monday|tuesday|wednesday|thursday|friday|saturday|weekend|ravivar|somwar|shanivar)\\b/i.test(__msgLow);

let callbackTimeText = null;
let callbackScheduledAt = null;

if (__isCallbackThread) {
  if (hasTimeOrDay) {
    callbackTimeText = inboundMsg.substring(0, 100);
    callbackScheduledAt = parseVisitSchedule({ message_body: inboundMsg });
  } else if (rb.callback_time && !rb.callback_time.includes('pending')) {
    callbackTimeText = rb.callback_time;
    callbackScheduledAt = rb.callback_scheduled_at || null;
  } else {
    callbackTimeText = 'Callback requested (time pending)';
  }
}

let finalStage = String(st.next_stage || '');
if (__isCallbackThread && finalStage === 'site_visit_booked') {
  finalStage = 'qualified';
}

let nextFollowUp = null;
if (finalStage === 'site_visit_booked' && !__isCallbackThread) {
  nextFollowUp = parseVisitSchedule(st) || null;
}

let finalScore = st.new_score != null ? st.new_score : rb.new_score;
let finalStatus = st.new_status || rb.new_status || 'cold';

if (__isCallbackThread || callbackTimeText) {
  finalScore = Math.max(finalScore || 0, 80);
  finalStatus = 'hot';
  if (['new', 'contacted', 'site_visit_booked'].includes(finalStage)) {
    finalStage = 'qualified';
  }
}

const patch = {
  score: finalScore,
  status: finalStatus,
  stage: __ivvDbStage(finalStage),
  dnd: rb.blocked ? true : false,
  follow_up_paused: st.follow_up_paused || rb.follow_up_paused || false,
  preferred_language: st.preferred_language || rb.preferred_language || rb.detected_language || 'en',
  brochure_sent: st.brochure_sent || rb.brochure_sent || false,
  alternate_brochure_sent: st.alternate_brochure_sent || rb.alternate_brochure_sent || false,
};

if (realCustomerReply) {
  patch.last_reply_at = $now.toISO();
  patch.last_contact_at = $now.toISO();
  patch.last_customer_message_at = $now.toISO();
}
if (rb.bhk_preference) patch.bhk_preference = rb.bhk_preference;
if (rb.location_preference) patch.location_preference = rb.location_preference;
if (rb.budget) patch.budget = rb.budget;
if (rb.size_preference) patch.size_preference = rb.size_preference;
if (nextFollowUp) patch.next_follow_up = nextFollowUp;

if (callbackTimeText) {
  patch.callback_time = callbackTimeText;
  if (callbackScheduledAt) patch.callback_scheduled_at = callbackScheduledAt;
}

return patch;
})()"""


def patch_workflow(base: str, api_key: str, wid: str) -> None:
    print(f"\n==========================================")
    print(f"Deploying bulletproof logic to workflow: {wid}")
    print(f"==========================================")
    url = f"{base}/api/v1/workflows/{wid}"
    wf = request_json(url, api_key=api_key)

    nodes = wf.get("nodes", [])
    updated = 0

    for n in nodes:
        name = n.get("name", "")
        params = n.setdefault("parameters", {})

        if name == "Stage Calculator":
            params["jsCode"] = build_stage_calculator_code()
            print(f"  [+] Deployed Stage Calculator in {wid}")
            updated += 1

        if name == "Update Lead - Enhanced":
            params["specifyBody"] = "json"
            params["jsonBody"] = "={{ " + build_update_lead_enhanced_code() + " }}"
            print(f"  [+] Deployed Update Lead - Enhanced in {wid}")
            updated += 1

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
    print(f"SUCCESS: Updated {updated} nodes in {wid}! UpdatedAt: {res.get('updatedAt')}")


def main() -> None:
    env = load_env()
    base = env.get("N8N_BASE_URL", "https://n8n.ivvlin.com").rstrip("/")
    api_key = env.get("N8N_API_KEY", "")

    for wid in ["xe7QYDX1kCo32pxg", "KJ7xHvkYnMtJ9EKe"]:
        patch_workflow(base, api_key, wid)


if __name__ == "__main__":
    main()
