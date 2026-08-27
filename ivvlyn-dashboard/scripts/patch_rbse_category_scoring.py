#!/usr/bin/env python3
"""Keep n8n reply scoring aligned with the dashboard's category/temperature rules."""

from __future__ import annotations

import json
import sys
from pathlib import Path

MARKER = "[ivvlyn] deterministic category scoring v1"
NEEDLE = "  const signals = lead.signals || {};"
INSERT = '''  const signals = lead.signals || {};
  // [ivvlyn] deterministic category scoring v1
  // Button/list replies such as \"Commercial Projects\" are often classified by
  // Claude as intent=other. They are nevertheless an explicit configuration
  // preference and must advance the lead.
  const __scoreText = String(lead.message_body || lead.text || '').trim().toLowerCase();
  if (/^(?:commercial|residential)(?:\\s+projects?)?$/.test(__scoreText)) {
    signals.configuration_shared = true;
  }
  if (/^\\d\\s*(?:bhk|b\\.h\\.k\\.)$/.test(__scoreText)) {
    signals.configuration_shared = true;
  }
  if (/\\b(rate|rates|pricing|price|cost|kitna|kitne\\s+mein|kitne\\s+ka|rupees|rs\\.?|per\\s*sq\\s*ft)\\b/.test(__scoreText) ||
      /(?:रेट|रेट्स|कीमत|दाम|मूल्य|प्राइस|प्राइसिंग)/.test(__scoreText)) {
    signals.price_asked = true;
  }'''

PRICE_APPEND = '''
  if (/\\b(rate|rates|pricing|price|cost|kitna|kitne\\s+mein|kitne\\s+ka|rupees|rs\\.?|per\\s*sq\\s*ft)\\b/.test(__scoreText) ||
      /(?:रेट|रेट्स|कीमत|दाम|मूल्य|प्राइस|प्राइसिंग)/.test(__scoreText)) {
    signals.price_asked = true;
  }'''

HIGH_INTENT_MARKER = "[ivvlyn] specific-unit hot intent v1"
HIGH_INTENT_INSERT = '''  // [ivvlyn] specific-unit hot intent v1
  // A precise commercial unit selection (for example, "showroom 1125 sft")
  // is buying intent, not a generic configuration answer.
  if (/\\b(showroom|shop|office|retail)\\b/.test(__scoreText) &&
      /\\b\\d{2,5}\\s*(?:sq\\.?\\s*ft|sqft|sft)\\b/.test(__scoreText)) {
    signals.configuration_shared = true;
    signals.high_intent_unit_selected = true;
  }
  if (/\\b(site\\s*visit|visit\\s*(?:arrange|book|schedule|kar|fix)|(?:arrange|book|schedule|fix)\\s*(?:a\\s*)?site\\s*visit)\\b/i.test(__scoreText)) {
    signals.site_visit_requested = true;
  }
'''


def patch(workflow: dict) -> dict:
    for node in workflow.get("nodes", []):
        if node.get("name") != "Rule-Based Scoring Engine":
            continue
        params = node.setdefault("parameters", {})
        code = params.get("jsCode")
        if not isinstance(code, str):
            raise SystemExit("Rule-Based Scoring Engine has no JavaScript")
        if MARKER not in code:
            if NEEDLE not in code:
                raise SystemExit("Category scoring insertion point not found")
            code = code.replace(NEEDLE, INSERT, 1)
        if "signals.price_asked = true" not in code:
            anchor = "  if (/^\\d\\s*(?:bhk|b\\.h\\.k\\.)$/.test(__scoreText)) {\n    signals.configuration_shared = true;\n  }"
            if anchor not in code:
                raise SystemExit("Pricing scoring insertion point not found")
            code = code.replace(anchor, anchor + PRICE_APPEND, 1)
        if HIGH_INTENT_MARKER not in code:
            anchor = "  let score = Number(lead.current_score || lead.score || 25);"
            if anchor not in code:
                raise SystemExit("High-intent scoring insertion point not found")
            code = code.replace(anchor, HIGH_INTENT_INSERT + "\n" + anchor, 1)
        if "signals.high_intent_unit_selected) score = Math.max(score, 70);" not in code:
            anchor = "    if (signals.site_visit_requested) score += 35;"
            if anchor not in code:
                raise SystemExit("High-intent score floor insertion point not found")
            code = code.replace(
                anchor,
                anchor + "\n    if (signals.high_intent_unit_selected) score = Math.max(score, 70);",
                1,
            )
        code = code.replace("else if (score >= 40) status = 'warm';", "else if (score >= 30) status = 'warm';")
        params["jsCode"] = code
        return workflow
    raise SystemExit("Rule-Based Scoring Engine node not found")


def slim(workflow: dict) -> dict:
    return {
        "name": workflow["name"],
        "nodes": workflow["nodes"],
        "connections": workflow.get("connections", {}),
        "staticData": workflow.get("staticData"),
        "settings": {"executionOrder": (workflow.get("settings") or {}).get("executionOrder", "v1")},
    }


if __name__ == "__main__":
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/vaani-live.json")
    workflow = json.loads(src.read_text(encoding="utf-8"))
    print(json.dumps(slim(patch(workflow))))
