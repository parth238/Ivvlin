#!/usr/bin/env node
/** Send exactly one approved visual first-follow-up to each eligible August SSP lead. */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";

const env = {};
for (const line of readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n")) {
  const i = line.indexOf("=");
  if (i > 0 && !line.trim().startsWith("#")) env[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^['"]|['"]$/g, "");
}
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const BASE = "https://lljcjhustpnrnozrlazd.supabase.co/storage/v1/object/public/Images%20for%20Sarthak/";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const first = (name) => String(name || "there").trim().split(/\s+/)[0] || "there";

function targetFor(lead) {
  // primary_project_name is maintained as the newest resolved project; do not
  // concatenate older interest fields or send more than one track.
  const project = String(lead.primary_project_name || lead.property_interest || lead.ad_project || "").toLowerCase();
  if (/one[ -]?street|onestreet/.test(project)) return {
    template: "ssp_hot_onestreet_1", header: BASE + "onestreet_1.png",
    values: [first(lead.name), "Singapore One Street", "Premium Commercial Space", "Selected commercial units are currently available for site visits."],
  };
  if (/miracle/.test(project)) {
    const facts = `${lead.property_category || ""} ${lead.bhk_preference || ""}`.toLowerCase();
    if (/commercial|shop|showroom|office|retail/.test(facts)) return {
      template: "ssp_hot_miracle_commercial_1", header: BASE + "miracle_1.png",
      values: [first(lead.name), "Singapore Miracle", "Commercial space enquiry"],
    };
    // No confirmed category is intentionally a single residential discovery
    // message—not both tracks. A later customer reply determines the track.
    return {
      template: "ssp_hot_miracle_residential_1_9h", header: BASE + "miracle_r1.png",
      values: [first(lead.name), "Singapore Miracle", String(lead.bhk_preference || "Premium Apartment"), "Selected premium apartments are currently available."],
    };
  }
  return null;
}

function eligible(l) {
  return !l.dnd && !l.blocked && !l.follow_up_paused && !l.cold_locked && String(l.mode || "").toLowerCase() !== "human" &&
    !/site_visit|callback|closed|lost/.test(String(l.stage || "").toLowerCase()) && !l.last_reply_at && !l.last_customer_message_at;
}

const rows = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await db.from("leads").select("id,ivvlin_lead_id,name,phone,primary_project_name,property_interest,ad_project,property_category,bhk_preference,dnd,blocked,follow_up_paused,cold_locked,mode,stage,last_reply_at,last_customer_message_at")
    .eq("client_id", "370d4053-be24-4368-8f8b-68d8d9da4b03").gte("created_at", "2026-07-31T18:30:00.000Z").lte("created_at", "2026-08-26T18:29:59.999Z").order("created_at").range(from, from + 999);
  if (error) throw error;
  rows.push(...data);
  if (data.length < 1000) break;
}
const repliedOnly = process.argv.includes("--replied-only");
const targets = rows.filter((lead) => repliedOnly ? (
  !lead.dnd && !lead.blocked && !lead.follow_up_paused && !lead.cold_locked && String(lead.mode || "").toLowerCase() !== "human" &&
  !/site_visit|callback|closed|lost/.test(String(lead.stage || "").toLowerCase()) && !!(lead.last_reply_at || lead.last_customer_message_at)
) : eligible(lead)).map((lead) => ({ lead, spec: targetFor(lead) })).filter((x) => x.spec);
console.log(JSON.stringify({ targets: targets.length, by_template: Object.fromEntries(Object.entries(Object.groupBy(targets, x => x.spec.template)).map(([k, v]) => [k, v.length])) }));
if (process.argv.includes("--dry-run")) process.exit(0);

let sent = 0, failed = 0;
const errors = [];
for (const { lead, spec } of targets) {
  const phone = String(lead.phone || "").replace(/\D/g, "").replace(/^91/, "");
  if (!/^[6-9]\d{9}$/.test(phone)) { failed++; errors.push({ lead: lead.ivvlin_lead_id, error: "invalid_phone" }); continue; }
  const response = await fetch("https://api.interakt.ai/v1/public/message/", { method: "POST", headers: { Authorization: `Basic ${env.INTERAKT_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ countryCode: "+91", phoneNumber: phone, type: "Template", template: { name: spec.template, languageCode: env.INTERAKT_TEMPLATE_LANG || "en", bodyValues: spec.values, headerValues: [spec.header] } }) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.result) { failed++; errors.push({ lead: lead.ivvlin_lead_id, error: result.message || `HTTP ${response.status}` }); continue; }
  const now = new Date().toISOString();
  const [{ error: updateError }, { error: logError }] = await Promise.all([
    db.from("leads").update({ follow_up_step: 2, stage: "contacted", last_contact_at: now, last_agent_response_at: now }).eq("id", lead.id),
    db.from("messages").insert({ lead_id: lead.id, channel: "whatsapp", sender_type: "vaani_ai", direction: "outbound", message_body: `Project follow-up: ${spec.template}`, provider_message_id: result.id, created_at: now }),
  ]);
  if (updateError || logError) throw updateError || logError;
  sent++;
  if (sent % 25 === 0) console.log(JSON.stringify({ sent, failed }));
  await sleep(300);
}
console.log(JSON.stringify({ complete: true, sent, failed, errors: errors.slice(0, 20) }));
