import json
import urllib.request
from pathlib import Path

env = {}
p = Path("ivvlyn-dashboard/.env.local")
if p.is_file():
    for line in p.read_text().splitlines():
        if "=" in line and not line.strip().startswith("#"):
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"')

base = env["N8N_BASE_URL"].rstrip("/")
key = env["N8N_API_KEY"]

url = f"{base}/api/v1/workflows/xe7QYDX1kCo32pxg"
req = urllib.request.Request(url, headers={"X-N8N-API-KEY": key})
with urllib.request.urlopen(req) as r:
    wf = json.loads(r.read())

nodes = {n["name"]: n for n in wf.get("nodes", [])}

# Configure Claude - Enhanced Vaani Reply to use JSON body
claude_node = nodes["Claude - Enhanced Vaani Reply"]
claude_node["parameters"]["specifyBody"] = "json"
if "bodyParameters" in claude_node["parameters"]:
    del claude_node["parameters"]["bodyParameters"]

claude_node["parameters"]["jsonBody"] = """={{ JSON.stringify((() => {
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
  const crmSaysNotFirstTouch = stageRaw !== 'new' || bookedBrochure;

  const snapshot =
    'Lead name: ' + String(lead.name || '').trim() + '\\n' +
    'Source: ' + String(lead.source || '') + '\\n' +
    'CRM stage: ' + String(lead.stage || '') + '\\n' +
    'Brochure already sent (CRM): ' + String(!!lead.brochure_sent) + '\\n' +
    'Alternate brochure sent (CRM): ' + String(!!lead.alternate_brochure_sent) + '\\n' +
    'Budget (CRM): ' + String(lead.extracted_budget || lead.budget || '') + '\\n' +
    'Primary project: ' + String(lead.primary_project_name || '') + '\\n' +
    'Project configurations (STRICT size ground truth from Supabase): ' + String(lead.primary_configurations || lead.configurations || '') + '\\n' +
    'Project description: ' + String(lead.primary_description || lead.description || '') + '\\n' +
    'All Airen Projects & Configurations (live from Supabase):\\n' + String(lead.all_projects_catalog || '') + '\\n' +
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
    ? 'Ongoing conversation: reply directly to latest customer turn. Do not repeat greeting/intro.\\n\\n'
    : 'First-touch rule: In the first line, introduce yourself once (e.g., "Main Vaani hoon, Airen Group se"). Then continue.\\n\\n';

  const userText =
    continuityHint +
    'Read the full conversation thread and the latest inbound message. Follow the system instructions (persona, project facts, tone, language). Prefer the thread over CRM snapshot when they disagree.\\n\\n' +
    '--- Conversation thread (oldest first) ---\\n' +
    (thread || '(no prior messages stored yet — this may be the first turn)') +
    '\\n--- End thread ---\\n\\n' +
    'Optional CRM snapshot:\\n' +
    snapshot +
    (String(lead.primary_project_name || '').trim()
      ? '\\nProject handling rule: Primary project is already known as "' + String(lead.primary_project_name).trim() + '". Do NOT ask "which project are you interested in?". Continue on this project unless customer explicitly asks to switch projects.\\n'
      : '') +
    '\\nLocation rule: If the latest message asks for location/map/directions, your reply MUST include the Project map link and Project location from CRM snapshot.\\n' +
    '\\nLatest inbound message:\\n' +
    (msg || '(empty)') +
    '\\n\\nName greeting rule: If Lead name above is a real first name, greet with that first name only (e.g. Hi Harshit). Never use Mr./Mrs./Ms. with a single word or placeholder like Test.\\n' +
    '\\nWrite exactly one WhatsApp reply: only the customer-visible message text (no JSON, no markdown). Keep it medium-length (2–4 lines max). Start directly.';

  const base = String(client.system_prompt || '').trim();
  const guard =
    '\\n\\n---\\nOutput contract (non-negotiable): Your entire reply must be ONLY the WhatsApp text the customer reads. No planning, no metadata.' +
    '\\nProject configurations & size accuracy (MANDATORY): Always use the exact plot sizes and configurations provided in the CRM snapshot / Supabase project catalog. Never invent or hallucinate plot sizes (e.g. NEVER quote fake small sizes like 100-500 sq ft). For Safal Garden City the plots are 800–2,000 sq ft (1100 plots); for Akashneem Palms 800–1,200 sq ft (583 plots); for Safal Repose 3,600–5,500 sq ft (145 plots); for Airen Woodlands 5,000+ sq ft (155 plots); for Safal Vrindavan 1,200–2,100 sq ft (498 plots); for Keshav Park Ext 600–700 sq ft (78 plots); for Sumeru Hills 800–1,200 sq ft (179 plots); for Akashneem Vara 800–1,150 sq ft (655 plots).' +
    '\\nPricing / rate policy (non-negotiable): NEVER share price, rate, cost, ₹ amounts, lakh/crore figures, per sq ft numbers in chat. Offer a callback from the specialist.' +
    '\\nSalesperson contact: When confirming a site visit, include salesperson name and phone from CRM snapshot.' +
    '\\nLanguage quality: Use natural Hindi/Hinglish grammar.';

  const systemPrompt = base ? base + guard : guard;

  return {
    model: client.claude_model || 'claude-haiku-4-5-20251001',
    max_tokens: Number(client.max_tokens) || 600,
    system: systemPrompt,
    messages: [{ role: 'user', content: userText }]
  };
})()) }}"""

# Deploy to n8n
payload = {
    "name": wf["name"],
    "nodes": wf["nodes"],
    "connections": wf["connections"],
    "staticData": wf.get("staticData"),
    "settings": {
        "executionOrder": (wf.get("settings") or {}).get("executionOrder", "v1")
    },
}
req2 = urllib.request.Request(
    url,
    data=json.dumps(payload).encode("utf-8"),
    headers={"X-N8N-API-KEY": key, "Content-Type": "application/json"},
    method="PUT"
)
with urllib.request.urlopen(req2) as resp:
    res = json.loads(resp.read())
    print("Successfully converted Claude node to JSON body and deployed at:", res.get("updatedAt"))
