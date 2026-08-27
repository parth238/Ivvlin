#!/usr/bin/env node
/**
 * Create or update Supabase Auth for the Airen Group client portal.
 *
 * Usage (from ivvlyn-dashboard):
 *   AIREN_LOGIN_PASSWORD='your-password' node scripts/seed-airen-client-login.mjs
 *
 * Optional env:
 *   AIREN_LOGIN_EMAIL=info@airengroup.com   (default)
 *   AIREN_LOGIN_PASSWORD=...                (required)
 *   AIREN_CLIENT_ID=<uuid>
 *
 * Requires: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 * Does NOT touch client_integrations secrets.
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

const AIREN_CLIENT_ID_DEFAULT = "1fe4e5ee-beef-493c-8b2d-4e2b64561e47";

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
const email = (process.env.AIREN_LOGIN_EMAIL || "info@airengroup.com").trim().toLowerCase();
const password = process.env.AIREN_LOGIN_PASSWORD?.trim();

if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}
if (!password) {
  console.error("Set AIREN_LOGIN_PASSWORD in the environment (not stored in repo).");
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function resolveClientId() {
  const fromEnv = process.env.AIREN_CLIENT_ID?.trim();
  if (fromEnv) return fromEnv;

  const { data: byId } = await admin
    .from("clients")
    .select("id, business_name")
    .eq("id", AIREN_CLIENT_ID_DEFAULT)
    .maybeSingle();
  if (byId?.id) return byId.id;

  const { data: rows, error } = await admin
    .from("clients")
    .select("id, business_name")
    .ilike("business_name", "%Airen%")
    .limit(5);

  if (error) {
    console.error("clients lookup:", error.message);
    return null;
  }
  if (!rows?.length) {
    console.error("No Airen client found. Set AIREN_CLIENT_ID.");
    return null;
  }
  return rows[0].id;
}

async function findAuthUser(targetEmail) {
  const { data: listed, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) {
    console.error("listUsers:", error.message);
    return null;
  }
  return (listed?.users ?? []).find((u) => u.email?.toLowerCase() === targetEmail) || null;
}

async function main() {
  const clientId = await resolveClientId();
  if (!clientId) process.exit(1);

  const found = await findAuthUser(email);

  let userId;
  if (found) {
    userId = found.id;
    const { error: updErr } = await admin.auth.admin.updateUserById(userId, {
      email,
      password,
      email_confirm: true,
    });
    if (updErr) {
      console.error("updateUser:", updErr.message);
      process.exit(1);
    }
    console.log("Updated password for:", email);
  } else {
    const { data: created, error: cErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { tenant: "airen" },
    });
    if (cErr || !created?.user) {
      console.error("createUser:", cErr?.message ?? "no user");
      process.exit(1);
    }
    userId = created.user.id;
    console.log("Created user:", email);
  }

  const { error: pErr } = await admin.from("profiles").upsert(
    {
      id: userId,
      email,
      role: "client",
      client_id: clientId,
      full_name: "Airen Group",
    },
    { onConflict: "id" },
  );

  if (pErr) {
    console.error("profiles upsert:", pErr.message);
    process.exit(1);
  }

  // Align portal metadata with SSP-style client dashboard (do NOT touch integration secrets).
  const { error: cErr } = await admin
    .from("clients")
    .update({
      owner_email: email,
      status: "active",
      whatsapp_enabled: true,
      email_enabled: true,
      agent_name: "Vaani",
      industry: "real_estate",
      lead_credit_limit: 1000,
      monthly_credit_limit: 2000,
      alert_score_threshold: 70,
      briefing_time: "09:00",
      claude_model: "claude-haiku-4-5-20251001",
      max_tokens: 700,
    })
    .eq("id", clientId);

  if (cErr) {
    console.error("clients update:", cErr.message);
    process.exit(1);
  }

  console.log("Linked profile -> clients.id:", clientId);
  console.log("Login:", email, "| Portal:", "/login/airen");
  console.log("client_integrations secrets left untouched.");
}

main();
