#!/usr/bin/env node
/**
 * Seeds salesperson login for Priyanka.
 *
 * Defaults:
 *  email: priyanka@sarthaksingapore.com
 *  password: test@123
 *  role: salesperson
 *  project scope: Singapore One Street (stored in user_metadata + full_name)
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
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const email = (process.env.SALESPERSON_LOGIN_EMAIL || "priyanka@sarthaksingapore.com").toLowerCase().trim();
const password = process.env.SALESPERSON_LOGIN_PASSWORD || "test@123";
const fullName = "Priyanka";
const assignedProject = "Singapore One Street";
const clientId = process.env.SSP_CLIENT_ID || "370d4053-be24-4368-8f8b-68d8d9da4b03";

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function main() {
  const { data: listed } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const existing = (listed?.users ?? []).find((u) => u.email?.toLowerCase() === email);

  let userId;
  if (existing) {
    userId = existing.id;
    const { error } = await admin.auth.admin.updateUserById(userId, {
      email,
      password,
      email_confirm: true,
      user_metadata: { assigned_project: assignedProject, role: "salesperson" },
    });
    if (error) throw error;
    console.log("Updated salesperson auth user:", email);
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { assigned_project: assignedProject, role: "salesperson" },
    });
    if (error || !data?.user) throw error || new Error("createUser failed");
    userId = data.user.id;
    console.log("Created salesperson auth user:", email);
  }

  const { error: profileErr } = await admin.from("profiles").upsert(
    {
      id: userId,
      email,
      role: "salesperson",
      client_id: clientId,
      full_name: fullName,
    },
    { onConflict: "id" },
  );
  if (profileErr) throw profileErr;

  console.log("Upserted profile role=salesperson for", fullName);
  console.log("Login:", email, "| Password:", password, "| Portal: /salesperson");
}

main().catch((e) => {
  console.error("Seed failed:", e?.message || e);
  process.exit(1);
});

