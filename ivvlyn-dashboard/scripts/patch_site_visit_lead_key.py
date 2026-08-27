#!/usr/bin/env python3
"""Resolve UUID workflow lead keys to the public L-xxxxxx key required by site_visits."""
from __future__ import annotations

import json
import sys
from pathlib import Path

MARKER = "[ivvlyn] site visit public lead key v1"
KEY_NEEDLE = "const leadKey = String(st.lead_id || st.id || '').trim();\nif (!leadKey) throw new Error('site_visit_missing_lead_id');"
KEY_REPLACEMENT = "let leadKey = String(st.lead_id || st.id || '').trim();"
HTTP_NEEDLE = "async function http(opts) {\n  return await this.helpers.httpRequest({ ...opts, json: true });\n}"
HTTP_REPLACEMENT = '''async function http(opts) {
  return await this.helpers.httpRequest({ ...opts, json: true });
}

// [ivvlyn] site visit public lead key v1
// Conversations use the UUID internally; site_visits is correctly keyed by the
// human-facing leads.lead_id value (for example L-193703).
if (!leadKey) throw new Error('site_visit_missing_lead_id');
if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(leadKey)) {
  const resolved = await http.call(this, {
    method: 'GET',
    url: `${supabaseUrl}/rest/v1/leads?id=eq.${encodeURIComponent(leadKey)}&select=lead_id&limit=1`,
    headers: hdr,
  });
  const row = Array.isArray(resolved) ? resolved[0] : null;
  const publicLeadId = String(row?.lead_id || '').trim();
  if (!publicLeadId) throw new Error('site_visit_public_lead_id_not_found');
  leadKey = publicLeadId;
}'''


def patch(workflow: dict) -> dict:
    for node in workflow.get("nodes", []):
        if node.get("name") != "Create Site Visit Record":
            continue
        code = node.setdefault("parameters", {}).get("jsCode", "")
        if MARKER not in code:
            if KEY_NEEDLE not in code or HTTP_NEEDLE not in code:
                raise SystemExit("Site-visit lead key insertion point not found")
            code = code.replace(KEY_NEEDLE, KEY_REPLACEMENT, 1)
            code = code.replace(HTTP_NEEDLE, HTTP_REPLACEMENT, 1)
            node["parameters"]["jsCode"] = code
        return workflow
    raise SystemExit("Create Site Visit Record node not found")


def slim(workflow: dict) -> dict:
    return {"name": workflow["name"], "nodes": workflow["nodes"], "connections": workflow.get("connections", {}),
            "staticData": workflow.get("staticData"), "settings": {"executionOrder": (workflow.get("settings") or {}).get("executionOrder", "v1")}}


if __name__ == "__main__":
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/vaani-live.json")
    print(json.dumps(slim(patch(json.loads(src.read_text(encoding="utf-8"))))))
