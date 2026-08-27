#!/usr/bin/env python3
"""Install one canonical source/project taxonomy at the live ingestion boundary."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

MARKER = "[ivvlyn] canonical lead taxonomy v1"
NEEDLE = """const budgetVal = clean(
  item.extracted_budget ||"""
INSERT = """// [ivvlyn] canonical lead taxonomy v1
// Store reporting labels, never raw provider/event labels.
function canonicalSource(raw) {
  const s = String(raw || '').toLowerCase().replace(/[ _-]+/g, ' ').trim();
  if (/#?zepto\b/.test(s)) return '#zepto';
  if (/ctwa|click to whatsapp/.test(s)) return 'WhatsApp CTWA';
  if (/meta|facebook|instagram|lead form|leadgen/.test(s)) return 'Meta Lead Form';
  // Interakt, First Message Shop/Showroom and generic provider events are WhatsApp.
  return 'WhatsApp';
}
function canonicalProject(...values) {
  const joined = values.map((v) => String(v || '')).join(' ').toLowerCase();
  const byForm = {
    '1690312332388156': 'Singapore Miracle', '1009602485346155': 'Singapore One Street',
    '1681127203135483': 'The Grand Virasat', '26991139973912878': 'Riyasat Mahal',
    '2444429542702159': 'Maharaja', '1621185668972803': 'Oracle City',
    '1545979390490154': 'Brokers Form',
  };
  for (const [id, name] of Object.entries(byForm)) if (joined.includes(id)) return name;
  if (/broker/.test(joined)) return 'Brokers Form';
  if (/riyasat/.test(joined)) return 'Riyasat Mahal';
  if (/maharaja|king estate/.test(joined)) return 'Maharaja';
  if (/oracle/.test(joined)) return 'Oracle City';
  if (/luxuria|british grand/.test(joined)) return 'Luxuria';
  if (/grand virasat|\\bvirasat\\b/.test(joined)) return 'The Grand Virasat';
  if (/one street|onestreet/.test(joined)) return 'Singapore One Street';
  if (/marina/.test(joined)) return 'Singapore Marina';
  if (/miracle/.test(joined)) return 'Singapore Miracle';
  return '';
}
const reportSource = canonicalSource(source);
const reportProject = canonicalProject(project, item.project_slug, item.form_id, body.form_id, message);

const budgetVal = clean(
  item.extracted_budget ||"""

def patch(workflow: dict) -> dict:
    for node in workflow.get("nodes", []):
        if node.get("name") != "Normalize Lead Data":
            continue
        code = node.setdefault("parameters", {}).get("jsCode")
        if not isinstance(code, str):
            raise SystemExit("Normalize Lead Data has no JavaScript")
        if MARKER not in code:
            if NEEDLE not in code:
                raise SystemExit("taxonomy insertion point not found")
            code = code.replace(NEEDLE, INSERT, 1)
            code = code.replace("primary_project_name: project || null,", "primary_project_name: reportProject || null,", 1)
            code = code.replace("property_interest: project || null,", "property_interest: reportProject || null,", 1)
            code = code.replace("all_sources: source,", "all_sources: reportSource,", 1)
            code = code.replace("primary_source: source,", "primary_source: reportSource,", 1)
        # Upgrade earlier taxonomy revisions that exposed additional source
        # labels. Reporting and CRM now have exactly three approved sources.
        code = re.sub(
            r"function canonicalSource\(raw\) \{.*?\n\}\nfunction canonicalProject",
            """function canonicalSource(raw) {
  const s = String(raw || '').toLowerCase().replace(/[ _-]+/g, ' ').trim();
  if (/#?zepto\b/.test(s)) return '#zepto';
  if (/ctwa|click to whatsapp/.test(s)) return 'WhatsApp CTWA';
  if (/meta|facebook|instagram|lead form|leadgen/.test(s)) return 'Meta Lead Form';
  return 'WhatsApp';
}
function canonicalProject""",
            code,
            count=1,
            flags=re.S,
        )
        node["parameters"]["jsCode"] = code
        return workflow
    raise SystemExit("Normalize Lead Data node not found")

def slim(workflow: dict) -> dict:
    return {"name": workflow["name"], "nodes": workflow["nodes"], "connections": workflow.get("connections", {}), "staticData": workflow.get("staticData"), "settings": {"executionOrder": (workflow.get("settings") or {}).get("executionOrder", "v1")}}

if __name__ == "__main__":
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/vaani-live.json")
    print(json.dumps(slim(patch(json.loads(source.read_text(encoding="utf-8"))))))
