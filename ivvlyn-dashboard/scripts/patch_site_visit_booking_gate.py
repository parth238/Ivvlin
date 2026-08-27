#!/usr/bin/env python3
"""Require an explicit, scheduled confirmation before Vaani books a site visit."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any


MARKER = "// [ivvlyn] confirmed site visit booking gate v2-callback-safe"
BOOKING_GATE = f"""{MARKER}
// A price/rate enquiry can mention a future visit ("rate batao, phir book karenge")
// but is not a booking. Do not rely only on the model's intent flag here.
const __visitMessage = String(lead.message_body || lead.message || '').trim();
// A callback time ("call me at 5", "callback at 5") is never a site-visit
// time.  The model may classify it as an appointment, so block it here before
// any stage transition or record creation can happen.
const __callbackOnly = /\b(?:callback|call\s*(?:me|back|kar|karo)|phone\s*(?:kar|karo)|baat\s*kar)\b/i.test(__visitMessage)
  && !/\b(?:site\s*visit|visit|site\s*par|property\s*dekh)\b/i.test(__visitMessage);
const __conditionalVisit = /\\b(?:if|agar|pehle|first|phir|then|baad\\s*mein|rate\\s*(?:bata|bataye|share)|price\\s*(?:bata|bataye|share))\\b/i.test(__visitMessage)
  && /\\b(?:visit|site)\\b/i.test(__visitMessage);
const __explicitVisitCommitment = /\\b(?:site\\s*visit|visit)\\b[\\s\\S]{{0,80}}\\b(?:book|booking|schedule|confirm|fix|karna\\s*hai|karenge|karna)\\b|\\b(?:book|booking|schedule|confirm|fix)\\b[\\s\\S]{{0,80}}\\b(?:site\\s*visit|visit)\\b/i.test(__visitMessage);
const __visitDay = /\\b(?:today|tomorrow|day after tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|aaj|kal|parso|somwar|mangalwar|budhwar|guruwar|shukrwar|shanivar|ravivar|\\d{{1,2}}(?:st|nd|rd|th)?\\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))\\b/i.test(__visitMessage);
const __visitTime = /\\b(?:[01]?\\d|2[0-3])(?::[0-5]\\d)?\\s*(?:am|pm|baje|baj)\\b/i.test(__visitMessage);
const __confirmedVisitWithSchedule = !__callbackOnly && !__conditionalVisit && __explicitVisitCommitment && __visitDay && __visitTime;

if (__confirmedVisitWithSchedule && nextStage !== 'blocked' && nextStage !== 'lost') {{
  nextStage = 'site_visit_booked';
}} else if (signals.site_visit_requested && !__callbackOnly && !__conditionalVisit && nextStage !== 'blocked' && nextStage !== 'lost') {{
  // Interest in a visit is a qualification signal only. Collect day/time before booking.
  nextStage = currentStage === 'visit_time_collected' ? 'visit_time_collected' : 'visit_day_collected';
}}

"""


def patch_site_visit_booking_gate(workflow: dict[str, Any]) -> dict[str, Any]:
    for node in workflow.get("nodes", []):
        if node.get("name") == "Stage Calculator":
            code = (node.get("parameters") or {}).get("jsCode") or ""
            code = re.sub(
                r"// \[ivvlyn\] fast-path site visit booked v?\d*.*?(?=// Fast-path site visit|// brochure_sent)",
                "",
                code,
                flags=re.DOTALL,
            )
            code = re.sub(
                r"// Fast-path site visit.*?(?=// brochure_sent)",
                "",
                code,
                flags=re.DOTALL,
            )
            # Historical stage transitions auto-booked on the next unrelated message.
            code = code.replace(
                "} else if (currentStage === 'visit_day_collected') {\n"
                "  nextStage = 'visit_time_collected';\n"
                "} else if (currentStage === 'visit_time_collected') {\n"
                "  nextStage = 'site_visit_booked';\n"
                "}",
                "} else if (currentStage === 'visit_day_collected') {\n"
                "  nextStage = 'visit_day_collected';\n"
                "} else if (currentStage === 'visit_time_collected') {\n"
                "  nextStage = 'visit_time_collected';\n"
                "}",
            )
            if MARKER not in code:
                needle = "// brochure_sent must reflect"
                if needle not in code:
                    raise SystemExit("Stage Calculator booking insertion point not found")
                code = code.replace(needle, BOOKING_GATE + needle, 1)
            node.setdefault("parameters", {})["jsCode"] = code

        if node.get("name") == "Claude - Extract Signals":
            params = (((node.get("parameters") or {}).get("bodyParameters") or {}).get("parameters")) or []
            for param in params:
                if param.get("name") == "messages":
                    value = str(param.get("value") or "")
                    if "[ivvlyn] conditional visit intent guard v1" not in value:
                        param["value"] = value + (
                            "\\n\\n[ivvlyn] conditional visit intent guard v1: A site visit is requested only when "
                            "the customer explicitly wants to schedule or confirm one now. Conditional or future "
                            "statements are NOT site_visit_requested and must use price_query/nurture instead — "
                            "for example: 'rate bataiye toh site book karenge', 'price dekh ke visit karunga', "
                            "'if the rate works then visit'. Never set suggested_action book_visit for those messages."
                        )
                    break
            else:
                raise SystemExit("Claude - Extract Signals messages parameter not found")

    return workflow


def slim_for_put(workflow: dict[str, Any]) -> dict[str, Any]:
    return {
        "name": workflow["name"],
        "nodes": workflow["nodes"],
        "connections": workflow.get("connections"),
        "staticData": workflow.get("staticData"),
        "settings": {"executionOrder": (workflow.get("settings") or {}).get("executionOrder", "v1")},
    }


if __name__ == "__main__":
    source = Path(sys.argv[1])
    workflow = json.loads(source.read_text(encoding="utf-8"))
    print(json.dumps(slim_for_put(patch_site_visit_booking_gate(workflow))))
