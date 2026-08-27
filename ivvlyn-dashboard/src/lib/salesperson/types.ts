export type SalesLeadStage =
  | "new"
  | "qualified"
  | "follow_up"
  | "site_visit_scheduled"
  | "site_visit_completed"
  | "waiting_customer"
  | "closed"
  | "lost";

export type QualificationStatus =
  | "Qualified"
  | "Partially Qualified"
  | "Not Qualified"
  | "Qualification Pending";

export type InterestLevel = "Hot" | "Warm" | "Cold" | "Unknown";

export type EngagementState =
  | "Highly Active"
  | "Active"
  | "Slow Response"
  | "No Reply"
  | "Re-engaged"
  | "Inactive";

export type OperationalStatus =
  | "New"
  | "Action Required"
  | "Follow-up Due"
  | "Waiting for Customer"
  | "Site Visit Scheduled"
  | "SLA Breached"
  | "Closed"
  | "Lost";

export type ContactOutcome =
  | "Answered"
  | "Unanswered"
  | "Busy"
  | "Switched Off"
  | "Call Rejected"
  | "Invalid Number"
  | "Requested Callback"
  | "Already Contacted"
  | "Not Interested";

export type NextAction =
  | "Schedule Follow-up"
  | "Schedule Site Visit"
  | "Send Brochure"
  | "Share Payment Plan"
  | "Discuss Home Loan"
  | "Send Price Details"
  | "Waiting for Customer"
  | "Move to Nurture"
  | "Mark Not Interested"
  | "No Further Action";

export type SiteVisitStatus =
  | "Proposed"
  | "Scheduled"
  | "Confirmed"
  | "Completed"
  | "Rescheduled"
  | "Cancelled"
  | "No-show";

export type LeadTimelineEvent = {
  id: string;
  at: string;
  title: string;
  by: "Salesperson" | "AI Suggestion" | "Admin" | "System";
  oldValue?: string;
  newValue?: string;
  sourceNote?: string;
};

export type LeadNote = {
  id: string;
  at: string;
  outcome: ContactOutcome;
  note: string;
  nextAction?: string;
  followUpAt?: string | null;
};

export type SalesLead = {
  id: string;
  leadId: string;
  name: string;
  phone: string;
  email: string;
  project: string;
  assignedTo: string;
  stage: SalesLeadStage;
  qualification: QualificationStatus;
  status: OperationalStatus;
  interest: InterestLevel;
  engagement: EngagementState;
  channel: "WhatsApp" | "Instagram";
  source: string;
  lastContactAt: string | null;
  nextFollowUpAt: string | null;
  siteVisitAt: string | null;
  siteVisitStatus: SiteVisitStatus | null;
  siteVisitRescheduleCount?: number;
  siteVisitRescheduleHistory?: Array<{
    from: string;
    to: string;
    at: string;
    source?: string | null;
  }>;
  budget: string | null;
  propertyPreference: string | null;
  purpose: string | null;
  purchaseTimeline: string | null;
  preferredLocation: string | null;
  financingRequired: "Yes" | "No" | "Unknown";
  probability: number;
  firstResponseDueAt: string;
  createdAt: string;
  conversationSummary: string;
  conversationInsight: string;
  transcriptSnippet: string;
  language: "English" | "Hindi" | "Hinglish";
  attemptCount: number;
  notes: LeadNote[];
  timeline: LeadTimelineEvent[];
};

export type SalesNotification = {
  id: string;
  at: string;
  type:
    | "new_assigned"
    | "sla_approaching"
    | "sla_breached"
    | "follow_up_due"
    | "callback_due"
    | "customer_response"
    | "site_visit_today"
    | "lead_updated"
    | "note_incomplete";
  title: string;
  detail: string;
  leadId: string;
  unread: boolean;
};

export type FollowUpItem = {
  id: string;
  leadId: string;
  leadName: string;
  type: "Retry" | "Callback" | "Nurture" | "Site Visit";
  dueAt: string;
  reason: string;
  status: "Due today" | "Upcoming" | "Overdue" | "Completed";
};

export type SiteVisitItem = {
  id: string;
  leadId: string;
  leadName: string;
  leadPhone?: string;
  project: string;
  visitAt: string;
  visitors: number;
  pickupRequired: boolean;
  customerNote: string;
  status: SiteVisitStatus;
  outcome: string | null;
  nextAction: string | null;
  rescheduleCount: number;
  rescheduleHistory: Array<{
    from: string;
    to: string;
    at: string;
    source?: string | null;
  }>;
};

export type SalespersonFilter =
  | "All"
  | "New"
  | "Action Required"
  | "Follow-up Due"
  | "No Reply"
  | "Site Visit"
  | "SLA Breached"
  | "Re-engaged"
  | "Closed"
  | "Not Interested";

