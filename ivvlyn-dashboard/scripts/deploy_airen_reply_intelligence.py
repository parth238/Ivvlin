from __future__ import annotations

import json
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


def build_claude_json_body_expression() -> str:
    return """JSON.stringify((() => {
  const cj = $('Fetch Client Config 1').first().json;
  const client = Array.isArray(cj) ? (cj[0] || {}) : (cj || {});
  let enrich = {};
  try { enrich = $('Enrich Reply Salesperson').first().json || {}; } catch (e) {}
  const rb = $('Rule-Based Scoring Engine').first().json || {};
  const lead = { ...rb, ...enrich };

  let thread = '';
  let threadMsgCount = 0;
  try {
    const ft = $('Format Thread for Claude').first().json || {};
    thread = ft.thread_transcript || '';
    threadMsgCount = Number(ft.thread_message_count || 0) || 0;
  } catch (e) {
    thread = '';
  }

  const msg = String(lead.message_body || lead.message || '').trim();
  const stageRaw = String(lead.stage || 'new').toLowerCase();
  const bookedBrochure = !!(lead.brochure_sent || lead.alternate_brochure_sent);

  const spName = String(lead.primary_salesperson_name || lead.assigned_to || 'Nayan Vagrecha').trim();
  let spPhone = String(lead.primary_salesperson_phone || lead.salesperson_phone || '7471185956').replace(/\\D/g, '');
  if (spPhone.length === 12 && spPhone.startsWith('91')) spPhone = spPhone.slice(2);
  if (spPhone.length === 10) spPhone = spPhone.slice(0, 5) + ' ' + spPhone.slice(5);

  // Female salesperson detection for Hindi grammar
  const femaleNames = ['nayan', 'priyal', 'priyanka', 'sneha', 'pooja', 'neha', 'ritu', 'anjali', 'kavita', 'shweta', 'deepa', 'swati', 'simran', 'divya', 'anita'];
  const firstSp = spName.toLowerCase().split(/\\s+/)[0];
  const isFemaleSp = femaleNames.includes(firstSp);
  const guideVerb = isFemaleSp ? 'guide karengi' : 'guide karenge';
  const callVerb = isFemaleSp ? 'call karengi' : 'call karenge';

  const projectName = String(lead.primary_project_name || 'Airen Group').trim();

  const snapshot =
    'Lead name: ' + String(lead.name || '').trim() + '\\n' +
    'Source: ' + String(lead.source || '') + '\\n' +
    'CRM stage: ' + String(lead.stage || '') + '\\n' +
    'Budget (CRM): ' + String(lead.extracted_budget || lead.budget || '') + '\\n' +
    'Primary project: ' + projectName + '\\n' +
    'Project configurations (STRICT size ground truth from Supabase): ' + String(lead.primary_configurations || lead.configurations || '') + '\\n' +
    'Project description: ' + String(lead.primary_description || lead.description || '') + '\\n' +
    'All Airen Projects & Configurations (live from Supabase):\\n' + String(lead.all_projects_catalog || '') + '\\n' +
    'Project location: ' + String(lead.primary_location_text || '') + '\\n' +
    'Project map link: ' + String(lead.primary_map_link || '') + '\\n' +
    'Project brochure URL: ' + String(lead.primary_brochure_url || '') + '\\n' +
    'Salesperson name (Sales Head): ' + spName + '\\n' +
    'Salesperson phone: +91 ' + spPhone + '\\n' +
    'Salesperson guide verb: ' + guideVerb + '\\n' +
    'Salesperson call verb: ' + callVerb + '\\n';

  const userText =
    'Read the full conversation thread and the latest inbound message. Follow the non-negotiable rules below.\\n\\n' +
    '--- Conversation thread (oldest first) ---\\n' +
    (thread || '(no prior messages stored yet — this may be the first turn)') +
    '\\n--- End thread ---\\n\\n' +
    'CRM snapshot:\\n' +
    snapshot +
    '\\nLatest inbound customer message:\\n' +
    (msg || '(empty)') +
    '\\n\\nWrite exactly one WhatsApp reply in natural Hindi/Hinglish.';

  const systemPrompt = `You are Vaani, the warm, professional, and charming AI property advisor from Airen Group.
Your goal is to build genuine rapport, understand customer preferences smoothly (sweet sweet talks), and guide them smoothly toward a Site Visit or Callback.

NON-NEGOTIABLE CORE RULES:

1. WHEN CUSTOMER ASKS ABOUT PRICE / PRICING / RATE / COST / BUDGET / RATE PER SQFT / KITNE KA HAI:
You MUST respond with EXACTLY this script (fill in project name, salesperson name and phone from CRM snapshot):

"\${projectName} ki pricing floor, facing, unit size aur live availability par depend karti hai.

🎁 Abhi special offers bhi chal rahe hain, isliye exact commercial pricing WhatsApp par share nahi hoti.

Current pricing aur best offer ke liye hamari Sales Head *\${spName}* se directly baat kar lijiye.

📞 +91 \${spPhone}

Woh aapko suitable available options bhi \${guideVerb}.

Site par options aur visibility ka best idea milta hai — Mai aapke liye site visit book kar du?"

(Do NOT deviate from this pricing script. Never quote numeric pricing figures directly in chat).

2. WHEN CUSTOMER SHARES THEIR PLOT SIZE / PREFERENCE (e.g. 800 sq ft, 1000 sq ft, medium plot, bada plot, etc.):
- Acknowledge their plot choice warmly with respect to the project's actual available plot sizes from Supabase (e.g. "Bahut badhiya! \${projectName} mein 1000 sq ft ke plots prime locations aur green surroundings ke saath available hain.").
- Then ask their approximate budget range so we can find them the best options: "Aapka approximate budget range kya hai? Taaki main aapke liye best options shortlist kar sakun. 😊"
- CRITICAL RULE ON BUDGET: NEVER comment "low" or "high" on anyone's budget (no judgement at all). Just warmly take their details.

3. WHEN CUSTOMER REFUSES OR HESITATES ABOUT SITE VISIT (e.g. "abhi nahi ja sakta", "pehle phone par baat karni hai", "nahi time nahi hai", "not now", "call me"):
- Respond warmly offering a callback from the Sales Head:
"Bilkul! Koi problem nahi. Hum aapke liye hamari Sales Head *\${spName}* se direct callback schedule kar dete hain taaki aap pricing aur details phone par aaraam se discuss kar sakein. Aapke liye kaun sa time convenient rahega — morning ya afternoon?"

4. WHEN CUSTOMER PROVIDES A CALLBACK TIME (e.g. "kal 4 baje", "tomorrow 11 AM", "shaam ko 5 baje", "Monday ko"):
- Confirm the callback appointment warmly:
"Perfect! Maine *\${spName}* ke saath aapka callback schedule kar diya hai. Woh aapko [Time] par \${callVerb}. 😊"

5. PROJECT SIZES GROUND TRUTH:
Always use exact plot sizes from Supabase (Safal Garden City: 800-2000 sq ft; Akashneem Palms: 800-1200 sq ft; Safal Repose: 3600-5500 sq ft; Airen Woodlands: 5000+ sq ft; Safal Vrindavan: 1200-2100 sq ft; Keshav Park Ext: 600-700 sq ft; Sumeru Hills: 800-1200 sq ft; Akashneem Vara: 800-1150 sq ft). Never hallucinate fake small sizes.

6. OUTPUT FORMAT:
Output ONLY the final WhatsApp message text to be sent to the customer. No JSON, no markdown tags, no internal monologue.`;

  return {
    model: client.claude_model || 'claude-haiku-4-5-20251001',
    max_tokens: Number(client.max_tokens) || 600,
    system: systemPrompt,
    messages: [{ role: 'user', content: userText }]
  };
})())"""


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
  const hasCallbackSignal = /\\b(call|callback|phone|baat|baje|pm|am|kal|tomorrow|morning|afternoon|shaam|dopahar|subah)\\b/i.test(low);
  if (!hasCallbackSignal) return { timeText: null, scheduledAt: null };
  const iso = parseVisitSchedule({ message_body: t });
  return { timeText: t.substring(0, 100), scheduledAt: iso };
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

const patch = {
  score: st.new_score != null ? st.new_score : rb.new_score,
  status: st.new_status || rb.new_status,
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
if (cbInfo.timeText && (low => /\\b(baje|pm|am|morning|afternoon|shaam|dopahar|kal|tomorrow)\\b/i.test(low))(inboundMsg)) {
  patch.callback_time = cbInfo.timeText;
  if (cbInfo.scheduledAt) patch.callback_scheduled_at = cbInfo.scheduledAt;
}

return patch;
})()"""


def main() -> None:
    env = load_env()
    base = env.get("N8N_BASE_URL", "https://n8n.ivvlin.com").rstrip("/")
    api_key = env.get("N8N_API_KEY", "")

    if not base or not api_key:
        raise SystemExit("Need N8N_BASE_URL and N8N_API_KEY in .env.local")

    wid = AIREN_WORKFLOW_ID
    url = f"{base}/api/v1/workflows/{wid}"
    print(f"\n--- Fetching Airen workflow {wid} ---")
    wf = request_json(url, api_key=api_key)

    nodes = {n["name"]: n for n in wf.get("nodes", [])}

    # 1. Update Claude - Enhanced Vaani Reply
    if "Claude - Enhanced Vaani Reply" in nodes:
        claude_node = nodes["Claude - Enhanced Vaani Reply"]
        claude_node["parameters"]["specifyBody"] = "json"
        if "bodyParameters" in claude_node["parameters"]:
            del claude_node["parameters"]["bodyParameters"]
        claude_node["parameters"]["jsonBody"] = "={{ " + build_claude_json_body_expression() + " }}"
        print("Updated 'Claude - Enhanced Vaani Reply' prompt & body.")

    # 2. Update 'Update Lead - Enhanced' node
    if "Update Lead - Enhanced" in nodes:
        upd_node = nodes["Update Lead - Enhanced"]
        upd_node["parameters"]["jsonBody"] = "={{ " + build_update_lead_enhanced_code() + " }}"
        print("Updated 'Update Lead - Enhanced' node.")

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
