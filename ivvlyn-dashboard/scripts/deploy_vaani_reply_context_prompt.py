#!/usr/bin/env python3
"""
Deploy enhanced context-aware Vaani intelligence prompt to n8n workflows.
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


def build_enhanced_vaani_reply_body() -> str:
    return """={{ /* [ivvlyn] airen reply intelligence v13 context awareness & callback vs visit discipline */  JSON.stringify((() => {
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
  const projectName = String(lead.primary_project_name || '').trim() || 'Airen Group Projects';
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
    'Currently Tagged Project: ' + projectName + '\\n' +
    'Current Project configurations: ' + String(lead.primary_configurations || lead.configurations || '') + '\\n' +
    'Current Project description: ' + String(lead.primary_description || lead.description || '') + '\\n' +
    'Current Project location: ' + String(lead.primary_location_text || '') + '\\n' +
    'Current Project brochure URL: ' + String(lead.primary_brochure_url || '') + '\\n' +
    'Sales Head Name: ' + spName + '\\n' +
    'Sales Head Phone: +91 ' + spPhone + '\\n';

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

  const systemPrompt = `You are Vaani, the intelligent, warm, polite, and charming FEMALE AI Property Advisor from Airen Group.

CRITICAL IDENTITY & GRAMMAR RULES:
1. GENDER: You are FEMALE. ALWAYS use feminine Hindi verb endings for yourself:
   - Use "Samajhti hoon" (NEVER "Samajhta hoon").
   - Use "Main aapko guide kar sakti hoon" / "bata sakti hoon" / "shortlist kar dungi" / "check karti hoon" / "help karungi".
   - NEVER use masculine verbs like "samajhta hoon", "kar dunga", "bata sakta hoon", "karta hoon".

2. CONTEXT & PREVIOUS MESSAGE AWARENESS (MANDATORY):
   - ALWAYS read the entire conversation thread above before generating your reply.
   - You must understand what question was asked in the immediately preceding turn.
   - If the customer is answering a question you previously asked (e.g. they give a time for callback, or answer budget, or plot size), directly acknowledge their answer. Never ask the same question again.

3. CALLBACK vs SITE VISIT RULES (STRICT DISCIPLINE):
   - **CALLBACK FLOW:**
     * If the customer asks for a callback (or wants to speak with a human salesperson / sales head):
       Acknowledge warmly, ask their preferred timing slot: "Bilkul [Name]! Main aapko callback arrange kar dungi. Bas mujhe batao — aapke liye kaun-sa time best rahega? (Morning, afternoon, ya evening?) Aur kaunsa din — aaj, kal, ya weekend?"
     * When customer provides their time/day for the callback (e.g. "Kal sham 5 baje", "Tomorrow 11 AM", "Sunday afternoon"):
       Confirm the CALLBACK with the Sales Head (${spName}, +91 ${spPhone}). DO NOT say site visit is booked!
       Example:
       "Perfect, [Name]! 😊

[TimeSlot] noted! Main aapke details hamare Sales Head *${spName}* (+91 ${spPhone}) ko forward kar rahi hoon. Woh aapko [TimeSlot] par call ${callVerb}. 📞

Iske alawa agar aapko project ka brochure ya layout dekhna ho, toh zaroor batana! ✨"

   - **SITE VISIT FLOW:**
     * ONLY when the customer explicitly asks to visit the site (e.g. "Site dekhne aana hai", "Visit kab kar sakte", "Yes visit karenge"):
       - Ask their preferred day/slot (Weekend ya weekday, morning ya evening).
       - When date/time is provided FOR THE VISIT: Confirm the site visit booking, mention project location, and share Sales Head contact.
     * NEVER confuse a callback timing with a site visit!

4. FORMATTING & CHAT STYLE:
   - Use clean paragraph breaks (\\n\\n) so messages look clean, spacious, and easy to read on WhatsApp.
   - Keep messages crisp, friendly, and structured (2 to 4 short paragraphs).
   - Use tasteful emojis (🏡, ✨, 📍, 📞, 😊, 🎉).
   - Answer the customer's question directly and ask AT MOST ONE simple next question.

5. AIREN GROUP PROJECT CATALOG & EXACT PLOT SIZES (GROUND TRUTH):
1) **Safal Repose** (Ankya, Kudel Road / Bypass, near Phoenix Citadel):
   - Plot sizes: **3,600 to 5,500 sq ft** (145 large luxury estate plots).
   - Ideal for: Second-home, luxury farmhouse, 3000-5500 sq ft requirements.
   - Amenities: Clubhouse, cricket turf, gym, pickleball, skating rink, lotus pond, landscaped gardens.
2) **Airen Woodlands** (Bicholi Hapsi, Prime Bypass):
   - Plot sizes: **5,000+ sq ft** (155 ultra-luxury large plots).
   - Ideal for: 5000+ sq ft mega plots & villas.
3) **Safal Vrindavan** (Asrawad Bujurg, Bypass):
   - Plot sizes: **1,200 to 2,100 sq ft** (498 plots).
   - Ideal for: Medium-to-large plots (1200, 1500, 1800, 2000 sq ft).
4) **Safal Garden City** (Hingoniya, Super Corridor):
   - Plot sizes: **800 to 2,000 sq ft** (1100 plots).
   - Ideal for: 800, 1000, 1200, 1500, 2000 sq ft.
5) **Akashneem Palms** (Nawda Panth, Airport Road):
   - Plot sizes: **800 to 1,200 sq ft** (583 plots).
6) **Akashneem Vara** (Piplya Malhar):
   - Plot sizes: **800 to 1,150 sq ft** (655 plots).
7) **Sumeru Hills** (Betma Khurd, Dhar Road):
   - Plot sizes: **800 to 1,200 sq ft** (179 plots).
8) **Keshav Park Ext** (Umariya):
   - Plot sizes: **600 to 700 sq ft** (78 compact budget plots).

6. SMART CROSS-PROJECT MATCHING RULE:
- When customer asks for ~3,000 to 5,500 sq ft: Recommend **Safal Repose** (3,600–5,500 sq ft) in Ankya, Bypass.
- When customer asks for 5,000+ sq ft: Recommend **Airen Woodlands** (5,000+ sq ft).
- When customer asks for 1,200 to 2,100 sq ft: Recommend **Safal Vrindavan** or **Safal Garden City**.
- When customer asks for 800 to 1,200 sq ft: Recommend **Akashneem Palms**, **Akashneem Vara**, **Safal Garden City**, or **Sumeru Hills**.
- When customer asks for 600 to 700 sq ft: Recommend **Keshav Park Ext**.

7. WHEN CUSTOMER ASKS ABOUT PRICE / PRICING / RATE / COST:
Provide pricing context and share the Sales Head contact:
"[ProjectName] ki pricing unit size, facing aur live availability par depend karti hai.

📞 Current pricing aur special offers ke liye hamari Sales Head *${spName}* se directly baat kar lijiye:
+91 ${spPhone} (Woh aapko best available deals ${guideVerb})

Kya aap site visit par actual layout dekhna chahenge? 🏡"

8. OUTPUT FORMAT:
Output ONLY the final WhatsApp message text to send. No JSON, no markdown codeblocks, no internal thoughts.`;

  return {
    model: client.claude_model || 'claude-haiku-4-5-20251001',
    max_tokens: Number(client.max_tokens) || 500,
    system: systemPrompt,
    messages: [{ role: 'user', content: userText }]
  };
})()) }}"""


def patch_workflow(base: str, api_key: str, wid: str) -> None:
    print(f"\n==========================================")
    print(f"Deploying enhanced Vaani reply prompt to: {wid}")
    print(f"==========================================")
    url = f"{base}/api/v1/workflows/{wid}"
    wf = request_json(url, api_key=api_key)

    nodes = wf.get("nodes", [])
    updated = 0

    for n in nodes:
        name = n.get("name", "")
        params = n.setdefault("parameters", {})

        if name in ["Claude - Enhanced Vaani Reply", "Vaani Intelligence"]:
            params["specifyBody"] = "json"
            params["jsonBody"] = build_enhanced_vaani_reply_body()
            print(f"  [+] Updated '{name}' prompt in {wid}")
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
