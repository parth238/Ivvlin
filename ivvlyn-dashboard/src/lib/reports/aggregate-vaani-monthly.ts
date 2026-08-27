import type { SupabaseClient } from "@supabase/supabase-js";
import { format } from "date-fns";
import {
  leadDisplayStatus,
  leadHasSiteVisit,
  leadIsVaaniQualified,
} from "@/lib/dashboard/lead-credits-history";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { buildVaaniInsights, pct } from "@/lib/reports/vaani-insights";
import { emptySourceRows, normalizeVaaniSource, SOURCE_LABELS } from "@/lib/reports/vaani-source-label";
import type {
  ProjectRow,
  SourceRow,
  VaaniMonthlyReportPayload,
} from "@/lib/reports/vaani-monthly-types";
import { filterCreditEligibleLeads } from "@/lib/leads/broker-form-lead";
import { canonicalizeProjectLabel } from "@/lib/leads/lead-table-fields";
import { matchCtwaPrefill } from "@/lib/automation/ctwa-allowlist";
import { istMonthEndUtcIso, istMonthLabel, istMonthStartUtcIso } from "@/lib/site-visits/ist-time";
import { istDayBuckets, istWeekBuckets } from "@/lib/dashboard/billing-cycle";
import { resolveLeadUsagePeriod } from "@/lib/dashboard/lead-usage-period";
import { resolveLeadCreditLimit } from "@/lib/dashboard/credit-limit";

const OFFICE_START_MIN = 10 * 60;
const OFFICE_END_MIN = 19 * 60;
const DAY_MS = 24 * 60 * 60 * 1000;

type RawLead = {
  id: string;
  lead_id: string;
  name: string | null;
  score: number | null;
  stage: string | null;
  status: string | null;
  channel: string | null;
  primary_source: string | null;
  sources: string | null;
  primary_project_name: string | null;
  property_interest: string | null;
  ad_project?: string | null;
  created_at: string;
  next_follow_up: string | null;
  last_contact_at: string | null;
  last_reply_at: string | null;
  last_customer_message_at?: string | null;
  assigned_to: string | null;
  follow_up_step: number | null;
};

type RawMessage = {
  direction?: string | null;
  sender_type?: string | null;
  lead_id?: string | null;
  created_at?: string | null;
  message_body?: string | null;
  content?: string | null;
};

function istMinutesOfDay(iso: string): number {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "numeric",
    hour12: false,
  }).formatToParts(new Date(iso));
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

function istDayKey(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const y = parts.find((p) => p.type === "year")?.value ?? "";
  const mo = parts.find((p) => p.type === "month")?.value ?? "";
  const d = parts.find((p) => p.type === "day")?.value ?? "";
  return `${y}-${mo}-${d}`;
}

function isEngaged(
  disp: ReturnType<typeof leadDisplayStatus>,
  _row: RawLead,
  hasRealReply: boolean,
): boolean {
  // Customer must actually reply (not CTWA prefill / Vaani-only contact).
  return hasRealReply || disp === "hot" || disp === "warm";
}

function projectName(row: RawLead): string {
  const raw = [row.primary_project_name, row.property_interest, row.ad_project]
    .map((v) => String(v ?? "").trim())
    .find((v) => v && !/^yes$/i.test(v) && v.toLowerCase() !== "n/a");
  if (!raw) return "Unspecified";
  return canonicalizeProjectLabel(raw) || raw;
}

/** Customer came back after follow-up — not the same-day CTWA click. */
function isReEngagedLead(row: RawLead): boolean {
  const step =
    typeof row.follow_up_step === "number" && !Number.isNaN(row.follow_up_step)
      ? row.follow_up_step
      : Number(row.follow_up_step ?? 0);
  if (step < 1) return false;
  const created = row.created_at ? new Date(row.created_at).getTime() : 0;
  // Prefer customer timestamp only — last_reply_at can be Vaani/system noise.
  const replied = row.last_customer_message_at
    ? new Date(row.last_customer_message_at).getTime()
    : 0;
  if (!created || !replied || Number.isNaN(created) || Number.isNaN(replied)) return false;
  return replied > created + DAY_MS;
}

function messageBody(row: RawMessage): string {
  return String(row.message_body ?? row.content ?? "").trim();
}

/** True when inbound text is a real reply — not CTWA ad prefill / thin greeting. */
function isRealCustomerReplyText(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (matchCtwaPrefill(t)) return false;
  const lower = t.toLowerCase();
  if (lower.length < 8) return false;
  if (/^(hi+|hello|hey|namaste|ok|okay|yes|no|hmm+|hii+|interested|info|details|price)\.?!?$/i.test(lower)) {
    return false;
  }
  if (/^(hi+|hello|hey)[,!]?\s+[a-z0-9 .'-]{0,40}$/i.test(lower) && lower.length < 50) return false;
  if (/^interested in .+, send me details/i.test(lower)) return false;
  return true;
}

const PAGE_SIZE = 1000;

async function fetchAllReportLeads(
  db: SupabaseClient,
  clientId: string,
  startIso: string,
  endIso: string,
): Promise<RawLead[]> {
  const rows: RawLead[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await db
      .from("leads")
      .select(
        "id, lead_id, name, score, stage, status, channel, primary_source, sources, primary_project_name, property_interest, ad_project, created_at, next_follow_up, last_contact_at, last_reply_at, last_customer_message_at, assigned_to, follow_up_step",
      )
      .eq("client_id", clientId)
      .gte("created_at", startIso)
      .lte("created_at", endIso)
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

async function fetchAllPeriodMessages(
  db: SupabaseClient,
  leadIds: string[],
  startIso: string,
  endIso: string,
): Promise<RawMessage[]> {
  const messages: RawMessage[] = [];
  for (let chunkStart = 0; chunkStart < leadIds.length; chunkStart += 200) {
    const ids = leadIds.slice(chunkStart, chunkStart + 200);
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await db
        .from("messages")
        .select("id, direction, sender_type, created_at, lead_id, message_body, content")
        .in("lead_id", ids)
        .gte("created_at", startIso)
        .lte("created_at", endIso)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, from + PAGE_SIZE - 1);
      if (error) {
        // Older schemas may lack `content` — retry with message_body only.
        const retry = await db
          .from("messages")
          .select("id, direction, sender_type, created_at, lead_id, message_body")
          .in("lead_id", ids)
          .gte("created_at", startIso)
          .lte("created_at", endIso)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(from, from + PAGE_SIZE - 1);
        if (retry.error) throw retry.error;
        const page = (retry.data ?? []) as RawMessage[];
        messages.push(...page);
        if (page.length < PAGE_SIZE) break;
        continue;
      }
      const page = (data ?? []) as RawMessage[];
      messages.push(...page);
      if (page.length < PAGE_SIZE) break;
    }
  }
  return messages;
}

export async function aggregateVaaniReport(
  supabase: SupabaseClient,
  clientId: string,
  period: {
    type: "monthly" | "weekly" | "daily";
    key: string;
    label: string;
    startIso: string;
    endIso: string;
  },
): Promise<VaaniMonthlyReportPayload> {
  const db = createServiceRoleClient() ?? supabase;
  const { type, key, label, startIso, endIso } = period;
  const generatedAt = format(new Date(), "d MMM yyyy, h:mm a");

  const { data: clientRow } = await db
    .from("clients")
    .select("business_name, lead_credit_limit, billing_cycle_start")
    .eq("id", clientId)
    .maybeSingle();

  const client = clientRow as {
    business_name?: string | null;
    lead_credit_limit?: number | null;
    billing_cycle_start?: string | null;
  } | null;

  const creditsLimit = resolveLeadCreditLimit(client?.lead_credit_limit);

  const [leadRows, siteVisitLeadIds] = await Promise.all([
    fetchAllReportLeads(db, clientId, startIso, endIso),
    fetchAllSiteVisitLeadIds(db, clientId),
  ]);

  // Keep PDF totals on the same eligibility policy as the billing counter:
  // normal leads plus broker-form leads that Vaani actually engaged.
  const leads = await filterCreditEligibleLeads(db, leadRows);
  const empty = leads.length === 0;
  const leadUuids = leads.map((l) => l.id).filter(Boolean);
  const uuidToLeadId = new Map(leads.map((l) => [l.id, l.lead_id]));

  let msgRows: RawMessage[] = [];
  if (leadUuids.length > 0) {
    msgRows = await fetchAllPeriodMessages(db, leadUuids, startIso, endIso);
  }

  const realReplyLeadIds = new Set<string>();
  let automatedReplies = 0;
  let followUpsSent = 0;
  for (const row of msgRows) {
    if (row.direction === "outbound" && (row.sender_type === "vaani_ai" || row.sender_type === "interakt_bot")) {
      automatedReplies += 1;
    }
    if (row.direction === "outbound") followUpsSent += 1;
    if (row.direction === "inbound" && row.lead_id && isRealCustomerReplyText(messageBody(row))) {
      realReplyLeadIds.add(row.lead_id);
      const textId = uuidToLeadId.get(row.lead_id);
      if (textId) realReplyLeadIds.add(textId);
    }
  }

  let hot = 0;
  let warm = 0;
  let cold = 0;
  let newLeads = 0;
  let engaged = 0;
  let reengaged = 0;
  let qualified = 0;
  let siteVisits = 0;
  let officeHourLeads = 0;
  let afterOfficeHourLeads = 0;

  const sourceMap = emptySourceRows();
  const projectMap = new Map<string, ProjectRow>();
  const hourCounts = new Array(24).fill(0) as number[];
  const dailyMap = new Map<string, number>();
  let morning = 0;
  let afternoon = 0;
  let evening = 0;
  let night = 0;

  let assignedToSales = 0;
  let hotPending = 0;
  let qualifiedNotContacted = 0;
  let followedUpLeads = 0;
  let repliedToFollowUp = 0;
  let followUpHigh = 0;
  let followUpMedium = 0;
  let followUpLow = 0;

  for (const row of leads) {
    const visitDate = row.next_follow_up ? row.next_follow_up.slice(0, 10) : null;
    const booked = leadHasSiteVisit(row.stage, visitDate, row.lead_id, siteVisitLeadIds);
    const hasRealReply = realReplyLeadIds.has(row.id) || realReplyLeadIds.has(row.lead_id);
    // Require a real reply for Hot/Warm so CTWA-only cold leads stay cold/new.
    const replyAtForTemp = hasRealReply ? row.last_reply_at || row.last_customer_message_at || row.created_at : null;
    const disp = leadDisplayStatus(row.status, row.stage, row.score, replyAtForTemp);
    const qual = leadIsVaaniQualified(row.status, row.stage, row.score, replyAtForTemp);
    const eng = isEngaged(disp, row, hasRealReply);

    if (disp === "hot") hot += 1;
    else if (disp === "warm") warm += 1;
    else if (disp === "cold") cold += 1;
    else newLeads += 1;
    if (eng) engaged += 1;
    if (qual) qualified += 1;
    if (booked) siteVisits += 1;
    if (isReEngagedLead(row)) reengaged += 1;

    const fuStep =
      typeof row.follow_up_step === "number" && !Number.isNaN(row.follow_up_step)
        ? row.follow_up_step
        : Number(row.follow_up_step ?? 0);
    if (fuStep >= 1) {
      followedUpLeads += 1;
      if (hasRealReply) {
        repliedToFollowUp += 1;
        if (disp === "hot") followUpHigh += 1;
        else if (disp === "warm") followUpMedium += 1;
        else followUpLow += 1;
      }
    }

    const mins = istMinutesOfDay(row.created_at);
    if (mins >= OFFICE_START_MIN && mins <= OFFICE_END_MIN) officeHourLeads += 1;
    else afterOfficeHourLeads += 1;

    const hour = Math.floor(mins / 60);
    hourCounts[hour] += 1;

    if (hour >= 6 && hour < 12) morning += 1;
    else if (hour >= 12 && hour < 17) afternoon += 1;
    else if (hour >= 17 && hour < 21) evening += 1;
    else night += 1;

    const dayKey = istDayKey(row.created_at);
    dailyMap.set(dayKey, (dailyMap.get(dayKey) ?? 0) + 1);

    const src = normalizeVaaniSource(row.primary_source, row.sources, row.channel);
    const sr = sourceMap[src];
    sr.leads += 1;
    if (eng) sr.engaged += 1;
    if (qual) sr.qualified += 1;
    if (booked) sr.siteVisits += 1;

    const proj = projectName(row);
    const pr =
      projectMap.get(proj) ??
      ({
        project: proj,
        leads: 0,
        hot: 0,
        warm: 0,
        cold: 0,
        engaged: 0,
        qualified: 0,
        siteVisits: 0,
        conversionPct: 0,
      } satisfies ProjectRow);
    pr.leads += 1;
    if (disp === "hot") pr.hot += 1;
    else if (disp === "warm") pr.warm += 1;
    else if (disp === "cold") pr.cold += 1;
    if (eng) pr.engaged += 1;
    if (qual) pr.qualified += 1;
    if (booked) pr.siteVisits += 1;
    projectMap.set(proj, pr);

    if (row.assigned_to?.trim()) assignedToSales += 1;
    if (disp === "hot" && !row.last_contact_at) hotPending += 1;
    if (qual && !row.assigned_to?.trim()) qualifiedNotContacted += 1;
  }

  const total = leads.length;
  const leadsReplied = leads.filter(
    (row) => realReplyLeadIds.has(row.id) || realReplyLeadIds.has(row.lead_id),
  ).length;
  // Reply rate vs all period leads — cold CTWA with no real reply lowers the rate.
  const replyRatePct = pct(leadsReplied, total);

  const sources: SourceRow[] = SOURCE_LABELS.map((source) => {
    const r = sourceMap[source];
    return { ...r, conversionPct: pct(r.siteVisits, r.leads) };
  }).filter((r) => r.leads > 0);

  const projects = [...projectMap.values()]
    .map((p) => ({ ...p, conversionPct: pct(p.siteVisits, p.leads) }))
    .sort((a, b) => b.leads - a.leads);

  const bestSource =
    sources.length > 0 ? sources.reduce((a, b) => (b.leads > a.leads ? b : a)).source : null;
  const weakestSource =
    sources.length > 1 ? sources.reduce((a, b) => (b.leads < a.leads ? b : a)).source : null;
  const topProject = projects[0]?.project ?? null;
  const leastProject = projects.length > 1 ? projects[projects.length - 1]?.project ?? null : null;

  const hourDistribution = hourCounts
    .map((count, hour) => ({
      hour,
      label: `${hour === 0 ? 12 : hour > 12 ? hour - 12 : hour}${hour < 12 ? "am" : "pm"}`,
      count,
    }))
    .filter((h) => h.count > 0);
  const bestHourEntry = hourDistribution.reduce(
    (best, h) => (h.count > best.count ? h : best),
    { hour: 0, label: "—", count: 0 },
  );

  const dailyTrend = [...dailyMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({
      date,
      label: format(new Date(`${date}T12:00:00`), "d MMM"),
      count,
    }));
  const peakDay =
    dailyTrend.length > 0
      ? dailyTrend.reduce((a, b) => (b.count > a.count ? b : a)).label
      : null;
  const lowDay =
    dailyTrend.length > 0
      ? dailyTrend.reduce((a, b) => (b.count < a.count ? b : a)).label
      : null;

  const creditsUsed = total;
  const creditsLeft = Math.max(creditsLimit - creditsUsed, 0);
  const overbilled = Math.max(creditsUsed - creditsLimit, 0);

  const payload: VaaniMonthlyReportPayload = {
    clientName: client?.business_name?.trim() || "Client",
    planName: "Premium Plan",
    periodType: type,
    monthKey: key,
    monthLabel: label,
    generatedAt,
    empty,
    summary: {
      totalLeads: total,
      hot,
      warm,
      cold,
      newLeads,
      engaged,
      reengaged,
      qualified,
      siteVisits,
      conversionPct: pct(siteVisits, total),
      engagementPct: pct(engaged, total),
      qualificationPct: pct(qualified, total),
      creditsLimit,
      creditsUsed,
      creditsLeft,
      overbilled,
    },
    temperature: { hot, warm, cold, newLeads },
    sources,
    bestSource,
    weakestSource,
    projects,
    topProject,
    leastProject,
    officeHourLeads,
    afterOfficeHourLeads,
    afterOfficeHourPct: pct(afterOfficeHourLeads, total),
    hourDistribution,
    bestHour: bestHourEntry.label,
    timeOfDay: { morning, afternoon, evening, night },
    dailyTrend,
    peakDay,
    lowDay,
    followUp: {
      automatedReplies,
      followUpsSent,
      leadsReplied,
      replyRatePct,
      avgFirstResponseMin: null,
      dataAvailable: msgRows.length > 0,
    },
    conversion: {
      rateAchievedPct: pct(siteVisits, total),
      engagedToVisitPct: pct(siteVisits, engaged),
      qualifiedToVisitPct: pct(siteVisits, qualified),
      siteVisits,
      totalLeads: total,
      engaged,
      qualified,
    },
    responseQuality: {
      followedUpLeads,
      repliedToFollowUp,
      highQuality: followUpHigh,
      mediumQuality: followUpMedium,
      lowQuality: followUpLow,
      qualityScorePct: pct(followUpHigh + followUpMedium, repliedToFollowUp),
      dataAvailable: followedUpLeads > 0,
    },
    handover: {
      assignedToSales,
      hotPending,
      qualifiedNotContacted,
      siteVisitBooked: siteVisits,
    },
    insights: [],
    recommendations: [],
  };

  const { insights, recommendations } = buildVaaniInsights(payload);
  payload.insights = insights;
  payload.recommendations = recommendations;

  return payload;
}

export async function aggregateVaaniMonthlyReport(
  supabase: SupabaseClient,
  clientId: string,
  monthKey: string,
): Promise<VaaniMonthlyReportPayload> {
  return aggregateVaaniReport(supabase, clientId, {
    type: "monthly",
    key: monthKey,
    label: istMonthLabel(monthKey),
    startIso: istMonthStartUtcIso(monthKey),
    endIso: istMonthEndUtcIso(monthKey),
  });
}

/**
 * The downloadable billing report must use the active credit/overage window,
 * not only the current calendar month. This is especially important during a
 * transition window that begins in the previous month.
 */
export async function aggregateVaaniBillingReport(
  supabase: SupabaseClient,
  clientId: string,
): Promise<VaaniMonthlyReportPayload> {
  const period = resolveLeadUsagePeriod();
  return aggregateVaaniReport(supabase, clientId, {
    type: "monthly",
    key: `billing-${period.startIso.slice(0, 7)}`,
    label: `${period.dataLabel} (billing through ${period.label.split(" – ")[1] ?? period.label})`,
    startIso: period.startIso,
    endIso: period.dataEndIso,
  });
}

export async function aggregateVaaniWeeklyReport(
  supabase: SupabaseClient,
  clientId: string,
  weekKey: string,
): Promise<VaaniMonthlyReportPayload> {
  const buckets = istWeekBuckets(12);
  const bucket = buckets.find((b) => b.weekKey === weekKey) ?? buckets[buckets.length - 1]!;
  return aggregateVaaniReport(supabase, clientId, {
    type: "weekly",
    key: bucket.weekKey,
    label: bucket.label,
    startIso: bucket.startIso,
    endIso: bucket.endIso,
  });
}

export async function aggregateVaaniDailyReport(
  supabase: SupabaseClient,
  clientId: string,
  dayKey: string,
): Promise<VaaniMonthlyReportPayload> {
  const buckets = istDayBuckets(30);
  const bucket = buckets.find((b) => b.dayKey === dayKey) ?? buckets[buckets.length - 1]!;
  return aggregateVaaniReport(supabase, clientId, {
    type: "daily",
    key: bucket.dayKey,
    label: bucket.label,
    startIso: bucket.startIso,
    endIso: bucket.endIso,
  });
}
