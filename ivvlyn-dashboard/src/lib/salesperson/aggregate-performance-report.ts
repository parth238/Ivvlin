import { SALESPERSON_EMAIL, SALESPERSON_NAME, SALESPERSON_PROJECT } from "@/lib/salesperson/mock-data";
import type { SalespersonFollowUp } from "@/lib/salesperson/followup-types";
import type { SalesLead } from "@/lib/salesperson/types";
import type {
  SalespersonLeadPerfRow,
  SalespersonOption,
  SalespersonPerformanceReportPayload,
} from "@/lib/salesperson/performance-report-types";

export const SALESPERSON_OPTIONS: SalespersonOption[] = [
  {
    id: "priyanka",
    name: SALESPERSON_NAME,
    email: SALESPERSON_EMAIL,
    projectName: SALESPERSON_PROJECT,
  },
];

export type PerformancePeriod = "1d" | "week" | "month" | "7d" | "30d" | "90d" | "all";

export type SalesReportKind = "daily" | "weekly" | "monthly";

function periodWindow(period: PerformancePeriod, now = new Date()): { start: Date; end: Date; label: string } {
  const end = now;
  if (period === "all") {
    return {
      start: new Date(0),
      end,
      label: "All time",
    };
  }
  if (period === "1d") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return {
      start,
      end,
      label: start.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
    };
  }
  if (period === "week") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const day = start.getDay(); // 0 Sun
    const mondayOffset = day === 0 ? -6 : 1 - day;
    start.setDate(start.getDate() + mondayOffset);
    start.setHours(0, 0, 0, 0);
    return {
      start,
      end,
      label: `Week of ${start.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`,
    };
  }
  if (period === "month") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return {
      start,
      end,
      label: start.toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
    };
  }
  const days = period === "7d" ? 7 : period === "30d" ? 30 : 90;
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
  return {
    start,
    end,
    label: `Last ${days} days`,
  };
}

export function reportKindToPeriod(kind: SalesReportKind): PerformancePeriod {
  if (kind === "daily") return "1d";
  if (kind === "weekly") return "week";
  return "month";
}

function inWindow(iso: string | null | undefined, start: Date, end: Date): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;
  return t >= start.getTime() && t <= end.getTime();
}

function fmtAt(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Build a salesperson performance payload from in-memory leads + follow-ups.
 * Ready to swap to Supabase later — same shape as Vaani report export.
 */
export function aggregateSalespersonPerformanceReport(input: {
  salesperson: SalespersonOption;
  leads: SalesLead[];
  followUps: SalespersonFollowUp[];
  period: PerformancePeriod;
  reportKind?: SalesReportKind;
  now?: Date;
}): SalespersonPerformanceReportPayload {
  const now = input.now ?? new Date();
  const { start, end, label } = periodWindow(input.period, now);
  const spId = input.salesperson.id;

  const leads = input.leads.filter(
    (l) => !l.assignedTo || l.assignedTo.toLowerCase() === input.salesperson.name.toLowerCase(),
  );

  const followUps = input.followUps.filter((f) => {
    if (f.salespersonId && f.salespersonId !== spId) return false;
    // Include if scheduled, completed, or cancelled in window — or still open overdue
    if (f.status === "overdue" || f.status === "due" || f.status === "scheduled") return true;
    if (f.completedAt && inWindow(f.completedAt, start, end)) return true;
    if (f.status === "cancelled" && inWindow(f.updatedAt, start, end)) return true;
    if (inWindow(f.scheduledAt, start, end)) return true;
    if (inWindow(f.createdAt, start, end)) return true;
    return false;
  });

  const byLead = new Map<string, SalespersonFollowUp[]>();
  for (const f of followUps) {
    const list = byLead.get(f.leadId) ?? [];
    list.push(f);
    byLead.set(f.leadId, list);
  }

  const leadRows: SalespersonLeadPerfRow[] = leads.map((lead) => {
    const fus = byLead.get(lead.leadId) ?? [];
    const completed = fus.filter((f) => f.status === "completed");
    const overdue = fus.filter((f) => f.status === "overdue");
    const cancelled = fus.filter((f) => f.status === "cancelled");
    const lateCompletions = completed.filter(
      (f) => f.completedAt && new Date(f.completedAt).getTime() > new Date(f.scheduledAt).getTime() + 60_000,
    );
    const missedDeadlines = overdue.length + lateCompletions.length;
    const missedAtLabels = [
      ...overdue.map((f) => `Overdue · ${fmtAt(f.scheduledAt)} · ${f.title}`),
      ...lateCompletions.map((f) => `Late · due ${fmtAt(f.scheduledAt)} · done ${fmtAt(f.completedAt!)} · ${f.title}`),
    ];
    const rescheduleCount = fus.reduce((n, f) => n + (f.rescheduleHistory?.length ?? 0), 0);

    return {
      leadId: lead.leadId,
      leadName: lead.name,
      phone: lead.phone,
      stage: lead.stage.replace(/_/g, " "),
      status: lead.status,
      interest: lead.interest,
      engagement: lead.engagement,
      followUpsTotal: fus.length,
      followUpsCompleted: completed.length,
      followUpsOverdue: overdue.length,
      followUpsCancelled: cancelled.length,
      missedDeadlines,
      lateCompletions: lateCompletions.length,
      rescheduleCount,
      siteVisitAt: lead.siteVisitAt,
      siteVisitStatus: lead.siteVisitStatus,
      lastContactAt: lead.lastContactAt,
      nextFollowUpAt: lead.nextFollowUpAt,
      missedAtLabels,
    };
  });

  // Also include leads that only appear via follow-ups (edge case)
  for (const [leadId, fus] of byLead) {
    if (leadRows.some((r) => r.leadId === leadId)) continue;
    const sample = fus[0]!;
    const completed = fus.filter((f) => f.status === "completed");
    const overdue = fus.filter((f) => f.status === "overdue");
    const lateCompletions = completed.filter(
      (f) => f.completedAt && new Date(f.completedAt).getTime() > new Date(f.scheduledAt).getTime() + 60_000,
    );
    leadRows.push({
      leadId,
      leadName: sample.leadName,
      phone: sample.leadPhone,
      stage: "—",
      status: "—",
      interest: "—",
      engagement: "—",
      followUpsTotal: fus.length,
      followUpsCompleted: completed.length,
      followUpsOverdue: overdue.length,
      followUpsCancelled: fus.filter((f) => f.status === "cancelled").length,
      missedDeadlines: overdue.length + lateCompletions.length,
      lateCompletions: lateCompletions.length,
      rescheduleCount: fus.reduce((n, f) => n + (f.rescheduleHistory?.length ?? 0), 0),
      siteVisitAt: null,
      siteVisitStatus: null,
      lastContactAt: null,
      nextFollowUpAt: null,
      missedAtLabels: [
        ...overdue.map((f) => `Overdue · ${fmtAt(f.scheduledAt)} · ${f.title}`),
        ...lateCompletions.map((f) => `Late · due ${fmtAt(f.scheduledAt)} · done ${fmtAt(f.completedAt!)} · ${f.title}`),
      ],
    });
  }

  const followUpsCompleted = followUps.filter((f) => f.status === "completed").length;
  const followUpsOverdue = followUps.filter((f) => f.status === "overdue").length;
  const followUpsDue = followUps.filter((f) => f.status === "due").length;
  const followUpsScheduled = followUps.filter((f) => f.status === "scheduled").length;
  const followUpsCancelled = followUps.filter((f) => f.status === "cancelled").length;
  const lateCompletions = followUps.filter(
    (f) =>
      f.status === "completed" &&
      f.completedAt &&
      new Date(f.completedAt).getTime() > new Date(f.scheduledAt).getTime() + 60_000,
  ).length;
  const missedDeadlines = followUpsOverdue + lateCompletions;
  const rescheduleEvents = followUps.reduce((n, f) => n + (f.rescheduleHistory?.length ?? 0), 0);
  const closedOrDone = followUpsCompleted + followUpsCancelled;
  const completionRatePct =
    closedOrDone + followUpsOverdue + followUpsDue + followUpsScheduled > 0
      ? round1((followUpsCompleted / Math.max(1, followUps.length)) * 100)
      : 0;
  const avgFollowUpsPerLead = leads.length > 0 ? round1(followUps.length / leads.length) : 0;

  const siteVisitsBooked = leads.filter((l) => Boolean(l.siteVisitAt)).length;
  const siteVisitsCompleted = leads.filter((l) => l.siteVisitStatus === "Completed").length;
  const siteVisitsNoShow = leads.filter((l) => l.siteVisitStatus === "No-show").length;
  const reengagedLeads = leads.filter((l) => l.engagement === "Re-engaged").length;
  const slaBreachedLeads = leads.filter((l) => {
    if (l.attemptCount > 0) return false;
    return new Date(l.firstResponseDueAt).getTime() < now.getTime();
  }).length;

  const missedLeadRows = [...leadRows]
    .filter((r) => r.missedDeadlines > 0)
    .sort((a, b) => b.missedDeadlines - a.missedDeadlines || b.followUpsOverdue - a.followUpsOverdue);

  const empty = leads.length === 0 && followUps.length === 0;

  const insights: string[] = [];
  if (followUpsOverdue > 0) {
    insights.push(`${followUpsOverdue} follow-up${followUpsOverdue === 1 ? "" : "s"} currently overdue — deadlines were missed and still open.`);
  }
  if (lateCompletions > 0) {
    insights.push(`${lateCompletions} follow-up${lateCompletions === 1 ? "" : "s"} completed after the scheduled time.`);
  }
  if (avgFollowUpsPerLead > 0) {
    insights.push(`Average ${avgFollowUpsPerLead} salesperson follow-up${avgFollowUpsPerLead === 1 ? "" : "s"} per assigned lead.`);
  }
  if (completionRatePct >= 70) {
    insights.push(`Strong completion rate at ${completionRatePct}% of tracked follow-ups.`);
  } else if (followUps.length > 0) {
    insights.push(`Completion rate is ${completionRatePct}% — room to close open tasks faster.`);
  }
  if (rescheduleEvents > 0) {
    insights.push(`${rescheduleEvents} reschedule event${rescheduleEvents === 1 ? "" : "s"} recorded — watch for repeated slips.`);
  }
  if (missedLeadRows.length > 0) {
    insights.push(`${missedLeadRows.length} lead${missedLeadRows.length === 1 ? "" : "s"} have at least one missed or late follow-up.`);
  }
  if (insights.length === 0) {
    insights.push("No major deadline issues in this period. Keep logging outcomes on every follow-up.");
  }

  const recommendations: string[] = [];
  if (followUpsOverdue > 0) {
    recommendations.push("Clear overdue follow-ups first thing today — complete with outcome or reschedule with a reason.");
  }
  if (avgFollowUpsPerLead < 1 && leads.length > 0) {
    recommendations.push("Many leads have no salesperson follow-up yet — schedule personal tasks for hot/warm leads.");
  }
  if (slaBreachedLeads > 0) {
    recommendations.push(`${slaBreachedLeads} lead${slaBreachedLeads === 1 ? "" : "s"} breached first-response SLA — log contact attempts promptly.`);
  }
  if (siteVisitsBooked > 0 && siteVisitsCompleted === 0) {
    recommendations.push("Site visits are booked but none completed in this view — confirm outcomes after each visit.");
  }
  if (recommendations.length === 0) {
    recommendations.push("Maintain daily follow-up hygiene: complete on time, note outcomes, and book site visits from Complete when ready.");
  }

  return {
    salespersonId: input.salesperson.id,
    salespersonName: input.salesperson.name,
    salespersonEmail: input.salesperson.email,
    projectName: input.salesperson.projectName,
    clientName: input.salesperson.projectName,
    periodLabel: label,
    periodStart: start.toISOString(),
    periodEnd: end.toISOString(),
    reportKind: input.reportKind,
    generatedAt: now.toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }),
    empty,
    summary: {
      assignedLeads: leads.length,
      followUpsTotal: followUps.length,
      followUpsCompleted,
      followUpsOverdue,
      followUpsDue,
      followUpsScheduled,
      followUpsCancelled,
      missedDeadlines,
      lateCompletions,
      rescheduleEvents,
      completionRatePct,
      avgFollowUpsPerLead,
      siteVisitsBooked,
      siteVisitsCompleted,
      siteVisitsNoShow,
      reengagedLeads,
      slaBreachedLeads,
    },
    insights,
    recommendations,
    leadRows: leadRows.sort((a, b) => b.missedDeadlines - a.missedDeadlines || b.followUpsTotal - a.followUpsTotal),
    missedLeadRows,
  };
}
