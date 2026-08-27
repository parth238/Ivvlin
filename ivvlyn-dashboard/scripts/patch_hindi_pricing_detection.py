#!/usr/bin/env python3
"""Recognise Hindi/Devanagari pricing questions in the Vaani reply parser."""

from __future__ import annotations

import json
import sys
from pathlib import Path

OLD = """    ) || /\\b(price\\s*range|rate\\s*list|costing)\\b/.test(t)"""
NEW = """    ) || /\\b(price\\s*range|rate\\s*list|costing)\\b/.test(t) ||
      /(?:रेट|रेट्स|कीमत|दाम|मूल्य|प्राइस|प्राइसिंग)/.test(t)"""


def patch(workflow: dict) -> dict:
    for node in workflow.get("nodes", []):
        if node.get("name") != "Parse Enhanced Reply":
            continue
        params = node.setdefault("parameters", {})
        code = params.get("jsCode")
        if not isinstance(code, str):
            raise SystemExit("Parse Enhanced Reply has no JavaScript")
        if "रेट्स|कीमत|दाम|मूल्य" not in code:
            if OLD not in code:
                raise SystemExit("Hindi pricing insertion point not found")
            code = code.replace(OLD, NEW, 1)
        params["jsCode"] = code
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
