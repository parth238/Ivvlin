/**
 * Salesperson Follow-up System
 * Completely separate from Vaani's automated nurture ladder.
 * A SalespersonFollowUp is a private human task — it never triggers
 * any Vaani WhatsApp message, does not touch follow_up_step, and
 * does not use last_contact_at.
 */

export type SalespersonFollowUpType =
  | "call"
  | "whatsapp"
  | "share_brochure"
  | "share_price_details"
  | "share_payment_plan"
  | "confirm_budget"
  | "confirm_property_preference"
  | "confirm_site_visit"
  | "home_loan_discussion"
  | "booking_follow_up"
  | "custom";

export const FOLLOWUP_TYPE_LABELS: Record<SalespersonFollowUpType, string> = {
  call: "Call customer",
  whatsapp: "WhatsApp customer manually",
  share_brochure: "Share brochure",
  share_price_details: "Share price details",
  share_payment_plan: "Share payment plan",
  confirm_budget: "Confirm budget",
  confirm_property_preference: "Confirm property preference",
  confirm_site_visit: "Confirm site visit",
  home_loan_discussion: "Discuss home loan",
  booking_follow_up: "Booking follow-up",
  custom: "Custom follow-up",
};

export type SalespersonFollowUpStatus =
  | "scheduled"
  | "due"
  | "overdue"
  | "completed"
  | "cancelled"
  | "rescheduled";

export type SalespersonFollowUpPriority = "low" | "medium" | "high" | "urgent";

export type SalespersonFollowUpOutcome =
  | "contacted_interested"
  | "contacted_needs_time"
  | "callback_requested"
  | "unanswered"
  | "busy"
  | "switched_off"
  | "not_interested"
  | "site_visit_discussed"
  | "site_visit_confirmed"
  | "budget_received"
  | "requirement_updated"
  | "booking_discussion_started"
  | "other";

export const FOLLOWUP_OUTCOME_LABELS: Record<SalespersonFollowUpOutcome, string> = {
  contacted_interested: "Contacted and interested",
  contacted_needs_time: "Contacted but needs more time",
  callback_requested: "Customer requested callback",
  unanswered: "Unanswered",
  busy: "Busy",
  switched_off: "Switched off",
  not_interested: "Not interested",
  site_visit_discussed: "Site visit discussed",
  site_visit_confirmed: "Site visit confirmed",
  budget_received: "Budget received",
  requirement_updated: "Requirement updated",
  booking_discussion_started: "Booking discussion started",
  other: "Other",
};

export const OUTCOMES_REQUIRING_NOTE: SalespersonFollowUpOutcome[] = [
  "contacted_interested",
  "contacted_needs_time",
  "site_visit_discussed",
  "site_visit_confirmed",
  "budget_received",
  "requirement_updated",
  "booking_discussion_started",
  "other",
];

export type RescheduleRevision = {
  from: string;
  to: string;
  reason: string;
  rescheduledAt: string;
};

export interface SalespersonFollowUp {
  id: string;
  leadId: string;
  leadName: string;
  leadPhone: string;
  salespersonId: string;
  projectId: string;
  type: SalespersonFollowUpType;
  title: string;
  reason: string;
  scheduledAt: string;
  reminderAt?: string;
  status: SalespersonFollowUpStatus;
  priority: SalespersonFollowUpPriority;
  /** Completion / outcome note from Complete Follow-up */
  note?: string;
  /** Private salesperson reminder note (not a contact outcome) */
  internalNote?: string;
  completionOutcome?: SalespersonFollowUpOutcome;
  completedAt?: string;
  /** Required when status is cancelled */
  cancellationReason?: string;
  rescheduleHistory?: RescheduleRevision[];
  createdAt: string;
  updatedAt: string;
  /** True if lead re-engaged via Vaani after this follow-up was scheduled */
  reengagedWhileOpen?: boolean;
}

// ─── Re-engagement ───────────────────────────────────────────────────────────

export type ReengagementSource =
  | "vaani_whatsapp"
  | "vaani_conversation"
  | "customer_message";

export interface ReengagementEvent {
  id: string;
  leadId: string;
  leadName: string;
  leadPhone: string;
  source: ReengagementSource;
  occurredAt: string;
  previousEngagement: string;
  currentEngagement: string;
  /** Latest customer message that triggered re-engagement */
  messagePreview?: string;
  /** Short summary of the Vaani chat when they came back */
  chatSummary?: string;
  /** What happened when the lead became active again */
  whatHappened?: string;
  /** Actionable insight for the salesperson */
  insight?: string;
  updatedFields: {
    field: string;
    label: string;
    oldValue: string;
    newValue: string;
  }[];
  /** Has the salesperson reviewed/acknowledged this event? */
  reviewed: boolean;
  reviewedAt?: string;
}
