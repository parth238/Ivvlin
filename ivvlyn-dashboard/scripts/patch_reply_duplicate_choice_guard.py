#!/usr/bin/env python3
"""Prevent valid reply choices from being suppressed as duplicate messages."""

from __future__ import annotations

import json
import sys
from pathlib import Path


OLD = """      : assistantBetween.length > 0;"""
NEW = """      // Only suppress an ordinary reply when it is an exact repeat. A shorter
      // follow-up choice (for example, \"Residential\" after \"Residential Projects\")
      // is a valid answer to Vaani's latest question and must be sent onward.
      : key === prevKey && assistantBetween.length > 0;"""


def patch(workflow: dict) -> dict:
    for node in workflow.get("nodes", []):
        if node.get("name") != "Parse Enhanced Reply":
            continue
        params = node.setdefault("parameters", {})
        code = params.get("jsCode")
        if not isinstance(code, str):
            raise SystemExit("Parse Enhanced Reply has no JavaScript")
        if NEW in code:
            return workflow
        if OLD not in code:
            raise SystemExit("Duplicate-reply guard insertion point not found")
        params["jsCode"] = code.replace(OLD, NEW, 1)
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
    workflow = json.loads(source.read_text(encoding="utf-8"))
    print(json.dumps(slim(patch(workflow))))
