#!/usr/bin/env tsx
/**
 * Backfill Project / Budget / Loan on all leads from ad fields + inbound chat.
 *
 * Usage:
 *   npx tsx scripts/backfill-lead-qualification.ts --dry-run
 *   npx tsx scripts/backfill-lead-qualification.ts
 *   npx tsx scripts/backfill-lead-qualification.ts --client=<uuid>
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import {
  extractBudget,
  extractLoanRequired,
} from "../src/lib/leads/score-from-messages";
import { canonicalizeProjectLabel } from "../src/lib/leads/lead-table-fields";
import { parseButtonTitle } from "../src/lib/leads/message-text";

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
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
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
const clientArg = args.find((a) => a.startsWith("--client="));
const clientId = clientArg?.split("=")[1]?.trim() || defaultClient;

if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false } });

const FORM_IDS: Record<string, string> = {
  "1690312332388156": "Singapore Miracle",
  "1009602485346155": "Singapore One Street",
  "1681127203135483": "The Grand Virasat",
  "26991139973912878": "Riyasat Mahal",
  "2444429542702159": "Maharaja",
  "1621185668972803": "Oracle City",
  "1545979390490154": "Brokers Form",
};

type LeadRow = {
  id: string;
  lead_id: string;
  name: string | null;
  primary_project_name: string | null;
  property_interest: string | null;
  ad_project: string | null;
  budget: string | null;
  loan_required: string | null;
  message: string | null;
  sources: unknown;
};

function isBadProject(v: string | null | undefined): boolean {
  const s = String(v ?? "").trim();
  return !s || /^yes$/i.test(s) || /^n\/?a$/i.test(s);
}

function resolveProject(
  lead: LeadRow,
  inboundBodies: string[],
): string | null {
  const fieldCandidates = [
    lead.primary_project_name,
    lead.property_interest,
    lead.ad_project,
  ];

  for (const c of fieldCandidates) {
    if (isBadProject(c)) continue;
    const label = canonicalizeProjectLabel(String(c ?? ""));
    if (label) return label;
    // Keep already-clean display names that aren't aliases
    const raw = String(c ?? "").trim();
    if (raw && !isBadProject(raw) && raw.length <= 48 && !/\bmeta lead form\b/i.test(raw)) {
      const known = canonicalizeProjectLabel(raw);
      if (known) return known;
    }
  }

  const hayParts = [
    ...fieldCandidates,
    lead.message,
    ...inboundBodies.slice(0, 20),
  ].map((c) => String(c ?? ""));
  const hay = hayParts.join(" ");

  for (const [formId, label] of Object.entries(FORM_IDS)) {
    if (hay.includes(formId)) return label;
  }

  // Explicit Meta form project field
  const meta = hay.match(/project\s*[:=]\s*([^\n.]{2,80})/i);
  if (meta) {
    const label = canonicalizeProjectLabel(meta[1]!);
    if (label) return label;
  }

  // Scan chat / form text for known project aliases only
  for (const part of hayParts) {
    const label = canonicalizeProjectLabel(part);
    if (label) return label;
  }

  const interested = hay.match(
    /interested in\s+([A-Za-z][A-Za-z0-9 .'-]{1,60}?)(?:,|\.|#|send me|$)/i,
  );
  if (interested) {
    const label = canonicalizeProjectLabel(interested[1]!);
    if (label) return label;
  }

  return null;
}

async function main() {
  const leads: LeadRow[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await db
      .from("leads")
      .select(
        "id, lead_id, name, primary_project_name, property_interest, ad_project, budget, loan_required, message, sources",
      )
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    leads.push(...((data ?? []) as LeadRow[]));
    if (!data || data.length < pageSize) break;
  }

  console.log(
    `Qualification backfill: ${leads.length} lead(s)${dryRun ? " [dry-run]" : ""}`,
  );

  const messagesByLead = new Map<string, string[]>();
  const messageBatchSize = 80;
  for (let start = 0; start < leads.length; start += messageBatchSize) {
    const ids = leads.slice(start, start + messageBatchSize).map((l) => l.id);
    const { data: batch, error: messagesError } = await db
      .from("messages")
      .select("lead_id, direction, message_body")
      .in("lead_id", ids)
      .order("created_at", { ascending: true });
    if (messagesError) throw messagesError;
    for (const message of batch ?? []) {
      const d = String(message.direction ?? "").toLowerCase();
      if (d !== "inbound" && d !== "in") continue;
      const key = String(message.lead_id ?? "");
      if (!messagesByLead.has(key)) messagesByLead.set(key, []);
      messagesByLead.get(key)!.push(String(message.message_body ?? ""));
    }
  }

  let projectUpdates = 0;
  let budgetUpdates = 0;
  let loanUpdates = 0;
  let patched = 0;

  for (const lead of leads) {
    const inbound = messagesByLead.get(lead.id) ?? [];
    const inboundTitles = inbound.map((b) => parseButtonTitle(b));

    const project = resolveProject(lead, inboundTitles);
    const budget = String(lead.budget ?? "").trim() || extractBudget(inboundTitles);
    const loan =
      lead.loan_required === "Yes" || lead.loan_required === "No"
        ? lead.loan_required
        : extractLoanRequired(inboundTitles);

    const patch: Record<string, unknown> = {};

    if (project) {
      const cur = String(lead.primary_project_name ?? "").trim();
      const curInterest = String(lead.property_interest ?? "").trim();
      if (cur !== project || isBadProject(cur) || curInterest !== project || isBadProject(curInterest)) {
        patch.primary_project_name = project;
        patch.property_interest = project;
      }
    } else if (isBadProject(lead.primary_project_name) || isBadProject(lead.property_interest)) {
      // Clear bogus "yes" so UI shows —
      if (isBadProject(lead.primary_project_name) && String(lead.primary_project_name ?? "").trim()) {
        patch.primary_project_name = null;
      }
      if (isBadProject(lead.property_interest) && String(lead.property_interest ?? "").trim()) {
        patch.property_interest = null;
      }
    }

    if (budget && String(lead.budget ?? "").trim() !== budget) {
      patch.budget = budget;
    }

    if (loan && loan !== lead.loan_required) {
      patch.loan_required = loan;
    }

    if (!Object.keys(patch).length) continue;

    if (patch.primary_project_name !== undefined) projectUpdates += 1;
    if (patch.budget !== undefined) budgetUpdates += 1;
    if (patch.loan_required !== undefined) loanUpdates += 1;

    console.log(
      `${lead.lead_id} ${lead.name ?? ""} → ${JSON.stringify(patch)}`,
    );

    if (dryRun) {
      patched += 1;
      continue;
    }

    const { error } = await db.from("leads").update(patch).eq("id", lead.id);
    if (error) {
      console.error(`Failed ${lead.lead_id}:`, error.message);
      continue;
    }
    patched += 1;
  }

  console.log(
    JSON.stringify(
      {
        leads: leads.length,
        patched,
        projectUpdates,
        budgetUpdates,
        loanUpdates,
        dryRun,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
