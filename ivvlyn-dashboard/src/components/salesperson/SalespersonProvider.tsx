"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { mapDbLeadToSalesLead } from "@/lib/salesperson/map-db-lead";
import {
  buildMockNotifications,
  buildMockSalesLeads,
  deriveFollowUps,
  deriveSiteVisits,
  detectSiteVisitFromNote,
  SALESPERSON_NAME,
  SALESPERSON_PROJECT,
} from "@/lib/salesperson/mock-data";
import {
  buildMockFollowUps,
  buildMockReengagements,
  buildFollowUpTimelineEvent,
  computeFollowUpStatus,
  refreshStatuses,
  extractLeadFieldUpdatesFromNote,
} from "@/lib/salesperson/followup-service";
import type {
  ContactOutcome,
  FollowUpItem,
  NextAction,
  OperationalStatus,
  SalesLead,
  SalesNotification,
  SiteVisitItem,
  SiteVisitStatus,
} from "@/lib/salesperson/types";
import type {
  SalespersonFollowUp,
  SalespersonFollowUpOutcome,
  SalespersonFollowUpPriority,
  SalespersonFollowUpType,
  ReengagementEvent,
} from "@/lib/salesperson/followup-types";

// ─── Internal types ───────────────────────────────────────────────────────────

type SuggestedField = {
  key: string;
  label: string;
  oldValue: string;
  newValue: string;
};

type AddNotePayload = {
  leadId: string;
  outcome: ContactOutcome;
  note: string;
  nextAction: NextAction | null;
  followUpAt: string | null;
  callbackAt: string | null;
  selectedSuggestions: SuggestedField[];
};

export type CreateFollowUpPayload = {
  leadId: string;
  type: SalespersonFollowUpType;
  title: string;
  reason: string;
  scheduledAt: string;
  reminderAt?: string;
  priority: SalespersonFollowUpPriority;
  note?: string;
};

export type CompleteFollowUpPayload = {
  followUpId: string;
  outcome: SalespersonFollowUpOutcome;
  note: string;
  suggestedUpdates?: SuggestedField[];
  /** What to do after completing this follow-up */
  nextAction?: "schedule_followup" | "no_further_action" | "schedule_site_visit";
  nextFollowUpAt?: string | null;
  nextFollowUpType?: SalespersonFollowUpType;
  nextFollowUpReason?: string;
  /** When nextAction is schedule_site_visit — book the visit immediately */
  siteVisitAt?: string | null;
};

export type RescheduleFollowUpPayload = {
  followUpId: string;
  newScheduledAt: string;
  reason: string;
};

// ─── Context shape ────────────────────────────────────────────────────────────

type Ctx = {
  salespersonName: string;
  projectName: string;
  leads: SalesLead[];
  notifications: SalesNotification[];
  /** Legacy derive-based follow-ups (Vaani-adjacent). Keep for backward compat. */
  followUps: FollowUpItem[];
  /** Salesperson-specific follow-up tasks (separate from Vaani) */
  spFollowUps: SalespersonFollowUp[];
  siteVisits: SiteVisitItem[];
  reengagements: ReengagementEvent[];
  unreadCount: number;
  unreadReengagementCount: number;
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
  addContactNote: (payload: AddNotePayload) => void;
  editLead: (leadId: string, patch: Partial<SalesLead>, reason?: string) => void;
  createLead: (payload: Partial<SalesLead> & { name: string; phone: string }) => void;
  markLeadStatus: (leadId: string, status: OperationalStatus) => void;
  createSiteVisit: (leadId: string, visitAt: string, note?: string) => void;
  rescheduleSiteVisit: (leadId: string, visitAt: string) => void;
  updateSiteVisitStatus: (leadId: string, status: SiteVisitStatus, outcome?: string) => void;
  buildSuggestedUpdates: (lead: SalesLead, note: string) => SuggestedField[];
  // Follow-up CRUD
  createFollowUp: (payload: CreateFollowUpPayload) => void;
  completeFollowUp: (payload: CompleteFollowUpPayload) => void;
  rescheduleFollowUp: (payload: RescheduleFollowUpPayload) => void;
  cancelFollowUp: (followUpId: string, reason?: string) => void;
  /** Private reminder note on a follow-up — does not complete it or change lead fields */
  addInternalNoteToFollowUp: (followUpId: string, note: string) => void;
  // Re-engagement
  markReengagementReviewed: (id: string) => void;
  markAllReengagementsReviewed: () => void;
  /** Simulate a Vaani re-engagement event for demo purposes */
  simulateReengagement: (leadId: string) => void;
};

const SalespersonContext = createContext<Ctx | null>(null);

// ─── Helpers ──────────────────────────────────────────────────────────────────

function nowIso() {
  return new Date().toISOString();
}

function bookSiteVisitOnLead(
  lead: SalesLead,
  visitAt: string,
  sourceNote: string,
  status: SiteVisitStatus = "Scheduled",
) {
  lead.siteVisitAt = visitAt;
  lead.siteVisitStatus = status;
  lead.status = "Site Visit Scheduled";
  lead.stage = "site_visit_scheduled";
  lead.timeline.unshift({
    id: `evt-${lead.leadId}-visit-${Date.now()}`,
    at: nowIso(),
    title: "Site visit booked",
    by: "Salesperson",
    newValue: new Date(visitAt).toLocaleString("en-IN"),
    sourceNote,
  });
}

function humanizeKey(key: string) {
  return key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
}

function stringifyValue(v: unknown) {
  if (v == null || v === "") return "—";
  return String(v);
}

function applySuggestion(lead: SalesLead, s: SuggestedField) {
  if (s.key === "stage") lead.stage = s.newValue as SalesLead["stage"];
  if (s.key === "status") lead.status = s.newValue as SalesLead["status"];
  if (s.key === "interest") lead.interest = s.newValue as SalesLead["interest"];
  if (s.key === "engagement") lead.engagement = s.newValue as SalesLead["engagement"];
  if (s.key === "budget") lead.budget = s.newValue;
  if (s.key === "propertyPreference") lead.propertyPreference = s.newValue;
  if (s.key === "purpose") lead.purpose = s.newValue;
  if (s.key === "purchaseTimeline") lead.purchaseTimeline = s.newValue;
  if (s.key === "preferredLocation") lead.preferredLocation = s.newValue;
  if (s.key === "financingRequired") {
    lead.financingRequired = s.newValue as SalesLead["financingRequired"];
  }
  if (s.key === "qualification") {
    lead.qualification = s.newValue as SalesLead["qualification"];
  }
  if (s.key === "nextFollowUpAt") lead.nextFollowUpAt = s.newValue;
  if (s.key === "siteVisitAt" && s.newValue && !s.newValue.includes("Not scheduled")) {
    // Prefer ISO if stored; otherwise leave display-only (booking handled separately)
    const parsed = Date.parse(s.newValue);
    if (!Number.isNaN(parsed)) {
      lead.siteVisitAt = new Date(parsed).toISOString();
      lead.siteVisitStatus = "Scheduled";
    }
  }
  if (s.key === "conversationSummary") lead.conversationSummary = s.newValue;
  if (s.key === "conversationInsight") lead.conversationInsight = s.newValue;
}

function mapFollowUpOutcomeToContact(outcome: SalespersonFollowUpOutcome): ContactOutcome {
  switch (outcome) {
    case "unanswered":
      return "Unanswered";
    case "busy":
      return "Busy";
    case "switched_off":
      return "Switched Off";
    case "not_interested":
      return "Not Interested";
    case "callback_requested":
      return "Requested Callback";
    default:
      return "Answered";
  }
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export function SalespersonProvider({
  children,
  clientId,
  salespersonName: salespersonNameProp,
}: {
  children: ReactNode;
  clientId?: string;
  salespersonName?: string | null;
}) {
  const [leads, setLeads] = useState<SalesLead[]>([]);
  const [notifications, setNotifications] = useState<SalesNotification[]>([]);
  const [spFollowUps, setSpFollowUps] = useState<SalespersonFollowUp[]>([]);
  const [reengagements, setReengagements] = useState<ReengagementEvent[]>([]);
  const [ready, setReady] = useState(false);
  const [salespersonName, setSalespersonName] = useState(salespersonNameProp || SALESPERSON_NAME);
  const [usingLiveData, setUsingLiveData] = useState(false);

  // Periodic status refresh (every 30 s) without causing hydration mismatch
  const refreshRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const spFollowUpsRef = useRef<SalespersonFollowUp[]>([]);
  const usingLiveDataRef = useRef(false);

  useEffect(() => {
    spFollowUpsRef.current = spFollowUps;
  }, [spFollowUps]);

  useEffect(() => {
    usingLiveDataRef.current = usingLiveData;
  }, [usingLiveData]);

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      const now = new Date();
      try {
        const res = await fetch("/api/salesperson/leads", { cache: "no-store" });
        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          leads?: SalesLead[];
          salespersonName?: string;
        } | null;
        if (!cancelled && res.ok && json?.ok && Array.isArray(json.leads) && json.leads.length > 0) {
          setLeads(json.leads);
          if (json.salespersonName) setSalespersonName(json.salespersonName);
          setNotifications([
            {
              id: `n-live-${Date.now()}`,
              at: now.toISOString(),
              type: "new_assigned",
              title: "Live leads connected",
              detail: `${json.leads.length} leads synced from CRM`,
              leadId: json.leads[0]?.leadId ?? "",
              unread: false,
            },
          ]);
          setSpFollowUps([]);
          setReengagements([]);
          setUsingLiveData(true);
          setReady(true);
          return;
        }
      } catch {
        // fall through to mock demo data
      }

      if (cancelled) return;
      const built = buildMockSalesLeads(now);
      setLeads(built);
      setNotifications(buildMockNotifications(built, now));
      setSpFollowUps(buildMockFollowUps(built));
      setReengagements(buildMockReengagements(built));
      setUsingLiveData(false);
      setReady(true);
    }

    void boot();

    refreshRef.current = setInterval(() => {
      setSpFollowUps((prev) => refreshStatuses(prev));
    }, 30_000);

    return () => {
      cancelled = true;
      if (refreshRef.current) clearInterval(refreshRef.current);
    };
  }, []);

  // Live two-way sync: salesperson ↔ admin dashboard (tenant-scoped)
  useEffect(() => {
    if (!clientId || !ready) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase
      .channel(`salesperson-rt-${clientId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "leads", filter: `client_id=eq.${clientId}` },
        (payload) => {
          const row = (payload.new ?? payload.old) as Record<string, unknown> | null;
          if (!row?.lead_id) return;
          const mapped = mapDbLeadToSalesLead(row);
          setLeads((prev) => {
            const idx = prev.findIndex((l) => l.leadId === mapped.leadId);
            if (payload.eventType === "DELETE") {
              return prev.filter((l) => l.leadId !== mapped.leadId);
            }
            if (idx < 0) {
              if (!usingLiveDataRef.current) return prev;
              return [mapped, ...prev];
            }
            const existing = prev[idx];
            const next = [...prev];
            next[idx] = {
              ...mapped,
              notes: existing.notes,
              timeline: [
                {
                  id: `rt-${mapped.leadId}-${Date.now()}`,
                  at: nowIso(),
                  title: "Lead updated (live)",
                  by: "Admin",
                  sourceNote: "Synced from CRM / admin dashboard",
                },
                ...existing.timeline,
              ],
            };
            return next;
          });
          if (payload.eventType !== "DELETE") {
            setNotifications((prev) => [
              {
                id: `n-rt-${Date.now()}`,
                at: nowIso(),
                type: "lead_updated",
                title: "Lead updated",
                detail: `${mapped.name || mapped.leadId} changed in CRM`,
                leadId: mapped.leadId,
                unread: true,
              },
              ...prev,
            ]);
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "site_visits", filter: `client_id=eq.${clientId}` },
        (payload) => {
          const row = payload.new as {
            lead_id?: string;
            scheduled_at?: string | null;
            status?: string | null;
          } | null;
          const lid = String(row?.lead_id ?? "").trim();
          if (!lid) return;
          setLeads((prev) =>
            prev.map((l) => {
              if (l.leadId !== lid) return l;
              return {
                ...l,
                siteVisitAt: row?.scheduled_at ? String(row.scheduled_at) : l.siteVisitAt,
                siteVisitStatus: (row?.status as SiteVisitStatus | null) ?? l.siteVisitStatus,
                stage: row?.scheduled_at ? "site_visit_scheduled" : l.stage,
                status: row?.scheduled_at ? "Site Visit Scheduled" : l.status,
                timeline: [
                  {
                    id: `rt-visit-${lid}-${Date.now()}`,
                    at: nowIso(),
                    title: "Site visit updated (live)",
                    by: "System",
                  },
                  ...l.timeline,
                ],
              };
            }),
          );
        },
      );

    channel.subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [clientId, ready]);

  const followUps = useMemo(() => deriveFollowUps(leads), [leads]);
  const siteVisits = useMemo(() => deriveSiteVisits(leads), [leads]);
  const unreadCount = useMemo(() => notifications.filter((n) => n.unread).length, [notifications]);
  const unreadReengagementCount = useMemo(
    () => reengagements.filter((r) => !r.reviewed).length,
    [reengagements],
  );

  // ─── Notification helpers ──────────────────────────────────────────────────

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, unread: false } : n)));
  }, []);

  const pushNotification = useCallback(
    (n: Omit<SalesNotification, "id" | "at" | "unread">) => {
      setNotifications((prev) => [
        { ...n, id: `n-${Date.now()}`, at: nowIso(), unread: true },
        ...prev,
      ]);
    },
    [],
  );

  // ─── Lead helpers ──────────────────────────────────────────────────────────

  const persistLeadPatch = useCallback(async (leadId: string, patch: Partial<SalesLead>) => {
    if (!usingLiveDataRef.current) return;
    if (leadId.startsWith("L-SP-")) return;
    try {
      await fetch("/api/salesperson/leads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lead_id: leadId, patch }),
      });
    } catch {
      // local state already updated; admin may catch up on next edit
    }
  }, []);

  const editLead = useCallback((leadId: string, patch: Partial<SalesLead>, reason?: string) => {
    setLeads((prev) =>
      prev.map((l) => {
        if (l.leadId !== leadId) return l;
        const next: SalesLead = { ...l, ...patch };
        const changes = Object.entries(patch).filter(([k]) => k !== "timeline");
        const timeline = [...next.timeline];
        for (const [key, val] of changes) {
          timeline.unshift({
            id: `evt-${leadId}-${key}-${Date.now()}`,
            at: nowIso(),
            title: `${humanizeKey(key)} changed`,
            by: "Salesperson",
            oldValue: stringifyValue((l as Record<string, unknown>)[key]),
            newValue: stringifyValue(val),
            sourceNote: reason || "Updated manually",
          });
        }
        next.timeline = timeline;
        return next;
      }),
    );
    void persistLeadPatch(leadId, patch);
  }, [persistLeadPatch]);

  const markLeadStatus = useCallback(
    (leadId: string, status: OperationalStatus) => editLead(leadId, { status }, "Status update"),
    [editLead],
  );

  const createSiteVisit = useCallback(
    (leadId: string, visitAt: string, note?: string) => {
      setLeads((prev) =>
        prev.map((l) => {
          if (l.leadId !== leadId) return l;
          const next = { ...l, timeline: [...l.timeline] };
          bookSiteVisitOnLead(next, visitAt, note || "Created manually after talking to lead");
          return next;
        }),
      );
      setNotifications((prev) => [
        {
          id: `n-visit-${Date.now()}`,
          at: nowIso(),
          type: "site_visit_today",
          title: "Site visit booked",
          detail: `Visit scheduled for ${new Date(visitAt).toLocaleString("en-IN")}`,
          leadId,
          unread: true,
        },
        ...prev,
      ]);
      if (usingLiveDataRef.current && !leadId.startsWith("L-SP-")) {
        void fetch("/api/salesperson/site-visits", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lead_id: leadId, scheduled_at: visitAt, note }),
        });
      }
    },
    [],
  );

  const rescheduleSiteVisit = useCallback((leadId: string, visitAt: string) => {
    setLeads((prev) =>
      prev.map((l) => {
        if (l.leadId !== leadId) return l;
        const from = l.siteVisitAt || nowIso();
        const history = [
          ...(l.siteVisitRescheduleHistory ?? []),
          { from, to: visitAt, at: nowIso(), source: "salesperson" as const },
        ];
        return {
          ...l,
          siteVisitAt: visitAt,
          siteVisitStatus: "Rescheduled",
          status: "Site Visit Scheduled",
          stage: "site_visit_scheduled",
          siteVisitRescheduleCount: (l.siteVisitRescheduleCount ?? 0) + 1,
          siteVisitRescheduleHistory: history,
          timeline: [
            {
              id: `evt-${leadId}-reschedule-${Date.now()}`,
              at: nowIso(),
              title: "Site visit rescheduled",
              by: "Salesperson",
              oldValue: new Date(from).toLocaleString("en-IN"),
              newValue: new Date(visitAt).toLocaleString("en-IN"),
            },
            ...l.timeline,
          ],
        };
      }),
    );
    if (usingLiveDataRef.current && !leadId.startsWith("L-SP-")) {
      void fetch("/api/salesperson/site-visits", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lead_id: leadId, scheduled_at: visitAt, status: "rescheduled" }),
      });
    }
  }, []);

  const updateSiteVisitStatus = useCallback(
    (leadId: string, status: SiteVisitStatus, outcome?: string) => {
      setLeads((prev) =>
        prev.map((l) => {
          if (l.leadId !== leadId) return l;
          const patch: Partial<SalesLead> = { siteVisitStatus: status };
          if (status === "Completed") {
            patch.stage = "site_visit_completed";
            patch.status = "Action Required";
          } else if (status === "No-show") {
            patch.status = "Follow-up Due";
            patch.nextFollowUpAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
          } else if (status === "Cancelled") {
            patch.status = "Action Required";
          }
          return {
            ...l,
            ...patch,
            timeline: [
              {
                id: `evt-${leadId}-visit-status-${Date.now()}`,
                at: nowIso(),
                title: `Site visit marked ${status}`,
                by: "Salesperson",
                sourceNote: outcome || undefined,
              },
              ...l.timeline,
            ],
          };
        }),
      );
    },
    [],
  );

  const addContactNote = useCallback((payload: AddNotePayload) => {
    setLeads((prev) =>
      prev.map((l) => {
        if (l.leadId !== payload.leadId) return l;
        const noteEntry = {
          id: `note-${Date.now()}`,
          at: nowIso(),
          outcome: payload.outcome,
          note: payload.note,
          nextAction: payload.nextAction ?? undefined,
          followUpAt: payload.callbackAt ?? payload.followUpAt,
        };
        const next = { ...l, timeline: [...l.timeline], notes: [...l.notes] };
        next.notes = [noteEntry, ...l.notes];
        next.lastContactAt = noteEntry.at;
        next.attemptCount = l.attemptCount + 1;

        if (payload.outcome === "Answered") {
          next.engagement = "Active";
          next.status =
            payload.nextAction === "Waiting for Customer" ? "Waiting for Customer" : "Action Required";
          next.qualification =
            next.qualification === "Qualification Pending" ? "Partially Qualified" : next.qualification;
          if (payload.nextAction === "Schedule Follow-up" && payload.followUpAt) {
            next.status = "Follow-up Due";
            next.nextFollowUpAt = payload.followUpAt;
            next.stage = "follow_up";
          }
        } else if (payload.outcome === "Requested Callback") {
          next.status = "Follow-up Due";
          next.nextFollowUpAt = payload.callbackAt;
          next.engagement = "Slow Response";
        } else if (
          payload.outcome === "Unanswered" ||
          payload.outcome === "Busy" ||
          payload.outcome === "Switched Off" ||
          payload.outcome === "Call Rejected"
        ) {
          next.status = "Follow-up Due";
          next.engagement = payload.outcome === "Unanswered" ? "No Reply" : "Slow Response";
          if (payload.followUpAt) next.nextFollowUpAt = payload.followUpAt;
        } else if (payload.outcome === "Invalid Number" || payload.outcome === "Not Interested") {
          next.status = payload.outcome === "Not Interested" ? "Lost" : "Action Required";
          next.interest = payload.outcome === "Not Interested" ? "Cold" : next.interest;
        }

        if (payload.followUpAt && !next.nextFollowUpAt) next.nextFollowUpAt = payload.followUpAt;

        for (const s of payload.selectedSuggestions) {
          applySuggestion(next, s);
          next.timeline.unshift({
            id: `evt-${next.leadId}-${s.key}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            at: nowIso(),
            title: `${s.label} changed`,
            by: "AI Suggestion",
            oldValue: s.oldValue,
            newValue: s.newValue,
            sourceNote: "Confirmed by Priyanka",
          });
        }

        const detected = detectSiteVisitFromNote(payload.note);
        const wantsVisit =
          payload.nextAction === "Schedule Site Visit" ||
          Boolean(detected) ||
          payload.selectedSuggestions.some((s) => s.newValue === "Site Visit Scheduled");

        if (wantsVisit) {
          const scheduled =
            detected?.at ||
            (() => {
              const d = new Date();
              d.setDate(d.getDate() + 1);
              d.setHours(11, 0, 0, 0);
              return d.toISOString();
            })();
          bookSiteVisitOnLead(next, scheduled, payload.note || "Detected from contact note");
        }

        next.timeline.unshift({
          id: `evt-${next.leadId}-outcome-${Date.now()}`,
          at: nowIso(),
          title: `Contact outcome submitted: ${payload.outcome}`,
          by: "Salesperson",
          sourceNote: payload.note,
        });

        return next;
      }),
    );
  }, []);

  const createLead = useCallback(
    (payload: Partial<SalesLead> & { name: string; phone: string }) => {
      const id = `sp-lead-${Date.now()}`;
      const leadId = `L-SP-${Math.floor(100000 + Math.random() * 899999)}`;
      const row: SalesLead = {
        id,
        leadId,
        name: payload.name.trim(),
        phone: payload.phone.trim(),
        email: payload.email?.trim() || "—",
        project: SALESPERSON_PROJECT,
        assignedTo: SALESPERSON_NAME,
        stage: "new",
        qualification: "Qualification Pending",
        status: "New",
        interest: "Unknown",
        engagement: "No Reply",
        channel: "WhatsApp",
        source: payload.source || "Manual",
        lastContactAt: null,
        nextFollowUpAt: payload.nextFollowUpAt || null,
        siteVisitAt: null,
        siteVisitStatus: null,
        budget: payload.budget || null,
        propertyPreference: payload.propertyPreference || null,
        purpose: payload.purpose || null,
        purchaseTimeline: payload.purchaseTimeline || null,
        preferredLocation: payload.preferredLocation || null,
        financingRequired: payload.financingRequired || "Unknown",
        probability: payload.probability || 20,
        firstResponseDueAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        createdAt: nowIso(),
        conversationSummary: payload.conversationSummary || "Lead added manually by salesperson.",
        conversationInsight: payload.conversationInsight || "First contact and qualification pending.",
        transcriptSnippet: payload.transcriptSnippet || "Manual lead entry.",
        language: payload.language || "Hinglish",
        attemptCount: 0,
        notes: [],
        timeline: [{ id: `evt-${leadId}-created`, at: nowIso(), title: "Lead created manually", by: "Salesperson" }],
      };
      setLeads((prev) => [row, ...prev]);
    },
    [],
  );

  const buildSuggestedUpdates = useCallback((lead: SalesLead, note: string): SuggestedField[] => {
    return extractLeadFieldUpdatesFromNote(lead, note);
  }, []);

  // ─── Salesperson Follow-up CRUD ────────────────────────────────────────────
  // These never touch Vaani's follow_up_step, last_contact_at, or any
  // automated customer-messaging field.

  const createFollowUp = useCallback(
    (payload: CreateFollowUpPayload) => {
      const lead = leads.find((l) => l.leadId === payload.leadId);
      if (!lead) return;
      const id = `sp-fu-${Date.now()}`;
      const fu: SalespersonFollowUp = {
        id,
        leadId: payload.leadId,
        leadName: lead.name,
        leadPhone: lead.phone,
        salespersonId: "priyanka",
        projectId: "singapore-one-street",
        type: payload.type,
        title: payload.title,
        reason: payload.reason,
        scheduledAt: payload.scheduledAt,
        reminderAt: payload.reminderAt,
        status: computeFollowUpStatus(payload.scheduledAt),
        priority: payload.priority,
        note: payload.note,
        internalNote: payload.note,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };

      setSpFollowUps((prev) => [fu, ...prev]);

      // Add timeline event to the lead
      const timelineEvent = buildFollowUpTimelineEvent(fu, "created", "Salesperson", {
        newValue: `${payload.title} · ${new Date(payload.scheduledAt).toLocaleString("en-IN")}`,
        sourceNote: payload.reason,
      });
      setLeads((prev) =>
        prev.map((l) =>
          l.leadId === payload.leadId
            ? { ...l, timeline: [timelineEvent, ...l.timeline] }
            : l,
        ),
      );

      pushNotification({
        type: "follow_up_due",
        title: "Follow-up scheduled",
        detail: `${payload.title} for ${lead.name} at ${new Date(payload.scheduledAt).toLocaleString("en-IN")}`,
        leadId: payload.leadId,
      });
    },
    [leads, pushNotification],
  );

  const completeFollowUp = useCallback(
    (payload: CompleteFollowUpPayload) => {
      // Read from refs — setState updaters are async, so capturing inside them
      // caused next-follow-up creation to be skipped.
      const fu = spFollowUpsRef.current.find((f) => f.id === payload.followUpId);
      if (!fu) return;

      const visitDetected = payload.note ? detectSiteVisitFromNote(payload.note) : null;
      const shouldCreateNext =
        payload.nextAction === "schedule_followup" && Boolean(payload.nextFollowUpAt);

      const type = payload.nextFollowUpType || "call";
      const titleMap: Record<string, string> = {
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
      const nextTitle = titleMap[type] || "Call customer";
      const nextReason =
        payload.nextFollowUpReason?.trim() ||
        `Next follow-up after: ${payload.outcome.replace(/_/g, " ")}`;
      const nextFu: SalespersonFollowUp | null =
        shouldCreateNext && payload.nextFollowUpAt
          ? {
              id: `sp-fu-next-${Date.now()}`,
              leadId: fu.leadId,
              leadName: fu.leadName,
              leadPhone: fu.leadPhone,
              salespersonId: "priyanka",
              projectId: "singapore-one-street",
              type: type as SalespersonFollowUpType,
              title: nextTitle,
              reason: nextReason,
              scheduledAt: payload.nextFollowUpAt,
              status: computeFollowUpStatus(payload.nextFollowUpAt),
              priority: "medium",
              createdAt: nowIso(),
              updatedAt: nowIso(),
            }
          : null;

      // Complete current + prepend next follow-up in one update so Upcoming always sees it
      setSpFollowUps((prev) => {
        const completed = prev.map((f) =>
          f.id !== payload.followUpId
            ? f
            : {
                ...f,
                status: "completed" as const,
                completionOutcome: payload.outcome,
                note: payload.note,
                completedAt: nowIso(),
                updatedAt: nowIso(),
              },
        );
        return nextFu ? [nextFu, ...completed] : completed;
      });

      setLeads((prev) =>
        prev.map((l) => {
          if (l.leadId !== fu.leadId) return l;
          const next = { ...l, timeline: [...l.timeline], notes: [...l.notes] };
          next.lastContactAt = nowIso();
          next.attemptCount = l.attemptCount + 1;

          const extracted = payload.note.trim()
            ? extractLeadFieldUpdatesFromNote(l, payload.note)
            : [];
          const fromClient = payload.suggestedUpdates ?? [];
          const merged = [...fromClient];
          for (const s of extracted) {
            if (!merged.some((m) => m.key === s.key)) merged.push(s);
            else {
              const idx = merged.findIndex((m) => m.key === s.key);
              if (idx >= 0) merged[idx] = s;
            }
          }

          const nextActionLabel =
            payload.nextAction === "schedule_followup"
              ? "Schedule Follow-up"
              : payload.nextAction === "schedule_site_visit"
                ? "Schedule Site Visit"
                : payload.nextAction === "no_further_action"
                  ? "No Further Action"
                  : undefined;

          next.notes = [
            {
              id: `note-fu-${Date.now()}`,
              at: nowIso(),
              outcome: mapFollowUpOutcomeToContact(payload.outcome),
              note: payload.note,
              nextAction: nextActionLabel,
              followUpAt: payload.nextFollowUpAt ?? null,
            },
            ...l.notes,
          ];

          for (const s of merged) {
            applySuggestion(next, s);
            const displayNew =
              s.key === "siteVisitAt" && /^\d{4}-\d{2}-\d{2}T/.test(s.newValue)
                ? new Date(s.newValue).toLocaleString("en-IN")
                : s.newValue;
            next.timeline.unshift({
              id: `evt-${l.leadId}-${s.key}-fu-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              at: nowIso(),
              title: `${s.label} updated after follow-up`,
              by: "Salesperson",
              oldValue: s.oldValue,
              newValue: displayNew,
              sourceNote: payload.note,
            });
          }

          if (visitDetected && !merged.some((s) => s.key === "siteVisitAt") && !payload.siteVisitAt) {
            bookSiteVisitOnLead(next, visitDetected.at, payload.note || "Detected from follow-up note");
          } else if (visitDetected && next.siteVisitAt && !payload.siteVisitAt) {
            next.siteVisitStatus = next.siteVisitStatus || "Scheduled";
            next.status = "Site Visit Scheduled";
            next.stage = "site_visit_scheduled";
          }

          if (payload.nextAction === "schedule_followup" && payload.nextFollowUpAt) {
            next.status = "Follow-up Due";
            next.stage = next.stage === "lost" || next.stage === "closed" ? next.stage : "follow_up";
            next.nextFollowUpAt = payload.nextFollowUpAt;
          } else if (payload.nextAction === "schedule_site_visit" && payload.siteVisitAt) {
            bookSiteVisitOnLead(
              next,
              payload.siteVisitAt,
              payload.note.trim() || "Site visit booked from follow-up completion",
            );
          } else if (payload.nextAction === "schedule_site_visit") {
            next.status = "Action Required";
          }

          next.timeline.unshift(
            buildFollowUpTimelineEvent(fu, "completed", "Salesperson", {
              newValue: payload.outcome,
              sourceNote: payload.note,
            }),
          );

          if (nextFu) {
            next.timeline.unshift(
              buildFollowUpTimelineEvent(nextFu, "created", "Salesperson", {
                newValue: `${nextTitle} · ${new Date(nextFu.scheduledAt).toLocaleString("en-IN")}`,
                sourceNote: nextReason,
              }),
            );
          }

          return next;
        }),
      );
    },
    [],
  );

  const rescheduleFollowUp = useCallback((payload: RescheduleFollowUpPayload) => {
    let fuRef: SalespersonFollowUp | undefined;
    setSpFollowUps((prev) =>
      prev.map((f) => {
        if (f.id !== payload.followUpId) return f;
        fuRef = f;
        const revision = {
          from: f.scheduledAt,
          to: payload.newScheduledAt,
          reason: payload.reason,
          rescheduledAt: nowIso(),
        };
        return {
          ...f,
          scheduledAt: payload.newScheduledAt,
          status: computeFollowUpStatus(payload.newScheduledAt),
          rescheduleHistory: [...(f.rescheduleHistory ?? []), revision],
          updatedAt: nowIso(),
        };
      }),
    );
    if (!fuRef) return;
    const fu = fuRef;
    const timelineEvent = buildFollowUpTimelineEvent(fu, "rescheduled", "Salesperson", {
      oldValue: new Date(fu.scheduledAt).toLocaleString("en-IN"),
      newValue: new Date(payload.newScheduledAt).toLocaleString("en-IN"),
      sourceNote: payload.reason,
    });
    setLeads((prev) =>
      prev.map((l) =>
        l.leadId === fu.leadId ? { ...l, timeline: [timelineEvent, ...l.timeline] } : l,
      ),
    );
  }, []);

  const cancelFollowUp = useCallback((followUpId: string, reason?: string) => {
    const trimmed = (reason || "").trim();
    if (!trimmed) return;
    const fu = spFollowUpsRef.current.find((f) => f.id === followUpId);
    if (!fu) return;
    setSpFollowUps((prev) =>
      prev.map((f) =>
        f.id !== followUpId
          ? f
          : {
              ...f,
              status: "cancelled",
              cancellationReason: trimmed,
              updatedAt: nowIso(),
            },
      ),
    );
    const timelineEvent = buildFollowUpTimelineEvent(fu, "cancelled", "Salesperson", {
      sourceNote: trimmed,
    });
    setLeads((prev) =>
      prev.map((l) =>
        l.leadId === fu.leadId ? { ...l, timeline: [timelineEvent, ...l.timeline] } : l,
      ),
    );
  }, []);

  const addInternalNoteToFollowUp = useCallback((followUpId: string, note: string) => {
    const trimmed = note.trim();
    if (!trimmed) return;
    let fuRef: SalespersonFollowUp | undefined;
    setSpFollowUps((prev) =>
      prev.map((f) => {
        if (f.id !== followUpId) return f;
        fuRef = f;
        return {
          ...f,
          internalNote: trimmed,
          updatedAt: nowIso(),
        };
      }),
    );
    if (!fuRef) return;
    setLeads((prev) =>
      prev.map((l) =>
        l.leadId !== fuRef!.leadId
          ? l
          : {
              ...l,
              timeline: [
                {
                  id: `evt-${l.leadId}-internal-note-${Date.now()}`,
                  at: nowIso(),
                  title: "Internal follow-up note added",
                  by: "Salesperson",
                  sourceNote: trimmed,
                },
                ...l.timeline,
              ],
            },
      ),
    );
  }, []);

  // ─── Re-engagement ─────────────────────────────────────────────────────────

  const markReengagementReviewed = useCallback((id: string) => {
    setReengagements((prev) =>
      prev.map((r) => (r.id === id ? { ...r, reviewed: true, reviewedAt: nowIso() } : r)),
    );
  }, []);

  const markAllReengagementsReviewed = useCallback(() => {
    setReengagements((prev) => prev.map((r) => ({ ...r, reviewed: true, reviewedAt: nowIso() })));
  }, []);

  /**
   * Simulate a Vaani re-engagement event for demo purposes.
   * In production this would be driven by a Supabase Realtime subscription.
   */
  const simulateReengagement = useCallback(
    (leadId: string) => {
      const lead = leads.find((l) => l.leadId === leadId);
      if (!lead) return;

      const prevEngagement = lead.engagement;
      const newEngagement: typeof lead.engagement = "Re-engaged";

      // Update lead fields
      setLeads((prev) =>
        prev.map((l) => {
          if (l.leadId !== leadId) return l;
          return {
            ...l,
            engagement: newEngagement,
            lastContactAt: nowIso(),
            conversationSummary: `Customer re-engaged through Vaani WhatsApp. Showed renewed interest and updated preferences.`,
            conversationInsight: `Lead is active again. Contact quickly to build on momentum.`,
            timeline: [
              {
                id: `evt-${leadId}-reengaged-${Date.now()}`,
                at: nowIso(),
                title: "Customer re-engaged through Vaani",
                by: "System",
                oldValue: prevEngagement,
                newValue: newEngagement,
                sourceNote: "Customer replied to Vaani WhatsApp message",
              },
              ...l.timeline,
            ],
          };
        }),
      );

      // Create re-engagement event
      const evt: ReengagementEvent = {
        id: `re-sim-${Date.now()}`,
        leadId,
        leadName: lead.name,
        leadPhone: lead.phone,
        source: "vaani_whatsapp",
        occurredAt: nowIso(),
        previousEngagement: prevEngagement,
        currentEngagement: newEngagement,
        messagePreview: "Ab interested hun. Kya Sunday visit ho sakta hai?",
        chatSummary:
          lead.conversationSummary ||
          "Customer replied to Vaani after going quiet and asked about a Sunday site visit.",
        whatHappened: `Was ${prevEngagement}. Replied to Vaani WhatsApp and is active again with renewed interest.`,
        insight: "Contact quickly — confirm preference, budget and site visit slot while intent is high.",
        updatedFields: [
          { field: "engagement", label: "Engagement", oldValue: prevEngagement, newValue: newEngagement },
        ],
        reviewed: false,
      };
      setReengagements((prev) => [evt, ...prev]);

      // Mark open follow-ups as having received a re-engagement
      setSpFollowUps((prev) =>
        prev.map((f) =>
          f.leadId === leadId && (f.status === "scheduled" || f.status === "due" || f.status === "overdue")
            ? { ...f, reengagedWhileOpen: true }
            : f,
        ),
      );

      pushNotification({
        type: "customer_response",
        title: "Lead re-engaged through Vaani",
        detail: `${lead.name} replied to Vaani and is now active. Review and contact soon.`,
        leadId,
      });
    },
    [leads, pushNotification],
  );

  // ─── Context value ─────────────────────────────────────────────────────────

  const value = useMemo<Ctx>(
    () => ({
      salespersonName,
      projectName: SALESPERSON_PROJECT,
      leads,
      notifications,
      followUps,
      spFollowUps,
      siteVisits,
      reengagements,
      unreadCount,
      unreadReengagementCount,
      markAllNotificationsRead,
      markNotificationRead,
      addContactNote,
      editLead,
      createLead,
      markLeadStatus,
      createSiteVisit,
      rescheduleSiteVisit,
      updateSiteVisitStatus,
      buildSuggestedUpdates,
      createFollowUp,
      completeFollowUp,
      rescheduleFollowUp,
      cancelFollowUp,
      addInternalNoteToFollowUp,
      markReengagementReviewed,
      markAllReengagementsReviewed,
      simulateReengagement,
    }),
    [
      salespersonName,
      leads, notifications, followUps, spFollowUps, siteVisits, reengagements,
      unreadCount, unreadReengagementCount,
      markAllNotificationsRead, markNotificationRead, addContactNote,
      editLead, createLead, markLeadStatus, createSiteVisit, rescheduleSiteVisit,
      updateSiteVisitStatus, buildSuggestedUpdates, createFollowUp, completeFollowUp,
      rescheduleFollowUp, cancelFollowUp, addInternalNoteToFollowUp, markReengagementReviewed,
      markAllReengagementsReviewed, simulateReengagement,
    ],
  );

  return (
    <SalespersonContext.Provider value={value}>
      {ready ? children : (
        <div className="px-4 py-8 text-[13px] text-[#888]">Loading salesperson workspace…</div>
      )}
    </SalespersonContext.Provider>
  );
}

export function useSalesperson() {
  const ctx = useContext(SalespersonContext);
  if (!ctx) throw new Error("useSalesperson must be used inside SalespersonProvider");
  return ctx;
}
