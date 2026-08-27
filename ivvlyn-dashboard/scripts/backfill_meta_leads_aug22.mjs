import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

const envLines = readFileSync(resolve(root, ".env.local"), "utf8").split("\n");
const env = {};
for (const line of envLines) {
  const t = line.trim();
  if (t && !t.startsWith("#") && t.includes("=")) {
    const [k, ...v] = t.split("=");
    env[k.trim()] = v.join("=").trim().replace(/^["']|["']$/g, "");
  }
}

const metaToken = env.META_PAGE_ACCESS_TOKEN;
const metaPageId = env.META_PAGE_ID || "837177003061836";
const n8nBase = env.N8N_BASE_URL?.replace(/\/$/, "") || "https://n8n.ivvlin.com";
const sspId = env.SSP_CLIENT_ID || "370d4053-be24-4368-8f8b-68d8d9da4b03";

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  console.log("=== SCANNING META FORMS FOR ALL MISSED LEADS ===");
  const formsUrl = `https://graph.facebook.com/v19.0/${metaPageId}/leadgen_forms?access_token=${encodeURIComponent(metaToken)}`;
  const formsRes = await fetch(formsUrl).then((r) => r.json());
  const forms = formsRes.data || [];
  console.log(`Found ${forms.length} total forms on Page.`);

  const cutoff = new Date("2026-08-18T00:00:00Z").getTime();
  const candidates = [];

  for (const f of forms) {
    if (f.status !== "ACTIVE") continue;
    try {
      const leadsUrl = `https://graph.facebook.com/v19.0/${f.id}/leads?fields=id,created_time,field_data,ad_id,form_id&limit=100&access_token=${encodeURIComponent(metaToken)}`;
      const leadsRes = await fetch(leadsUrl).then((r) => r.json());
      const items = leadsRes.data || [];
      for (const item of items) {
        const itemTime = new Date(item.created_time).getTime();
        if (itemTime >= cutoff) {
          const fd = item.field_data || [];
          const name = fd.find((x) => x.name.toLowerCase().includes("name"))?.values?.[0] || "Lead";
          const rawPhone = fd.find((x) => x.name.toLowerCase().includes("phone"))?.values?.[0] || "";
          let digits = String(rawPhone).replace(/\D/g, "");
          if (digits.length === 10) digits = "91" + digits;

          candidates.push({
            leadgen_id: item.id,
            form_id: f.id,
            form_name: f.name,
            ad_id: item.ad_id || "",
            name,
            phone: digits,
            rawPhone,
            created_time: item.created_time,
          });
        }
      }
    } catch (e) {
      console.error(`Error checking form ${f.id} (${f.name}):`, e.message);
    }
  }

  console.log(`Found ${candidates.length} leads generated on Meta since August 18.`);

  // Sort chronologically ascending
  candidates.sort((a, b) => new Date(a.created_time).getTime() - new Date(b.created_time).getTime());

  const toReplay = [];
  for (const cand of candidates) {
    if (!cand.phone || cand.phone.length < 10) continue;
    const last10 = cand.phone.slice(-10);

    const { data: existing } = await db
      .from("leads")
      .select("id, ivvlin_lead_id, name, phone, created_at")
      .eq("client_id", sspId)
      .ilike("phone", `%${last10}%`);

    if (existing && existing.length > 0) {
      // already exists
    } else {
      toReplay.push(cand);
    }
  }

  console.log(`\n=== Total unpersisted leads to backfill: ${toReplay.length} ===`);

  let successCount = 0;
  for (let i = 0; i < toReplay.length; i++) {
    const item = toReplay[i];
    const eventId = `leadcap:meta:${item.leadgen_id}`;

    // Clear stale idempotency so dedup lets it through
    await db.from("webhook_idempotency").delete().eq("event_id", eventId);

    const webhookPayload = {
      object: "page",
      entry: [
        {
          id: metaPageId,
          time: Math.floor(new Date(item.created_time).getTime() / 1000),
          changes: [
            {
              field: "leadgen",
              value: {
                leadgen_id: item.leadgen_id,
                page_id: metaPageId,
                form_id: item.form_id,
                ad_id: item.ad_id,
              },
            },
          ],
        },
      ],
    };

    try {
      const res = await fetch(`${n8nBase}/webhook/meta-webhook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(webhookPayload),
      });
      if (res.status === 200) {
        successCount++;
        console.log(`[${i + 1}/${toReplay.length}] Ingested leadgen ${item.leadgen_id} (${item.name}, ${item.phone}, ${item.form_name})`);
      } else {
        console.error(`[${i + 1}/${toReplay.length}] Webhook failed ${res.status}:`, await res.text());
      }
    } catch (err) {
      console.error(`[${i + 1}/${toReplay.length}] Fetch error:`, err.message);
    }

    await sleep(1500); // 1.5s pacing
  }

  console.log(`\nBackfill finished! Replayed ${successCount}/${toReplay.length} leads.`);
  console.log("Waiting 5s for final DB verification...");
  await sleep(5000);

  const countRes = await db.from("leads").select("id", { count: "exact", head: true }).eq("client_id", sspId);
  console.log(`Total leads in DB for Sarthak Singapore Group now: ${countRes.count}`);

  const { data: recentLeads } = await db
    .from("leads")
    .select("created_at, ivvlin_lead_id, name, phone, source, primary_project_name")
    .eq("client_id", sspId)
    .order("created_at", { ascending: false })
    .limit(15);

  console.log("\n=== MOST RECENT 15 LEADS IN DB ===");
  for (const l of recentLeads || []) {
    console.log(`  ${l.created_at} | ${l.ivvlin_lead_id} | ${l.name} | ${l.phone} | ${l.primary_project_name} | ${l.source}`);
  }
}

main().catch(console.error);
