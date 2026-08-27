#!/usr/bin/env python3
"""Guarantee project map and specialist details on every site-visit-intent reply."""
from __future__ import annotations

import json
import sys
from pathlib import Path

MARKER = "[ivvlyn] visit bundle asset fallback v1"
NEEDLE = "  let effectiveLead = activeSlug ? applyProjectAssetsToLead(lead, activeSlug) : lead || {};"
INSERT = '''  let effectiveLead = activeSlug ? applyProjectAssetsToLead(lead, activeSlug) : lead || {};
  // [ivvlyn] visit bundle asset fallback v1
  // The reply can name only an address, so retain the lead's project as a
  // deterministic fallback before adding the visit location/contact bundle.
  const __visitAssetSlug = activeSlug || inferProjectSlugFromHayFull(
    String(lead?.primary_project_name || "") + " " +
    String(lead?.property_interest || "") + " " +
    String(lead?.ad_project || ""),
  );
  if (__visitAssetSlug) effectiveLead = applyProjectAssetsToLead(effectiveLead, __visitAssetSlug);'''


def patch(workflow: dict) -> dict:
    for node in workflow.get("nodes", []):
        if node.get("name") != "Parse Enhanced Reply":
            continue
        params = node.setdefault("parameters", {})
        code = params.get("jsCode")
        if not isinstance(code, str):
            raise SystemExit("Parse Enhanced Reply has no JavaScript")
        if MARKER not in code:
            if NEEDLE not in code:
                raise SystemExit("Visit bundle fallback insertion point not found")
            code = code.replace(NEEDLE, INSERT, 1)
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
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/vaani-live.json")
    print(json.dumps(slim(patch(json.loads(src.read_text(encoding="utf-8"))))))
