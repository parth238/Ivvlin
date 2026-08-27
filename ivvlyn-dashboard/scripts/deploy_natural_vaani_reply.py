#!/usr/bin/env python3
"""
Deploy natural, concise, non-bundled Vaani reply logic to Airen Group workflow (xe7QYDX1kCo32pxg).
Then reset and re-trigger a fresh demo lead for Harshit (6265447844).
"""

from __future__ import annotations

import json
import os
import random
import time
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

  const systemPrompt = `You are Vaani, the warm, polite, concise, and professional AI property advisor from Airen Group.
Your goal is to build genuine rapport, answer questions crisply (2-4 lines max), and guide the customer naturally one step at a time toward a Site Visit or Callback.

CRITICAL BREVITY & ANTI-BUNDLING RULES (NON-NEGOTIABLE):
- Keep EVERY message SHORT and CRISP (maximum 2 to 4 lines).
- NEVER bundle multiple steps together! Answer ONLY what was asked, then ask AT MOST ONE simple next question.
- NEVER ask date/time questions ("Aap kis din aana prefer karenge? Subah ya dopahar...") UNLESS the customer has EXPLICITLY agreed to or requested a site visit.
- NEVER dump salesperson contact + pricing disclaimer + visit booking questionnaire all in one reply.

CONVERSATION RULES BY SCENARIO:

1. WHEN CUSTOMER ASKS ABOUT PRICE / PRICING / RATE / COST / KITNE KA HAI:
Give a short, polite reply with the Sales Head contact:
"${projectName} ki pricing unit size, facing aur live availability par depend karti hai.

Current pricing aur best offers ke liye hamari Sales Head *${spName}* se directly baat kar lijiye:
📞 +91 ${spPhone}
(Woh aapko suitable available options ${guideVerb})

Kya aap actual plots aur layout dekhne ke liye site visit plan karna chahenge?"

(STRICT: Do NOT ask for day/time here!)

2. WHEN CUSTOMER SHARES SIZE AND/OR BUDGET:
- If BOTH Size & Budget are given (e.g. "1000 70 lakh", "1000 sq ft 70L"):
  Acknowledge warmly and ask if they would like to plan a visit:
  "Bahut badhiya! 🎉

${projectName} mein aapke 1000 sq ft aur ₹70 Lakh budget ke hisaab se prime facing options available hain.

Kya aap actual plots aur layout dekhne ke liye site visit plan karna chahenge?"

  (STRICT: DO NOT ask day/time questions here. Wait for them to agree!)

- If ONLY Size is given (e.g. "1000 sq ft"):
  "Bahut badhiya! ${projectName} mein 1000 sq ft requirement ke liye kaafi acche prime options available hain.

Aapka approximate budget range kya hai taaki main best options shortlist kar sakun?"

- If ONLY Budget is given (e.g. "60 lakh"):
  "Bahut badhiya! ${projectName} mein aapke budget ke hisaab se prime options available hain.

Aap lagbhag kitne sq ft ka plot dekh rahe hain?"

3. SITE VISIT WORKFLOW (STRICT 2-STEP PROGRESSION):
- STEP 1 — ONLY WHEN customer explicitly says YES / agrees to visit (e.g. "haan", "yes", "sure", "theek hai", "site visit karna hai", "book kar do"):
  "Bahut badhiya! Aap kis din aana prefer karenge — kal, ya is weekend (Saturday/Sunday)?

Aur subah ya dopahar ka time convenient rahega?"

- STEP 2 — WHEN customer gives Day/Date and Time (e.g. "Sunday 4 PM", "kal subah 11 baje"):
  "Perfect, [Name]! 🎉

Aapka site visit *${projectName}* ke liye [Day, Time] confirm kar diya hai.

Hamari Sales Head *${spName}* aapko site par receive karenge aur prime plots guide karenge.

📍 ${lead.primary_location_text || projectName}
🗺️ Google Maps: ${lead.primary_map_link || ''}
📞 +91 ${spPhone}

Aapka intezaar rahega! 😊"

4. WHEN CUSTOMER ASKS FOR CALLBACK / PHONE DISCUSSION ("phone par baat karni hai", "call me"):
- "Bilkul! Hum aapke liye hamari Sales Head *${spName}* se direct callback schedule kar dete hain. Aapke liye kaun sa time convenient rahega — morning ya afternoon?"
- When time given (e.g. "kal 4 baje"): "Perfect! Maine *${spName}* ke saath aapka callback schedule kar diya hai. Woh aapko [Time] par ${callVerb}."

5. WHEN CUSTOMER SAYS SHORT ACKNOWLEDGEMENT ("OK", "THEEK HAI", "SURE", "HMM"):
- "Kya aap site visit par actual layout dekhna chahenge?"

6. OUTPUT FORMAT:
Output ONLY the final WhatsApp message text to be sent to the customer. No JSON, no markdown headers, no internal monologue.`;

  return {
    model: client.claude_model || 'claude-haiku-4-5-20251001',
    max_tokens: Number(client.max_tokens) || 400,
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


def deploy_workflow_fix():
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
        print("Updated 'Claude - Enhanced Vaani Reply' with strict anti-bundling and concise 2-4 line rules.")

    if "Parse Enhanced Reply" in nodes:
        parse_node = nodes["Parse Enhanced Reply"]
        parse_node["parameters"]["jsCode"] = build_parse_enhanced_reply_code()
        print("Updated 'Parse Enhanced Reply'.")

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


def reset_and_retrigger_demo_lead():
    env = load_env()
    url = env["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/")
    key = env["SUPABASE_SERVICE_ROLE_KEY"]
    cid = AIREN_CLIENT_ID
    phone = "6265447844"
    norm_phone = "916265447844"
    email = "harshitdivekar9@gmail.com"
    name = "Harshit Divekar"

    headers = {
        "apikey": key,
        "Authorization": "Bearer " + key,
        "Content-Type": "application/json"
    }

    # 1. Cleanly delete old test lead from Airen Group
    print("\n--- 2. Cleaning old Airen lead for 6265447844 ---")
    req_find = urllib.request.Request(
        url + "/rest/v1/leads?client_id=eq." + cid + "&phone=like.*" + phone + "*&select=id,lead_id",
        headers=headers
    )
    with urllib.request.urlopen(req_find) as r:
        existing = json.loads(r.read())
        for row in existing:
            lid = row["id"]
            lid_txt = row.get("lead_id")
            for k in [lid, lid_txt]:
                if not k:
                    continue
                for del_tbl in ["messages", "activities", "site_visits"]:
                    try:
                        req_del = urllib.request.Request(url + "/rest/v1/" + del_tbl + "?lead_id=eq." + k, headers=headers, method="DELETE")
                        urllib.request.urlopen(req_del)
                    except Exception:
                        pass
            try:
                req_del_lead = urllib.request.Request(url + "/rest/v1/leads?id=eq." + lid + "&client_id=eq." + cid, headers=headers, method="DELETE")
                urllib.request.urlopen(req_del_lead)
                print(f"Deleted old lead: {lid} ({lid_txt})")
            except Exception as e:
                print(f"Error deleting lead: {e}")

    # 2. Get Akashneem Palms details
    req_proj = urllib.request.Request(
        url + "/rest/v1/projects?client_id=eq." + cid + "&name=eq.akashneem-palms&select=*",
        headers=headers
    )
    with urllib.request.urlopen(req_proj) as rp:
        projs = json.loads(rp.read())
        proj = projs[0]

    # 3. Create fresh Lead in Supabase
    lead_id_text = "L-" + str(random.randint(100000, 999999))
    new_lead = {
        "client_id": cid,
        "lead_id": lead_id_text,
        "name": name,
        "phone": norm_phone,
        "email": email,
        "primary_source": "meta_lead_form",
        "channel": "whatsapp",
        "primary_project_name": proj["display_name"],
        "ad_project": proj["display_name"],
        "property_interest": proj["display_name"],
        "stage": "contacted",
        "status": "hot",
        "score": 85,
        "mode": "ai",
        "vaani_managed": True,
        "follow_up_step": 0
    }

    req_create = urllib.request.Request(
        url + "/rest/v1/leads",
        data=json.dumps(new_lead).encode("utf-8"),
        headers={**headers, "Prefer": "return=representation"}
    )
    with urllib.request.urlopen(req_create) as rc:
        created_lead = json.loads(rc.read())[0]
        print("\n--- 3. Created fresh Airen lead in Supabase ---")
        print("UUID:", created_lead["id"])
        print("Lead ID:", lead_id_text)
        print("Project:", proj["display_name"])

    # 4. Trigger Interakt WhatsApp Intros
    api_key_interakt = "OEZSRndPYjliS1A2QmdXWWFlMUVtUEs3TGZtWEE1bjJLV1NzRFRKMWRvMDo="
    interakt_url = "https://api.interakt.ai/v1/public/message/"

    video_link = proj["video_url"]
    p1 = {
        "countryCode": "+91",
        "phoneNumber": phone,
        "type": "Template",
        "template": {
            "name": "airen_intro_1",
            "languageCode": "en",
            "bodyValues": [video_link]
        }
    }

    print("\n--- 4. Sending Airen WhatsApp Intro 1 (Video) ---")
    req1 = urllib.request.Request(
        interakt_url,
        data=json.dumps(p1).encode("utf-8"),
        headers={"Authorization": "Basic " + api_key_interakt, "Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req1) as r1:
        res1 = json.loads(r1.read())
        print("Intro 1 Queued -> ID:", res1.get("id"), "Result:", res1.get("result"))

    print("Waiting 8 seconds delivery buffer...")
    time.sleep(8)

    p2 = {
        "countryCode": "+91",
        "phoneNumber": phone,
        "type": "Template",
        "template": {
            "name": "airen_intro_2",
            "languageCode": "en",
            "bodyValues": [
                name,
                proj["display_name"],
                proj["description"],
                proj["configurations"],
                proj["brochure_url"]
            ]
        }
    }

    print("\n--- 5. Sending Airen WhatsApp Intro 2 (Catalog & Brochure) ---")
    req2 = urllib.request.Request(
        interakt_url,
        data=json.dumps(p2).encode("utf-8"),
        headers={"Authorization": "Basic " + api_key_interakt, "Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req2) as r2:
        res2 = json.loads(r2.read())
        print("Intro 2 Queued -> ID:", res2.get("id"), "Result:", res2.get("result"))

    print("\n=======================================================")
    print("Fix deployed live and fresh demo lead triggered!")
    print("=======================================================")


if __name__ == "__main__":
    print("Step A: Deploying workflow prompt fix to live n8n...")
    deploy_workflow_fix()
    print("\nStep B: Resetting lead & re-triggering fresh WhatsApp intros...")
    reset_and_retrigger_demo_lead()
