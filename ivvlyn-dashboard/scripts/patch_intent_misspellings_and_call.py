#!/usr/bin/env python3
"""Close deterministic Vaani intent gaps found in live lead conversations."""
from __future__ import annotations

import json
import sys
from pathlib import Path

RBSE_MARKER = "[ivvlyn] typo budget callback intent v1"
RBSE_NEEDLE = "  let score = Number(lead.current_score || lead.score || 25);"
RBSE_INSERT = r'''  // [ivvlyn] typo budget callback intent v1
  // Common Roman-Hindi typo for rate, lowest-budget preference, explicit
  // commercial unit types, and availability for an immediate callback.
  if (/\bret(?:\s|$|batao|kya|bolo)/.test(__scoreText)) signals.price_asked = true;
  if (/\b(sabse\s*(?:kam|sasta)|lowest|cheapest|minimum\s*budget|low\s*budget)\b/.test(__scoreText) ||
      /(?:सबसे\s*(?:कम|सस्ता)|कम\s*बजट)/.test(__scoreText)) {
    signals.budget_shared = true;
    signals.positive_engagement = true;
  }
  if (/\b(showroom|showrooms|shop|shops|office|offices|retail)\b/.test(__scoreText) ||
      /(?:शोरूम|शॉप|दुकान|ऑफिस)/.test(__scoreText)) {
    signals.configuration_shared = true;
  }
  if (/\b(?:i\s*(?:am|'m)\s*)?(?:free|available)\s*(?:abhi|now|right\s*now|hu|hoon|hun)?\b/.test(__scoreText) ||
      /(?:अभी|abhi)\s*(?:भी\s*)?(?:फ्री|free|available)/.test(__scoreText)) {
    signals.callback_requested = true;
  }
'''

PARSE_MARKER = "[ivvlyn] lowest budget and available-now reply v1"
PARSE_NEEDLE = "const visitBundleTurn = isVisitDetailsBundleTurn(lead, threadNorm, text);"
PARSE_INSERT = r'''// [ivvlyn] lowest budget and available-now reply v1
function ivvLowestBudgetIntent(inbound) {
  const s = String(inbound || '').toLowerCase();
  return /\b(sabse\s*(?:kam|sasta)|lowest|cheapest|minimum\s*budget|low\s*budget)\b/.test(s) || /(?:सबसे\s*(?:कम|सस्ता)|कम\s*बजट)/.test(s);
}
function ivvAvailableForCallNow(inbound) {
  const s = String(inbound || '').toLowerCase();
  return /\b(?:i\s*(?:am|'m)\s*)?(?:free|available)\s*(?:abhi|now|right\s*now|hu|hoon|hun)?\b/.test(s) || /(?:अभी|abhi)\s*(?:भी\s*)?(?:फ्री|free|available)/.test(s);
}
function ivvLowestBudgetReply(lead) {
  const who = toDisplayName(lead?.name) || 'aap';
  const project = String(lead?.primary_project_name || lead?.property_interest || 'project').trim();
  return `Bilkul ${who}! ${project} mein lowest-budget option dekhte hain.\n\nExact availability floor, size aur live inventory par depend karti hai. Aap minimum size ya approximate budget bata dijiye—main suitable option shortlist kar dungi.`;
}
function ivvAvailableNowCallReply(lead) {
  const who = toDisplayName(lead?.name) || 'aap';
  const name = String(lead?.primary_salesperson_name || 'hamare specialist').trim();
  const phone = formatSpPhone(lead?.primary_salesperson_phone || '');
  return `Bilkul ${who}! Aap abhi free hain. ${name} se baat ke liye yeh direct number hai:\n📞 ${phone || 'Team will contact you shortly'}\n\nAap apna preferred call time bhi yahin confirm kar sakte hain.`;
}
const __ivvLiveInbound = parseInboundDisplay(lead?.message_body || lead?.message || '');
if (ivvLowestBudgetIntent(__ivvLiveInbound)) text = ivvLowestBudgetReply(lead);
if (ivvAvailableForCallNow(__ivvLiveInbound)) text = ivvAvailableNowCallReply(lead);
''' + PARSE_NEEDLE


def patch(workflow: dict) -> dict:
    saw_rbse = saw_parse = False
    for node in workflow.get("nodes", []):
        name = node.get("name")
        if name == "Rule-Based Scoring Engine":
            code = node.setdefault("parameters", {}).get("jsCode", "")
            if RBSE_MARKER not in code:
                if RBSE_NEEDLE not in code:
                    raise SystemExit("RBSE insertion point not found")
                node["parameters"]["jsCode"] = code.replace(RBSE_NEEDLE, RBSE_INSERT + "\n" + RBSE_NEEDLE, 1)
            saw_rbse = True
        if name == "Parse Enhanced Reply":
            code = node.setdefault("parameters", {}).get("jsCode", "")
            if PARSE_MARKER not in code:
                if PARSE_NEEDLE not in code:
                    raise SystemExit("Parse reply insertion point not found")
                node["parameters"]["jsCode"] = code.replace(PARSE_NEEDLE, PARSE_INSERT, 1)
            saw_parse = True
    if not saw_rbse or not saw_parse:
        raise SystemExit("Required scoring or reply node not found")
    return workflow


def slim(workflow: dict) -> dict:
    return {"name": workflow["name"], "nodes": workflow["nodes"], "connections": workflow.get("connections", {}),
            "staticData": workflow.get("staticData"), "settings": {"executionOrder": (workflow.get("settings") or {}).get("executionOrder", "v1")}}


if __name__ == "__main__":
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/vaani-live.json")
    print(json.dumps(slim(patch(json.loads(src.read_text(encoding="utf-8"))))))
