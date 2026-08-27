#!/usr/bin/env python3
"""
Patch dynamic Airen Intro Video (airen_intro_1) and per-project video links into Vaani — Airen Group (xe7QYDX1kCo32pxg).
"""

from __future__ import annotations

import argparse
import json
import os
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
AIREN_WORKFLOW_ID = "xe7QYDX1kCo32pxg"
ALLOWED_PHONE_SUFFIX = "6265447844"
MARKER = "[ivvlyn] airen intro video dynamic v1"

AIREN_PROJECT_VIDEOS = {
    "akashneem-palms": "https://youtu.be/k4lwciH0tUE?si=I-ziCgJZdkAybmv8",
    "safal-repose": "https://youtu.be/IU8mnUJlGwU?si=F11k9_OSORfWnkxZ",
    "akashneem-vara": "https://youtu.be/yKa13qjGuvM?si=Jcz480Jd5YyfP8Z5",
    "airen-woodlands": "https://youtu.be/Fs52udYGLH4?si=8Tk6kNBSAvetpgkm",
    "safal-vrindavan": "https://youtu.be/BKNmn8V08V0?si=1Eh12tKGjXqlvqZs",
    "safal-garden-city": "https://youtu.be/0FMlC60emPA?si=CQWh-C5fNX3ni2Ib",
    "sumeru-hills": "https://youtu.be/rFI231PgWXw?si=v5-e3KQeTYup4PiP",
    "keshav-park-ext": "https://youtu.be/rFI231PgWXw?si=v5-e3KQeTYup4PiP",
}

AIREN_PROJECT_BROCHURES = {
    "akashneem-palms": "https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/brochures/Akashneem%20Palms%20Brochure-10mb.pdf",
    "safal-repose": "https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/brochures/Safal%20Repose%20Brochure.pdf",
    "akashneem-vara": "https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/brochures/Akashneem%20Vara%20Brochure.pdf",
    "airen-woodlands": "https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/brochures/Airen%20Woodlands%20Brochure.pdf",
    "safal-vrindavan": "https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/brochures/Safal%20Vrindavan%20Brochure.pdf",
    "safal-garden-city": "https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/brochures/Safal%20Garden%20City%20Brochure.pdf",
    "sumeru-hills": "https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/brochures/Sumeru%20Hills%20SALE%20PLAN.pdf",
    "keshav-park-ext": "https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/brochures/Sumeru%20Hills%20SALE%20PLAN.pdf",
}


def load_env() -> dict[str, str]:
    env: dict[str, str] = {}
    p = ROOT / ".env.local"
    if p.is_file():
        for line in p.read_text().splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"')
    for k, v in os.environ.items():
        env[k] = v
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


def patch_persist_lead(nodes: dict[str, Any]) -> bool:
    changed = False
    if "Persist Lead - Supabase" in nodes:
        node = nodes["Persist Lead - Supabase"]
        params = node.get("parameters", {})
        headers = params.get("headerParameters", {}).get("parameters", [])
        for h in headers:
            if h.get("name") == "Prefer":
                h["value"] = "return=representation"
                changed = True
    if "Prep Persist Lead Request" in nodes:
        node = nodes["Prep Persist Lead Request"]
        code = """// [ivvlyn] airen lead upsert v2
function resolveCtwaProjectDisplay(lead) {
  const msg = String((lead && (lead.message || lead.message_body || lead.text)) || "").trim();
  const hintRaw = String(
    (lead && (lead.primary_project_name || lead.property_interest || lead.ad_project)) || "",
  ).trim();
  const low = msg.toLowerCase();
  const isGarbage = (s) => {
    const t = String(s || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    return !t || /^(yes|no|shop|shops|flat|flats|indore|city)$/.test(t);
  };
  const hint = isGarbage(hintRaw) ? "" : hintRaw;
  const slugMap = {
    miracle: "Akashneem Vara",
    marina: "Airen Woodlands",
    onestreet: "Safal Vrindavan",
    grandvirasat: "Safal Repose",
    virasat: "Safal Repose",
    grandriyasat: "Riyasat Mahal",
    riyasat: "Riyasat Mahal",
    riyasatmahal: "Riyasat Mahal",
    kingestatemaharaja: "Maharaja",
    maharaja: "Maharaja",
    oraclecity: "Keshav Park Ext",
    oracle: "Keshav Park Ext",
    luxuria: "Akashneem Palms",
  };
  const hashRe = /#([a-z0-9][a-z0-9 _-]*)/gi;
  let hash;
  while ((hash = hashRe.exec(low))) {
    const tag = hash[1].replace(/[^a-z0-9]/g, "");
    if (slugMap[tag]) return slugMap[tag];
  }
  const im = low.match(/(?:interested|intrested)\\s+in\\s+([^,#.\\n]+)/i);
  if (im) {
    const chunk = im[1].trim().toLowerCase();
    if (!isGarbage(chunk)) {
      if (chunk.includes("one street") || chunk.includes("onestreet")) return "Safal Vrindavan";
      if (
        chunk.includes("riyasat mahal") ||
        chunk.includes("grand riyasat") ||
        (chunk.includes("riyasat") && !chunk.includes("virasat"))
      )
        return "Riyasat Mahal";
      if (chunk.includes("king estate") || chunk.includes("maharaja")) return "Maharaja";
      if (chunk.includes("grand virasat") || chunk.includes("virasat")) return "Safal Repose";
      if (chunk.includes("oracle")) return "Keshav Park Ext";
      if (chunk.includes("marina")) return "Airen Woodlands";
      if (chunk.includes("miracle")) return "Akashneem Vara";
      if (chunk.includes("luxuria")) return "Akashneem Palms";
    }
  }
  if (/grand\\s*riyasat|\\briyasat\\b/.test(low) && !/maharaja|king\\s*estate|virasat/.test(low))
    return "Riyasat Mahal";
  if (/king\\s*estate|maharaja/.test(low)) return "Maharaja";
  if (/grand\\s*virasat|\\bvirasat\\b/.test(low)) return "Safal Repose";
  if (/oracle\\s*city|\\boracle\\b/.test(low)) return "Keshav Park Ext";
  if (/safal\\s*vrindavan|vrindavan|woodlands|sumeru/i.test(low)) return "Safal Vrindavan";
  if (/navlakha/.test(low) && /\\b(shop|shops|commercial)\\b/.test(low)) return "Akashneem Vara";
  if (/\\bmiracle\\b|navlakha/.test(low)) return "Akashneem Vara";
  if (hint) {
    const h = hint.toLowerCase();
    if (h.includes("miracle")) return "Akashneem Vara";
    if (h.includes("marina")) return "Airen Woodlands";
    if (h.includes("one street") || h.includes("onestreet")) return "Safal Vrindavan";
    if (h.includes("grand riyasat") || h.includes("riyasat mahal") || (h.includes("riyasat") && !h.includes("virasat")))
      return "Riyasat Mahal";
    if (h.includes("king estate") || h.includes("maharaja")) return "Maharaja";
    if (h.includes("grand virasat") || h.includes("virasat")) return "Safal Repose";
    if (h.includes("oracle")) return "Keshav Park Ext";
    if (h.includes("luxuria")) return "Akashneem Palms";
    return hint;
  }
  return "";
}

let router = {};
try { router = $('Vaani Engagement Router').first().json || {}; } catch (e) {}
const j = $input.first().json || {};
const supabase = String($env.SUPABASE_URL || '').replace(/\\/$/, '');
const serviceKey = $env.SUPABASE_SERVICE_KEY || $env.SUPABASE_SERVICE_ROLE_KEY;
const clientId = String('1fe4e5ee-beef-493c-8b2d-4e2b64561e47');

const resolvedProject = resolveCtwaProjectDisplay({
  message: j.message || router.text || '',
  message_body: j.message_body || router.text || '',
  primary_project_name: j.primary_project_name || router.primary_project_name || '',
  property_interest: j.property_interest || router.ad_project || '',
  ad_project: j.ad_project || router.ad_project || '',
});

let phone = String((j.phone || '') + '').replace(/\\D/g, '').trim();
if (phone.length === 10) phone = '91' + phone;

const body = {
  name: String((j.name || 'Unknown') + '').trim(),
  phone: phone,
  email: String((j.email || '') + '').trim(),
  primary_source: String((j.primary_source || j.source || router.source || 'whatsapp_inbound') + '').trim(),
  message: String((j.message || router.text || '') + '').trim(),
  primary_project_name: resolvedProject || j.primary_project_name || null,
  property_interest: resolvedProject || j.property_interest || null,
  budget: j.budget,
  bhk_preference: j.bhk_preference,
  location_preference: j.location_preference,
  status: j.status,
  score: j.score,
  stage: j.stage,
  follow_up_step: j.follow_up_step,
  preferred_lang: j.preferred_lang,
  mode: j.mode,
  dnd: false,
  follow_up_paused: false,
  assigned_to: j.assigned_to || j.primary_salesperson_name || null,
  assigned_phone: j.assigned_phone || j.primary_salesperson_phone || null,
  instagram_psid: String((j.instagram_psid || '') + '').trim(),
  facebook_psid: String((j.facebook_psid || '') + '').trim(),
  preferred_channel: String((j.preferred_channel || 'whatsapp') + '').trim(),
  client_id: clientId,
  channel: String((j.channel || 'whatsapp') + '').trim(),
  vaani_managed: true,
};

let method = 'POST';
let url = supabase + '/rest/v1/leads';
let existingId = null;

if (supabase && serviceKey && phone) {
  try {
    const existing = await this.helpers.httpRequest({
      method: 'GET',
      url: `${supabase}/rest/v1/leads?client_id=eq.${encodeURIComponent(clientId)}&phone=eq.${encodeURIComponent(phone)}&select=id,lead_id`,
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      json: true,
    });
    if (Array.isArray(existing) && existing.length > 0 && existing[0].id) {
      existingId = existing[0].id;
      j.lead_id = existing[0].lead_id || j.lead_id;
    }
  } catch (e) {}
}

if (existingId) {
  method = 'PATCH';
  url = `${supabase}/rest/v1/leads?id=eq.${encodeURIComponent(existingId)}`;
} else {
  body.lead_id = j.lead_id;
  body.created_at = j.created_at;
}

return [{
  json: {
    ...j,
    persist_method: method,
    persist_url: url,
    persist_body: body,
  },
}];
"""
        node["parameters"]["jsCode"] = code
        changed = True
    return changed


def patch_budget_matcher(node: dict[str, Any]) -> bool:
    code = node.get("parameters", {}).get("jsCode", "")
    if not code:
        return False

    brochure_json = json.dumps(AIREN_PROJECT_BROCHURES, indent=2)
    video_json = json.dumps(AIREN_PROJECT_VIDEOS, indent=2)

    # Replace BROCHURE_FALLBACK and VIDEO_FALLBACK
    import re
    code = re.sub(
        r"const BROCHURE_FALLBACK = \{[\s\S]*?\};",
        f"const BROCHURE_FALLBACK = {brochure_json};",
        code
    )
    code = re.sub(
        r"const VIDEO_FALLBACK = \{[\s\S]*?\};",
        f"const VIDEO_FALLBACK = {video_json};",
        code
    )
    node["parameters"]["jsCode"] = code
    return True


def patch_send_intro_video_link(node: dict[str, Any]) -> bool:
    video_map_js = json.dumps(AIREN_PROJECT_VIDEOS)
    
    expr = f"""={{{{ (function(){{
  // {MARKER}
  var useInterakt = (function(){{
    var prov = String($env.MESSAGING_PROVIDER || 'auto').toLowerCase();
    var iKey = String(((()=>{{
      try {{ const mk=String((($('Merge Client Into Lead').item||{{}}).json||{{}}).interakt_api_key||'').trim(); if(mk) return mk; }} catch(e) {{}}
      const names=['Load Airen Interakt Creds Followup','Load Airen Interakt Creds','Load Airen Interakt Creds Reply','Load Airen Interakt Creds LeadCap'];
      for (const name of names){{
        try {{ const j=$(name).first().json||{{}}; const s=j.secrets||j; const k=String(s.interakt_api_key||s.api_key||'').trim(); if(k) return k; }} catch(e) {{}}
      }}
      return '';
    }})()) || '').trim();
    if (prov === 'meta') return false;
    if (prov === 'interakt') return !!iKey;
    return !!iKey;
  }})();

  var prep = $('Prepare WA Request').first().json || {{}};
  var nl = $('Normalize Lead Data').first().json || {{}};
  var bm = {{}};
  try {{ bm = $('Budget Matcher').first().json || {{}}; }} catch (e) {{}}

  var src = String(nl.primary_source || nl.source || prep.source || '').toLowerCase();
  var isLeadForm = src.indexOf('lead_form') >= 0 || src.indexOf('meta_lead') >= 0 || src.indexOf('meta') >= 0 || !!nl.form_id;
  var isInbound = src.indexOf('inbound') >= 0 || src.indexOf('ctwa') >= 0;

  var rawTo = String(prep.wa_to || prep.phone || prep.phone_number || nl.phone || '').trim();
  var to = rawTo.replace(/\\D/g, '');
  if (to.length === 10) to = '91' + to;
  if (!to) throw new Error('wa_send_missing_to_video_link');

  // Testing Phone Guard
  if (!to.endsWith('{ALLOWED_PHONE_SUFFIX}')) {{
    return {{ skip: true, reason: 'testing_mode_blocked_non_test_phone' }};
  }}

  // Dynamic Video Resolution per Project
  var link = String(prep.primary_video_url || bm.primary_video_url || (bm.primary_project && bm.primary_project.video_url) || '').trim();
  var videoMap = {video_map_js};
  var pName = String(bm.primary_project_name || nl.primary_project_name || nl.property_interest || prep.primary_project_name || '').toLowerCase();
  var pSlug = String(bm.project_slug || nl.project_slug || '').toLowerCase();

  if (!link) {{
    if (pSlug && videoMap[pSlug]) {{
      link = videoMap[pSlug];
    }} else if (pName.includes('palms')) {{
      link = videoMap['akashneem-palms'];
    }} else if (pName.includes('repose')) {{
      link = videoMap['safal-repose'];
    }} else if (pName.includes('vara')) {{
      link = videoMap['akashneem-vara'];
    }} else if (pName.includes('woodland')) {{
      link = videoMap['airen-woodlands'];
    }} else if (pName.includes('vrindavan')) {{
      link = videoMap['safal-vrindavan'];
    }} else if (pName.includes('garden')) {{
      link = videoMap['safal-garden-city'];
    }} else if (pName.includes('sumeru')) {{
      link = videoMap['sumeru-hills'];
    }} else if (pName.includes('keshav')) {{
      link = videoMap['keshav-park-ext'];
    }} else {{
      link = 'https://youtu.be/k4lwciH0tUE?si=I-ziCgJZdkAybmv8'; // default Airen Palms
    }}
  }}

  var body = 'Namaste! 🙏\\n\\nWelcome to Airen Group — building trust, creating landmarks.\\n\\n' + link + '\\n\\n🎥';
  var forceTpl = isLeadForm && !isInbound;
  var tplName = String($env.AIREN_WA_TPL_LEAD_INTRO || 'airen_intro_1').trim();
  function tplSanitize(v){{ return String(v==null?'':v).replace(/[\\t\\r\\n]+/g,' ').replace(/ {{3,}}/g,'  ').trim().substring(0,1024); }}
  var tplLang = String($env.INTERAKT_TEMPLATE_LANG || 'en').trim();

  if (forceTpl && tplName) {{
    if (useInterakt) {{
      var cc = String($env.INTERAKT_COUNTRY_CODE || '+91').trim();
      if (!cc.startsWith('+')) cc = '+' + cc.replace(/\\D/g, '');
      var local = to;
      var ccDigits = cc.replace(/\\D/g, '');
      if (local.startsWith(ccDigits) && local.length > 10) local = local.slice(ccDigits.length);
      return {{
        countryCode: cc,
        phoneNumber: local,
        type: 'Template',
        template: {{
          name: tplName,
          languageCode: tplLang,
          bodyValues: [tplSanitize(link)]
        }}
      }};
    }}
    var langObj = {{ code: tplLang }};
    var tpl = {{
      name: tplName,
      language: langObj,
      components: [{{ type: 'body', parameters: [{{ type: 'text', text: String(link).substring(0, 1024) }}] }}]
    }};
    return {{ messaging_product: 'whatsapp', to: to, type: 'template', template: tpl }};
  }}

  if (useInterakt) {{
    var cc = String($env.INTERAKT_COUNTRY_CODE || '+91').trim();
    if (!cc.startsWith('+')) cc = '+' + cc.replace(/\\D/g, '');
    var local = to;
    var ccDigits = cc.replace(/\\D/g, '');
    if (local.startsWith(ccDigits) && local.length > 10) local = local.slice(ccDigits.length);
    return {{ countryCode: cc, phoneNumber: local, type: 'Text', data: {{ message: body.substring(0, 4096) }} }};
  }}

  return {{ messaging_product: 'whatsapp', to: to, type: 'text', text: {{ body: body, preview_url: true }} }};
}})() }}}}"""

    node["parameters"]["jsonBody"] = expr
    return True


def patch_send_whatsapp_to_lead(node: dict[str, Any]) -> bool:
    body = node.get("parameters", {}).get("jsonBody", "")
    if not body:
        return False

    # Fix literal unescaped newlines inside string returns
    fixed = body.replace(
        "return ('Aapne Airen Group ka form bhara — dhanyavaad!\nHamare active projects:\n1) Airen Woodlands\n2) Akashneem Palms\n3) Akashneem Vara\n4) Keshav Park Ext\n5) Safal Garden City\n6) Safal Repose\n7) Safal Vrindavan\n8) Sumeru Hills\n\nJis project par brochure ya site visit chahiye, project ka naam reply karein (jaise Safal Vrindavan / Woodlands / Sumeru).').substring(0,1024);",
        "return ('Aapne Airen Group ka form bhara — dhanyavaad!\\nHamare active projects:\\n1) Airen Woodlands\\n2) Akashneem Palms\\n3) Akashneem Vara\\n4) Keshav Park Ext\\n5) Safal Garden City\\n6) Safal Repose\\n7) Safal Vrindavan\\n8) Sumeru Hills\\n\\nJis project par brochure ya site visit chahiye, project ka naam reply karein (jaise Safal Vrindavan / Woodlands / Sumeru).').substring(0,1024);"
    )
    fixed = fixed.replace(
        "1) Airen Woodlands — Pricing on request\n2) Akashneem Palms — Pricing on request\n3) Akashneem Vara — Pricing on request\n4) Keshav Park Ext — Pricing on request\n5) Safal Garden City — Pricing on request\n6) Safal Repose — Pricing on request\n7) Safal Vrindavan — Pricing on request\n8) Sumeru Hills — Pricing on request",
        "1) Airen Woodlands — Pricing on request\\n2) Akashneem Palms — Pricing on request\\n3) Akashneem Vara — Pricing on request\\n4) Keshav Park Ext — Pricing on request\\n5) Safal Garden City — Pricing on request\\n6) Safal Repose — Pricing on request\\n7) Safal Vrindavan — Pricing on request\\n8) Sumeru Hills — Pricing on request"
    )

    if fixed != body:
        node["parameters"]["jsonBody"] = fixed
        return True
    return False


def patch_workflow(wf: dict[str, Any]) -> tuple[dict[str, Any], list[str]]:
    patched = []
    nodes = {n["name"]: n for n in wf.get("nodes", [])}

    if patch_persist_lead(nodes):
        patched.append("Persist Lead - Supabase / Prep Persist Lead Request")
    if "Budget Matcher" in nodes and patch_budget_matcher(nodes["Budget Matcher"]):
        patched.append("Budget Matcher")
    if "Send Intro Video Link" in nodes and patch_send_intro_video_link(nodes["Send Intro Video Link"]):
        patched.append("Send Intro Video Link")
    if "Send WhatsApp to Lead" in nodes and patch_send_whatsapp_to_lead(nodes["Send WhatsApp to Lead"]):
        patched.append("Send WhatsApp to Lead")

    return wf, patched


def main() -> None:
    parser = argparse.ArgumentParser(description="Patch dynamic Airen Intro Video template (airen_intro_1)")
    parser.add_argument("--deploy", action="store_true", help="Deploy changes to live n8n")
    parser.add_argument("--file", help="Local file to patch")
    args = parser.parse_args()

    env = load_env()
    base = env.get("N8N_BASE_URL", "https://n8n.ivvlin.com").rstrip("/")
    api_key = env.get("N8N_API_KEY", "")

    if args.file:
        p = Path(args.file)
        wf = json.loads(p.read_text(encoding="utf-8"))
        _, patched = patch_workflow(wf)
        p.write_text(json.dumps(wf, indent=2), encoding="utf-8")
        print(f"Patched {len(patched)} nodes in {args.file}: {patched}")
        return

    if not base or not api_key:
        raise SystemExit("Need N8N_BASE_URL and N8N_API_KEY in .env.local")

    wid = AIREN_WORKFLOW_ID
    url = f"{base}/api/v1/workflows/{wid}"
    print(f"\n--- Fetching Airen workflow {wid} ---")
    wf = request_json(url, api_key=api_key)
    print(f"Workflow: {wf.get('name')} | Nodes: {len(wf.get('nodes', []))}")

    _, patched = patch_workflow(wf)
    print(f"Patched {len(patched)} nodes: {patched}")

    if args.deploy:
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
