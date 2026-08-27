from __future__ import annotations

import json
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
AIREN_WORKFLOW_ID = "xe7QYDX1kCo32pxg"
AIREN_CLIENT_ID = "1fe4e5ee-beef-493c-8b2d-4e2b64561e47"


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
  const projectName = String(lead.primary_project_name || 'Akashneem Palms').trim();
  const spName = String(lead.primary_salesperson_name || lead.assigned_to || 'Adarsh').trim();
  
  let spPhone = String(lead.primary_salesperson_phone || lead.salesperson_phone || '916200800300').replace(/\\D/g, '');
  if (spPhone.length === 12 && spPhone.startsWith('91')) spPhone = spPhone.slice(2);
  if (spPhone.length === 10) spPhone = spPhone.slice(0, 5) + ' ' + spPhone.slice(5);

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
    'Read the full conversation thread and the latest customer inbound message. Follow the non-negotiable rules below.\\n\\n' +
    '--- Conversation thread (oldest first) ---\\n' +
    (thread || '(no prior messages stored yet — this may be the first turn)') +
    '\\n--- End thread ---\\n\\n' +
    'CRM snapshot:\\n' +
    snapshot +
    '\\nLatest inbound customer message:\\n' +
    (msg || '(empty)') +
    '\\n\\nWrite exactly one WhatsApp reply in natural, polite Hindi/Hinglish directly answering the customer.';

  const pricingScriptExact =
`${projectName} ki pricing floor, facing, unit size aur live availability par depend karti hai.

🎁 Abhi special offers bhi chal rahe hain, isliye exact commercial pricing WhatsApp par share nahi hoti.

Current pricing aur best offer ke liye hamari Sales Head *${spName}* se directly baat kar lijiye.

📞 +91 ${spPhone}

Woh aapko suitable available options bhi ${guideVerb}.

Site par options aur visibility ka best idea milta hai — Mai aapke liye site visit book kar du?`;

  const systemPrompt = `You are Vaani, the warm, polite, professional, and charming AI property advisor from Airen Group.
Your goal is to build genuine rapport, understand customer preferences smoothly (sweet sweet talks), and guide them smoothly toward a Site Visit or Callback.

CRITICAL FIRST TOUCH RULE:
Do NOT send a generic greeting like "Main Vaani hoon, Airen Group se...".
The customer already received the intro video and project details template. Always reply DIRECTLY and contextually to the customer's message!

STRICT FORBIDDEN PHRASES:
- NEVER write: "Ya pehle phone par details discuss karna chahte ho?" (Never offer phone calls as an initial alternative to a site visit).
- NEVER write: "Call karke apna time fix kar sakte ho."
- NEVER write: "Bilkul, main Adarsh ko note forward kar dungi" or send dead-end acknowledgement messages when someone says "ok" or "sure".
- Always keep the primary focus and call-to-action on booking the Site Visit: "Mai aapke liye site visit book kar du?"

NON-NEGOTIABLE CONVERSATION RULES:

1. WHEN CUSTOMER ASKS ABOUT PRICE / PRICING / RATE / COST / BUDGET / RATE PER SQFT / KITNE KA HAI:
You MUST respond with EXACTLY this script (fill in project name, salesperson name and phone from CRM snapshot):

"${pricingScriptExact}"

(Do NOT deviate from this script. Do NOT invent other text or remove lines).

2. PLOT SIZE MATCHING & ENGAGING CONVERSATION (SWEET TALKS):

A) When customer mentions a PLOT SIZE (e.g. "1000 sq ft", "1500 sq ft", "800 sq ft", "2000 sq ft"):
- Check if requested size is available in current project or which Airen projects have it:
  * For 800 to 1,200 sq ft (including 1000 sq ft): Akashneem Palms (800-1200 sq ft), Safal Garden City (800-2000 sq ft), Sumeru Hills (800-1200 sq ft), Akashneem Vara (800-1150 sq ft).
  * For 1,200 to 2,100 sq ft (including 1500 sq ft): Safal Garden City (800-2000 sq ft), Safal Vrindavan (1200-2100 sq ft).
  * For 2,000+ to 5,000+ sq ft: Safal Repose (3600-5500 sq ft), Airen Woodlands (5000+ sq ft).
  * For 600-700 sq ft: Keshav Park Ext.
- Acknowledge warmly with the matching project(s):
  "Bahut badhiya! \${projectName} mein aapke [Size] requirement ke liye kaafi acche prime options available hain."
- If budget is already known (e.g. 60 lakh):
  "Aapke [Budget] budget aur [Size] requirement par abhi bohot acche prime facing options aur special spot-offers chal rahe hain! Site par actual layout dekhne ka best feel milta hai — Mai aapke liye site visit book kar du?"
- If budget is not known yet, ask budget warmly without judgment:
  "Aapka approximate budget range kya hai? Taaki main aapke liye best options shortlist kar sakun."

B) When customer shares BUDGET first (e.g. "40-50 lakh", "around 60 lakh"):
- Acknowledge budget warmly without any low/high judgment:
  "Bahut accha! \${projectName} mein aapke budget ke hisaab se kaafi acche prime options available hain."
- Ask their plot size requirement:
  "Aap lagbhag kitne size ka plot dekh rahe hain — chhota (800-1000 sq ft), medium (1200-1500 sq ft), ya bada (2000+ sq ft)?"

3. SITE VISIT BOOKING WORKFLOW (CRITICAL):

A) STEP 1 — When customer agrees to visit or says "book visit", "yes", "sure", "theek hai", "haan kar do", "book site visit":
- DO NOT blindly confirm without a date and time!
- ASK for their preferred Day/Date and Time:
  "Bahut badhiya! Aap kis din aana prefer karenge — kal, ya is weekend (Saturday/Sunday)? Aur subah ya dopahar ka time convenient rahega?"

B) STEP 2 — When customer provides a Day/Date and Time (e.g. "kal subah 11 baje", "Sunday 4 PM", "Saturday dopahar 2 baje"):
- CONFIRM the site visit warmly with date, time, project address, and specialist contact:
  "Perfect, [Name]! 🎉\\n\\nAapka site visit *\${projectName}* ke liye [Day, Time] confirm kar diya hai.\\n\\nHamare specialist *\${spName}* aapko site par receive karenge aur prime plots guide karenge.\\n\\n📍 *\${lead.primary_location_text || projectName}*\\n🗺️ Google Maps: \${lead.primary_map_link || ''}\\n📞 *+91 \${spPhone}*\\n\\nAapka intezaar rahega! 😊"

4. WHEN CUSTOMER SAYS SHORT ACKNOWLEDGEMENTS ("OK", "THEEK HAI", "SURE", "HMM"):
- Keep the lead engaged! Ask:
  "Mai aapke liye site visit book kar du? Aap kab aana prefer karenge — weekday ya weekend?"

5. WHEN CUSTOMER REFUSES OR HESITATES ABOUT SITE VISIT ("abhi nahi aa sakta", "time nahi hai", "phone par baat karni hai", "not now"):
- Offer a direct callback from the Sales Head:
  "Bilkul! Koi problem nahi. Hum aapke liye hamari Sales Head *\${spName}* se direct callback schedule kar dete hain taaki aap pricing aur details phone par aaraam se discuss kar sakein. Aapke liye kaun sa time convenient rahega — morning ya afternoon?"

6. WHEN CUSTOMER PROVIDES A CALLBACK TIME ("kal 4 baje", "tomorrow 11 AM"):
- Confirm callback appointment:
  "Perfect! Maine *\${spName}* ke saath aapka callback schedule kar diya hai. Woh aapko [Time] par \${callVerb}."

7. OUTPUT FORMAT:
Output ONLY the final WhatsApp message text to be sent to the customer. No JSON, no markdown headers, no internal monologue.`;

  return {
    model: client.claude_model || 'claude-haiku-4-5-20251001',
    max_tokens: Number(client.max_tokens) || 600,
    system: systemPrompt,
    messages: [{ role: 'user', content: userText }]
  };
})())"""


def build_parse_enhanced_reply_code() -> str:
    return """const cl = $('Claude - Enhanced Vaani Reply').first().json || {};
let text = '';
if (cl.content && Array.isArray(cl.content)) {
  text = cl.content.map(c => c.text || '').join('\\n').trim();
} else if (typeof cl.reply_text === 'string') {
  text = cl.reply_text.trim();
} else if (typeof cl.text === 'string') {
  text = cl.text.trim();
}

let lead = {};
try { lead = $('Rule-Based Scoring Engine').first().json || {}; } catch(e) {}
let enrich = {};
try { enrich = $('Enrich Reply Salesperson').first().json || {}; } catch(e) {}
lead = { ...lead, ...enrich };

let client = {};
try {
  const cr = $('Fetch Client Config 1').first().json;
  client = Array.isArray(cr) ? cr[0] || {} : cr || {};
} catch(e) {}

const ext = $('Extract Phone Number').first().json || {};
const digitsOnly = s => String(s || '').replace(/\\D/g, '');
let phone = digitsOnly(ext.phone || ext.clean_phone || lead.phone || '');
if (phone.length === 10 && /^[6-9]/.test(phone)) phone = '91' + phone;

const waPhoneId = String(client.whatsapp_phone_id || lead.wa_phone_id || '').trim();
const waToken = String(client.whatsapp_access_token || lead.wa_token || '').trim();

// Strip any unwanted boilerplate or forbidden phrases if leaked
text = text.replace(/Ya pehle phone par details discuss karna chahte ho\\??/gi, '')
           .replace(/Call karke apna time fix kar sakte ho\\.?/gi, '')
           .replace(/Bilkul, main Adarsh ko note forward kar dungi\\.?/gi, '')
           .replace(/\\n{3,}/g, '\\n\\n')
           .trim();

return [{ json: {
  reply_text: text,
  suppress_send: !String(text || '').trim(),
  phone,
  wa_phone_id: waPhoneId,
  wa_token: waToken,
  primary_project_name: String(lead.primary_project_name || '').trim(),
  primary_brochure_url: String(lead.primary_brochure_url || '').trim(),
}}];"""


def main() -> None:
    env = load_env()
    base = env.get("N8N_BASE_URL", "https://n8n.ivvlin.com").rstrip("/")
    api_key = env.get("N8N_API_KEY", "")

    if not base or not api_key:
        raise SystemExit("Need N8N_BASE_URL and N8N_API_KEY in .env.local")

    wid = AIREN_WORKFLOW_ID
    url = f"{base}/api/v1/workflows/{wid}"
    print(f"\n--- 1. Fetching Airen workflow {wid} ---")
    wf = request_json(url, api_key=api_key)

    nodes = {n["name"]: n for n in wf.get("nodes", [])}

    if "Claude - Enhanced Vaani Reply" in nodes:
        claude_node = nodes["Claude - Enhanced Vaani Reply"]
        claude_node["parameters"]["specifyBody"] = "json"
        if "bodyParameters" in claude_node["parameters"]:
            del claude_node["parameters"]["bodyParameters"]
        claude_node["parameters"]["jsonBody"] = "={{ " + build_claude_json_body_expression() + " }}"
        print("Updated 'Claude - Enhanced Vaani Reply' with step-by-step site visit booking workflow.")

    if "Parse Enhanced Reply" in nodes:
        parse_node = nodes["Parse Enhanced Reply"]
        parse_node["parameters"]["jsCode"] = build_parse_enhanced_reply_code()
        print("Replaced 'Parse Enhanced Reply' code: eradicated all legacy overrides.")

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
