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


def build_send_whatsapp_to_lead_code() -> str:
    return """(function() {
  function ivvDigits(s) { return String(s || '').replace(/\\D/g, ''); }
  function ivvFirstName(raw) {
    var n = String(raw || '').trim();
    if (!n) return 'there';
    var low = n.toLowerCase();
    if (/^(test|whatsapp lead|unknown|user|lead|customer|demo)$/.test(low)) return 'there';
    var f = n.split(/\\s+/)[0] || '';
    if (/^(test|demo)$/i.test(f)) return 'there';
    return f;
  }
  function ivvPhone(raw) {
    var d = ivvDigits(raw);
    if (!d) return '';
    if (d.length === 14 && d.startsWith('9191')) d = d.slice(2);
    if (d.length === 12 && d.startsWith('91')) return d;
    if (d.length === 10 && /^[6-9]/.test(d)) return '91' + d;
    return d;
  }
  function ivvIsLeadForm(src) {
    var s = String(src || '').toLowerCase();
    return s.includes('lead_form') || s.includes('meta_lead') || s.includes('leadgen') || s.includes('ad_form');
  }
  function ivvCleanUrl(u) {
    return String(u || '').replace(/[\\r\\n\\t\\s]+/g, '').trim();
  }
  function ivvTplSanitize(v) {
    return String(v == null ? '' : v).replace(/[\\t\\r\\n]+/g, ' ').replace(/ {3,}/g, '  ').trim().substring(0, 1024);
  }

  var prep = $('Prepare WA Request').first().json || {};
  var nl = $('Normalize Lead Data').first().json || {};
  var bm = $('Budget Matcher').first().json || {};
  var src = String(nl.primary_source || nl.source || prep.source || '').toLowerCase();
  var isLeadForm = ivvIsLeadForm(src);
  var leadName = String(nl.name || prep.name || '').trim();
  var to = ivvPhone(prep.wa_to || nl.phone || prep.phone || prep.phone_number);
  if (!to) throw new Error('wa_welcome_missing_phone');

  // Testing phone allowlist guard
  var allowedPhones = ['6265447844', '916265447844', '+916265447844', '8319555230', '918319555230', '+918319555230'];
  var normTo = to.slice(-10);
  if (!allowedPhones.some(function(p) { return p.slice(-10) === normTo; })) {
    return {
      countryCode: '+91',
      phoneNumber: to.slice(-10),
      type: 'Text',
      data: { message: '[TEST_GUARD_SUPPRESSED] Lead phone ' + to + ' is not in testing allowlist.' }
    };
  }

  var firstName = ivvFirstName(leadName);
  var projectName = String(bm.primary_project_name || bm.primary_project?.display_name || bm.primary_project?.name || nl.property_interest || prep.ad_project || 'Airen Group').trim();
  var projectDesc = String(bm.primary_description || bm.primary_project?.description || 'A thoughtfully planned residential plotting project by Airen Group.').trim();
  var plotSizes = String(bm.primary_configurations || bm.primary_project?.configurations || '800-2000 sq ft').trim();
  var brochureUrl = ivvCleanUrl(bm.primary_brochure_url || bm.primary_project?.brochure_url || 'https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/brochures/Safal%20Garden%20City%20Brochure.pdf');

  var localPhone = to.slice(-10);

  if (isLeadForm) {
    // Dispatch approved airen_intro_2 template with the 5 live Supabase variables
    return {
      countryCode: '+91',
      phoneNumber: localPhone,
      type: 'Template',
      template: {
        name: 'airen_intro_2',
        languageCode: 'en',
        bodyValues: [
          ivvTplSanitize(firstName),
          ivvTplSanitize(projectName),
          ivvTplSanitize(projectDesc),
          ivvTplSanitize(plotSizes),
          ivvTplSanitize(brochureUrl)
        ]
      }
    };
  }

  // Organic WhatsApp / Inbound Chat: Send Claude generated conversational text
  var claudeRaw = String(prep.wa_message_text || '').trim();
  var msgText = claudeRaw || 'Namaste! Main Vaani hoon, Airen Group se. Aap kis project ya plot size mein interested hain?';
  return {
    countryCode: '+91',
    phoneNumber: localPhone,
    type: 'Text',
    data: { message: msgText }
  };
})()"""


def patch_send_whatsapp_node(node: dict[str, Any]) -> bool:
    new_code = build_send_whatsapp_to_lead_code()
    node["parameters"]["jsonBody"] = "={{ " + new_code + " }}"
    return True


def patch_workflow(wf: dict[str, Any]) -> tuple[dict[str, Any], list[str]]:
    patched = []
    nodes = {n["name"]: n for n in wf.get("nodes", [])}

    if "Send WhatsApp to Lead" in nodes and patch_send_whatsapp_node(nodes["Send WhatsApp to Lead"]):
        patched.append("Send WhatsApp to Lead")

    return wf, patched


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

    _, patched = patch_workflow(wf)
    print(f"Patched {len(patched)} nodes: {patched}")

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
