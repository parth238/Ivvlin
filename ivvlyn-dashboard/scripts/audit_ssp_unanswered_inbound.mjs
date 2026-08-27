#!/usr/bin/env node
/**
 * Live, read-only SSP reply-SLA audit.
 *
 * A lead needs attention when its newest customer message is later than
 * Vaani's newest recorded response.  Human-owned/DND/closed leads are listed
 * separately: they must be handled by the owner, not auto-replied to.
 *
 * Usage: node scripts/audit_ssp_unanswered_inbound.mjs [--max-age-minutes 5]
 */
import { createClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
for (const line of existsSync(resolve(root, ".env.local")) ? readFileSync(resolve(root, ".env.local"), "utf8").split("\n") : []) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) continue;
  const at = trimmed.indexOf("=");
  if (at > 0 && !process.env[trimmed.slice(0, at).trim()]) {
    process.env[trimmed.slice(0, at).trim()] = trimmed.slice(at + 1).trim().replace(/^['"]|['"]$/g, "");
  }
}

const SSP_CLIENT_ID = "370d4053-be24-4368-8f8b-68d8d9da4b03";
const maxAgeMinutes = Number(process.argv.find((arg) => arg.startsWith("--max-age-minutes="))?.split("=")[1] ?? 5);
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const fields = "id,lead_id:ivvlin_lead_id,name,phone,mode,dnd,stage,inbox_status,last_customer_message_at,last_agent_response_at,last_reply_at,primary_project_name";

const isStopped = (lead) => {
  const stage = String(lead.stage || "").toLowerCase();
  return Boolean(lead.dnd) || String(lead.mode || "").toLowerCase() === "human" || /closed|lost/.test(stage);
};

const rows = [];
for (let offset = 0; ; offset += 1000) {
  const { data, error } = await db.from("leads").select(fields).eq("client_id", SSP_CLIENT_ID).range(offset, offset + 999);
  if (error) throw error;
  rows.push(...data);
  if (data.length < 1000) break;
}

const now = Date.now();
const pending = rows
  .filter((lead) => lead.last_customer_message_at)
  .map((lead) => ({ ...lead, customerAt: Date.parse(lead.last_customer_message_at), agentAt: Date.parse(lead.last_agent_response_at || lead.last_reply_at || 0) }))
  .filter((lead) => Number.isFinite(lead.customerAt) && lead.customerAt > lead.agentAt)
  .map((lead) => ({ ...lead, ageMinutes: Math.floor((now - lead.customerAt) / 60000) }))
  .filter((lead) => lead.ageMinutes >= maxAgeMinutes)
  .sort((a, b) => b.customerAt - a.customerAt);

const ai = pending.filter((lead) => !isStopped(lead));
const owned = pending.filter(isStopped);
console.log(JSON.stringify({
  checked_at: new Date().toISOString(),
  client_id: SSP_CLIENT_ID,
  leads_scanned: rows.length,
  response_sla_minutes: maxAgeMinutes,
  ai_reply_overdue: ai.length,
  human_or_stopped_pending: owned.length,
  ai_reply_overdue_leads: ai.map(({ id, ...lead }) => lead),
  human_or_stopped_pending_leads: owned.map(({ id, ...lead }) => lead),
}, null, 2));
process.exit(ai.length ? 2 : 0);
