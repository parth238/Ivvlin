#!/usr/bin/env python3
"""Keep explicit price/location/visit-slot messages out of generic acknowledgement paths."""
from __future__ import annotations

import json
import sys
from pathlib import Path

MARKER = "[ivvlyn] inbound intent priority v1"
NEEDLE = '''function isExplicitCustomerRequest(inbound) {
  const t = String(inbound || "").toLowerCase();
  if (!t) return false;
  return (
    /\\b(brochure|broucer|broucher|brochur|pdf|pamphlet)\\b/.test(t) ||'''
REPLACEMENT = '''function isExplicitCustomerRequest(inbound) {
  const t = String(inbound || "").toLowerCase();
  if (!t) return false;
  // [ivvlyn] inbound intent priority v1
  // Price, map and appointment questions must never degrade to a generic
  // acknowledgement merely because the previous assistant turn mentioned a visit.
  if (wantsPricingInquiry(t) || /(?:लोकेशन|स्थान|मैप|नक्शा)/.test(t) || /\\b(site\\s*visit|visit)\\b/.test(t)) return true;
  return (
    /\\b(brochure|broucer|broucher|brochur|pdf|pamphlet)\\b/.test(t) ||'''
VISIT_NEEDLE = "const __ivvLiveInbound = parseInboundDisplay(lead?.message_body || lead?.message || '');"
VISIT_REPLACEMENT = '''const __ivvLiveInbound = parseInboundDisplay(lead?.message_body || lead?.message || '');
// A deadline/range is not a confirmed appointment. Ask for a concrete slot and
// let the site-visit writer create a dashboard record only after confirmation.
function ivvVisitNeedsExactSlot(inbound) {
  const s = String(inbound || '').toLowerCase();
  return /\\bsite\\s*visit\\b/.test(s) && /\\b(tak|until|before|possible|ho sakti|ho sakta)\\b/.test(s);
}
function ivvAskForVisitSlot(inbound) {
  const date = (String(inbound || '').match(/\\b\\d{1,2}\\s*(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b/i) || [])[0] || '';
  return `Bilkul, ${date ? `${date} tak` : 'is period mein'} visit possible hai. Exact booking ke liye kaunsi date aur kis time aap convenient rahenge? Main slot confirm karke dashboard mein add kar dungi.`;
}
if (ivvVisitNeedsExactSlot(__ivvLiveInbound)) text = ivvAskForVisitSlot(__ivvLiveInbound);'''


def patch(workflow):
    for node in workflow.get("nodes", []):
        if node.get("name") != "Parse Enhanced Reply":
            continue
        code = node.setdefault("parameters", {}).get("jsCode")
        if not isinstance(code, str):
            raise SystemExit("Parse Enhanced Reply has no JavaScript")
        if MARKER not in code:
            if NEEDLE not in code or VISIT_NEEDLE not in code:
                raise SystemExit("intent-priority insertion point not found")
            code = code.replace(NEEDLE, REPLACEMENT, 1).replace(VISIT_NEEDLE, VISIT_REPLACEMENT, 1)
        node["parameters"]["jsCode"] = code
        return workflow
    raise SystemExit("Parse Enhanced Reply node not found")


def slim(workflow):
    return {"name": workflow["name"], "nodes": workflow["nodes"], "connections": workflow.get("connections", {}), "staticData": workflow.get("staticData"), "settings": {"executionOrder": (workflow.get("settings") or {}).get("executionOrder", "v1")}}


if __name__ == "__main__":
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/vaani-live.json")
    print(json.dumps(slim(patch(json.loads(source.read_text(encoding="utf-8"))))))
