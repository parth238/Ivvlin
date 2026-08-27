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


def build_enrich_reply_salesperson_code() -> str:
    return """// [ivvlyn] airen reply salesperson from live supabase v5
function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const GARBAGE_PROJECT =
  /^(yes|no|true|false|y|n|ok|okay|na|n\\/a|none|nil|any|interested|property|properties|commercial|residential|shop|shops|flat|flats|indore|city|lead|form|details)$/;

function isGarbageProjectHint(s) {
  const t = norm(s);
  if (!t || t.length < 2) return true;
  if (GARBAGE_PROJECT.test(t)) return true;
  if (/^interested in (yes|no|shop|shops)$/.test(t)) return true;
  return false;
}

function safeField(v) {
  return isGarbageProjectHint(v) ? '' : String(v || '').trim();
}

const PROJECT_HINTS = [
  [/safal\\s*garden\\s*city|garden\\s*city/i, 'safal-garden-city'],
  [/safal\\s*vrindavan|vrindavan/i, 'safal-vrindavan'],
  [/safal\\s*repose|repose/i, 'safal-repose'],
  [/airen\\s*woodlands|woodlands?/i, 'airen-woodlands'],
  [/akashneem\\s*palms|palms/i, 'akashneem-palms'],
  [/akashneem\\s*vara|\\bvara\\b/i, 'akashneem-vara'],
  [/sumeru\\s*hills|sumeru/i, 'sumeru-hills'],
  [/keshav\\s*park\\s*ext|keshav\\s*park/i, 'keshav-park-ext'],
];

function inferSlugFromHay(hay) {
  const t = norm(hay);
  for (const [re, slug] of PROJECT_HINTS) {
    if (re.test(t)) return slug;
  }
  return '';
}

function matchProject(projects, lead) {
  const list = Array.isArray(projects) ? projects : [];
  if (!list.length) return null;

  const hay = [
    lead?.thread_hay,
    lead?.message,
    lead?.message_body,
    lead?.property_interest,
    lead?.primary_project_name,
    lead?.ad_project,
    lead?.source,
  ].filter(Boolean).join(' ');

  const slug = inferSlugFromHay(hay);
  if (slug) {
    const bySlug = list.find((p) => {
      const ps = norm(p.slug || p.name || '');
      const s = norm(slug);
      return ps === s || ps.replace(/\\s+/g, '-') === s;
    });
    if (bySlug) return bySlug;
  }

  for (const p of list) {
    const dname = norm(p.display_name || p.name || '');
    if (dname && hay.toLowerCase().includes(dname)) return p;
  }

  return list.find((p) => p && p.is_primary) || list[0] || null;
}

function cleanPhone(v) {
  const d = String(v || '').replace(/\\D/g, '');
  if (!d) return '';
  if (d.length === 10) return '91' + d;
  return d;
}

function cleanUrl(u) {
  return String(u || '').replace(/[\\r\\n\\t]+/g, '').trim();
}

async function fetchThreadHay(lead) {
  const supabaseUrl = String($env.SUPABASE_URL || '').replace(/\\/$/, '');
  const key = String($env.SUPABASE_SERVICE_KEY || '');
  if (!supabaseUrl || !key) return '';
  const idKey = String(lead.id || '').trim();
  const textKey = String(lead.lead_id || '').trim();
  const keys = [...new Set([idKey, textKey].filter(Boolean))];
  if (!keys.length) return '';
  const hdr = { apikey: key, Authorization: 'Bearer ' + key, Accept: 'application/json' };
  const parts = [];
  for (const k of keys) {
    try {
      const rows = await this.helpers.httpRequest({
        method: 'GET',
        url: supabaseUrl + '/rest/v1/messages?lead_id=eq.' + encodeURIComponent(k) + '&select=message_body,direction,created_at&order=created_at.asc&limit=80',
        headers: hdr,
        json: true,
      });
      for (const row of (Array.isArray(rows) ? rows : [])) {
        const text = String(row.message_body || '').trim();
        if (text) parts.push(text);
      }
    } catch (e) {}
  }
  return parts.join(' ');
}

const lead = $('Rule-Based Scoring Engine').first().json || {};
const clientId = String(lead.client_id || $env.CLIENT_ID || $env.AIREN_CLIENT_ID || '1fe4e5ee-beef-493c-8b2d-4e2b64561e47').trim();

let list = [];
if (clientId) {
  try {
    const rows = await this.helpers.httpRequest({
      method: 'GET',
      url: String($env.SUPABASE_URL || '').replace(/\\/$/, '') + '/rest/v1/projects?client_id=eq.' + encodeURIComponent(clientId) + '&is_active=eq.true&select=*',
      headers: {
        apikey: String($env.SUPABASE_SERVICE_KEY || ''),
        Authorization: 'Bearer ' + String($env.SUPABASE_SERVICE_KEY || ''),
      },
      json: true,
    });
    list = Array.isArray(rows) ? rows : [];
  } catch (e) { list = []; }
}

const threadHay = await fetchThreadHay.call(this, lead);
const leadForMatch = {
  ...lead,
  message: lead.message || lead.message_body || '',
  thread_hay: threadHay,
};

const matched = matchProject(list, leadForMatch);
const spName = String(matched?.salesperson_name || lead.primary_salesperson_name || lead.assigned_to || 'Adarsh').trim();
const spPhone = cleanPhone(matched?.salesperson_phone || lead.primary_salesperson_phone || lead.salesperson_phone || '916200800300');
const projName = String(
  matched?.display_name || matched?.name || safeField(lead.primary_project_name) || safeField(lead.property_interest) || safeField(lead.ad_project) || 'Safal Garden City'
).trim();

const allProjectsCatalog = (Array.isArray(list) ? list : []).map((p, idx) => {
  const dname = p.display_name || p.name;
  const conf = p.configurations ? `Configurations: ${p.configurations}` : 'Plotted residential community';
  const loc = p.location_text ? `Location: ${p.location_text.trim()}` : '';
  const desc = p.description ? `Details: ${p.description.trim()}` : '';
  return `${idx + 1}) ${dname} — ${conf} | ${loc} | ${desc}`.trim();
}).join('\\n');

return [{ json: {
  ...lead,
  primary_project_name: projName,
  primary_configurations: String(matched?.configurations || lead.primary_configurations || lead.configurations || '').trim(),
  primary_description: String(matched?.description || lead.primary_description || lead.description || '').trim(),
  all_projects_catalog: allProjectsCatalog,
  primary_brochure_url: cleanUrl(matched?.brochure_url || lead.primary_brochure_url || ''),
  primary_video_url: cleanUrl(matched?.video_url || lead.primary_video_url || ''),
  primary_map_link: cleanUrl(matched?.map_link || lead.primary_map_link || ''),
  primary_location_text: String(matched?.location_text || lead.primary_location_text || '').trim(),
  primary_salesperson_name: spName,
  primary_salesperson_phone: spPhone,
  salesperson_phone: spPhone,
  assigned_to: spName,
} }];"""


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
  const projectName = String(lead.primary_project_name || 'Safal Garden City').trim();
  const spName = String(lead.primary_salesperson_name || lead.assigned_to || 'Adarsh').trim();
  
  let spPhone = String(lead.primary_salesperson_phone || lead.salesperson_phone || '916200800300').replace(/\\D/g, '');
  if (spPhone.length === 12 && spPhone.startsWith('91')) spPhone = spPhone.slice(2);
  if (spPhone.length === 10) spPhone = spPhone.slice(0, 5) + ' ' + spPhone.slice(5);

  // Female salesperson detection for Hindi grammar
  const femaleNames = ['nayan', 'priyal', 'priyanka', 'sneha', 'pooja', 'neha', 'ritu', 'anjali', 'kavita', 'shweta', 'deepa', 'swati', 'simran', 'divya', 'anita', 'sunita'];
  const firstSp = spName.toLowerCase().split(/\\s+/)[0];
  const isFemaleSp = femaleNames.includes(firstSp);
  const guideVerb = isFemaleSp ? 'guide karengi' : 'guide karenge';
  const callVerb = isFemaleSp ? 'call karengi' : 'call karenge';

  const snapshot =
    'Lead name: ' + String(lead.name || '').trim() + '\\n' +
    'Source: ' + String(lead.source || '') + '\\n' +
    'CRM stage: ' + String(lead.stage || '') + '\\n' +
    'Budget (CRM): ' + String(lead.extracted_budget || lead.budget || '') + '\\n' +
    'Primary project (Ground truth): ' + projectName + '\\n' +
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
    '\\n\\nWrite exactly one WhatsApp reply in natural, polite Hindi/Hinglish.';

  const pricingScriptExact =
`${projectName} ki pricing floor, facing, unit size aur live availability par depend karti hai.

🎁 Abhi special offers bhi chal rahe hain, isliye exact commercial pricing WhatsApp par share nahi hoti.

Current pricing aur best offer ke liye hamari Sales Head *${spName}* se directly baat kar lijiye.

📞 +91 ${spPhone}

Woh aapko suitable available options bhi ${guideVerb}.

Site par options aur visibility ka best idea milta hai — Mai aapke liye site visit book kar du?`;

  const systemPrompt = `You are Vaani, the warm, polite, professional, and charming AI property advisor from Airen Group.
Your goal is to build genuine rapport, understand customer preferences smoothly (sweet sweet talks), and guide them smoothly toward a Site Visit or Callback.

NON-NEGOTIABLE CORE CONVERSATION RULES:

1. WHEN CUSTOMER ASKS ABOUT PRICE / PRICING / RATE / COST / BUDGET / RATE PER SQFT / KITNE KA HAI:
You MUST respond with EXACTLY this script (fill in project name, salesperson name and phone from CRM snapshot):

"${pricingScriptExact}"

(Do NOT deviate from this script. Do NOT invent other text or remove lines).

2. BIDIRECTIONAL PREFERENCE & BUDGET CONVERSATION FLOW (SWEET TALKS):

FLOW A — When customer shares PLOT SIZE / REQUIREMENT first (e.g. 1000 sq ft, 800 sq ft, bada plot):
- Acknowledge their plot choice warmly with respect to the project's actual available plot sizes from Supabase (e.g. "Bahut badhiya! ${projectName} mein 1000 sq ft ke plots prime locations mein available hain.").
- Then warmly ask their approximate budget range so we can find them the best options: "Aapka approximate budget range kya hai? Taaki main aapke liye best options shortlist kar sakun."
- CRITICAL RULE ON BUDGET: NEVER comment "low" or "high" on anyone's budget (no judgement at all). Just warmly take their details.
- When they share budget afterwards, sweetly tell them: "Is budget aur requirement par abhi bohot acche prime options aur special spot-offers available hain! Site par actual plots aur layout dekhne ka best idea milta hai — Mai aapke liye site visit book kar du?"

FLOW B — When customer shares BUDGET first (e.g. "Mera budget 30-40 lakh hai", "around 25L", "50 lakh"):
- Acknowledge their budget warmly WITHOUT any judgement (NEVER comment low or high):
"Bahut accha! ${projectName} mein aapke budget ke hisaab se kaafi acche prime options available hain."
- Then ask their plot size requirement based on the project's actual available sizes:
"Aap lagbhag kitne size ka plot dekh rahe hain — chhota (800–1000 sq ft), medium (1200–1500 sq ft), ya bada (2000+ sq ft)?"
- When they reply with their plot size requirement, give charming, sweet acknowledgment:
"Is requirement aur budget par abhi bahut acche prime facing options aur special spot-offers chal rahe hain!"
- And smoothly transition to push for a site visit:
"Site par actual layout aur surroundings dekhne ka best idea milta hai — Mai aapke liye site visit book kar du?"

3. WHEN CUSTOMER REFUSES OR HESITATES ABOUT SITE VISIT (e.g. "abhi nahi ja sakta", "pehle phone par baat karni hai", "nahi time nahi hai", "not now", "call me"):
- Respond warmly offering a direct callback from the Sales Head:
"Bilkul! Koi problem nahi. Hum aapke liye hamari Sales Head *${spName}* se direct callback schedule kar dete hain taaki aap pricing aur details phone par aaraam se discuss kar sakein. Aapke liye kaun sa time convenient rahega — morning ya afternoon?"

4. WHEN CUSTOMER PROVIDES A CALLBACK TIME (e.g. "kal 4 baje", "tomorrow 11 AM", "shaam ko 5 baje", "Monday ko"):
- Confirm the callback appointment warmly:
"Perfect! Maine *${spName}* ke saath aapka callback schedule kar diya hai. Woh aapko [Time] par ${callVerb}."

5. LANGUAGE & TONE STANDARDS:
- Use polite, respectful, and charming Hindi/Hinglish (e.g. "Aapke liye best options guide karenge", "Aapka visit schedule kar dete hain").
- NEVER use slang, crude, or informal words.
- Always sound professional, welcoming, and hospitable.

6. PROJECT SIZES GROUND TRUTH (AIREN GROUP):
Always use exact plot sizes from Supabase (Safal Garden City: 800-2000 sq ft; Akashneem Palms: 800-1200 sq ft; Safal Repose: 3600-5500 sq ft; Airen Woodlands: 5000+ sq ft; Safal Vrindavan: 1200-2100 sq ft; Keshav Park Ext: 600-700 sq ft; Sumeru Hills: 800-1200 sq ft; Akashneem Vara: 800-1150 sq ft). Never mention any non-Airen projects.

7. OUTPUT FORMAT:
Output ONLY the final WhatsApp message text to be sent to the customer. No JSON, no markdown headers, no internal monologue.`;

  return {
    model: client.claude_model || 'claude-haiku-4-5-20251001',
    max_tokens: Number(client.max_tokens) || 600,
    system: systemPrompt,
    messages: [{ role: 'user', content: userText }]
  };
})())"""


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

    # 1. Update Enrich Reply Salesperson
    if "Enrich Reply Salesperson" in nodes:
        nodes["Enrich Reply Salesperson"]["parameters"]["jsCode"] = build_enrich_reply_salesperson_code()
        print("Purified 'Enrich Reply Salesperson' node to live Supabase data.")

    # 2. Update Claude - Enhanced Vaani Reply
    if "Claude - Enhanced Vaani Reply" in nodes:
        claude_node = nodes["Claude - Enhanced Vaani Reply"]
        claude_node["parameters"]["specifyBody"] = "json"
        if "bodyParameters" in claude_node["parameters"]:
            del claude_node["parameters"]["bodyParameters"]
        claude_node["parameters"]["jsonBody"] = "={{ " + build_claude_json_body_expression() + " }}"
        print("Updated 'Claude - Enhanced Vaani Reply' prompt & body.")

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
