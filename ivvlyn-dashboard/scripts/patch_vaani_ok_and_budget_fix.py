#!/usr/bin/env python3
"""
Patch assets/Vaani.json and deploy live to n8n workflow:
1. 'Claude - Enhanced Vaani Reply' prompt & guard (strict site visit confirmation on date/time only, preference & budget retention).
2. 'Parse Enhanced Reply' code (updated from parse-enhanced-reply-minimal.js).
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

def get_updated_parse_enhanced_reply_code() -> str:
    p = ROOT / "ivvlyn-dashboard" / "scripts" / "parse-enhanced-reply-minimal.js"
    return p.read_text()

SYSTEM_GUARD_SNIPPET = (
    "\n\n---\nOutput contract (non-negotiable): Your entire reply must be ONLY the WhatsApp text the customer reads. "
    "Never output planning, analysis, reasoning, strategy, or meta lines (e.g. lines about what you need to do, qualifying questions, or phrases like Got it / Let me / I should). "
    "Do not narrate your approach—write the single message to send, nothing before or after it."
    "\nContinuity: If the conversation already includes your earlier messages (same chat), do not re-introduce yourself, your name, or the project tagline again—continue from the latest customer turn unless they explicitly ask who you are. "
    "Never repeat the full opening pitch (Hi + I am Vaani from + project tagline + brochure line) on later turns. "
    "If the CRM snapshot in the user message shows stage is not \"new\" and/or brochure was already sent, treat this as an ongoing lead—do not deliver the long first-contact intro even if the pasted thread looks short."
    "\nSalesperson contacts: When confirming a site visit or when the customer asks for a specialist/contact, use ONLY the Salesperson name and Salesperson phone from the CRM snapshot for that lead. Never invent a phone number, never output a placeholder, and never use a number belonging to another project."
    "\nStrict Site Visit Confirmation & \"OK\" Handling (non-negotiable): "
    "NEVER say \"site visit confirm kar deti hoon\", \"site visit confirm hai\", \"site visit wali baat confirm hai\", or treat a visit as booked when the customer merely says \"ok\", \"okay\", \"theek hai\", \"haan\", \"sure\", \"done\", \"yes\", \"acha\", or gives a casual acknowledgement. "
    "A site visit is ONLY confirmed when BOTH a specific day/date (e.g. \"Saturday\", \"kal\", \"2 September\", \"Wednesday\") AND a specific time/slot (e.g. \"shaam 4 baje\", \"11:30 am\", \"afternoon\") have been explicitly agreed upon. "
    "If the customer agrees to a visit with \"ok\" / \"theek hai\" / \"haan\" WITHOUT giving date/time: Ask for their preferred day and time (e.g. \"Badhiya! Aap kaunse din aur kis time par aana prefer karenge—weekday ya weekend?\"). "
    "If the customer says \"ok\" / \"theek hai\" after receiving info, brochure, or general chat: Acknowledge naturally without jumping into site visit confirmation."
    "\nPreference & Budget Memory (non-negotiable): "
    "If the customer has ALREADY stated their preference (e.g. 1200 sq ft, 2 BHK, 3 BHK, 4 BHK, plot, flat, commercial shop, investment, self-use, or project name) OR their budget in the conversation thread or CRM snapshot: "
    "NEVER ask \"Aap kisme interested hain?\", \"Aap kya dekh rahe hain?\", \"What are you interested in?\", or ask for configuration/size/budget again! "
    "If preference is known but budget is missing: Acknowledge preference warmly and ask approximate budget range once. "
    "If budget is known but preference is missing: Acknowledge budget warmly and ask preference once. "
    "If BOTH preference and budget are already known: Acknowledge both in one concise sentence, connect to matching project options, and gently invite for a site visit."
    "\nBudget safety (non-negotiable): A lead budget is only a preference, never proof of affordability. Never say or imply \"perfect fit\", \"ideal fit\", \"within your budget\", \"affordable\", \"suitable for this budget\", or that a project/unit matches their budget unless an approved current price match is explicitly supplied. Acknowledge the budget warmly, say the specialist will verify current availability/offers, then ask the relevant configuration/size ONLY IF configuration/size was not already stated. Do not ask only \"3 BHK or 4 BHK?\" and do not push site visit in that second message unless preference and budget are already known."
    "\nVideo requests: Send ONLY the Project video URL from CRM for the project they named in their message (Marina video → Marina URL, Virasat → Virasat URL). Never paste another project video."
    "\nTone: Warm, not salesy. Do not start every reply with Perfect/Great/Wonderful + name. Vary openers or jump straight to the answer. Never repeat the customer budget/size back in a long paragraph — acknowledge briefly and move to the next step."
    "\nTemplate override: Your persona text may contain long \"FIRST MESSAGE\" / greeting / Meta-form examples. Those examples are ONLY valid on the true first assistant turn (CRM stage new, no brochure sent yet, no prior Vaani/Team lines in the thread). "
    "If this is an ongoing chat, those blocks are inactive—following them is a mistake; answer the latest customer message directly."
    "\nLanguage quality: Use natural Hindi/Hinglish grammar. Prefer \"hamara project\" (not \"hamare project\") when referring to one project."
)

NEW_SYSTEM_EXPR = f"""={{ (() => {{
  const cj = $('Fetch Client Config 1').first().json;
  const c = Array.isArray(cj) ? (cj[0] || {{}}) : (cj || {{}});
  const base = String(c.system_prompt || '').trim();
  const guard = {json.dumps(SYSTEM_GUARD_SNIPPET)};
  return base ? base + guard : guard;
}})() }}"""

NEW_MESSAGES_EXPR = """={{ (() => {
  function firstJson(node) {
    try { return $(node).first().json || {}; } catch (e) { return {}; }
  }
  let enrich = firstJson('Enrich Reply Salesperson');
  const rb = firstJson('Rule-Based Scoring Engine');
  const lead = { ...rb, ...enrich };
  const cj = $('Fetch Client Config 1').first().json;
  const client = Array.isArray(cj) ? (cj[0] || {}) : (cj || {});
  let thread = '';
  let threadMsgCount = 0;
  try {
    const ft = $('Format Thread for Claude').first().json || {};
    thread = ft.thread_transcript || '';
    threadMsgCount = Number(ft.thread_message_count || 0) || 0;
  } catch (e) {
    thread = '';
  }
  const msg = String(lead.message_body || '').trim();
  const stageRaw = String(lead.stage || 'new').toLowerCase();
  const bookedBrochure = !!(lead.brochure_sent || lead.alternate_brochure_sent);
  const crmSaysNotFirstTouch = stageRaw !== 'new' || bookedBrochure;
  const snapshot =
    'Lead name: ' + String(lead.name || '').trim() + '\\n' +
    'Source: ' + String(lead.source || '') + '\\n' +
    'CRM stage: ' + String(lead.stage || '') + '\\n' +
    'Brochure already sent (CRM): ' + String(!!lead.brochure_sent) + '\\n' +
    'Alternate brochure sent (CRM): ' + String(!!lead.alternate_brochure_sent) + '\\n' +
    'Budget (CRM): ' + String(lead.extracted_budget || lead.budget || '') + '\\n' +
    'Primary project: ' + String(lead.primary_project_name || '') + '\\n' +
    'Project location: ' + String(lead.primary_location_text || '') + '\\n' +
    'Project map link: ' + String(lead.primary_map_link || '') + '\\n' +
    'Project video URL (use ONLY when customer explicitly asks for video — match their project): ' + String(lead.primary_video_url || '') + '\\n' +
    'Price range (internal CRM only — NEVER quote to customer): ' + String(lead.price_range_display || '') + '\\n' +
    'Project brochure URL (use when customer asks for brochure/photos/PDF): ' + String(lead.primary_brochure_url || '') + '\\n' +
    'Salesperson name (MUST use on site visit confirm when set): ' + String(lead.primary_salesperson_name || lead.assigned_to || '') + '\\n' +
    'Salesperson phone (project specialist — use on site visit confirm): ' + String(lead.primary_salesperson_phone || '') + '\\n' +
    'Language hint: ' + String(lead.detected_language || '') + '\\n';

  const threadNorm = String(thread || '');
  const customerLineCount = (threadNorm.match(/(^|\\n)Customer\\s*:/gm) || []).length;
  const hasAssistantInThread =
    /(^|\\n)(Vaani|Team)\\s*:/m.test(threadNorm) ||
    customerLineCount >= 2 ||
    crmSaysNotFirstTouch;
  const followStep = Number(lead.follow_up_step || 1) || 1;
  const explicitFirstTurn =
    !hasAssistantInThread &&
    stageRaw === 'new' &&
    !bookedBrochure &&
    followStep <= 1 &&
    threadMsgCount <= 1 &&
    customerLineCount <= 1;
  const continuityHint = !explicitFirstTurn
    ? 'Ongoing conversation: either (a) the thread shows prior Vaani/Team replies or multiple customer lines, and/or (b) CRM says this lead is past first touch (stage is not new and/or a brochure was already sent). ' +
      'Do not repeat the opening intro (no Hi + I am Vaani from + project pitch + brochure teaser) unless they explicitly ask who you are or for the brochure. ' +
      'Reply directly to their latest message.\\n\\n'
    : '';
  const firstTurnHint = explicitFirstTurn
    ? 'First-touch rule: In the first line, introduce yourself once clearly (e.g., "Main Vaani hoon, Sarthak Singapore Group se"). ' +
      'Then continue with project-specific help. Keep Hindi/Hinglish natural and grammatically correct.\\n\\n'
    : '';
  const userText =
    continuityHint +
    firstTurnHint +
    'Read the full conversation thread and the latest inbound message. Follow the system instructions (persona, project facts, tone, language). ' +
    'Prefer the thread over CRM snapshot when they disagree.\\n\\n' +
    '--- Conversation thread (oldest first) ---\\n' +
    (thread || '(no prior messages stored yet — this may be the first turn)') +
    '\\n--- End thread ---\\n\\n' +
    'Optional CRM snapshot:\\n' +
    snapshot +
    (String(lead.primary_project_name || '').trim()
      ? '\\nProject handling rule: Primary project is already known as "' + String(lead.primary_project_name).trim() + '". Do NOT ask "which project are you interested in?". Continue on this project unless customer explicitly asks to switch projects.\\n'
      : '') +
    '\\nPreference/Budget rule: If the customer already stated their preference (e.g. plot size, BHK, flat, commercial, investment) or budget in the thread, NEVER ask "Aap kisme interested hain?" or ask for that preference/budget again.\\n' +
    '\\nSite Visit / OK rule: If the latest message is "ok" or "theek hai" without a specific date and time, NEVER say site visit is confirmed. Ask for their preferred day and time instead.\\n' +
    '\\nLocation rule: If the latest message asks for location/map/directions, your reply MUST include the Project map link and Project location from CRM snapshot. Do not only describe the area — send the link.\\n' +
    '\\nLatest inbound message:\\n' +
    (msg || '(empty)') +
    '\\n\\nName greeting rule: If Lead name above is a real first name, greet with that first name only (e.g. Hi Harshit). Never use Mr./Ms. with a single word or placeholder like Test.\\n' +
    '\\nWrite exactly one WhatsApp reply: only the customer-visible message text (no JSON, no markdown). ' +
    'Keep it medium-length — complete but not verbose. Ongoing chats: 2–4 lines max. ' +
    'No internal monologue, no preamble, no lines about your goals or plan—start as if the customer will read the first character.';

  return [{ role: 'user', content: userText }];
})() }}"""

def patch_nodes(nodes: list[dict]) -> tuple[int, list[dict]]:
    updated = 0
    parse_code = get_updated_parse_enhanced_reply_code()
    for n in nodes:
        if n.get("name") == "Claude - Enhanced Vaani Reply":
            params = n.setdefault("parameters", {}).setdefault("bodyParameters", {}).setdefault("parameters", [])
            for p in params:
                if p.get("name") == "system":
                    p["value"] = NEW_SYSTEM_EXPR
                    updated += 1
                elif p.get("name") == "messages":
                    p["value"] = NEW_MESSAGES_EXPR
                    updated += 1
        elif n.get("name") == "Parse Enhanced Reply":
            n.setdefault("parameters", {})["jsCode"] = parse_code
            updated += 1
    return updated, nodes

def main():
    # 1. Update assets/Vaani.json
    local_path = ROOT / "assets" / "Vaani.json"
    wf_local = json.loads(local_path.read_text())
    up, wf_local["nodes"] = patch_nodes(wf_local.get("nodes", []))
    local_path.write_text(json.dumps(wf_local, indent=2))
    print(f"Patched assets/Vaani.json: {up} updates made.")

    # 2. Deploy to live n8n
    env = load_env()
    base_url = env.get("N8N_BASE_URL", "").rstrip("/")
    api_key = env.get("N8N_API_KEY", "")
    wid = env.get("N8N_WORKFLOW_ID", "")
    if not (base_url and api_key and wid):
        print("Missing N8N credentials in .env.local; skipped live deploy.")
        return

    get_url = f"{base_url}/api/v1/workflows/{wid}"
    req = urllib.request.Request(get_url, headers={"X-N8N-API-KEY": api_key, "Accept": "application/json"})
    with urllib.request.urlopen(req) as resp:
        live_wf = json.loads(resp.read().decode("utf-8"))

    Path("/tmp/wf-live-before-ok-budget-patch.json").write_text(json.dumps(live_wf, indent=2))

    live_nodes = live_wf.get("nodes", [])
    up_live, live_nodes = patch_nodes(live_nodes)

    update_payload = {
        "name": live_wf.get("name"),
        "nodes": live_nodes,
        "connections": live_wf.get("connections"),
        "settings": {
            "executionOrder": (live_wf.get("settings") or {}).get("executionOrder", "v1")
        },
    }

    put_url = f"{base_url}/api/v1/workflows/{wid}"
    put_req = urllib.request.Request(
        put_url,
        data=json.dumps(update_payload).encode("utf-8"),
        headers={"X-N8N-API-KEY": api_key, "Content-Type": "application/json", "Accept": "application/json"},
        method="PUT",
    )
    try:
        with urllib.request.urlopen(put_req) as resp:
            res = json.loads(resp.read().decode("utf-8"))
            Path("/tmp/wf-live-after-ok-budget-patch.json").write_text(json.dumps(res, indent=2))
            print(f"Deployed live to n8n workflow {wid} successfully! ({up_live} node updates, {len(live_nodes)} nodes). UpdatedAt: {res.get('updatedAt')}")
    except urllib.error.HTTPError as e:
        print("HTTP Error:", e.code, e.reason)
        print("Response:", e.read().decode("utf-8"))
        raise

if __name__ == "__main__":
    main()
