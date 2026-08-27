import type { Channel, Lead, LeadStage, LeadStatus } from "@/lib/types";
import { enrichLeadWithMessageScore } from "@/lib/leads/resolve-lead-score";
import type { LeadMessageContext } from "@/lib/leads/lead-metrics";
import { TEMP_COLD_MAX, temperatureFromScore } from "@/lib/leads/temperature";

type LeadRow = Record<string, unknown>;

function asChannel(v: unknown): Channel {
  const c = String(v ?? "whatsapp").toLowerCase();
  if (c === "instagram" || c === "facebook" || c === "sms" || c === "email" || c === "whatsapp" || c === "voice") return c;
  return "whatsapp";
}

function asLeadStatus(v: unknown): LeadStatus {
  const s = String(v ?? "new").toLowerCase();
  if (["new", "hot", "warm", "cold", "lost", "closed"].includes(s)) return s as LeadStatus;
  return "new";
}

function asLeadStage(v: unknown): LeadStage {
  const s = String(v ?? "new").toLowerCase();
  const ok = [
    "new",
    "contacted",
    "qualified",
    "follow_up",
    "interested",
    "site_visit_booked",
    "site_visit_completed",
    "site_visit_no_show",
    "negotiation",
    "won",
    "lost",
    "dnd",
    // legacy workflow labels (display only)
    "visit_scheduled",
    "visited",
    "negotiating",
    "closed_won",
    "closed_lost",
    "visit_time_collected",
    "visit_day_collected",
    "visit_push",
    "budget_received",
    "configuration_sent",
    "intro_sent",
  ];
  if (ok.includes(s)) return s as LeadStage;
  return "new";
}

function asLeadStatusFromScore(_status: string, score: number): LeadStatus {
  const st = String(_status ?? "").toLowerCase();
  if (st === "lost" || st === "closed") return st as LeadStatus;
  return temperatureFromScore(score);
}

function normalizeLoanRequired(v: unknown): "Yes" | "No" | "Unknown" | null {
  if (v == null || v === "") return null;
  const s = String(v).trim().toLowerCase();
  if (s === "yes" || s === "true" || s === "1" || s === "y") return "Yes";
  if (s === "no" || s === "false" || s === "0" || s === "n") return "No";
  if (s === "unknown" || s === "—") return "Unknown";
  return null;
}

function resolveLeadSource(r: LeadRow): string | null {
  const msg = String(r.message ?? "").toLowerCase();
  const ps = String(r.primary_source ?? "").toLowerCase();
  const s = String(r.sources ?? "").toLowerCase();
  if (msg.includes("zepto") || ps.includes("zepto") || s.includes("zepto")) {
    return "#zepto";
  }
  return (r.primary_source as string) ?? (r.sources as string) ?? null;
}

/** Map a `public.leads` row to the dashboard `Lead` shape (live schema uses `primary_source`, `last_contact_at`, etc.). */
export function mapDbLeadRowToLead(
  r: LeadRow,
  clientId: string,
  messages?: LeadMessageContext,
): Lead {
  const enriched = enrichLeadWithMessageScore({
    score: typeof r.score === "number" ? r.score : r.score != null ? Number(r.score) : null,
    status: r.status as string | null,
    stage: r.stage as string | null,
    budget: (r.budget as string) ?? null,
    bhk_preference: (r.bhk_preference as string) ?? null,
    location_preference: (r.location_preference as string) ?? null,
    last_reply_at: (r.last_reply_at as string) ?? null,
    follow_up_step: typeof r.follow_up_step === "number" ? r.follow_up_step : Number(r.follow_up_step ?? 0),
    inboundMessages: messages?.inbound,
    outboundMessages: messages?.outbound,
  });

  const ch = asChannel(r.channel);
  const nextFu = r.next_follow_up ? String(r.next_follow_up) : null;
  return {
    id: String(r.id ?? ""),
    created_at: String(r.created_at ?? new Date().toISOString()),
    client_id: clientId,
    lead_id: String(r.lead_id ?? ""),
    name: (r.name as string) ?? null,
    phone: (r.phone as string) ?? null,
    email: (r.email as string) ?? null,
    source: resolveLeadSource(r),
    channel: ch,
    instagram_psid: (r.instagram_psid as string) ?? null,
    instagram_username: null,
    preferred_channel: ch,
    message: (r.message as string) ?? null,
    budget: enriched.budget ?? null,
    loan_required:
      normalizeLoanRequired(r.loan_required) ??
      normalizeLoanRequired((enriched as { loan_required?: unknown }).loan_required),
    bhk_preference: enriched.bhk_preference ?? null,
    location_preference: enriched.location_preference ?? null,
    score: enriched.score,
    status: asLeadStatusFromScore(enriched.status, enriched.score),
    stage: asLeadStage(enriched.stage),
    mode: String(r.mode).toLowerCase() === "human" ? "human" : "ai",
    dnd: Boolean(r.dnd),
    preferred_lang: (r.preferred_lang as string) ?? null,
    follow_up_step: typeof r.follow_up_step === "number" ? r.follow_up_step : Number(r.follow_up_step ?? 0),
    follow_up_paused: Boolean(r.follow_up_paused),
    assigned_to: (r.assigned_to as string) ?? null,
    last_reply_at: enriched.last_reply_at ?? (r.last_reply_at as string) ?? null,
    last_contact: (r.last_contact_at as string) ?? null,
    visit_date: nextFu ? nextFu.slice(0, 10) : null,
    visit_time: nextFu && nextFu.length > 10 ? nextFu.slice(11, 16) : null,
    property_interest: (r.property_interest as string) ?? null,
    ad_project: (r.ad_project as string) ?? null,
    primary_project_name: (r.primary_project_name as string) ?? null,
    all_sources: (r.sources as string) ?? null,
    owner_summary: (r.ai_summary as string) ?? null,
    urgency: null,
    intent: null,
    assigned_to_user_id: (r.assigned_to_user_id as string) ?? null,
    inbox_status: (r.inbox_status as string) ?? null,
    last_customer_message_at: (r.last_customer_message_at as string) ?? null,
    last_agent_response_at: (r.last_agent_response_at as string) ?? null,
    primary_salesperson_name: (r.primary_salesperson_name as string) ?? null,
    callback_time: (r.callback_time as string) ?? (r.callback_time_text as string) ?? null,
    callback_scheduled_at: (r.callback_scheduled_at as string) ?? null,
    ai_summary: (r.ai_summary as string) ?? null,
    ai_summary_updated_at: (r.ai_summary_updated_at as string) ?? null,
  };
}
