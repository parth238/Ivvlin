/**
 * Salesperson performance report — mirrors Vaani monthly report structure
 * but focused on human follow-up discipline (missed deadlines, completion, per-lead detail).
 */

export type SalespersonOption = {
  id: string;
  name: string;
  email: string;
  projectName: string;
};

export type SalespersonLeadPerfRow = {
  leadId: string;
  leadName: string;
  phone: string;
  stage: string;
  status: string;
  interest: string;
  engagement: string;
  followUpsTotal: number;
  followUpsCompleted: number;
  followUpsOverdue: number;
  followUpsCancelled: number;
  missedDeadlines: number;
  /** Completed after scheduled time */
  lateCompletions: number;
  rescheduleCount: number;
  siteVisitAt: string | null;
  siteVisitStatus: string | null;
  lastContactAt: string | null;
  nextFollowUpAt: string | null;
  /** ISO list of missed/overdue follow-up times for the detail page */
  missedAtLabels: string[];
};

export type SalespersonPerformanceReportPayload = {
  salespersonId: string;
  salespersonName: string;
  salespersonEmail: string;
  projectName: string;
  clientName: string;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  /** daily | weekly | monthly — used in PDF title / filename */
  reportKind?: "daily" | "weekly" | "monthly";
  generatedAt: string;
  empty: boolean;
  summary: {
    assignedLeads: number;
    followUpsTotal: number;
    followUpsCompleted: number;
    followUpsOverdue: number;
    followUpsDue: number;
    followUpsScheduled: number;
    followUpsCancelled: number;
    missedDeadlines: number;
    lateCompletions: number;
    rescheduleEvents: number;
    completionRatePct: number;
    avgFollowUpsPerLead: number;
    siteVisitsBooked: number;
    siteVisitsCompleted: number;
    siteVisitsNoShow: number;
    reengagedLeads: number;
    slaBreachedLeads: number;
  };
  insights: string[];
  recommendations: string[];
  leadRows: SalespersonLeadPerfRow[];
  /** Top missed leads (sorted by missedDeadlines desc) */
  missedLeadRows: SalespersonLeadPerfRow[];
};
