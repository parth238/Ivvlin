import type { InterestLevel, OperationalStatus, SalesLead, SalesLeadStage, SiteVisitStatus } from "@/lib/salesperson/types";

type LeadRow = Record<string, unknown>;
type VisitRow = {
  lead_id?: string;
  scheduled_at?: string | null;
  status?: string | null;
};

function asStage(v: unknown): SalesLeadStage {
  const s = String(v ?? "new").toLowerCase();
  const map: Record<string, SalesLeadStage> = {
    new: "new",
    qualified: "qualified",
    follow_up: "follow_up",
    site_visit_booked: "site_visit_scheduled",
    visit_scheduled: "site_visit_scheduled",
    site_visit_scheduled: "site_visit_scheduled",
    site_visit_completed: "site_visit_completed",
    visited: "site_visit_completed",
    closed: "closed",
    closed_won: "closed",
    won: "closed",
    lost: "lost",
    closed_lost: "lost",
  };
  return map[s] ?? "new";
}

function asInterest(score: number | null, status: string | null): InterestLevel {
  const st = String(status ?? "").toLowerCase();
  if (st === "hot") return "Hot";
  if (st === "warm") return "Warm";
  if (st === "cold") return "Cold";
  if (score == null || Number.isNaN(score)) return "Unknown";
  if (score >= 70) return "Hot";
  if (score >= 40) return "Warm";
  if (score > 0) return "Cold";
  return "Unknown";
}

function asOperationalStatus(stage: SalesLeadStage, status: string | null): OperationalStatus {
  const st = String(status ?? "").toLowerCase();
  if (st === "lost" || stage === "lost") return "Lost";
  if (st === "closed" || stage === "closed") return "Closed";
  if (stage === "site_visit_scheduled") return "Site Visit Scheduled";
  if (stage === "follow_up") return "Follow-up Due";
  if (stage === "waiting_customer") return "Waiting for Customer";
  if (stage === "new") return "New";
  return "Action Required";
}

function asVisitStatus(v: string | null | undefined): SiteVisitStatus | null {
  if (!v) return null;
  const s = v.toLowerCase();
  if (s.includes("cancel")) return "Cancelled";
  if (s.includes("complete") || s === "done") return "Completed";
  if (s.includes("resched")) return "Rescheduled";
  if (s.includes("no") && s.includes("show")) return "No-show";
  if (s.includes("confirm")) return "Confirmed";
  if (s.includes("schedul") || s === "booked" || s === "pending") return "Scheduled";
  return "Proposed";
}

/** Map a `public.leads` row (+ optional visit) into salesperson UI shape. */
export function mapDbLeadToSalesLead(row: LeadRow, visit?: VisitRow | null): SalesLead {
  const score = row.score == null ? null : Number(row.score);
  const stage = asStage(row.stage);
  const statusRaw = row.status == null ? null : String(row.status);
  const channelRaw = String(row.channel ?? "whatsapp").toLowerCase();
  const leadId = String(row.lead_id ?? "");
  const id = String(row.id ?? leadId);
  const visitAt = visit?.scheduled_at ? String(visit.scheduled_at) : null;

  return {
    id,
    leadId,
    name: String(row.name ?? "Unknown"),
    phone: String(row.phone ?? ""),
    email: String(row.email ?? ""),
    project: String(row.primary_project_name ?? row.ad_project ?? row.property_interest ?? "—"),
    assignedTo: String(row.assigned_to ?? row.primary_salesperson_name ?? ""),
    stage,
    qualification: "Qualification Pending",
    status: asOperationalStatus(stage, statusRaw),
    interest: asInterest(score, statusRaw),
    engagement: "Active",
    channel: channelRaw === "instagram" ? "Instagram" : "WhatsApp",
    source: String(row.primary_source ?? row.sources ?? "Unknown"),
    lastContactAt: (row.last_contact_at as string) ?? (row.last_reply_at as string) ?? null,
    nextFollowUpAt: (row.next_follow_up as string) ?? null,
    siteVisitAt: visitAt,
    siteVisitStatus: asVisitStatus(visit?.status ?? null),
    budget: (row.budget as string) ?? null,
    propertyPreference: (row.bhk_preference as string) ?? null,
    purpose: null,
    purchaseTimeline: null,
    preferredLocation: (row.location_preference as string) ?? null,
    financingRequired:
      String(row.loan_required ?? "").toLowerCase() === "yes"
        ? "Yes"
        : String(row.loan_required ?? "").toLowerCase() === "no"
          ? "No"
          : "Unknown",
    probability: Math.max(0, Math.min(100, Math.round(score ?? 20))),
    firstResponseDueAt: (row.created_at as string) ?? new Date().toISOString(),
    createdAt: (row.created_at as string) ?? new Date().toISOString(),
    conversationSummary: String(row.message ?? "").slice(0, 240) || "No summary yet.",
    conversationInsight: "",
    transcriptSnippet: "",
    language: "Hinglish",
    attemptCount: typeof row.follow_up_step === "number" ? row.follow_up_step : Number(row.follow_up_step ?? 0),
    notes: [],
    timeline: [
      {
        id: `db-${leadId}-created`,
        at: (row.created_at as string) ?? new Date().toISOString(),
        title: "Lead synced from CRM",
        by: "System",
      },
    ],
  };
}

/** Map salesperson UI patch → `public.leads` columns we allow updating. */
export function salesLeadPatchToDb(patch: Partial<SalesLead>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (patch.name != null) out.name = patch.name;
  if (patch.phone != null) out.phone = patch.phone;
  if (patch.email != null) out.email = patch.email;
  if (patch.budget != null) out.budget = patch.budget;
  if (patch.preferredLocation != null) out.location_preference = patch.preferredLocation;
  if (patch.propertyPreference != null) out.bhk_preference = patch.propertyPreference;
  if (patch.nextFollowUpAt != null) out.next_follow_up = patch.nextFollowUpAt;
  if (patch.project != null) out.primary_project_name = patch.project;
  if (patch.financingRequired != null) out.loan_required = patch.financingRequired;
  if (patch.assignedTo != null) out.assigned_to = patch.assignedTo;

  if (patch.stage != null) {
    const stageMap: Record<SalesLeadStage, string> = {
      new: "new",
      qualified: "qualified",
      follow_up: "follow_up",
      site_visit_scheduled: "site_visit_booked",
      site_visit_completed: "site_visit_completed",
      waiting_customer: "follow_up",
      closed: "won",
      lost: "lost",
    };
    out.stage = stageMap[patch.stage] ?? patch.stage;
  }

  if (patch.interest != null) {
    const interestMap: Record<InterestLevel, string> = {
      Hot: "hot",
      Warm: "warm",
      Cold: "cold",
      Unknown: "new",
    };
    out.status = interestMap[patch.interest] ?? "new";
  }

  if (patch.status === "Lost") {
    out.status = "lost";
    out.stage = "lost";
  }
  if (patch.status === "Closed") {
    out.status = "closed";
    out.stage = "won";
  }

  return out;
}
