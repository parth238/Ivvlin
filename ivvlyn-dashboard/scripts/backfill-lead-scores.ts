#!/usr/bin/env tsx
/**
 * Recompute and persist score/status/stage for all leads from message history.
 *
 * Usage:
 *   npx tsx scripts/backfill-lead-scores.ts
 *   npx tsx scripts/backfill-lead-scores.ts --client=370d4053-be24-4368-8f8b-68d8d9da4b03
 *   npx tsx scripts/backfill-lead-scores.ts --dry-run
 *   npx tsx scripts/backfill-lead-scores.ts --only-upgrade-cold
 *   npx tsx scripts/backfill-lead-scores.ts --create-missing-visits
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { hasFirmVisitScheduleInThread, scoreLeadFromMessages } from "../src/lib/leads/score-from-messages";
import { parseProjectFromChat, parseVisitScheduleFromChat } from "../src/lib/site-visits/parse-visit-from-chat";
import { temperatureFromScore } from "../src/lib/leads/temperature";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function loadEnvLocal() {
  const p = resolve(root, ".env.local");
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

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const defaultClient =
  process.env.SSP_CLIENT_ID?.trim() || "370d4053-be24-4368-8f8b-68d8d9da4b03";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const onlyUpgradeCold = args.includes("--only-upgrade-cold");
const createMissingVisits = args.includes("--create-missing-visits");
const clientArg = args.find((a) => a.startsWith("--client="));
const phoneArg = args.find((a) => a.startsWith("--phone="));
const phoneFilter = phoneArg?.split("=")[1]?.replace(/\D/g, "") ?? "";
const clientId = clientArg?.split("=")[1]?.trim() || defaultClient;

if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false } });

type LeadRow = {
  id: string;
  lead_id: string;
  name: string | null;
  phone: string | null;
  score: number | null;
  status: string | null;
  stage: string | null;
  primary_project_name: string | null;
  created_at: string | null;
};

async function main() {
  // PostgREST caps a single response at 1,000 rows. Fetch every page so this
  // repair never silently skips older leads (especially the cold queue).
  const leads: LeadRow[] = [];
  const pageSize = 1_000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await db
      .from("leads")
      .select("id, lead_id, name, phone, score, status, stage, primary_project_name, created_at")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    leads.push(...((data ?? []) as LeadRow[]));
    if (!data || data.length < pageSize) break;
  }

  if (!leads?.length) {
    console.log("No leads for client", clientId);
    return;
  }

  console.log(`Backfilling ${leads.length} lead(s) for client ${clientId}${dryRun ? " [dry-run]" : ""}`);

  // Read message history in batches instead of one request per lead. This keeps
  // the repair reliable for the entire tenant, not just the first few rows.
  const messagesByLead = new Map<string, Array<{ direction: string | null; message_body: string | null; created_at: string | null }>>();
  const messageBatchSize = 100;
  for (let start = 0; start < leads.length; start += messageBatchSize) {
    const ids = leads.slice(start, start + messageBatchSize).map((lead) => lead.id);
    const { data: batch, error: messagesError } = await db
      .from("messages")
      .select("lead_id, direction, message_body, created_at")
      .in("lead_id", ids)
      .order("created_at", { ascending: true });
    if (messagesError) throw messagesError;
    for (const message of batch ?? []) {
      const key = String(message.lead_id ?? "");
      if (!messagesByLead.has(key)) messagesByLead.set(key, []);
      messagesByLead.get(key)!.push(message);
    }
  }

  let updated = 0;
  let visitsCreated = 0;
  const patches: Array<Record<string, unknown>> = [];
  for (const lead of leads) {
    if (phoneFilter) {
      const digits = String(lead.phone ?? "").replace(/\D/g, "");
      if (!digits.includes(phoneFilter) && !phoneFilter.includes(digits)) continue;
    }
    const msgs = messagesByLead.get(lead.id) ?? [];

    const inbound = (msgs ?? []).filter((m) => {
      const d = String(m.direction ?? "").toLowerCase();
      return d === "inbound" || d === "in";
    });
    const outbound = (msgs ?? []).filter((m) => {
      const d = String(m.direction ?? "").toLowerCase();
      return d !== "inbound" && d !== "in";
    });

    const scored = scoreLeadFromMessages(inbound, outbound, lead);
    const scoredStatus = temperatureFromScore(scored.score);
    const isColdUpgrade =
      String(lead.status ?? "").toLowerCase() === "cold" && scoredStatus !== "cold";

    if (onlyUpgradeCold && !isColdUpgrade) continue;

    const patch = {
      score: scored.score,
      status: scoredStatus,
      stage: scored.stage,
      bhk_preference: scored.bhk_preference,
      location_preference: scored.location_preference,
      budget: scored.budget,
      last_reply_at: scored.last_reply_at,
      last_customer_message_at: scored.last_reply_at,
    } as Record<string, unknown>;

    if (scored.loan_required) {
      (patch as { loan_required?: string }).loan_required = scored.loan_required;
    }

    const changed =
      lead.score !== scored.score ||
      String(lead.status) !== scoredStatus ||
      String(lead.stage) !== scored.stage;

    if (changed || scored.bhk_preference || scored.location_preference || scored.budget || scored.loan_required) {
      console.log(
        `${lead.lead_id} ${lead.phone ?? ""} ${lead.name ?? ""}: ${lead.score}→${scored.score} ${lead.status}→${scoredStatus} stage ${lead.stage}→${scored.stage} inbound=${scored.inbound_count}`,
      );
      if (dryRun) {
        updated += 1;
      } else {
        patches.push({ id: lead.id, ...patch });
      }
    }

    const visitStage = String(scored.stage ?? "").toLowerCase();
    const allChat = (msgs ?? []).map((m) => ({
      message_body: String(m.message_body ?? ""),
      created_at: m.created_at ?? undefined,
      direction: String(m.direction ?? ""),
      sender_type: String(m.direction ?? "").toLowerCase() === "inbound" ? "lead" : "vaani_ai",
    }));
    const firmInChat = hasFirmVisitScheduleInThread(allChat);
    const needsVisit =
      (visitStage === "site_visit_booked" || visitStage === "visit_push") && firmInChat;

    // Classification repairs should not create operational visit records unless
    // explicitly requested; keep that side effect opt-in.
    if (createMissingVisits && needsVisit) {
      const { data: existingVisits } = await db
        .from("site_visits")
        .select("id")
        .eq("lead_id", lead.lead_id)
        .limit(1);

      if (!existingVisits?.length) {
        const chat = (msgs ?? []).map((m) => ({
          message_body: String(m.message_body ?? ""),
          created_at: m.created_at ?? undefined,
          direction: String(m.direction ?? ""),
          sender_type: String(m.direction ?? "").toLowerCase() === "inbound" ? "lead" : "vaani_ai",
        }));
        const scheduled = parseVisitScheduleFromChat(chat, String(lead.created_at ?? ""));
        if (scheduled) {
          const parsedProject = parseProjectFromChat(chat);
          const primaryProject = String((lead as { primary_project_name?: string }).primary_project_name ?? "").trim();
          const projectName =
            (primaryProject && primaryProject.toLowerCase() !== "yes" ? primaryProject : "") ||
            (parsedProject && parsedProject.toLowerCase() !== "yes" ? parsedProject : "") ||
            "Singapore Miracle";
          console.log(`  + site_visit ${scheduled.toISOString()} · ${projectName}`);
          if (!dryRun) {
            const { error: vErr } = await db.from("site_visits").insert({
              client_id: clientId,
              lead_id: lead.lead_id,
              project_name: projectName,
              scheduled_at: scheduled.toISOString(),
              status: "booked",
            });
            if (vErr) console.error("  site_visit insert failed:", vErr.message);
            else visitsCreated += 1;
          } else {
            visitsCreated += 1;
          }
        }
      }
    }
  }

  if (!dryRun) {
    // `leads.lead_id` is the REST upsert conflict key in this schema, so an
    // id-only upsert can be treated as an insert. Use bounded parallel PATCHes
    // instead: precise primary-row updates without rate-limiting the job.
    const patchBatchSize = 25;
    for (let start = 0; start < patches.length; start += patchBatchSize) {
      const batch = patches.slice(start, start + patchBatchSize);
      const results = await Promise.all(
        batch.map(({ id, ...patch }) => db.from("leads").update(patch).eq("id", String(id))),
      );
      const failed = results.find((result) => result.error);
      if (failed?.error) {
        throw new Error(`Lead batch ${start / patchBatchSize + 1} failed: ${failed.error.message}`);
      }
      updated += batch.length;
    }
  }

  console.log(`Done. ${updated} lead(s) ${dryRun ? "would be " : ""}updated. ${visitsCreated} site visit(s) ${dryRun ? "would be " : ""}created.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
