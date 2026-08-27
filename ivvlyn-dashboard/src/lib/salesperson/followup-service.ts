/**
 * Salesperson Follow-up Service (Mock layer)
 * All functions are pure / in-memory for now.
 * Replace each function body with a Supabase/API call when backend is ready.
 * The service never touches Vaani's follow_up_step, last_contact_at, or any
 * automated customer-messaging field.
 */

import type {
  SalespersonFollowUp,
  SalespersonFollowUpOutcome,
  SalespersonFollowUpPriority,
  SalespersonFollowUpStatus,
  SalespersonFollowUpType,
  RescheduleRevision,
  ReengagementEvent,
} from "./followup-types";
import type { SalesLead, LeadTimelineEvent } from "./types";
import { detectSiteVisitFromNote } from "./mock-data";

export type SuggestedLeadField = {
  key: string;
  label: string;
  oldValue: string;
  newValue: string;
};

/**
 * Extract lead field updates from a free-text salesperson note (EN/HI/Hinglish).
 * Used by complete-follow-up and contact-note flows.
 */
export function extractLeadFieldUpdatesFromNote(lead: SalesLead, note: string): SuggestedLeadField[] {
  const text = note.toLowerCase();
  const out: SuggestedLeadField[] = [];
  const push = (key: string, label: string, oldValue: string, newValue: string) => {
    if (!newValue || oldValue === newValue) return;
    if (out.some((s) => s.key === key)) return;
    out.push({ key, label, oldValue, newValue });
  };

  const bhk = note.match(/\b([1-5](?:\.\d)?)\s*bhk\b/i);
  if (bhk) {
    push("propertyPreference", "Property preference", lead.propertyPreference || "Not provided", `${bhk[1]} BHK`);
  } else if (/\bvilla\b/i.test(note)) {
    push("propertyPreference", "Property preference", lead.propertyPreference || "Not provided", "Villa");
  } else if (/\b(plot|residential plot)\b/i.test(note)) {
    push("propertyPreference", "Property preference", lead.propertyPreference || "Not provided", "Plot");
  } else if (/\bpenthouse\b/i.test(note)) {
    push("propertyPreference", "Property preference", lead.propertyPreference || "Not provided", "Penthouse");
  }

  const budget = note.match(/(₹\s*[\d.,]+\s*(?:cr|crore|lakh|lac)?|(?:rs\.?\s*)?[\d.]+\s*(?:cr|crore|lakh|lac))/i);
  if (budget?.[1]) {
    push("budget", "Budget", lead.budget || "Not provided", budget[1].replace(/\s+/g, " ").trim());
  }

  if (/self[- ]?use|own use|khud ke liye|family stay|stay with family/i.test(text)) {
    push("purpose", "Purpose", lead.purpose || "Unknown", "Self-use");
  } else if (/\binvest|rental|rent out|yield/i.test(text)) {
    push("purpose", "Purpose", lead.purpose || "Unknown", "Investment");
  }

  if (/this\s*month|is\s*mahine|isi\s*mahine/i.test(text)) {
    push("purchaseTimeline", "Purchase timeline", lead.purchaseTimeline || "Not provided", "This month");
  } else if (/next\s*month|agle\s*mahine/i.test(text)) {
    push("purchaseTimeline", "Purchase timeline", lead.purchaseTimeline || "Not provided", "Next month");
  } else if (/within\s*3\s*months|3\s*months?|teen\s*mahine/i.test(text)) {
    push("purchaseTimeline", "Purchase timeline", lead.purchaseTimeline || "Not provided", "Within 3 months");
  } else if (/6\s*months?|che\s*mahine/i.test(text)) {
    push("purchaseTimeline", "Purchase timeline", lead.purchaseTimeline || "Not provided", "Within 6 months");
  } else if (/1\s*year|ek\s*saal|next\s*year/i.test(text)) {
    push("purchaseTimeline", "Purchase timeline", lead.purchaseTimeline || "Not provided", "Within 1 year");
  } else if (/immediate|asap|jaldi|urgent booking/i.test(text)) {
    push("purchaseTimeline", "Purchase timeline", lead.purchaseTimeline || "Not provided", "Immediate");
  }

  const loc = note.match(
    /\b(hinjewadi|baner|wakad|kharadi|viman\s*nagar|hadapsar|magarpatta|pimpri|chinchwad|balewadi|bavdhan|kothrud|aundh|hinjewadi\s*phase\s*[1-3])\b/i,
  );
  if (loc?.[1]) {
    const locLabel = loc[1].replace(/\s+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    push("preferredLocation", "Preferred location", lead.preferredLocation || "Not provided", locLabel);
  }

  // Loan — catch "want a loan", "wants loan", "loan chahiye", "he wants loan", etc.
  const noLoan =
    /\b(no\s+loan|without\s+loan|loan\s*nahi|loan\s*nahin|cash\s*buy|self\s*funded|full\s*payment|loan\s*ki\s*zarurat\s*nahi|doesn't\s*need\s*loan|does\s*not\s*need\s*loan|no\s*financing|loan\s*mat|loan\s*nahi\s*chahiye)\b/i.test(
      text,
    );
  const wantsLoan =
    /\b(home\s*loan|housing\s*loan)\b/i.test(text) ||
    /\b(want|wants|wanted|need|needs|needed|require|requires|required)\s+(?:a\s+|the\s+|ek\s+)?loan\b/i.test(text) ||
    /\bloan\s*(?:chahiye|lena|lenge|chahte|required|needed|hai|se)\b/i.test(text) ||
    /\b(loan\s*required|financing\s*required|emi\s*(?:chahiye|lenge|lena))\b/i.test(text) ||
    (/\bloan\b/i.test(text) && /\b(want|wants|need|needs|chahiye|lena|interested|yes)\b/i.test(text));

  if (noLoan) {
    push("financingRequired", "Loan", lead.financingRequired, "No");
  } else if (wantsLoan) {
    push("financingRequired", "Loan", lead.financingRequired, "Yes");
  }

  if (/not\s*interested|nahi\s*lena|cancel\s*kar/i.test(text)) {
    push("interest", "Interest level", lead.interest, "Cold");
    push("status", "Operational status", lead.status, "Lost");
    push("stage", "Stage", lead.stage, "lost");
  } else if (/hot|very\s*interested|final\s*kar|ready\s*to\s*book|booking\s*kar/i.test(text)) {
    push("interest", "Interest level", lead.interest, "Hot");
    push("engagement", "Engagement", lead.engagement, "Highly Active");
  } else if (/interested|dekhna\s*hai|consider/i.test(text) && lead.interest === "Cold") {
    push("interest", "Interest level", lead.interest, "Warm");
  } else if (/warm|thoda\s*interested/i.test(text)) {
    push("interest", "Interest level", lead.interest, "Warm");
  }

  if (/re[- ]?engaged|wapas\s*aaya|phir\s*se\s*baat/i.test(text)) {
    push("engagement", "Engagement", lead.engagement, "Re-engaged");
  } else if (/active|reply\s*kar\s*raha|responding/i.test(text) && lead.engagement === "No Reply") {
    push("engagement", "Engagement", lead.engagement, "Active");
  } else if (/no\s*reply|nahi\s*uthaya|not\s*picking/i.test(text)) {
    push("engagement", "Engagement", lead.engagement, "No Reply");
  }

  if (/qualified|budget\s*clear|requirement\s*clear/i.test(text) && lead.qualification !== "Qualified") {
    push("qualification", "Qualification", lead.qualification, "Qualified");
  } else if (/partially|kuch\s*info/i.test(text) && lead.qualification === "Qualification Pending") {
    push("qualification", "Qualification", lead.qualification, "Partially Qualified");
  }

  const visitDetected = detectSiteVisitFromNote(note);
  if (visitDetected) {
    push("status", "Operational status", lead.status, "Site Visit Scheduled");
    push("stage", "Stage", lead.stage, "site_visit_scheduled");
    push(
      "siteVisitAt",
      "Site visit time",
      lead.siteVisitAt ? new Date(lead.siteVisitAt).toLocaleString("en-IN") : "Not scheduled",
      visitDetected.at,
    );
  }

  if (/family\s*discuss|soch\s*ke|baad\s*mein|will\s*decide|decide\s*karke/i.test(text) && !visitDetected) {
    push("status", "Operational status", lead.status, "Waiting for Customer");
    push("stage", "Stage", lead.stage, "waiting_customer");
  }

  if (/callback|call\s*back|phir\s*call|baad\s*mein\s*call/i.test(text) && !visitDetected) {
    push("status", "Operational status", lead.status, "Follow-up Due");
    push("stage", "Stage", lead.stage, "follow_up");
  }

  return out;
}

// ─── Computed status ──────────────────────────────────────────────────────────

export function computeFollowUpStatus(scheduledAt: string): SalespersonFollowUpStatus {
  const now = Date.now();
  const due = new Date(scheduledAt).getTime();
  const diffMin = (due - now) / 60_000;
  if (diffMin < -60) return "overdue";
  if (diffMin < 0) return "overdue";
  if (diffMin < 30) return "due";
  return "scheduled";
}

export function refreshStatuses(items: SalespersonFollowUp[]): SalespersonFollowUp[] {
  return items.map((f) => {
    if (f.status === "completed" || f.status === "cancelled" || f.status === "rescheduled") {
      return f;
    }
    return { ...f, status: computeFollowUpStatus(f.scheduledAt) };
  });
}

// ─── Reminder label ───────────────────────────────────────────────────────────

export function followUpReminderLabel(scheduledAt: string, status: SalespersonFollowUpStatus): string {
  if (status === "completed") return "Completed";
  if (status === "cancelled") return "Cancelled";
  if (status === "rescheduled") return "Rescheduled";
  const now = Date.now();
  const due = new Date(scheduledAt).getTime();
  const diffMin = (due - now) / 60_000;
  if (diffMin < -120) return `${Math.round(-diffMin / 60)}h overdue`;
  if (diffMin < -60) return "1h+ overdue";
  if (diffMin < -15) return "15m+ overdue";
  if (diffMin < 0) return "Overdue";
  if (diffMin < 30) return "Due now";
  if (diffMin < 60) return "Due in 30m";
  const h = Math.round(diffMin / 60);
  if (h < 24) return `Due in ${h}h`;
  const d = Math.floor(diffMin / 1440);
  return `Due in ${d}d`;
}

// ─── Timeline event builder ───────────────────────────────────────────────────

export function buildFollowUpTimelineEvent(
  followUp: SalespersonFollowUp,
  action: "created" | "completed" | "cancelled" | "rescheduled" | "overdue",
  actor: "Salesperson" | "System",
  extra?: { oldValue?: string; newValue?: string; sourceNote?: string },
): LeadTimelineEvent {
  const titles: Record<string, string> = {
    created: "Salesperson follow-up scheduled",
    completed: "Salesperson follow-up completed",
    cancelled: "Salesperson follow-up cancelled",
    rescheduled: "Salesperson follow-up rescheduled",
    overdue: "Salesperson follow-up overdue",
  };
  return {
    id: `sp-fu-evt-${followUp.id}-${action}-${Date.now()}`,
    at: new Date().toISOString(),
    title: titles[action],
    by: actor,
    oldValue: extra?.oldValue,
    newValue: extra?.newValue,
    sourceNote: extra?.sourceNote,
  };
}

// ─── Mock data builder ────────────────────────────────────────────────────────

function nowIso() { return new Date().toISOString(); }
function relIso(offsetMs: number) { return new Date(Date.now() + offsetMs).toISOString(); }
const MIN = 60_000;
const HR = 60 * MIN;
const DAY = 24 * HR;

export function buildMockFollowUps(leads: SalesLead[]): SalespersonFollowUp[] {
  const [l1, l2, l3, l4, l5, l6, l7] = leads;
  if (!l1) return [];

  const base = (
    idx: number,
    leadId: string,
    leadName: string,
    leadPhone: string,
    patch: Partial<SalespersonFollowUp>,
  ): SalespersonFollowUp => ({
    id: `sp-fu-${idx}`,
    leadId,
    leadName,
    leadPhone,
    salespersonId: "priyanka",
    projectId: "singapore-one-street",
    type: "call",
    title: "Call customer",
    reason: "Follow up on enquiry",
    scheduledAt: relIso(HR * 2),
    status: "scheduled",
    priority: "medium",
    createdAt: relIso(-HR * 24),
    updatedAt: relIso(-HR * 24),
    ...patch,
  });

  return [
    // 1. Due today – high priority
    base(1, l1?.leadId ?? "", l1?.name ?? "", l1?.phone ?? "", {
      type: "call",
      title: "Call Rhea – confirm budget",
      reason: "Lead expressed interest in 3 BHK, needs budget confirmation before site visit scheduling.",
      scheduledAt: relIso(25 * MIN),
      status: "due",
      priority: "high",
      reminderAt: relIso(10 * MIN),
    }),

    // 2. Overdue – urgent
    base(2, l2?.leadId ?? "", l2?.name ?? "", l2?.phone ?? "", {
      type: "whatsapp",
      title: "WhatsApp Amit – share payment plan",
      reason: "Customer asked for payment plan details three days ago.",
      scheduledAt: relIso(-2 * HR),
      status: "overdue",
      priority: "urgent",
    }),

    // 3. Upcoming tomorrow
    base(3, l3?.leadId ?? "", l3?.name ?? "", l3?.phone ?? "", {
      type: "confirm_site_visit",
      title: "Confirm Neha's site visit",
      reason: "Site visit tentatively booked for next week, needs verbal confirmation.",
      scheduledAt: relIso(DAY + 2 * HR),
      status: "scheduled",
      priority: "high",
      reminderAt: relIso(DAY + 30 * MIN),
    }),

    // 4. Completed today
    base(4, l4?.leadId ?? "", l4?.name ?? "", l4?.phone ?? "", {
      type: "share_brochure",
      title: "Send brochure to Vikram",
      reason: "Requested project brochure and location map.",
      scheduledAt: relIso(-4 * HR),
      status: "completed",
      priority: "low",
      completionOutcome: "contacted_interested",
      completedAt: relIso(-3.5 * HR),
      note: "Customer received brochure. Very interested in 2 BHK. Will discuss with family and revert in 2 days.",
    }),

    // 5. Callback requested – due in 6h
    base(5, l5?.leadId ?? "", l5?.name ?? "", l5?.phone ?? "", {
      type: "call",
      title: "Callback – Priya requested evening call",
      reason: "Customer was in a meeting when called; requested callback after 6 PM.",
      scheduledAt: relIso(6 * HR),
      status: "scheduled",
      priority: "medium",
      reminderAt: relIso(5.5 * HR),
    }),

    // 6. Overdue – severely (re-engaged via Vaani while open)
    base(6, l6?.leadId ?? "", l6?.name ?? "", l6?.phone ?? "", {
      type: "home_loan_discussion",
      title: "Discuss home loan options",
      reason: "Lead mentioned home loan requirement in conversation.",
      scheduledAt: relIso(-DAY),
      status: "overdue",
      priority: "urgent",
      reengagedWhileOpen: true,
    }),

    // 7. Upcoming – booking follow-up
    base(7, l7?.leadId ?? "", l7?.name ?? "", l7?.phone ?? "", {
      type: "booking_follow_up",
      title: "Booking decision follow-up",
      reason: "Customer said they will decide after the site visit on 1 Aug.",
      scheduledAt: relIso(2 * DAY),
      status: "scheduled",
      priority: "high",
    }),
  ];
}

// ─── Mock re-engagement events ────────────────────────────────────────────────

export function buildMockReengagements(leads: SalesLead[]): ReengagementEvent[] {
  const [l1, l2, l3] = leads;
  if (!l1) return [];
  const now = Date.now();
  return [
    {
      id: "re-1",
      leadId: l1?.leadId ?? "",
      leadName: l1?.name ?? "",
      leadPhone: l1?.phone ?? "",
      source: "vaani_whatsapp",
      occurredAt: new Date(now - 45_000).toISOString(),
      previousEngagement: "No Reply",
      currentEngagement: "Re-engaged",
      messagePreview: "I am interested in the 4 BHK. Can I visit on Sunday?",
      chatSummary:
        "Was cold with no reply for days. Replied to Vaani asking about 4 BHK instead of 3 BHK and requested a Sunday site visit.",
      whatHappened:
        "Customer replied to Vaani's nurture WhatsApp after going silent. Preference changed 3 BHK → 4 BHK and asked for Sunday visit.",
      insight: "Hot intent — call now to confirm budget and lock Sunday site visit.",
      updatedFields: [
        { field: "propertyPreference", label: "Property preference", oldValue: "3 BHK", newValue: "4 BHK" },
        { field: "interest", label: "Interest level", oldValue: "Cold", newValue: "Hot" },
      ],
      reviewed: false,
    },
    {
      id: "re-2",
      leadId: l2?.leadId ?? "",
      leadName: l2?.name ?? "",
      leadPhone: l2?.phone ?? "",
      source: "vaani_conversation",
      occurredAt: new Date(now - 18 * MIN).toISOString(),
      previousEngagement: "Inactive",
      currentEngagement: "Re-engaged",
      messagePreview: "Budget hai 1.8 crore. Location Hinjewadi prefer karunga.",
      chatSummary:
        "Lead had gone inactive. Came back on WhatsApp and shared budget ₹1.8 crore with Hinjewadi location preference.",
      whatHappened:
        "Customer restarted the Vaani chat and disclosed budget + preferred location after being inactive.",
      insight: "Budget is clear — share matching inventory and push for a site visit this week.",
      updatedFields: [
        { field: "budget", label: "Budget", oldValue: "—", newValue: "₹1.8 crore" },
        { field: "preferredLocation", label: "Preferred location", oldValue: "—", newValue: "Hinjewadi" },
      ],
      reviewed: false,
    },
    {
      id: "re-3",
      leadId: l3?.leadId ?? "",
      leadName: l3?.name ?? "",
      leadPhone: l3?.phone ?? "",
      source: "vaani_whatsapp",
      occurredAt: new Date(now - 2 * HR).toISOString(),
      previousEngagement: "Slow Response",
      currentEngagement: "Active",
      messagePreview: "Sunday ko site visit kar sakta hun kya? 11 AM theek rahega.",
      chatSummary:
        "Was slow to reply. Re-engaged asking if Sunday 11 AM site visit is possible.",
      whatHappened: "Customer answered Vaani follow-up and proposed Sunday 11 AM for a site visit.",
      insight: "Confirm the visit slot and send location pin + reminder.",
      updatedFields: [
        { field: "siteVisitAt", label: "Site visit", oldValue: "—", newValue: "This Sunday 11:00 AM" },
      ],
      reviewed: true,
      reviewedAt: new Date(now - HR).toISOString(),
    },
  ];
}
