#!/usr/bin/env python3
"""
Deploy scoring, callback live-updates, and Supabase REST URL fixes to all n8n workflows.
"""
from __future__ import annotations

import json
import re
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


def build_rbse_code(original_code: str) -> str:
    code = original_code

    # 1. Expand callback intent detection
    callback_detect = r'''  // [ivvlyn] comprehensive callback & salesperson handoff intent
  const __cbPattern = /\b(call\s*back|callback|call\s*me|phone\s*karo|phone\s*kar(?:wa|va|a|o)?\s*do|call\s*karo|call\s*kar(?:wa|va|a|o)?\s*do|call\s*krwa\s*do|call\s*kra\s*do|call\s*chahiye|call\s*back\s*chahiye|baat\s*kar(?:wa|va|a|o)?\s*do|baat\s*karni\s*hai|baat\s*karna\s*hai|sales(?:\s*person|\s*executive|\s*team|\s*head|\s*guy)?\s*se\s*baat|connect\s*(?:to|with)?\s*sales|speak\s*to\s*sales|talk\s*to\s*sales|sales\s*(?:se|team\s*se)\s*(?:call|baat)|human\s*agent|connect\s*agent|call\s*lagao|call\s*karwao)\b/i;
  if (__cbPattern.test(__scoreText) ||
      /^(call|call\.|call!|callback)\s*$/i.test(__scoreText) ||
      /\b(?:i\s*(?:am|'m)\s*)?(?:free|available)\s*(?:abhi|now|right\s*now|hu|hoon|hun)?\b/i.test(__scoreText) ||
      /(?:अभी|abhi)\s*(?:भी\s*)?(?:फ्री|free|available)/i.test(__scoreText) ||
      /(?:कॉल\s*बैक|कॉल\s*करो|बात\s*कर(?:वा)?\s*दो|बात\s*करनी\s*है)/i.test(__scoreText)) {
    signals.callback_requested = true;
    signals.positive_engagement = true;
  }'''

    if "__cbPattern" not in code:
        # Insert before scoring computation
        insertion_target = "if (signals.remove_requested || signals.spam_or_abuse || lead.intent === 'remove_request')"
        if insertion_target in code:
            code = code.replace(insertion_target, callback_detect + "\n  " + insertion_target, 1)
        else:
            code = callback_detect + "\n" + code

    # 2. Upgrade callback scoring to Hot (80+)
    code = code.replace(
        "if (signals.callback_requested) score += 20;",
        "if (signals.callback_requested) { score = Math.max(score + 40, 80); }"
    )

    return code


def build_enhanced_update_lead_code() -> str:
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

function extractCallbackInfo(text) {
  const t = String(text || '').trim();
  const low = t.toLowerCase();
  const hasCallbackSignal = /\\b(call\\s*back|callback|call\\s*me|phone\\s*karo|phone\\s*kar(?:wa|va|a|o)?\s*do|call\\s*karo|call\\s*kar(?:wa|va|a|o)?\s*do|call\\s*krwa\\s*do|call\\s*kra\\s*do|call\\s*chahiye|call\\s*back\\s*chahiye|baat\\s*kar(?:wa|va|a|o)?\s*do|baat\\s*karni\\s*hai|baat\\s*karna\\s*hai|sales(?:\\s*person|\\s*executive|\\s*team|\\s*head|\\s*guy)?\\s*se\\s*baat|connect\\s*(?:to|with)?\\s*sales|speak\\s*to\\s*sales|talk\\s*to\\s*sales|sales\\s*(?:se|team\\s*se)\s*(?:call|baat)|human\\s*agent|connect\\s*agent|call\\s*lagao|call\\s*karwao)\\b/i.test(low) ||
    /^(call|call\\.|call!|callback)\\s*$/i.test(t) ||
    /\\b(?:i\\s*(?:am|'m)\\s*)?(?:free|available)\\s*(?:abhi|now|right\\s*now|hu|hoon|hun)?\\b/i.test(low) ||
    /(?:अभी|abhi)\\s*(?:भी\\s*)?(?:फ्री|free|available)/i.test(low) ||
    /(?:कॉल\\s*बैक|कॉल\s*करो|बात\s*कर(?:वा)?\s*दो|बात\s*करनी\s*है)/i.test(low);

  if (!hasCallbackSignal) return { timeText: null, scheduledAt: null };
  const hasTimeOrDay = /\\b(baje|bje|am|pm|subah|morning|dopahar|afternoon|shaam|sham|evening|\\d{1,2}:\\d{2}|today|tomorrow|kal|parso|sunday|monday|tuesday|wednesday|thursday|friday|saturday|weekend|ravivar|somwar|shanivar)\\b/i.test(low);
  if (hasTimeOrDay) {
    const iso = parseVisitSchedule({ message_body: t });
    return { timeText: t.substring(0, 100), scheduledAt: iso };
  }
  return { timeText: 'Callback requested (time pending)', scheduledAt: null };
}

const st = $('Stage Calculator').item.json || {};
const rb = $('Rule-Based Scoring Engine').first().json || {};
const inboundMsg = String(rb.message_body || rb.text || '').trim();
const realCustomerReply = !!inboundMsg;

const nextStage = String(st.next_stage || '');
let nextFollowUp = null;
if (nextStage === 'site_visit_booked') {
  nextFollowUp = parseVisitSchedule(st) || null;
}

const cbInfo = extractCallbackInfo(inboundMsg);
let finalScore = st.new_score != null ? st.new_score : rb.new_score;
let finalStatus = st.new_status || rb.new_status || 'cold';

if (cbInfo.timeText) {
  finalScore = Math.max(finalScore || 0, 80);
  finalStatus = 'hot';
}

const patch = {
  score: finalScore,
  status: finalStatus,
  stage: __ivvDbStage(st.next_stage),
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
if (cbInfo.timeText) {
  patch.callback_time = cbInfo.timeText;
  if (cbInfo.scheduledAt) patch.callback_scheduled_at = cbInfo.scheduledAt;
}

return patch;
})()"""


def fix_lead_id_url_expression(expr: str) -> str:
    """
    Fixes URL expressions where `/rest/v1/leads?lead_id=eq.` is used.
    Replaces with UUID vs text ivvlin_lead_id check.
    """
    if "lead_id=eq." not in expr:
        return expr

    # Simple expression like: ={{ $env.SUPABASE_URL }}/rest/v1/leads?lead_id=eq.{{ $('Route By Action').item.json.lead_id }}
    m = re.match(r"^=\{\{\s*\$env\.SUPABASE_URL\s*\}\}/rest/v1/leads\?lead_id=eq\.\{\{\s*(.+?)\s*\}\}$", expr)
    if m:
        key_expr = m.group(1)
        return (
            "={{ (() => { "
            "const base = String($env.SUPABASE_URL || '').replace(/\\/$/, ''); "
            f"const lid = String({key_expr} || '').trim(); "
            "const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(lid); "
            "if (!lid) throw new Error('missing_lead_id'); "
            "return base + '/rest/v1/leads?' + (isUuid ? 'id=eq.' : 'ivvlin_lead_id=eq.') + encodeURIComponent(lid); "
            "})() }}"
        )

    # Complex JS IIFE expressions
    fixed = expr.replace(
        "if (lid) return base + '/rest/v1/leads?lead_id=eq.' + encodeURIComponent(lid);",
        "if (lid) { const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(lid); return base + '/rest/v1/leads?' + (isUuid ? 'id=eq.' : 'ivvlin_lead_id=eq.') + encodeURIComponent(lid); }"
    )
    fixed = fixed.replace(
        "if (leadId) return base + '/rest/v1/leads?lead_id=eq.' + encodeURIComponent(leadId);",
        "if (leadId) { const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(leadId); return base + '/rest/v1/leads?' + (isUuid ? 'id=eq.' : 'ivvlin_lead_id=eq.') + encodeURIComponent(leadId); }"
    )
    fixed = fixed.replace(
        "return base + '/rest/v1/leads?lead_id=eq.' + encodeURIComponent(leadId);",
        "const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(leadId); return base + '/rest/v1/leads?' + (isUuid ? 'id=eq.' : 'ivvlin_lead_id=eq.') + encodeURIComponent(leadId);"
    )

    return fixed


def patch_workflow(base: str, api_key: str, wid: str) -> None:
    print(f"\n==========================================")
    print(f"Fetching and patching workflow: {wid}")
    print(f"==========================================")
    url = f"{base}/api/v1/workflows/{wid}"
    wf = request_json(url, api_key=api_key)

    nodes = wf.get("nodes", [])
    updated_nodes = 0

    for n in nodes:
        name = n.get("name", "")
        params = n.setdefault("parameters", {})

        # 1. Update Rule-Based Scoring Engine
        if name == "Rule-Based Scoring Engine":
            js = params.get("jsCode", "")
            if js:
                params["jsCode"] = build_rbse_code(js)
                print(f"  [+] Updated Rule-Based Scoring Engine in {wid}")
                updated_nodes += 1

        # 2. Update Update Lead - Enhanced
        if name == "Update Lead - Enhanced":
            params["specifyBody"] = "json"
            params["jsonBody"] = "={{ " + build_enhanced_update_lead_code() + " }}"
            if "url" in params:
                params["url"] = fix_lead_id_url_expression(params["url"])
            print(f"  [+] Updated Update Lead - Enhanced in {wid}")
            updated_nodes += 1

        # 3. Update Sync Lead Score - RBSE
        if name == "Sync Lead Score - RBSE":
            if "url" in params:
                params["url"] = fix_lead_id_url_expression(params["url"])
            print(f"  [+] Updated Sync Lead Score - RBSE in {wid}")
            updated_nodes += 1

        # 4. Fix any other HTTP request URL containing lead_id=eq.
        if "url" in params and "lead_id=eq." in str(params["url"]):
            old_url = params["url"]
            params["url"] = fix_lead_id_url_expression(params["url"])
            print(f"  [+] Fixed REST URL on node '{name}': {old_url[:50]}... -> {params['url'][:50]}...")
            updated_nodes += 1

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
    print(f"SUCCESS: Deployed {updated_nodes} node updates to {wid} ({wf['name']})! UpdatedAt: {res.get('updatedAt')}")


def main() -> None:
    env = load_env()
    base = env.get("N8N_BASE_URL", "https://n8n.ivvlin.com").rstrip("/")
    api_key = env.get("N8N_API_KEY", "")

    if not base or not api_key:
        raise SystemExit("Missing N8N_BASE_URL or N8N_API_KEY")

    for wid in ["xe7QYDX1kCo32pxg", "KJ7xHvkYnMtJ9EKe"]:
        patch_workflow(base, api_key, wid)


if __name__ == "__main__":
    main()
