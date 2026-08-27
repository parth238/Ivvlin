import type { SupabaseClient } from "@supabase/supabase-js";

/** Meta Lead Ads form id for SSP Brokers Form (channel partners). */
export const META_BROKER_FORM_ID = "1545979390490154";

export const BROKER_FORM_PROJECT_NAME = "Brokers Form";
export const BROKER_FORM_SLUG = "brokers-form";

/** The only SSP projects Vaani engages and counts from 7 Aug 2026 IST. */
export const VAANI_ACTIVE_PROJECTS = ["Singapore Miracle", "Singapore One Street"] as const;

/** IST midnight 7 Aug 2026 — all other projects remain Zoho-only and are excluded from Vaani counts. */
export const VAANI_PROJECT_ALLOWLIST_CUTOFF_ISO = "2026-08-06T18:30:00.000Z";

export const SSP_CLIENT_ID = "370d4053-be24-4368-8f8b-68d8d9da4b03";

export type BrokerFormLeadFields = {
  client_id?: string | null;
  primary_project_name?: string | null;
  property_interest?: string | null;
  ad_project?: string | null;
  primary_source?: string | null;
  source?: string | null;
  sources?: string | null;
  message?: string | null;
  project_slug?: string | null;
  form_kind?: string | null;
  form_id?: string | null;
  created_at?: string | null;
};

/** Columns to select alongside lead rows when classifying broker-form leads in app code. */
export const BROKER_FORM_LEAD_CLASSIFY_SELECT =
  "client_id, primary_project_name, property_interest, ad_project, primary_source, sources, message" as const;

function normLower(v: unknown): string {
  return String(v ?? "").trim().toLowerCase();
}

function haystack(lead: BrokerFormLeadFields): string {
  return [lead.primary_source, lead.source, lead.sources, lead.project_slug, lead.form_kind, lead.form_id]
    .map(normLower)
    .filter(Boolean)
    .join(" ");
}

function projectHint(lead: BrokerFormLeadFields): string {
  return (
    normLower(lead.primary_project_name) ||
    normLower(lead.property_interest) ||
    normLower(lead.ad_project)
  );
}

/** True when the lead came from (or is tagged as) the Meta Brokers Form intake. */
export function isBrokerFormLead(lead: BrokerFormLeadFields): boolean {
  const project = projectHint(lead);
  if (project === "brokers form" || project === BROKER_FORM_SLUG) return true;
  if (/\bbrokers?\s*form\b/.test(project)) return true;

  const hay = haystack(lead);
  if (hay.includes(BROKER_FORM_SLUG) || hay.includes("brokers form")) return true;
  if (hay.includes(META_BROKER_FORM_ID)) return true;
  if (normLower(lead.form_kind) === "brokers") return true;
  if (normLower(lead.form_id) === META_BROKER_FORM_ID) return true;
  if (normLower(lead.project_slug) === BROKER_FORM_SLUG) return true;

  return false;
}

/** True when lead originated from city-wide Zepto CTWA campaign (#zepto or zepto in message/source). */
export function isZeptoLead(lead: BrokerFormLeadFields & { message?: string | null }): boolean {
  const str = [
    lead.primary_source,
    lead.source,
    lead.sources,
    lead.primary_project_name,
    lead.property_interest,
    lead.ad_project,
    (lead as { message?: string | null }).message,
  ]
    .map(normLower)
    .join(" ");
  return str.includes("zepto") || str.includes("#zepto");
}

/** True for Miracle, One Street, and city-wide Zepto campaign leads. */
export function isVaaniActiveProject(lead: BrokerFormLeadFields & { message?: string | null }): boolean {
  if (isZeptoLead(lead)) return true;

  const text = [
    lead.primary_project_name,
    lead.property_interest,
    lead.ad_project,
    lead.project_slug,
  ]
    .map(normLower)
    .join(" ");
  return /\bmiracle\b|\bnavlakha\b/.test(text) || /\bone\s*street\b|\bonestreet\b|\blig\s*square\b/.test(text);
}

/** Created on/after the Vaani allowlist cutover (7 Aug 2026 IST). */
export function isAfterVaaniProjectAllowlistCutoff(lead: BrokerFormLeadFields): boolean {
  const created = lead.created_at ? new Date(lead.created_at).getTime() : NaN;
  if (Number.isNaN(created)) return false;
  return created >= new Date(VAANI_PROJECT_ALLOWLIST_CUTOFF_ISO).getTime();
}

/**
 * Leads outside the Miracle / One Street allowlist do not consume credits from
 * 7 Aug 2026 onward for Sarthak Singapore Group only. Other clients are not excluded.
 */
export function isExcludedFromVaaniCounting(lead: BrokerFormLeadFields, clientId?: string | null): boolean {
  const cid = clientId || lead.client_id;
  if (cid && cid !== SSP_CLIENT_ID) {
    return false;
  }
  return !isVaaniActiveProject(lead) && isAfterVaaniProjectAllowlistCutoff(lead);
}

export function filterBillableLeads<T>(rows: T[], clientId?: string | null): T[] {
  if (clientId && clientId !== SSP_CLIENT_ID) {
    return rows.filter((row) => !isBrokerFormLead(row as BrokerFormLeadFields));
  }
  return rows.filter((row) => {
    const lead = row as BrokerFormLeadFields;
    if (lead.client_id && lead.client_id !== SSP_CLIENT_ID) {
      return !isBrokerFormLead(lead);
    }
    if (isBrokerFormLead(lead)) return false;
    if (isExcludedFromVaaniCounting(lead)) return false;
    return true;
  });
}

type CreditEligibleLead = BrokerFormLeadFields & { id?: string | null };

/**
 * Credit policy:
 * - Singapore Miracle and Singapore One Street always count.
 * - All other projects from 7 Aug 2026 onward are Zoho-only and do not count.
 * - Older Brokers Form leads count only after Vaani sent at least one message.
 */
export async function filterCreditEligibleLeads<T extends CreditEligibleLead>(
  supabase: SupabaseClient,
  rows: T[],
  clientId?: string | null,
): Promise<T[]> {
  const eligibleBase = rows.filter((row) => !isExcludedFromVaaniCounting(row, clientId));
  const normal = eligibleBase.filter((row) => !isBrokerFormLead(row));
  const brokerIds = eligibleBase
    .filter((row) => isBrokerFormLead(row))
    .map((row) => String(row.id ?? "").trim())
    .filter(Boolean);
  if (brokerIds.length === 0) return normal;

  const engaged = new Set<string>();
  const batchSize = 100;
  for (let i = 0; i < brokerIds.length; i += batchSize) {
    const { data, error } = await supabase
      .from("messages")
      .select("lead_id")
      .in("lead_id", brokerIds.slice(i, i + batchSize))
      .eq("direction", "outbound")
      .eq("sender_type", "vaani_ai");
    if (error) throw error;
    for (const message of data ?? []) {
      const leadId = String((message as { lead_id?: string | null }).lead_id ?? "").trim();
      if (leadId) engaged.add(leadId);
    }
  }
  return [...normal, ...eligibleBase.filter((row) => isBrokerFormLead(row) && engaged.has(String(row.id ?? "")))];
}

export type BillableLeadCountOpts = {
  gte?: string;
  lte?: string;
  lt?: string;
};

/** Count leads that consume dashboard credits. */
export async function countBillableLeads(
  supabase: SupabaseClient,
  clientId: string,
  opts?: BillableLeadCountOpts,
): Promise<number> {
  // Keep project fields first so pause exclusion cannot silently no-op.
  const select =
    "id, client_id, created_at, primary_project_name, property_interest, ad_project, primary_source, sources";
  const pageSize = 1000;
  let from = 0;
  let total = 0;

  for (;;) {
    let q = supabase.from("leads").select(select).eq("client_id", clientId);
    if (opts?.gte) q = q.gte("created_at", opts.gte);
    if (opts?.lte) q = q.lte("created_at", opts.lte);
    if (opts?.lt) q = q.lt("created_at", opts.lt);
    const { data, error } = await q
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const rows = (data ?? []) as CreditEligibleLead[];
    total += (await filterCreditEligibleLeads(supabase, rows, clientId)).length;
    if (rows.length < pageSize) return total;
    from += pageSize;
  }
}
