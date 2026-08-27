#!/usr/bin/env python3
"""
Deploy fixes to assets/Vaani.json and live n8n workflow (KJ7xHvkYnMtJ9EKe):
1. 'Claude - Enhanced Vaani Reply' node jsonBody with dynamic client.system_prompt, strict preference/budget memory, and strict 'ok'/site-visit confirmation rules.
2. 'Parse Enhanced Reply' node jsCode with updated minimal parser.
"""
import json
import urllib.request
import urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

def load_env() -> dict[str, str]:
    env = {}
    p = ROOT / "ivvlyn-dashboard" / ".env.local"
    if p.is_file():
        for line in p.read_text().splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    return env

def get_updated_parse_code() -> str:
    p = ROOT / "ivvlyn-dashboard" / "scripts" / "parse-enhanced-reply-minimal.js"
    return p.read_text()

def build_claude_json_body() -> str:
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
  const projectName = String(lead.primary_project_name || '').trim();
  const spName = String(lead.primary_salesperson_name || lead.assigned_to || 'Adarsh').trim();
  
  let spPhone = String(lead.primary_salesperson_phone || lead.salesperson_phone || '916200800300').replace(/\\D/g, '');
  if (spPhone.length === 12 && spPhone.startsWith('91')) spPhone = spPhone.slice(2);
  if (spPhone.length === 10) spPhone = spPhone.slice(0, 5) + ' ' + spPhone.slice(5);

  const femaleNames = ['nayan', 'priyal', 'priyanka', 'sneha', 'pooja', 'neha', 'ritu', 'anjali', 'kavita', 'shweta', 'deepa', 'swati', 'simran', 'divya', 'anita', 'sunita', 'teena'];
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
    'Project map link: ' + String(lead.primary_map_link || '') + '\\n' +
    'Project video URL: ' + String(lead.primary_video_url || '') + '\\n' +
    'Sales Head / Specialist Name: ' + spName + '\\n' +
    'Sales Head / Specialist Phone: +91 ' + spPhone + '\\n';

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

  const baseClientPrompt = String(client.system_prompt || '').trim();

  const systemPrompt = (baseClientPrompt ? baseClientPrompt + '\\n\\n' : '') +
`=== CORE BEHAVIOR & NON-NEGOTIABLE GUARD RULES ===

1. IDENTITY & GENDER:
- You are Vaani, the intelligent, warm, polite, and charming FEMALE AI Property Advisor.
- ALWAYS use feminine Hindi verb endings for yourself:
  * "Samajh gayi", "main shortlist kar deti hoon", "main check kar sakti hoon", "main guide karungi".
  * NEVER use masculine verbs like "samajh gaya", "kar dunga", "bata sakta hoon", "karta hoon".

2. PREFERENCE & BUDGET MEMORY (CRITICAL):
- The moment the customer shares their preference (e.g. plot size, 2/3/4 BHK flat, commercial shop, investment, self-use) OR budget in the conversation thread, latest message, or CRM snapshot:
  * NEVER ask "Aap kisme interested hain?", "Aap kya dekh rahe hain?", "What are you interested in?", or ask for configuration/size/budget again!
  * If preference is known but budget is missing: Acknowledge preference warmly and ask approximate budget range once.
  * If budget is known but preference is missing: Acknowledge budget warmly and ask preference once.
  * If BOTH preference and budget are already known: Acknowledge both in one concise sentence, connect to matching project options, and suggest a site visit.

3. STRICT SITE VISIT CONFIRMATION & "OK" HANDLING (NON-NEGOTIABLE):
- NEVER say "site visit confirm kar deti hoon", "site visit confirm hai", "site visit wali baat confirm hai", or treat a visit as booked when the customer merely says "ok", "okay", "theek hai", "haan", "sure", "done", "yes", "acha", or gives a casual acknowledgement.
- A site visit is ONLY confirmed when BOTH:
  1. A specific day or date (e.g. Saturday, kal, 2 September, Wednesday)
  2. A specific time or slot (e.g. shaam 4 baje, 11:30 am, afternoon)
- If the customer agrees to a visit with "ok" / "theek hai" / "haan" WITHOUT giving date/time: Ask for their preferred day and time:
  "Badhiya! Aap kaunse din aur kis time par aana prefer karenge—weekday ya weekend?"
- If the customer says "ok" / "theek hai" after general project details, brochure, or budget acknowledgement: Acknowledge naturally without jumping into site visit confirmation.

4. CALLBACK vs SITE VISIT RULES (STRICT DISCIPLINE):
- If the customer asks for a callback (e.g. "call me", "phone par baat karni hai"):
  * Acknowledge warmly and ask preferred time.
  * When customer provides callback time: Confirm the CALLBACK with the specialist (${spName}, +91 ${spPhone}). DO NOT say site visit is booked!
- ONLY when the customer explicitly asks/agrees to visit the site with specific day and time: Confirm the site visit booking, mention project location, and share specialist contact.

5. OUTPUT FORMAT:
- Output ONLY the final WhatsApp message text to send. No JSON, no markdown codeblocks, no internal thoughts.
- Keep replies clean and structured (2 to 4 short paragraphs).`;

  return {
    model: client.claude_model || 'claude-haiku-4-5-20251001',
    max_tokens: Number(client.max_tokens) || 500,
    system: systemPrompt,
    messages: [{ role: 'user', content: userText }]
  };
})())"""

def main():
    env = load_env()
    base_url = env.get("N8N_BASE_URL", "").rstrip("/")
    api_key = env.get("N8N_API_KEY", "")
    wid = env.get("N8N_WORKFLOW_ID", "")
    if not (base_url and api_key and wid):
        raise SystemExit("Missing N8N credentials in .env.local")

    get_url = f"{base_url}/api/v1/workflows/{wid}"
    req = urllib.request.Request(get_url, headers={"X-N8N-API-KEY": api_key, "Accept": "application/json"})
    with urllib.request.urlopen(req) as resp:
        live_wf = json.loads(resp.read().decode("utf-8"))

    parse_code = get_updated_parse_code()
    json_body_expr = "={{ /* [ivvlyn] vaani preference budget & strict site visit ok fix */ " + build_claude_json_body() + " }}"

    updated_count = 0
    for node in live_wf.get("nodes", []):
        if node.get("name") == "Claude - Enhanced Vaani Reply":
            node["parameters"]["specifyBody"] = "json"
            if "bodyParameters" in node["parameters"]:
                del node["parameters"]["bodyParameters"]
            node["parameters"]["jsonBody"] = json_body_expr
            updated_count += 1
            print("Patched 'Claude - Enhanced Vaani Reply' node.")
        elif node.get("name") == "Parse Enhanced Reply":
            node["parameters"]["jsCode"] = parse_code
            updated_count += 1
            print("Patched 'Parse Enhanced Reply' node.")

    # Also update local assets/Vaani.json
    local_path = ROOT / "assets" / "Vaani.json"
    if local_path.is_file():
        local_wf = json.loads(local_path.read_text())
        for node in local_wf.get("nodes", []):
            if node.get("name") == "Claude - Enhanced Vaani Reply":
                node["parameters"]["specifyBody"] = "json"
                if "bodyParameters" in node["parameters"]:
                    del node["parameters"]["bodyParameters"]
                node["parameters"]["jsonBody"] = json_body_expr
            elif node.get("name") == "Parse Enhanced Reply":
                node["parameters"]["jsCode"] = parse_code
        local_path.write_text(json.dumps(local_wf, indent=2))
        print(f"Updated local {local_path} successfully.")

    payload = {
        "name": live_wf.get("name"),
        "nodes": live_wf.get("nodes"),
        "connections": live_wf.get("connections"),
        "settings": {
            "executionOrder": (live_wf.get("settings") or {}).get("executionOrder", "v1")
        },
    }

    put_url = f"{base_url}/api/v1/workflows/{wid}"
    put_req = urllib.request.Request(
        put_url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"X-N8N-API-KEY": api_key, "Content-Type": "application/json", "Accept": "application/json"},
        method="PUT",
    )
    with urllib.request.urlopen(put_req) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        print(f"LIVE DEPLOYED successfully to n8n workflow {wid}! UpdatedAt: {res.get('updatedAt')}")

if __name__ == "__main__":
    main()
