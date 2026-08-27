import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { resolveLeadCreditLimit } from "@/lib/dashboard/credit-limit";
import {
  billingAnchorDay,
  billingPeriodEndUtcIso,
  billingPeriodKey,
  billingPeriodKeysBetween,
  billingPeriodLabel,
  billingPeriodStartUtcIso,
  isoInRange,
  istWeekBuckets,
} from "@/lib/dashboard/billing-cycle";
import {
  istMonthEndUtcIso,
  istMonthKey,
  istMonthKeysBetween,
  istMonthLabel,
  istMonthStartUtcIso,
} from "@/lib/site-visits/ist-time";
import {
  leadDisplayStatus,
  leadHasSiteVisit,
  leadIsVaaniQualified,
  type LeadCreditDisplayStatus,
} from "@/lib/dashboard/lead-credits-history";
import { filterCreditEligibleLeads } from "@/lib/leads/broker-form-lead";
import { resolveLeadUsagePeriod } from "@/lib/dashboard/lead-usage-period";

export type ReportMetrics = {
  leads: number;
  hot: number;
  warm: number;
  cold: number;
  newLeads: number;
  qualified: number;
  engaged: number;
  reengaged: number;
  siteVisits: number;
  extraBillable: number;
  conversionPct: number;
};

export type MonthlyReportRow = ReportMetrics & {
  periodKey: string;
  label: string;
  isCurrent: boolean;
  creditsLimit: number;
  creditsRemaining: number;
};

export type WeeklyReportRow = ReportMetrics & {
  weekKey: string;
  label: string;
};

export type LeadReportsData = {
  businessName: string;
  planName: string;
  monthlyLimit: number;
  billingAnchorDay: number;
  nextResetLabel: string;
  currentPeriodKey: string;
  currentPeriodLabel: string;
  currentBillingMonthLabel: string;
  monthly: MonthlyReportRow[];
  calendarMonthly: MonthlyReportRow[];
  weekly: WeeklyReportRow[];
};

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
  last_contact_at?: string | null;
  last_reply_at?: string | null;
  last_customer_message_at?: string | null;
  follow_up_step?: number | null;
};

const PAGE_SIZE = 1000;

async function fetchAllReportLeads(db: SupabaseClient, clientId: string, startIso: string): Promise<RawLead[]> {
  const rows: RawLead[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await db
      .from("leads")
      .select(
        "id, lead_id, name, phone, score, stage, status, channel, created_at, next_follow_up, last_contact_at, last_reply_at, last_customer_message_at, follow_up_step, primary_project_name, property_interest, primary_source, sources",
      )
      .eq("client_id", clientId)
      .gte("created_at", startIso)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const page = (data ?? []) as RawLead[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

async function fetchAllSiteVisitLeadIds(db: SupabaseClient, clientId: string): Promise<Set<string>> {
  const leadIds = new Set<string>();
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await db
      .from("site_visits")
      .select("lead_id")
      .eq("client_id", clientId)
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const page = data ?? [];
    for (const visit of page as Array<{ lead_id?: string | null }>) {
      if (visit.lead_id) leadIds.add(visit.lead_id);
    }
    if (page.length < PAGE_SIZE) return leadIds;
  }
}

function isReEngagedLead(raw: RawLead): boolean {
  const step =
    typeof raw.follow_up_step === "number" && !Number.isNaN(raw.follow_up_step)
      ? raw.follow_up_step
      : Number(raw.follow_up_step ?? 0);
  if (step < 1) return false;
  const created = raw.created_at ? new Date(raw.created_at).getTime() : 0;
  // Customer message only — do not treat Vaani/system last_reply_at as re-engagement.
  const replied = raw.last_customer_message_at
    ? new Date(raw.last_customer_message_at).getTime()
    : 0;
  if (!created || !replied || Number.isNaN(created) || Number.isNaN(replied)) return false;
  return replied > created + 24 * 60 * 60 * 1000;
}

function countMetrics(
  leads: RawLead[],
  siteVisitLeadIds: Set<string>,
  limit: number,
): ReportMetrics {
  let hot = 0;
  let warm = 0;
  let cold = 0;
  let newLeads = 0;
  let qualified = 0;
  let engaged = 0;
  let reengaged = 0;
  let siteVisits = 0;

  for (const raw of leads) {
    const visitDate = raw.next_follow_up ? raw.next_follow_up.slice(0, 10) : null;
    const booked = leadHasSiteVisit(raw.stage, visitDate, raw.lead_id, siteVisitLeadIds);
    const disp = leadDisplayStatus(raw.status, raw.stage, raw.score);
    if (disp === "hot") hot += 1;
    else if (disp === "warm") warm += 1;
    else if (disp === "cold") cold += 1;
    else newLeads += 1;
    if (leadIsVaaniQualified(raw.status, raw.stage, raw.score, raw.last_reply_at)) qualified += 1;
    if (booked) siteVisits += 1;
    const hasEngagement =
      disp !== "new" ||
      Boolean(raw.last_reply_at) ||
      Boolean(raw.last_contact_at) ||
      (typeof raw.score === "number" && raw.score > 0);
    if (hasEngagement) engaged += 1;
    if (isReEngagedLead(raw)) reengaged += 1;
  }

  const total = leads.length;
  const extraBillable = Math.max(total - limit, 0);
  const conversionPct = total > 0 ? Math.round((siteVisits / total) * 1000) / 10 : 0;

  return {
    leads: total,
    hot,
    warm,
    cold,
    newLeads,
    qualified,
    engaged,
    reengaged,
    siteVisits,
    extraBillable,
    conversionPct,
  };
}

function filterLeadsInRange(leads: RawLead[], startIso: string, endIso: string): RawLead[] {
  return leads.filter((l) => isoInRange(l.created_at, startIso, endIso));
}

export async function fetchLeadReports(supabase: SupabaseClient, clientId: string): Promise<LeadReportsData> {
  const now = new Date();
  const db = createServiceRoleClient() ?? supabase;

  const { data: clientRow } = await db
    .from("clients")
    .select("business_name, created_at, billing_cycle_start, lead_credit_limit")
    .eq("id", clientId)
    .maybeSingle();

  const client = clientRow as {
    business_name?: string | null;
    created_at?: string | null;
    billing_cycle_start?: string | null;
    lead_credit_limit?: number | null;
  } | null;

  const anchorDay = billingAnchorDay(client?.billing_cycle_start);
  const monthlyLimit = resolveLeadCreditLimit(client?.lead_credit_limit);
  const historyStart = client?.created_at ?? now.toISOString();
  const billingStart = client?.billing_cycle_start ?? historyStart;
  const currentPeriodKey = billingPeriodKey(now, anchorDay);
  const usagePeriod = resolveLeadUsagePeriod(now);
  // A client may have been created during July, but the transition bill starts
  // on 22 June. Load from whichever date is earlier so the billing card never
  // drops the June portion of this single billing window.
  const reportStartIso =
    new Date(usagePeriod.startIso).getTime() < new Date(historyStart).getTime()
      ? usagePeriod.startIso
      : historyStart;

  const [leadRows, siteVisitLeadIds] = await Promise.all([
    fetchAllReportLeads(db, clientId, reportStartIso),
    fetchAllSiteVisitLeadIds(db, clientId),
  ]);

  const allLeads = await filterCreditEligibleLeads(db, leadRows);
  const periodKeys = billingPeriodKeysBetween(billingStart, now, anchorDay);

  const usageMetrics = countMetrics(
    filterLeadsInRange(allLeads, usagePeriod.startIso, usagePeriod.dataEndIso),
    siteVisitLeadIds,
    monthlyLimit,
  );
  const currentBillingLabel = `${usagePeriod.dataLabel} · billing through ${usagePeriod.label.split(" – ")[1] ?? usagePeriod.label}`;
  const monthly: MonthlyReportRow[] = periodKeys
    .map((periodKey) => {
      const startIso = billingPeriodStartUtcIso(periodKey, anchorDay);
      const endIso = billingPeriodEndUtcIso(periodKey, anchorDay);
      const bucket = filterLeadsInRange(allLeads, startIso, endIso);
      const m = countMetrics(bucket, siteVisitLeadIds, monthlyLimit);
      if (periodKey === currentPeriodKey) {
        return {
          periodKey,
          label: currentBillingLabel,
          isCurrent: true,
          creditsLimit: monthlyLimit,
          creditsRemaining: Math.max(monthlyLimit - usageMetrics.leads, 0),
          ...usageMetrics,
        };
      }
      return {
        periodKey,
        label: billingPeriodLabel(periodKey, anchorDay),
        isCurrent: periodKey === currentPeriodKey,
        creditsLimit: monthlyLimit,
        creditsRemaining: Math.max(monthlyLimit - m.leads, 0),
        ...m,
      };
    })
    .reverse();

  const weekly: WeeklyReportRow[] = istWeekBuckets(8, now).map((w) => {
    const bucket = filterLeadsInRange(allLeads, w.startIso, w.endIso);
    return { weekKey: w.weekKey, label: w.label, ...countMetrics(bucket, siteVisitLeadIds, monthlyLimit) };
  });

  const currentCalendarKey = istMonthKey(now);
  const calendarMonthly: MonthlyReportRow[] = istMonthKeysBetween(historyStart, now)
    .map((monthKey) => {
      const startIso = istMonthStartUtcIso(monthKey);
      const endIso = istMonthEndUtcIso(monthKey);
      const bucket = filterLeadsInRange(allLeads, startIso, endIso);
      const m = countMetrics(bucket, siteVisitLeadIds, monthlyLimit);
      return {
        periodKey: monthKey,
        label: istMonthLabel(monthKey),
        isCurrent: monthKey === currentCalendarKey,
        creditsLimit: monthlyLimit,
        creditsRemaining: Math.max(monthlyLimit - m.leads, 0),
        ...m,
      };
    })
    .reverse();

  return {
    businessName: client?.business_name?.trim() || "Client",
    planName: "Premium Plan",
    monthlyLimit,
    billingAnchorDay: anchorDay,
    nextResetLabel: new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(new Date(usagePeriod.overageEndIso).getTime() + 1)),
    currentPeriodKey,
    currentPeriodLabel: currentBillingLabel,
    currentBillingMonthLabel: currentBillingLabel,
    monthly,
    calendarMonthly,
    weekly,
  };
}

export function reportMetricsToCsvRows(
  rows: Array<{ label: string } & ReportMetrics>,
  kind: "monthly" | "weekly",
): string {
  const header = [
    kind === "monthly" ? "Billing period" : "Week",
    "Leads",
    "Hot",
    "Warm",
    "Cold",
    "New",
    "Engaged",
    "Re-engaged",
    "Qualified",
    "Site visits",
    "Conversion %",
    "Extra billable",
  ].join(",");
  const lines = rows.map((r) =>
    [
      `"${r.label.replace(/"/g, '""')}"`,
      r.leads,
      r.hot,
      r.warm,
      r.cold,
      r.newLeads,
      r.engaged,
      r.reengaged,
      r.qualified,
      r.siteVisits,
      r.conversionPct,
      r.extraBillable,
    ].join(","),
  );
  return [header, ...lines].join("\n");
}

export type { LeadCreditDisplayStatus };
