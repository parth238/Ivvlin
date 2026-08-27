import { format, parse } from "date-fns";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { resolveLeadCreditLimit } from "@/lib/dashboard/credit-limit";
import {
  billingAnchorDay,
  billingPeriodKey,
} from "@/lib/dashboard/billing-cycle";
import { resolveLeadUsagePeriod } from "@/lib/dashboard/lead-usage-period";
import { filterCreditEligibleLeads, isExcludedFromVaaniCounting, SSP_CLIENT_ID } from "@/lib/leads/broker-form-lead";
import { istMonthKey, istMonthKeysBetween, istMonthLabel, istMonthStartUtcIso } from "@/lib/site-visits/ist-time";

export const MONTHLY_LEAD_CREDIT_LIMIT = 1000;

const VISIT_STAGES = new Set([
  "site_visit_booked",
  "site_visit_completed",
  "visit_scheduled",
  "visited",
  "visit_time_collected",
  "visit_day_collected",
  "visit_push",
  "negotiating",
  "closed_won",
]);

export type LeadCreditDisplayStatus = "hot" | "warm" | "new" | "cold";

export type LeadCreditLeadRow = {
  lead_id: string;
  name: string | null;
  phone: string | null;
  score: number | null;
  stage: string | null;
  status: string | null;
  channel: string | null;
  created_at: string;
  visit_date: string | null;
  site_visit_booked: boolean;
  vaani_qualified: boolean;
  display_status: LeadCreditDisplayStatus;
};

export type LeadCreditMonth = {
  monthKey: string;
  monthLabel: string;
  isCurrentMonth: boolean;
  leadsUsed: number;
  creditsLimit: number;
  creditsRemaining: number;
  unusedCredits: number;
  extraBillable: number;
  qualifiedCount: number;
  hotCount: number;
  siteVisitsFromLeads: number;
  leads: LeadCreditLeadRow[];
};

export type LeadCreditsReport = {
  subscriptionStart: string;
  subscriptionLabel: string;
  planName: string;
  monthlyLimit: number;
  totalLeadsAllTime: number;
  totalQualifiedAllTime: number;
  totalHotAllTime: number;
  totalSiteVisitsAllTime: number;
  /** Paused-project leads from 28 Jul onward removed from this billing period. */
  pausedExcludedThisPeriod: number;
  billingPeriod: LeadCreditMonth;
  months: LeadCreditMonth[];
};

export function leadHasSiteVisit(
  stage: string | null,
  visitDate: string | null,
  leadId: string,
  siteVisitLeadIds: Set<string>,
): boolean {
  if (stage && VISIT_STAGES.has(stage)) return true;
  if (visitDate) return true;
  return siteVisitLeadIds.has(leadId);
}

/** A qualified lead is always visible in Hot or Warm; there is no hidden third bucket. */
export function leadIsVaaniQualified(
  status: string | null,
  stage: string | null,
  score: number | null,
  lastReplyAt?: string | null,
): boolean {
  const display = leadDisplayStatus(status, stage, score, lastReplyAt);
  return display === "hot" || display === "warm";
}

export function leadDisplayStatus(
  status: string | null,
  stage: string | null,
  score: number | null,
  lastReplyAt?: string | null,
): LeadCreditDisplayStatus {
  const s = typeof score === "number" && !Number.isNaN(score) ? score : 0;

  // A lead cannot be qualified simply because Vaani sent a message or moved a
  // CRM stage. When reply data is available, require a real customer response.
  if (lastReplyAt !== undefined && !lastReplyAt) return s > 0 ? "cold" : "new";
  if (s >= 70) return "hot";
  if (s >= 30) return "warm";
  if (s > 0) return "cold";
  return "new";
}

const CREDIT_LEAD_SELECT =
  "id, client_id, lead_id:ivvlin_lead_id, name, phone, score, stage, status, channel, created_at, next_follow_up, last_reply_at, primary_project_name, property_interest, ad_project, primary_source, sources, message";

async function fetchAllCreditLeadRows(
  db: SupabaseClient,
  clientId: string,
  subscriptionStartIso: string,
) {
  const pageSize = 1000;
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await db
      .from("leads")
      .select(CREDIT_LEAD_SELECT)
      .eq("client_id", clientId)
      .gte("created_at", subscriptionStartIso)
      .order("created_at", { ascending: false })
      .order("ivvlin_lead_id", { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const page = (data ?? []) as Record<string, unknown>[];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export async function fetchLeadCreditsReport(
  supabase: SupabaseClient,
  clientId: string,
): Promise<LeadCreditsReport> {
  const db = createServiceRoleClient() ?? supabase;
  const now = new Date();

  const { data: clientRow } = await db
    .from("clients")
    .select("created_at, billing_cycle_start, lead_credit_limit")
    .eq("id", clientId)
    .maybeSingle();

  const client = clientRow as {
    created_at?: string | null;
    billing_cycle_start?: string | null;
    lead_credit_limit?: number | null;
  } | null;

  const anchorDay = billingAnchorDay(client?.billing_cycle_start);
  const historyStartRaw = client?.created_at ?? now.toISOString();
  const subscriptionStartIso = istMonthStartUtcIso(istMonthKey(historyStartRaw));
  const usagePeriod = resolveLeadUsagePeriod(now);
  // During the July transition, billing begins on 22 June. The detail view
  // must load that earlier slice too; otherwise its count is lower than the
  // sidebar and exported report even though all three describe one bill.
  const reportStartIso =
    new Date(usagePeriod.startIso).getTime() < new Date(subscriptionStartIso).getTime()
      ? usagePeriod.startIso
      : subscriptionStartIso;
  const monthlyLimit = resolveLeadCreditLimit(client?.lead_credit_limit);
  const planName = "Premium Plan";

  const [leadRows, { data: visitRows }] = await Promise.all([
    fetchAllCreditLeadRows(db, clientId, reportStartIso),
    db.from("site_visits").select("lead_id").eq("client_id", clientId).limit(10000),
  ]);

  const siteVisitLeadIds = new Set<string>();
  for (const v of visitRows ?? []) {
    const id = (v as { lead_id?: string | null }).lead_id;
    if (id) siteVisitLeadIds.add(id);
  }

  type RawLead = {
    id: string;
    lead_id: string;
    name: string | null;
    phone: string | null;
    score: number | null;
    stage: string | null;
    status: string | null;
    channel: string | null;
    created_at: string;
    next_follow_up: string | null;
    last_reply_at: string | null;
    primary_project_name?: string | null;
    property_interest?: string | null;
    ad_project?: string | null;
    primary_source?: string | null;
    sources?: string | null;
    message?: string | null;
  };

  const leadsByMonth = new Map<string, LeadCreditLeadRow[]>();
  let totalSiteVisitsAllTime = 0;
  let totalQualifiedAllTime = 0;
  let totalHotAllTime = 0;

  const billableLeads = await filterCreditEligibleLeads(db, (leadRows ?? []) as RawLead[], clientId);
  const excludedFromVaaniThisPeriod = (leadRows ?? []).filter((row) => {
    const at = new Date(String(row.created_at ?? "")).getTime();
    if (Number.isNaN(at)) return false;
    if (at < new Date(usagePeriod.startIso).getTime() || at > new Date(usagePeriod.dataEndIso).getTime()) {
      return false;
    }
    return isExcludedFromVaaniCounting(row as RawLead, clientId);
  }).length;

  // Hard guard: if project fields were missing from the select, allowlist exclusion silently
  // no-ops and over-bills. Fail loudly so the UI cannot show the inflated total again.
  if (clientId === SSP_CLIENT_ID && excludedFromVaaniThisPeriod === 0) {
    const periodRows = (leadRows ?? []).filter((row) => {
      const at = new Date(String(row.created_at ?? "")).getTime();
      return (
        !Number.isNaN(at) &&
        at >= new Date(usagePeriod.startIso).getTime() &&
        at <= new Date(usagePeriod.dataEndIso).getTime() &&
        at >= new Date("2026-08-06T18:30:00.000Z").getTime()
      );
    });
    const missingProjectFields = periodRows.some((row) => {
      const r = row as Record<string, unknown>;
      return !("primary_project_name" in r) && !("property_interest" in r) && !("ad_project" in r);
    });
    if (missingProjectFields) {
      throw new Error(
        "Lead credits query is missing project fields; cannot apply Vaani project allowlist exclusion.",
      );
    }
  }

  for (const raw of billableLeads) {
    const visitDate = raw.next_follow_up ? raw.next_follow_up.slice(0, 10) : null;
    const booked = leadHasSiteVisit(raw.stage, visitDate, raw.lead_id, siteVisitLeadIds);
    const displayStatus = leadDisplayStatus(raw.status, raw.stage, raw.score, raw.last_reply_at);
    const qualified = leadIsVaaniQualified(raw.status, raw.stage, raw.score, raw.last_reply_at);
    const hot = displayStatus === "hot";
    if (booked) totalSiteVisitsAllTime += 1;
    if (qualified) totalQualifiedAllTime += 1;
    if (hot) totalHotAllTime += 1;

    const row: LeadCreditLeadRow = {
      lead_id: raw.lead_id,
      name: raw.name,
      phone: raw.phone,
      score: raw.score,
      stage: raw.stage,
      status: raw.status,
      channel: raw.channel,
      created_at: raw.created_at,
      visit_date: visitDate,
      site_visit_booked: booked,
      vaani_qualified: qualified,
      display_status: displayStatus,
    };

    const calKey = istMonthKey(raw.created_at);
    const calBucket = leadsByMonth.get(calKey) ?? [];
    calBucket.push(row);
    leadsByMonth.set(calKey, calBucket);

  }

  const currentCalendarKey = istMonthKey(now);
  const calendarKeys = new Set(istMonthKeysBetween(historyStartRaw, now));
  for (const key of leadsByMonth.keys()) calendarKeys.add(key);

  function buildMonthBucket(
    monthKey: string,
    leads: LeadCreditLeadRow[],
    isCurrentMonth: boolean,
    label: string,
    creditsLimit: number,
  ): LeadCreditMonth {
    const sorted = [...leads].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
    const leadsUsed = sorted.length;
    const creditsRemaining = Math.max(creditsLimit - leadsUsed, 0);
    return {
      monthKey,
      monthLabel: label,
      isCurrentMonth,
      leadsUsed,
      creditsLimit,
      creditsRemaining,
      unusedCredits: creditsRemaining,
      extraBillable: Math.max(leadsUsed - creditsLimit, 0),
      qualifiedCount: sorted.filter((l) => l.vaani_qualified).length,
      hotCount: sorted.filter((l) => l.display_status === "hot").length,
      siteVisitsFromLeads: sorted.filter((l) => l.site_visit_booked).length,
      leads: sorted,
    };
  }

  const months: LeadCreditMonth[] = [...calendarKeys]
    .map((monthKey) =>
      buildMonthBucket(
        monthKey,
        leadsByMonth.get(monthKey) ?? [],
        monthKey === currentCalendarKey,
        istMonthLabel(monthKey),
        monthlyLimit,
      ),
    )
    .sort((a, b) => new Date(istMonthStartUtcIso(b.monthKey)).getTime() - new Date(istMonthStartUtcIso(a.monthKey)).getTime());

  const currentBillingKey = billingPeriodKey(now, anchorDay);
  const billingLeads = billableLeads
    .filter((lead) => {
      const at = new Date(lead.created_at).getTime();
      return at >= new Date(usagePeriod.startIso).getTime() && at <= new Date(usagePeriod.dataEndIso).getTime();
    })
    .map((raw) => {
      const visitDate = raw.next_follow_up ? raw.next_follow_up.slice(0, 10) : null;
      return {
        lead_id: raw.lead_id,
        name: raw.name,
        phone: raw.phone,
        score: raw.score,
        stage: raw.stage,
        status: raw.status,
        channel: raw.channel,
        created_at: raw.created_at,
        visit_date: visitDate,
        site_visit_booked: leadHasSiteVisit(raw.stage, visitDate, raw.lead_id, siteVisitLeadIds),
        vaani_qualified: leadIsVaaniQualified(raw.status, raw.stage, raw.score, raw.last_reply_at),
        display_status: leadDisplayStatus(raw.status, raw.stage, raw.score, raw.last_reply_at),
      };
    });
  const billingPeriod = buildMonthBucket(
    currentBillingKey,
    billingLeads,
    true,
    `${usagePeriod.dataLabel} · billing through ${usagePeriod.label.split(" – ")[1] ?? usagePeriod.label}`,
    monthlyLimit,
  );

  const subscriptionLabelDate = new Date(subscriptionStartIso);

  return {
    subscriptionStart: subscriptionStartIso,
    subscriptionLabel: format(subscriptionLabelDate, "d MMM yyyy"),
    planName,
    monthlyLimit,
    totalLeadsAllTime: billableLeads.length,
    totalQualifiedAllTime,
    totalHotAllTime,
    totalSiteVisitsAllTime,
    pausedExcludedThisPeriod: excludedFromVaaniThisPeriod,
    billingPeriod,
    months,
  };
}

export function parseMonthKey(raw: string | undefined, fallback: string): string {
  if (raw && /^\d{4}-\d{2}$/.test(raw)) {
    parse(`${raw}-01`, "yyyy-MM-dd", new Date());
    return raw;
  }
  return fallback;
}
