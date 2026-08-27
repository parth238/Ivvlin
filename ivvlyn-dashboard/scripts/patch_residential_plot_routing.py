#!/usr/bin/env python3
"""Install deterministic residential-menu and plot qualification routing in Vaani."""

from __future__ import annotations

import json
import sys
from pathlib import Path

MARKER = "[ivvlyn] residential and plot routing v1"
NO_PRICE_NEEDLE = """  if (lang === \"hi\") {
    return `${who}, कीमत फ्लोर, फेसिंग, साइज, मौजूदा ऑफर्स और उपलब्धता के अनुसार बदलती है।\\n\\nआप 2 BHK, 3 BHK या 4 BHK में क्या देख रहे हैं? आपकी पसंद के अनुसार सही विकल्प बताती हूँ।`;
  }
  if (lang === \"en\") {
    return `${who}, pricing varies with the floor, facing, size, current offers and live availability at ${display}.\\n\\nAre you looking for a 2 BHK, 3 BHK or 4 BHK? I’ll guide you for the right configuration.`;
  }
  return `${who}, pricing floor, facing, size, current offers aur live availability ke hisaab se vary karti hai.\\n\\nAap 2 BHK, 3 BHK ya 4 BHK mein kya dekh rahe hain? Aapki preference ke hisaab se sahi option guide karti hoon.`;
}"""
NO_PRICE_REPLACEMENT = """  // [ivvlyn] residential and plot routing v1
  const asksForPlot = /\\bplot(?:s)?\\b/i.test(inbound) || /(?:प्लॉट|प्लाट)/.test(inbound);
  if (asksForPlot) {
    if (lang === \"hi\") return `${who}, कीमत साइज, लोकेशन, मौजूदा ऑफर्स और उपलब्धता के अनुसार बदलती है।\\n\\nआप प्लॉट देख रहे हैं—कितने sq ft का प्लॉट और approximate budget चाहिए? उसी हिसाब से सही विकल्प बताती हूँ।`;
    if (lang === \"en\") return `${who}, pricing varies with plot size, location, current offers and live availability at ${display}.\\n\\nSince you are looking for a plot, what plot size and approximate budget do you have in mind? I’ll guide you to the right option.`;
    return `${who}, pricing plot size, location, current offers aur live availability ke hisaab se vary karti hai.\\n\\nAap plot dekh rahe hain—kitne sq ft ka plot aur approximate budget chahiye? Usi hisaab se sahi option guide karti hoon.`;
  }
  if (lang === \"hi\") return `${who}, कीमत फ्लोर, फेसिंग, साइज, मौजूदा ऑफर्स और उपलब्धता के अनुसार बदलती है।\\n\\nआप 2 BHK, 3 BHK या 4 BHK, या प्लॉट में क्या देख रहे हैं? आपकी पसंद के अनुसार सही विकल्प बताती हूँ।`;
  if (lang === \"en\") return `${who}, pricing varies with the floor, facing, size, current offers and live availability at ${display}.\\n\\nAre you looking for a 2 BHK, 3 BHK or 4 BHK, or a plot? I’ll guide you to the right option.`;
  return `${who}, pricing floor, facing, size, current offers aur live availability ke hisaab se vary karti hai.\\n\\nAap 2 BHK, 3 BHK ya 4 BHK, ya plot mein kya dekh rahe hain? Aapki preference ke hisaab se sahi option guide karti hoon.`;
}

function isResidentialProjectSelection(inbound) {
  return /^(?:residential\\s+projects?|residential|रेसिडेंशियल(?:\\s+प्रोजेक्ट्स?)?)$/i.test(String(inbound || \"\").trim());
}

function buildResidentialProjectRecommendation(lead) {
  const who = toDisplayName(lead?.name) || \"aap\";
  const current = String(lead?.primary_project_name || \"\").toLowerCase();
  const opening = /one\\s*street|lig\\s*square/.test(current)
    ? \"Singapore One Street commercial project hai, isliye residential requirement ke liye yeh right fit nahi hoga.\"
    : \"Residential requirement ke liye hamare suitable options yeh hain.\";
  return `${who}, ${opening}\\n\\n*Singapore Marina* — Vijay Nagar mein premium residential apartments.\\n*Singapore Miracle* — Navlakha mein residential flats ke saath mixed-use project.\\n\\nAap flat dekh rahe hain ya plot? Flat ke liye 2/3/4 BHK aur plot ke liye required size bata dijiye—main right project recommend kar dungi.`;
}"""
PIPELINE_NEEDLE = """const inboundDisplay = parseInboundDisplay(lead?.message_body || lead?.message || \"\");
if (!handledOrganicGreeting && !String(text || \"\").trim()) {"""
PIPELINE_REPLACEMENT = """const inboundDisplay = parseInboundDisplay(lead?.message_body || lead?.message || \"\");
if (!handledOrganicGreeting && isResidentialProjectSelection(inboundDisplay)) {
  text = buildResidentialProjectRecommendation(lead);
}
if (!handledOrganicGreeting && !String(text || \"\").trim()) {"""


def patch(workflow: dict) -> dict:
    for node in workflow.get("nodes", []):
        if node.get("name") != "Parse Enhanced Reply":
            continue
        code = node.setdefault("parameters", {}).get("jsCode")
        if not isinstance(code, str):
            raise SystemExit("Parse Enhanced Reply has no JavaScript")
        if MARKER not in code:
            if NO_PRICE_NEEDLE not in code or PIPELINE_NEEDLE not in code:
                raise SystemExit("Residential/plot insertion point not found")
            code = code.replace(NO_PRICE_NEEDLE, NO_PRICE_REPLACEMENT, 1)
            code = code.replace(PIPELINE_NEEDLE, PIPELINE_REPLACEMENT, 1)
        node["parameters"]["jsCode"] = code
        return workflow
    raise SystemExit("Parse Enhanced Reply node not found")


def slim(workflow: dict) -> dict:
    return {
        "name": workflow["name"],
        "nodes": workflow["nodes"],
        "connections": workflow.get("connections", {}),
        "staticData": workflow.get("staticData"),
        "settings": {"executionOrder": (workflow.get("settings") or {}).get("executionOrder", "v1")},
    }


if __name__ == "__main__":
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/vaani-live.json")
    print(json.dumps(slim(patch(json.loads(source.read_text(encoding="utf-8"))))))
