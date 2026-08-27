import type { ReengagementEvent } from "@/lib/salesperson/followup-types";
import type { SalesLead } from "@/lib/salesperson/types";

export type VaaniDailyLeadRow = {
  leadName: string;
  phone: string;
  engagement: string;
  interest: string;
  summary: string;
  lastContact: string | null;
  reengagedToday: boolean;
};

export type VaaniDailyReportPayload = {
  clientName: string;
  projectName: string;
  salespersonName: string;
  dayLabel: string;
  generatedAt: string;
  empty: boolean;
  summary: {
    assignedLeads: number;
    activeEngaged: number;
    reengagedToday: number;
    hotLeads: number;
    warmLeads: number;
    noReply: number;
    siteVisitsScheduled: number;
    messagesPreviewed: number;
  };
  insights: string[];
  leadRows: VaaniDailyLeadRow[];
  reengagementRows: { leadName: string; preview: string; at: string }[];
};

function startOfDay(now: Date) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function inToday(iso: string | null | undefined, start: Date, end: Date) {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return !Number.isNaN(t) && t >= start.getTime() && t <= end.getTime();
}

/** Daily Vaani activity snapshot for a salesperson’s assigned leads (client-side). */
export function aggregateVaaniDailyForSalesperson(input: {
  leads: SalesLead[];
  reengagements: ReengagementEvent[];
  salespersonName: string;
  projectName: string;
  now?: Date;
}): VaaniDailyReportPayload {
  const now = input.now ?? new Date();
  const start = startOfDay(now);
  const dayLabel = start.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const reToday = input.reengagements.filter((r) => inToday(r.occurredAt, start, now));
  const reLeadIds = new Set(reToday.map((r) => r.leadId));

  const leadRows: VaaniDailyLeadRow[] = input.leads.map((l) => ({
    leadName: l.name,
    phone: l.phone,
    engagement: l.engagement,
    interest: l.interest,
    summary: l.conversationSummary || l.transcriptSnippet || "—",
    lastContact: l.lastContactAt,
    reengagedToday: reLeadIds.has(l.leadId) || (l.engagement === "Re-engaged" && inToday(l.lastContactAt, start, now)),
  }));

  const activeEngaged = input.leads.filter(
    (l) => l.engagement === "Highly Active" || l.engagement === "Active" || l.engagement === "Re-engaged",
  ).length;
  const hotLeads = input.leads.filter((l) => l.interest === "Hot").length;
  const warmLeads = input.leads.filter((l) => l.interest === "Warm").length;
  const noReply = input.leads.filter((l) => l.engagement === "No Reply").length;
  const siteVisitsScheduled = input.leads.filter(
    (l) => l.status === "Site Visit Scheduled" || Boolean(l.siteVisitAt),
  ).length;
  const messagesPreviewed = reToday.filter((r) => Boolean(r.messagePreview)).length
    + input.leads.filter((l) => Boolean(l.transcriptSnippet)).length;

  const insights: string[] = [];
  if (reToday.length > 0) {
    insights.push(`${reToday.length} lead${reToday.length === 1 ? "" : "s"} re-engaged via Vaani today — complete contact and set next action.`);
  }
  if (hotLeads > 0) {
    insights.push(`${hotLeads} hot lead${hotLeads === 1 ? "" : "s"} in your book — prioritize personal follow-up.`);
  }
  if (noReply > 0) {
    insights.push(`${noReply} lead${noReply === 1 ? "" : "s"} still in No Reply — Vaani may still be nurturing; watch for replies.`);
  }
  if (insights.length === 0) {
    insights.push("Quiet Vaani day so far. Keep an eye on re-engagement alerts.");
  }

  return {
    clientName: input.projectName,
    projectName: input.projectName,
    salespersonName: input.salespersonName,
    dayLabel,
    generatedAt: now.toLocaleString("en-IN", {
      day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
    }),
    empty: input.leads.length === 0,
    summary: {
      assignedLeads: input.leads.length,
      activeEngaged,
      reengagedToday: reToday.length,
      hotLeads,
      warmLeads,
      noReply,
      siteVisitsScheduled,
      messagesPreviewed,
    },
    insights,
    leadRows: leadRows.sort((a, b) => Number(b.reengagedToday) - Number(a.reengagedToday)),
    reengagementRows: reToday.map((r) => ({
      leadName: r.leadName,
      preview: r.messagePreview || r.whatHappened || r.chatSummary || "Replied on WhatsApp",
      at: new Date(r.occurredAt).toLocaleString("en-IN", {
        hour: "numeric", minute: "2-digit",
      }),
    })),
  };
}
