#!/usr/bin/env python3
"""
Deploy uniform budget standardizer and uniform callback/site visit timing formatter to n8n workflows.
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

function normalizeBudget(raw) {
  if (!raw) return null;
  const text = String(raw).trim();
  if (!text || text === '—' || text === '-') return null;

  const underMatch = text.match(/under\\s+(\\d+(?:\\.\\d+)?)\\s*(cr|crore|lakh|lac|lakhs|l)\\b/i);
  if (underMatch) {
    const num = parseFloat(underMatch[1]);
    const unit = /cr/i.test(underMatch[2]) ? 'Cr' : 'L';
    return `Under ₹${num} ${unit}`;
  }

  const approxMatch = text.match(/(?:around|approx|karib|lagbhag)\\s+(\\d+(?:\\.\\d+)?)\\s*(cr|crore|lakh|lac|lakhs|l)\\b/i);
  if (approxMatch) {
    const num = parseFloat(approxMatch[1]);
    const unit = /cr/i.test(approxMatch[2]) ? 'Cr' : 'L';
    return `~₹${num} ${unit}`;
  }

  const rangeMatch = text.match(/(\\d+(?:\\.\\d+)?)\\s*(?:[-/–to]+|se)\\s*(\\d+(?:\\.\\d+)?)\\s*(cr|crore|lakh|lac|lakhs|l)\\b/i);
  if (rangeMatch) {
    const min = parseFloat(rangeMatch[1]);
    const max = parseFloat(rangeMatch[2]);
    const unit = /cr/i.test(rangeMatch[3]) ? 'Cr' : 'L';
    return `₹${min} - ${max} ${unit}`;
  }

  const singleMatch = text.match(/(\\d+(?:\\.\\d+)?)\\s*(cr|crore|lakh|lac|lakhs|l)\\b/i);
  if (singleMatch) {
    let num = parseFloat(singleMatch[1]);
    let unit = /cr/i.test(singleMatch[2]) ? 'Cr' : 'L';
    if (unit === 'L' && num >= 100) {
      num = num / 100;
      unit = 'Cr';
    }
    return `₹${num} ${unit}`;
  }

  return text;
}

function formatUniformDateTime(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  }).format(d);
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
const __hasCallbackInbound = /\\b(call\\s*back|callback|call\\s*me|phone\\s*karo|phone\\s*kar(?:wa|va|a|o)?\s*do|call\\s*karo|call\\s*kar(?:wa|va|a|o)?\s*do|call\\s*krwa\\s*do|call\\s*kra\\s*do|call\\s*chahiye|call\\s*back\\s*chahiye|baat\\s*kar(?:wa|va|a|o)?\s*do|baat\\s*karni\\s*hai|baat\\s*karna\\s*hai|sales(?:\\s*person|\\s*executive|\\s*team|\\s*head|\\s*guy)?\\s*se\\s*baat|connect\\s*(?:to|with)?\\s*sales|speak\\s*to\\s*sales|talk\\s*to\\s*sales|sales\\s*(?:se|team\\s*se)\\s*(?:call|baat)|human\\s*agent|connect\\s*agent|call\\s*lagao|call\\s*karwao)\\b/i.test(__msgLow) ||
  /^(call|call\\.|call!|callback)\\s*$/i.test(inboundMsg) ||
  /\\b(?:i\\s*(?:am|'m)\\s*)?(?:free|available)\\s*(?:abhi|now|right\\s*now|hu|hoon|hun)?\\b/i.test(__msgLow) ||
  /(?:अभी|abhi)\\s*(?:भी\\s*)?(?:फ्री|free|available)/i.test(__msgLow) ||
  /(?:कॉल\\s*बैक|कॉल\s*करो|बात\s*कर(?:वा)?\s*दो|बात\s*करनी\s*है)/i.test(inboundMsg);

const __isCallbackThread = __hasCallbackInbound ||
  (rb.callback_time && !rb.callback_time.includes('cancelled')) ||
  /\\b(callback|call\\s*back|call\\s*arrange|arrange\\s*a\\s*call|call\\s*karein|call\\s*karenge|sales\\s*team\\s*call|sales\\s*head\\s*ko|kaun-sa\\s*time\\s*best|kaunsa\\s*time\\s*best)\\b/i.test(threadText);

const hasTimeOrDay = /\\b(baje|bje|am|pm|subah|morning|dopahar|afternoon|shaam|sham|evening|\\d{1,2}:\\d{2}|today|tomorrow|kal|parso|sunday|monday|tuesday|wednesday|thursday|friday|saturday|weekend|ravivar|somwar|shanivar)\\b/i.test(__msgLow);

let callbackTimeText = null;
let callbackScheduledAt = null;

if (__isCallbackThread) {
  if (hasTimeOrDay) {
    callbackScheduledAt = parseVisitSchedule({ message_body: inboundMsg });
    callbackTimeText = formatUniformDateTime(callbackScheduledAt) || inboundMsg.substring(0, 100);
  } else if (rb.callback_time && !rb.callback_time.includes('pending')) {
    callbackScheduledAt = rb.callback_scheduled_at || null;
    callbackTimeText = formatUniformDateTime(callbackScheduledAt) || rb.callback_time;
  } else {
    callbackTimeText = 'Time pending';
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

const rawBudget = rb.budget || st.budget || null;
const cleanBudget = normalizeBudget(rawBudget);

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
if (cleanBudget) patch.budget = cleanBudget;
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
    print(f"Deploying uniform budget & timing to: {wid}")
    print(f"==========================================")
    url = f"{base}/api/v1/workflows/{wid}"
    wf = request_json(url, api_key=api_key)

    nodes = wf.get("nodes", [])
    updated = 0

    for n in nodes:
        name = n.get("name", "")
        params = n.setdefault("parameters", {})

        if name == "Update Lead - Enhanced":
            params["specifyBody"] = "json"
            params["jsonBody"] = "={{ " + build_update_lead_enhanced_code() + " }}"
            print(f"  [+] Updated 'Update Lead - Enhanced' in {wid}")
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
