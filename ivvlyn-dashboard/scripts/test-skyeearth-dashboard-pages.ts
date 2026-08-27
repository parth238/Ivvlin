import { createClient } from "@supabase/supabase-js";
import { fetchLiveDashboardOverview } from "../src/lib/dashboard/live-overview";
import { fetchClientCreditUsage } from "../src/lib/dashboard/credit-usage";
import { getDashboardShell } from "../src/lib/auth/getDashboardShell";
import { readFileSync, existsSync } from "fs";
import { resolve } from "path";

function loadEnvLocal() {
  const p = resolve(".env.local");
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, "utf8").split("\n")) {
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

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const clientId = "9fd60d0c-77ae-46cf-a070-ea540661cb54";

async function main() {
  console.log("=== Testing SkyeEarth Dashboard Loaders ===");
  try {
    const credits = await fetchClientCreditUsage(sb, clientId);
    console.log("Credits report:", credits);
  } catch (err) {
    console.error("Credits Error:", err);
  }

  try {
    const live = await fetchLiveDashboardOverview(sb, clientId);
    console.log("Live Overview Stats:", live.stats);
    console.log("Pipeline Stages:", live.pipeline);
    console.log("Live Leads Count:", live.leads.length);
    console.log("Live Site Visits Count:", live.siteVisits.length);
    console.log("Live Activities Count:", live.activities.length);
    console.log("Briefing Items:", live.briefingItems);
    console.log("AI Activity:", live.aiActivity);
  } catch (err) {
    console.error("Overview Error:", err);
  }
}

main().catch(console.error);
