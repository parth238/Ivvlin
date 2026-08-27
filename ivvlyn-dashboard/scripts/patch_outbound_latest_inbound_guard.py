#!/usr/bin/env python3
"""Debounce rapid inbound WhatsApp bursts so only the latest intent receives a reply."""
from __future__ import annotations

import json
import sys
from pathlib import Path

MARKER = "[ivvlyn] latest inbound debounce v1"
NEEDLE = """const leadDnd = lead.dnd === true || String(lead.dnd).toLowerCase() === 'true';"""
INSERT = """// [ivvlyn] latest inbound debounce v1
// WhatsApp can deliver a short burst (for example rate → form payload → location).
// Wait briefly, then answer only if this provider message is still the newest
// customer message for the lead. This avoids three conflicting replies.
async function isSupersededByNewerInbound(leadId, eventId) {
  const expected = String(eventId || '').replace(/^inbound:wa:/, '').trim();
  if (!leadId || !expected) return false;
  await new Promise((resolve) => setTimeout(resolve, 10000));
  const supabaseUrl = String($env.SUPABASE_URL || '').replace(/\\/$/, '');
  const key = $env.SUPABASE_SERVICE_KEY || $env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !key) return false;
  try {
    const rows = await this.helpers.httpRequest({
      method: 'GET',
      url: `${supabaseUrl}/rest/v1/messages?lead_id=eq.${encodeURIComponent(leadId)}&sender_type=eq.lead&order=created_at.desc&limit=1&select=provider_message_id`,
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    const row = Array.isArray(rows) ? rows[0] || {} : rows || {};
    const latest = String(row.provider_message_id || '').trim();
    return !!latest && latest !== expected;
  } catch (e) {
    return false; // fail open for a genuine customer message
  }
}

if (await isSupersededByNewerInbound.call(this, leadUuid, inboundEventId)) {
  return [{ json: { ...lead, id: leadUuid, reply_text: replyText, outbound_cooldown_skip: true, cooldown_reason: 'superseded_by_newer_inbound' } }];
}

const leadDnd = lead.dnd === true || String(lead.dnd).toLowerCase() === 'true';"""


def patch(workflow):
    for node in workflow.get("nodes", []):
        if node.get("name") != "Outbound Cooldown Guard":
            continue
        code = node.setdefault("parameters", {}).get("jsCode")
        if not isinstance(code, str):
            raise SystemExit("Outbound Cooldown Guard has no JavaScript")
        if MARKER not in code:
            if NEEDLE not in code:
                raise SystemExit("debounce insertion point not found")
            code = code.replace(NEEDLE, INSERT, 1)
        node["parameters"]["jsCode"] = code
        return workflow
    raise SystemExit("Outbound Cooldown Guard node not found")


def slim(workflow):
    return {"name": workflow["name"], "nodes": workflow["nodes"], "connections": workflow.get("connections", {}), "staticData": workflow.get("staticData"), "settings": {"executionOrder": (workflow.get("settings") or {}).get("executionOrder", "v1")}}


if __name__ == "__main__":
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/vaani-live.json")
    print(json.dumps(slim(patch(json.loads(source.read_text(encoding="utf-8"))))))
