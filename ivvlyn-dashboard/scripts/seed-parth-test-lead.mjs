#!/usr/bin/env node
/**
 * Seed or update Parth Shrivastav test lead in Supabase.
 *
 * Usage:
 *   node scripts/seed-parth-test-lead.mjs
 *
 * Phone: 8319555230 (+918319555230)
 * Name: Parth Shrivastav
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

function loadEnvLocal() {
  const p = resolve(root, ".env.local");
  if (!existsSync(p)) return;
  const raw = readFileSync(p, "utf8");
  for (const line of raw.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i === -1) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const phone = "8319555230";
const normPhone = "918319555230";
const name = "Parth Shrivastav";

if (!url || !serviceKey) {
  console.log("Database credentials are not set in .env.local.");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function main() {
  // 1. Get first active client or fallback
  const { data: clients, error: cErr } = await supabase
    .from("clients")
    .select("id, business_name")
    .limit(5);

  if (cErr) {
    console.error("Error fetching clients:", cErr.message);
    process.exit(1);
  }

  const client = clients?.[0];
  const clientId = client?.id || null;
  const businessName = client?.business_name || "Ivvlin Real Estate";

  // 2. Get first active project for this client
  let projectId = null;
  let projectName = null;
  if (clientId) {
    const { data: projects } = await supabase
      .from("projects")
      .select("id, name, display_name")
      .eq("client_id", clientId)
      .limit(1);
    if (projects && projects.length > 0) {
      projectId = projects[0].id;
      projectName = projects[0].display_name || projects[0].name;
    }
  }

  // 3. Upsert lead
  const leadIdText = `L-${Math.floor(100000 + Math.random() * 900000)}`;
  const leadPayload = {
    phone: normPhone,
    name,
    ivvlin_lead_id: leadIdText,
    client_id: clientId,
    primary_project_id: projectId,
    primary_project_name: projectName || "Airen Group",
    property_interest: projectName || "Airen Group",
    primary_source: "testing_allowlist",
    source: "testing_allowlist",
    channel: "whatsapp",
    stage: "new",
    status: "hot",
    score: 85,
    mode: "ai",
    follow_up_step: 0,
    bhk_preference: "3 BHK",
    budget: "85 Lakhs",
    purchase_timeline: "1-3 months",
    ai_summary: "High-intent customer test profile for Parth Shrivastav.",
    updated_at: new Date().toISOString(),
  };

  let existingQuery = supabase
    .from("leads")
    .select("id, phone, ivvlin_lead_id")
    .eq("client_id", clientId)
    .or(`phone.eq.${phone},phone.eq.${normPhone},phone.eq.+${normPhone}`);

  const { data: existingLeads } = await existingQuery;
  const existingLead = existingLeads?.[0];

  let result;
  if (existingLead) {
    const { data, error } = await supabase
      .from("leads")
      .update({
        ...leadPayload,
        phone: existingLead.phone || normPhone,
      })
      .eq("id", existingLead.id)
      .select()
      .single();
    if (error) throw error;
    result = data;
    console.log(`✅ Updated existing test lead: ${name} (${result.phone})`);
  } else {
    const { data, error } = await supabase
      .from("leads")
      .insert({
        ...leadPayload,
        created_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error) throw error;
    result = data;
    console.log(`✅ Created fresh test lead: ${name} (${normPhone})`);
  }

  console.log(`   Client:   ${businessName} (${clientId})`);
  console.log(`   Project:  ${projectName || "General Inquiry"}`);
  console.log(`   Lead ID:  ${result.id} (${result.ivvlin_lead_id})`);
  console.log(`   Score:    85 (HOT)`);
  console.log(`   Stage:    NEW / AI Mode`);
  console.log(`\nView in dashboard: http://localhost:3000/dashboard/leads`);
}

main().catch((err) => {
  console.error("Error creating lead:", err.message);
  process.exit(1);
});
