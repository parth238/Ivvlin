#!/usr/bin/env python3
"""Treat a day+time reply from an already-hot lead as a site-visit confirmation."""
from __future__ import annotations

import json
import sys
from pathlib import Path

MARKER = "[ivvlyn] scheduled reply booking context v1"
NEEDLE = "const __confirmedVisitWithSchedule = !__conditionalVisit && __explicitVisitCommitment && __visitDay && __visitTime;"
REPLACEMENT = '''// [ivvlyn] scheduled reply booking context v1
// A lead often answers Vaani's visit question with only "Sunday 12:30 PM".
// Once the lead is already highly qualified, that day+time is a confirmation,
// not an unrelated date mention.
const __scheduledReplyToVisit = !__conditionalVisit && __visitDay && __visitTime && Number(lead.score || lead.current_score || 0) >= 60;
const __confirmedVisitWithSchedule = !__conditionalVisit && __visitDay && __visitTime && (__explicitVisitCommitment || __scheduledReplyToVisit);'''


def patch(workflow: dict) -> dict:
    for node in workflow.get("nodes", []):
        if node.get("name") != "Stage Calculator":
            continue
        code = node.setdefault("parameters", {}).get("jsCode", "")
        if MARKER not in code:
            if NEEDLE not in code:
                raise SystemExit("Stage booking insertion point not found")
            node["parameters"]["jsCode"] = code.replace(NEEDLE, REPLACEMENT, 1)
        return workflow
    raise SystemExit("Stage Calculator node not found")


def slim(workflow: dict) -> dict:
    return {"name": workflow["name"], "nodes": workflow["nodes"], "connections": workflow.get("connections", {}),
            "staticData": workflow.get("staticData"), "settings": {"executionOrder": (workflow.get("settings") or {}).get("executionOrder", "v1")}}


if __name__ == "__main__":
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/vaani-live.json")
    print(json.dumps(slim(patch(json.loads(src.read_text(encoding="utf-8"))))))
