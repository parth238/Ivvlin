"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Ban,
  Bell,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock3,
  History,
  Plus,
  RefreshCw,
  Search,
  UserRound,
  UserX,
  X,
  Zap,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import MorningBriefing from "@/components/dashboard/MorningBriefing";
import LeadStatusPill from "@/components/dashboard/LeadStatusPill";
import VisitReschedulePicker from "@/components/dashboard/visits/VisitReschedulePicker";
import VisitRescheduleHistorySheet from "@/components/dashboard/visits/VisitRescheduleHistorySheet";
import { useDashboardTheme } from "@/contexts/DashboardThemeContext";
import { dashMuted, dashPanel, dashSubtext, dashText } from "@/lib/dashboard/theme-classes";
import { leadInitials } from "@/lib/format/lead-initials";
import { buildSalespersonBriefingItems, detectSiteVisitFromNote } from "@/lib/salesperson/mock-data";
import { followUpReminderLabel } from "@/lib/salesperson/followup-service";
import { FOLLOWUP_TYPE_LABELS, FOLLOWUP_OUTCOME_LABELS } from "@/lib/salesperson/followup-types";
import { formatSiteVisitIst } from "@/lib/site-visits/ist-time";
import { cn } from "@/lib/utils";
import { useSalesperson } from "@/components/salesperson/SalespersonProvider";
import ScheduleFollowUpModal from "@/components/salesperson/ScheduleFollowUpModal";
import CompleteFollowUpModal from "@/components/salesperson/CompleteFollowUpModal";
import RescheduleFollowUpModal from "@/components/salesperson/RescheduleFollowUpModal";
import InternalFollowUpNoteModal from "@/components/salesperson/InternalFollowUpNoteModal";
import CancelFollowUpModal from "@/components/salesperson/CancelFollowUpModal";
import ReengagementCompleteModal from "@/components/salesperson/ReengagementCompleteModal";
import type {
  ContactOutcome,
  FollowUpItem,
  NextAction,
  SalesLead,
  SalespersonFilter,
  SiteVisitItem,
} from "@/lib/salesperson/types";
import type { SalespersonFollowUp } from "@/lib/salesperson/followup-types";

/** Grey skeuomorphic CTA — readable in dark; premium button in light. */
function spPrimaryBtn(isLight: boolean) {
  return isLight
    ? "dash-premium-button inline-flex h-9 items-center rounded-md px-4 text-[12px] font-medium transition-colors"
    : "inline-flex h-9 items-center rounded-md border border-[#555] bg-gradient-to-b from-[#4e4e4e] to-[#2c2c2c] px-4 text-[12px] font-medium text-[#f3f3f3] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(0,0,0,0.5)] transition hover:from-[#5a5a5a] hover:to-[#333] active:from-[#2c2c2c] active:to-[#1e1e1e] active:shadow-[inset_0_1px_3px_rgba(0,0,0,0.55)]";
}

function spSecondaryBtn(isLight: boolean) {
  return isLight
    ? "inline-flex h-9 items-center rounded-md border border-black/12 bg-white/80 px-4 text-[12px] font-medium text-[#111] hover:bg-white"
    : "inline-flex h-9 items-center rounded-md border border-white/15 bg-white/[0.04] px-4 text-[12px] font-medium text-[#e5e5e5] hover:bg-white/[0.08]";
}

type PeriodFilter = "all" | "today" | "week" | "month";

const FILTERS: SalespersonFilter[] = [
  "All",
  "New",
  "Action Required",
  "Follow-up Due",
  "No Reply",
  "Re-engaged",
  "Site Visit",
  "SLA Breached",
  "Closed",
  "Not Interested",
];

function matchesSalespersonFilter(lead: SalesLead, filter: SalespersonFilter): boolean {
  if (filter === "All") return true;
  if (filter === "No Reply") return lead.engagement === "No Reply";
  if (filter === "Re-engaged") return lead.engagement === "Re-engaged";
  if (filter === "Site Visit") return lead.status === "Site Visit Scheduled" || Boolean(lead.siteVisitAt);
  if (filter === "Closed") return lead.status === "Closed" || lead.stage === "closed";
  if (filter === "Not Interested") return lead.status === "Lost" || lead.stage === "lost";
  return lead.status === filter;
}

function isClosedWonLead(lead: SalesLead) {
  return lead.status === "Closed" || lead.stage === "closed";
}

function isNotInterestedLead(lead: SalesLead) {
  return lead.status === "Lost" || lead.stage === "lost";
}

const GENERIC_NOTE = new Set(["called", "done", "talked", "interested", "okay"]);

type Props = {
  initialSection?: "dashboard" | "leads" | "followups" | "sitevisits" | "notifications" | "profile";
};

function leadInPeriod(iso: string, period: PeriodFilter) {
  if (period === "all") return true;
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return false;
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (period === "today") return ts >= startToday;
  if (period === "week") return ts >= startToday - 6 * 24 * 60 * 60 * 1000;
  if (period === "month") return ts >= new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return true;
}

function followUpInPeriod(dueAt: string, period: PeriodFilter, status: FollowUpItem["status"]) {
  if (period === "all") return true;
  const due = new Date(dueAt);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endToday = new Date(startToday.getTime() + 24 * 60 * 60 * 1000);
  if (period === "today") return due >= startToday && due < endToday;
  if (period === "week") {
    const endWeek = new Date(startToday.getTime() + 7 * 24 * 60 * 60 * 1000);
    return (due >= startToday && due < endWeek) || status === "Overdue";
  }
  if (period === "month") {
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return (due >= startMonth && due < endMonth) || status === "Overdue";
  }
  return true;
}

function resolveFollowUpIso(plan: string, customAt: string): string | null {
  if (plan === "retry_2h") return new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  if (plan === "retry_today") return new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
  if (plan === "retry_tomorrow") return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  if (plan === "retry_week") return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  if ((plan === "custom" || plan === "wa_external") && customAt) {
    return new Date(customAt).toISOString();
  }
  if (customAt) return new Date(customAt).toISOString();
  return null;
}

export default function SalespersonDashboardClient({ initialSection = "dashboard" }: Props) {
  const { isLight } = useDashboardTheme();
  const pathname = usePathname() || "";
  const router = useRouter();
  const searchParams = useSearchParams();
  const panel = dashPanel(isLight);
  const {
    leads,
    notifications,
    followUps,
    spFollowUps,
    siteVisits,
    reengagements,
    addContactNote,
    buildSuggestedUpdates,
    createLead,
    editLead,
    createSiteVisit,
    rescheduleSiteVisit,
    updateSiteVisitStatus,
    unreadCount,
    unreadReengagementCount,
    markAllNotificationsRead,
    markNotificationRead,
    markReengagementReviewed,
    markAllReengagementsReviewed,
    simulateReengagement,
  } = useSalesperson();

  // ─── Salesperson Follow-up modals ─────────────────────────────────────────
  const [scheduleFollowUpLead, setScheduleFollowUpLead] = useState<SalesLead | null>(null);
  const [completeFollowUp, setCompleteFollowUp] = useState<SalespersonFollowUp | null>(null);
  const [rescheduleFollowUp, setRescheduleFollowUp] = useState<SalespersonFollowUp | null>(null);
  const [internalNoteFollowUp, setInternalNoteFollowUp] = useState<SalespersonFollowUp | null>(null);
  const [cancelFollowUpTarget, setCancelFollowUpTarget] = useState<SalespersonFollowUp | null>(null);
  const [reengagementComplete, setReengagementComplete] = useState<{
    lead: SalesLead;
    reengagementId: string;
  } | null>(null);
  const [spFuTab, setSpFuTab] = useState<"all" | "due" | "upcoming" | "overdue" | "completed" | "cancelled">("all");
  const [spFuQuery, setSpFuQuery] = useState("");

  const section = useMemo<NonNullable<Props["initialSection"]>>(() => {
    if (pathname.startsWith("/salesperson/leads")) return "leads";
    if (pathname.startsWith("/salesperson/follow-ups")) return "followups";
    if (pathname.startsWith("/salesperson/site-visits")) return "sitevisits";
    if (pathname.startsWith("/salesperson/notifications")) return "notifications";
    if (pathname.startsWith("/salesperson/profile")) return "profile";
    if (initialSection && initialSection !== "dashboard") return initialSection;
    return "dashboard";
  }, [pathname, initialSection]);

  const [filter, setFilter] = useState<SalespersonFilter>(() => {
    const f = searchParams.get("filter");
    return f && (FILTERS as string[]).includes(f) ? (f as SalespersonFilter) : "All";
  });
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>(() => {
    const p = searchParams.get("period");
    return p === "all" || p === "today" || p === "week" || p === "month" ? (p as PeriodFilter) : "all";
  });
  const [followPeriod, setFollowPeriod] = useState<PeriodFilter>("week");
  const [query, setQuery] = useState("");
  const [stageFilter, setStageFilter] = useState("all");
  const [interestFilter, setInterestFilter] = useState("all");
  const [engagementFilter, setEngagementFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [activeLead, setActiveLead] = useState<SalesLead | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [noteLead, setNoteLead] = useState<SalesLead | null>(null);
  const [noteMode, setNoteMode] = useState<"contact" | "followup">("contact");
  const [outcome, setOutcome] = useState<ContactOutcome | "">("");
  const [noteText, setNoteText] = useState("");
  const [nextAction, setNextAction] = useState<NextAction | "">("");
  const [retryPlan, setRetryPlan] = useState("");
  const [followUpAt, setFollowUpAt] = useState("");
  const [callbackDate, setCallbackDate] = useState("");
  const [callbackTime, setCallbackTime] = useState("");
  const [suggestionsOn, setSuggestionsOn] = useState(true);
  const [pickedSuggestions, setPickedSuggestions] = useState<Record<string, boolean>>({});
  const [createForm, setCreateForm] = useState({
    name: "",
    phone: "",
    email: "",
    source: "Manual",
    channel: "WhatsApp",
    propertyPreference: "",
    budget: "",
    purpose: "",
    financingRequired: "Unknown" as "Yes" | "No" | "Unknown",
    notes: "",
    qualification: "Qualification Pending",
  });
  const [visitTab, setVisitTab] = useState<
    "all" | "booked" | "completed" | "no_show" | "cancelled" | "rescheduled"
  >("booked");
  const [showCreateVisit, setShowCreateVisit] = useState(false);
  const [createVisitLeadId, setCreateVisitLeadId] = useState("");
  const [createVisitNote, setCreateVisitNote] = useState("");
  const [leadPickerOpen, setLeadPickerOpen] = useState(false);
  const [leadSearch, setLeadSearch] = useState("");
  const [pickerMode, setPickerMode] = useState<"create" | "reschedule" | "note_followup" | "note_callback" | null>(null);
  const [rescheduleLeadId, setRescheduleLeadId] = useState<string | null>(null);
  const [historyVisit, setHistoryVisit] = useState<SiteVisitItem | null>(null);

  function goToLeads(nextFilter?: SalespersonFilter) {
    const params = new URLSearchParams();
    if (nextFilter && nextFilter !== "All") params.set("filter", nextFilter);
    if (periodFilter !== "all") params.set("period", periodFilter);
    const qs = params.toString();
    router.push(qs ? `/salesperson/leads?${qs}` : "/salesperson/leads");
    if (nextFilter) setFilter(nextFilter);
  }

  const [now] = useState(() => Date.now());
  const counts = useMemo(() => {
    const isSlaBreached = (l: SalesLead) => new Date(l.firstResponseDueAt).getTime() < now && l.attemptCount === 0;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    return {
      newLeads: leads.filter((l) => l.status === "New").length,
      action: leads.filter((l) => l.status === "Action Required").length,
      followup: leads.filter((l) => l.status === "Follow-up Due").length,
      siteVisit: leads.filter((l) => l.status === "Site Visit Scheduled" || l.siteVisitAt).length,
      slaBreached: leads.filter((l) => l.status === "SLA Breached" || isSlaBreached(l)).length,
      // Salesperson follow-up counts
      fuDueToday: spFollowUps.filter((f) => {
        if (f.status === "completed" || f.status === "cancelled") return false;
        const at = new Date(f.scheduledAt);
        return at >= todayStart && at.getTime() < todayStart.getTime() + 86400_000;
      }).length,
      fuOverdue: spFollowUps.filter((f) => f.status === "overdue").length,
      fuCompletedToday: spFollowUps.filter((f) => {
        if (!f.completedAt) return false;
        return new Date(f.completedAt) >= todayStart;
      }).length,
      reengaged: reengagements.filter((r) => !r.reviewed).length,
      actionRequired:
        leads.filter((l) => l.status === "Action Required").length +
        spFollowUps.filter((f) => f.status === "overdue").length +
        reengagements.filter((r) => !r.reviewed).length,
    };
  }, [leads, spFollowUps, reengagements, now]);

  // Filtered + sorted SP follow-ups
  const filteredSpFollowUps = useMemo(() => {
    let list = [...spFollowUps];
    if (spFuTab !== "all") {
      list = list.filter((f) => {
        if (spFuTab === "due") return f.status === "due" || f.status === "overdue";
        // Upcoming = anything still open in the future (scheduled + due soon)
        if (spFuTab === "upcoming") return f.status === "scheduled" || f.status === "due";
        if (spFuTab === "overdue") return f.status === "overdue";
        if (spFuTab === "completed") return f.status === "completed";
        if (spFuTab === "cancelled") return f.status === "cancelled" || f.status === "rescheduled";
        return true;
      });
    }
    if (spFuQuery.trim()) {
      const q = spFuQuery.trim().toLowerCase();
      const qDigits = q.replace(/\D/g, "");
      list = list.filter((f) => {
        if (f.leadName.toLowerCase().includes(q) || f.title.toLowerCase().includes(q)) return true;
        if (f.leadPhone.toLowerCase().includes(q)) return true;
        // Match phone regardless of spaces/dashes/+91 formatting
        if (qDigits.length >= 3) {
          const phoneDigits = f.leadPhone.replace(/\D/g, "");
          if (phoneDigits.includes(qDigits)) return true;
          // Also match last 10 digits (Indian mobile) if user typed 10 digits
          if (qDigits.length >= 10 && phoneDigits.slice(-10).includes(qDigits.slice(-10))) return true;
        }
        return false;
      });
    }
    // Sort: overdue first, then due, then upcoming, then completed
    list.sort((a, b) => {
      const weight = (s: SalespersonFollowUp["status"]) =>
        s === "overdue" ? 0 : s === "due" ? 1 : s === "scheduled" ? 2 : 3;
      const w = weight(a.status) - weight(b.status);
      if (w !== 0) return w;
      return new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();
    });
    return list;
  }, [spFollowUps, spFuTab, spFuQuery]);

  // Re-engaged leads for widget
  const reengagedLeads = useMemo(() => {
    return reengagements
      .slice()
      .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
      .slice(0, 5);
  }, [reengagements]);

  const briefingItems = useMemo(
    () => buildSalespersonBriefingItems({ leads, siteVisits, followUps }),
    [leads, siteVisits, followUps],
  );

  const scopedVisits = useMemo(() => {
    return siteVisits.filter((v) => {
      const st = String(v.status ?? "").toLowerCase();
      if (visitTab === "all") return true;
      if (visitTab === "completed") return st === "completed";
      if (visitTab === "no_show") return st === "no-show" || st === "no_show";
      if (visitTab === "cancelled") return st === "cancelled";
      if (visitTab === "rescheduled") return st === "rescheduled";
      // booked: active bookings (not terminal)
      return !["completed", "no-show", "no_show", "cancelled"].includes(st);
    });
  }, [siteVisits, visitTab]);

  const visitFilterCounts = useMemo(() => {
    const counts = {
      all: siteVisits.length,
      booked: 0,
      completed: 0,
      no_show: 0,
      cancelled: 0,
      rescheduled: 0,
    };
    for (const v of siteVisits) {
      const st = String(v.status ?? "").toLowerCase();
      if (st === "completed") counts.completed += 1;
      else if (st === "no-show" || st === "no_show") counts.no_show += 1;
      else if (st === "cancelled") counts.cancelled += 1;
      else counts.booked += 1;
      if (st === "rescheduled") counts.rescheduled += 1;
    }
    return counts;
  }, [siteVisits]);

  const rescheduleVisit = useMemo(
    () => (rescheduleLeadId ? siteVisits.find((v) => v.leadId === rescheduleLeadId) ?? null : null),
    [rescheduleLeadId, siteVisits],
  );

  const createVisitLead = useMemo(
    () => leads.find((l) => l.leadId === createVisitLeadId) ?? null,
    [leads, createVisitLeadId],
  );

  const searchableLeads = useMemo(() => {
    const q = leadSearch.trim().toLowerCase();
    if (!q) return leads;
    const qDigits = q.replace(/\D/g, "");
    return leads.filter((l) => {
      const hay = `${l.name} ${l.email} ${l.leadId}`.toLowerCase();
      if (hay.includes(q)) return true;
      if (l.phone.toLowerCase().includes(q)) return true;
      if (qDigits.length >= 3) {
        const phoneDigits = l.phone.replace(/\D/g, "");
        if (phoneDigits.includes(qDigits)) return true;
      }
      return false;
    });
  }, [leads, leadSearch]);

  const noteVisitHint = useMemo(() => detectSiteVisitFromNote(noteText), [noteText]);

  const filteredLeads = useMemo(() => {
    let list = [...leads];
    const q = query.trim().toLowerCase();
    if (filter !== "All") {
      list = list.filter((l) => matchesSalespersonFilter(l, filter));
    }
    list = list.filter((l) => leadInPeriod(l.createdAt, periodFilter));
    if (stageFilter !== "all") list = list.filter((l) => l.stage === stageFilter);
    if (interestFilter !== "all") list = list.filter((l) => l.interest === interestFilter);
    if (engagementFilter !== "all") list = list.filter((l) => l.engagement === engagementFilter);
    if (q) {
      const qDigits = q.replace(/\D/g, "");
      list = list.filter((l) => {
        if (l.name.toLowerCase().includes(q) || l.email.toLowerCase().includes(q)) return true;
        if (l.phone.toLowerCase().includes(q)) return true;
        if (qDigits.length >= 3 && l.phone.replace(/\D/g, "").includes(qDigits)) return true;
        return false;
      });
    }
    if (sortBy === "probability") list.sort((a, b) => b.probability - a.probability);
    else if (sortBy === "deadline") list.sort((a, b) => +new Date(a.firstResponseDueAt) - +new Date(b.firstResponseDueAt));
    else if (sortBy === "overdue")
      list.sort((a, b) => slaStateWeight(b) - slaStateWeight(a));
    else list.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    return list;
  }, [leads, filter, periodFilter, stageFilter, interestFilter, engagementFilter, query, sortBy]);

  const scopedFollowUps = useMemo(() => {
    return followUps
      .filter((f) => followUpInPeriod(f.dueAt, followPeriod, f.status))
      .sort((a, b) => +new Date(a.dueAt) - +new Date(b.dueAt));
  }, [followUps, followPeriod]);

  const selectedSuggestions = useMemo(() => {
    if (!noteLead) return [];
    const suggested = buildSuggestedUpdates(noteLead, noteText);
    return suggested.filter((s) => pickedSuggestions[s.key] !== false);
  }, [noteLead, noteText, pickedSuggestions, buildSuggestedUpdates]);

  function openLead(lead: SalesLead) {
    setActiveLead(lead);
    setShowDetail(true);
  }

  function openNote(lead: SalesLead, mode: "contact" | "followup" = "contact") {
    setNoteLead(lead);
    setNoteMode(mode);
    setOutcome("");
    setNoteText("");
    setNextAction(mode === "followup" ? "Schedule Follow-up" : "");
    setRetryPlan("");
    setFollowUpAt("");
    setCallbackDate("");
    setCallbackTime("");
    setPickedSuggestions({});
  }

  function resetNote() {
    setNoteLead(null);
    setNoteMode("contact");
  }

  function validateNote() {
    if (!outcome) return "Please select what happened.";
    if (noteMode === "followup") {
      const noNoteNeeded =
        outcome === "Unanswered" ||
        outcome === "Busy" ||
        outcome === "Switched Off" ||
        outcome === "Call Rejected";
      if (!noNoteNeeded && noteText.trim().length < 15) {
        return "Add a short note about what happened on this follow-up.";
      }
      if (outcome === "Not Interested") return null;
      if (!retryPlan && !followUpAt) return "Choose what to do next.";
      if (retryPlan === "custom" && !followUpAt) return "Pick a custom follow-up date and time.";
      if (outcome === "Requested Callback" && (!callbackDate || !callbackTime)) {
        return "Callback date and time are required.";
      }
      return null;
    }
    if (outcome === "Answered") {
      const cleaned = noteText.trim().toLowerCase();
      if (cleaned.length < 25 || GENERIC_NOTE.has(cleaned)) {
        return "Please add the customer’s requirement, interest, objection, response, or agreed next step.";
      }
    }
    if (outcome === "Requested Callback") {
      if (!callbackDate || !callbackTime) return "Callback date and time are required.";
    }
    if (outcome === "Unanswered" && !retryPlan && !followUpAt) {
      return "Choose next retry action for unanswered outcome.";
    }
    if (outcome === "Answered" && !nextAction) {
      return "Select next action before saving.";
    }
    if (outcome === "Answered" && nextAction === "Schedule Follow-up" && !retryPlan && !followUpAt) {
      return "Choose a follow-up time period.";
    }
    return null;
  }

  function saveNote() {
    if (!noteLead) return;
    const err = validateNote();
    if (err) {
      alert(err);
      return;
    }
    const callbackAt = callbackDate && callbackTime ? `${callbackDate}T${callbackTime}:00.000Z` : null;
    const unresolvedFollowup = resolveFollowUpIso(retryPlan, followUpAt);

    addContactNote({
      leadId: noteLead.leadId,
      outcome: outcome as ContactOutcome,
      note: noteText.trim(),
      nextAction:
        noteMode === "followup"
          ? outcome === "Not Interested"
            ? "Mark Not Interested"
            : outcome === "Requested Callback"
              ? "Schedule Follow-up"
              : unresolvedFollowup
                ? "Schedule Follow-up"
                : nextAction || "Schedule Follow-up"
          : nextAction || (unresolvedFollowup ? "Schedule Follow-up" : null),
      followUpAt: unresolvedFollowup,
      callbackAt,
      selectedSuggestions: suggestionsOn ? selectedSuggestions : [],
    });
    resetNote();
  }

  function saveCreateLead() {
    if (!createForm.name.trim() || !createForm.phone.trim()) {
      alert("Name and phone are mandatory.");
      return;
    }
    createLead({
      name: createForm.name,
      phone: createForm.phone,
      email: createForm.email,
      source: createForm.source,
      propertyPreference: createForm.propertyPreference || null,
      budget: createForm.budget || null,
      purpose: createForm.purpose || null,
      financingRequired: createForm.financingRequired,
      conversationSummary: createForm.notes || "Lead manually added by salesperson.",
    });
    setShowCreate(false);
    setCreateForm({
      name: "",
      phone: "",
      email: "",
      source: "Manual",
      channel: "WhatsApp",
      propertyPreference: "",
      budget: "",
      purpose: "",
      financingRequired: "Unknown",
      notes: "",
      qualification: "Qualification Pending",
    });
  }

  return (
    <div className="leads-page space-y-4">
      {section === "dashboard" && (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="w-full max-w-xl">
              <MorningBriefing items={briefingItems} showDetailedLink={false} size="default" />
            </div>
            <button type="button" onClick={() => setShowCreate(true)} className={cn(spPrimaryBtn(isLight), "shrink-0 gap-1.5 self-end sm:self-start")}>
              <Plus size={14} />
              Create Lead
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <MetricCard
              title="Follow-ups Due Today"
              value={counts.fuDueToday}
              icon={CalendarClock}
              sub="Personal tasks for today"
              onClick={() => router.push("/salesperson/follow-ups")}
              isLight={isLight}
              accent={counts.fuDueToday > 0 ? "amber" : undefined}
            />
            <MetricCard
              title="Overdue Follow-ups"
              value={counts.fuOverdue}
              icon={Clock3}
              sub="Past scheduled time"
              onClick={() => router.push("/salesperson/follow-ups")}
              isLight={isLight}
              accent={counts.fuOverdue > 0 ? "red" : undefined}
            />
            <MetricCard
              title="Completed Today"
              value={counts.fuCompletedToday}
              icon={CheckCircle2}
              sub="Follow-ups logged today"
              onClick={() => router.push("/salesperson/follow-ups")}
              isLight={isLight}
              accent="emerald"
            />
            <MetricCard
              title="Re-engaged"
              value={counts.reengaged}
              icon={Zap}
              sub="Via Vaani · unreviewed"
              onClick={() => router.push("/salesperson/leads?filter=Re-engaged")}
              isLight={isLight}
              accent={counts.reengaged > 0 ? "fuchsia" : undefined}
            />
            <MetricCard
              title="Action Required"
              value={counts.actionRequired}
              icon={AlertTriangle}
              sub="Overdue · re-engaged · new"
              onClick={() => goToLeads("Action Required")}
              isLight={isLight}
              accent={counts.actionRequired > 0 ? "red" : undefined}
            />
          </div>

          {/* Recently Re-engaged widget */}
          {reengagedLeads.length > 0 ? (
            <div className={cn(panel, "p-4")}>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Zap size={16} className="text-fuchsia-400" />
                  <p className={cn("text-[15px] font-semibold", dashText(isLight))}>
                    Recently Re-engaged
                    {unreadReengagementCount > 0 ? (
                      <span className="ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-fuchsia-500 px-1.5 text-[10px] font-bold text-white">
                        {unreadReengagementCount}
                      </span>
                    ) : null}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {unreadReengagementCount > 0 ? (
                    <button
                      type="button"
                      onClick={markAllReengagementsReviewed}
                      className={cn(spSecondaryBtn(isLight), "h-7 px-2.5 text-[11px]")}
                    >
                      Mark all reviewed
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => goToLeads("No Reply")}
                    className={cn(spSecondaryBtn(isLight), "h-7 px-2.5 text-[11px]")}
                  >
                    View all
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                {reengagedLeads.map((re) => {
                  const lead = leads.find((l) => l.leadId === re.leadId);
                  return (
                    <div
                      key={re.id}
                      className={cn(
                        "flex items-start justify-between gap-3 rounded-xl border px-3 py-2.5",
                        re.reviewed
                          ? isLight ? "border-black/8 bg-black/[0.02]" : "border-white/8 bg-white/[0.02]"
                          : isLight ? "border-fuchsia-400/30 bg-fuchsia-500/5" : "border-fuchsia-400/25 bg-fuchsia-500/10",
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className={cn("text-[13px] font-medium", dashText(isLight))}>{re.leadName}</p>
                          {!re.reviewed ? (
                            <span className="inline-flex rounded-full bg-fuchsia-500 px-1.5 py-0.5 text-[9px] font-bold text-white uppercase">New</span>
                          ) : null}
                          <span className={cn("text-[11px]", dashMuted(isLight))}>
                            {re.previousEngagement} → {re.currentEngagement}
                          </span>
                        </div>
                        <p className={cn("mt-0.5 text-[11px]", dashMuted(isLight))}>
                          Replied {formatDistanceToNow(new Date(re.occurredAt), { addSuffix: true })}
                          {re.messagePreview ? ` · "${re.messagePreview.slice(0, 80)}${re.messagePreview.length > 80 ? "…" : ""}"` : ""}
                        </p>
                        {re.chatSummary ? (
                          <p className={cn("mt-1.5 text-[12px] leading-snug", isLight ? "text-[#374151]" : "text-[#e5e5e5]")}>
                            <span className="font-semibold">Chat: </span>
                            {re.chatSummary}
                          </p>
                        ) : lead?.conversationSummary ? (
                          <p className={cn("mt-1.5 text-[12px] leading-snug", isLight ? "text-[#374151]" : "text-[#e5e5e5]")}>
                            <span className="font-semibold">Chat: </span>
                            {lead.conversationSummary}
                          </p>
                        ) : null}
                        {re.whatHappened ? (
                          <p className={cn("mt-1 text-[11px] leading-snug", dashSubtext(isLight))}>
                            <span className="font-medium">What happened: </span>
                            {re.whatHappened}
                          </p>
                        ) : null}
                        {re.insight || lead?.conversationInsight ? (
                          <p className={cn("mt-1 text-[11px] leading-snug", isLight ? "text-fuchsia-800" : "text-fuchsia-200")}>
                            <span className="font-medium">Insight: </span>
                            {re.insight || lead?.conversationInsight}
                          </p>
                        ) : null}
                        {re.updatedFields.length > 0 ? (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {re.updatedFields.map((f) => (
                              <span key={f.field} className={cn(
                                "rounded border px-1.5 py-0.5 text-[10px]",
                                isLight ? "border-fuchsia-300/50 bg-fuchsia-500/10 text-fuchsia-700" : "border-fuchsia-400/30 bg-fuchsia-500/15 text-fuchsia-200",
                              )}>
                                {f.label}: {f.oldValue} → {f.newValue}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 flex-col gap-1">
                        {lead ? (
                          <button
                            type="button"
                            onClick={() => { openLead(lead); markReengagementReviewed(re.id); }}
                            className={cn(spPrimaryBtn(isLight), "h-7 px-2.5 text-[11px]")}
                          >
                            View Lead
                          </button>
                        ) : null}
                        {lead ? (
                          <button
                            type="button"
                            onClick={() => {
                              setReengagementComplete({ lead, reengagementId: re.id });
                            }}
                            className={cn(
                              "inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[11px] font-medium transition",
                              isLight
                                ? "border-emerald-500/30 bg-emerald-500/10 text-[#047857] hover:bg-emerald-500/20"
                                : "border-emerald-500/40 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25",
                            )}
                          >
                            <CheckCircle2 size={11} />
                            Complete
                          </button>
                        ) : null}
                        {!re.reviewed ? (
                          <button
                            type="button"
                            onClick={() => markReengagementReviewed(re.id)}
                            className={cn(spSecondaryBtn(isLight), "h-7 px-2.5 text-[11px]")}
                          >
                            Reviewed
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className={cn(panel, "p-4")}>
              <div className="flex items-center gap-2">
                <Zap size={16} className={dashMuted(isLight)} />
                <p className={cn("text-[14px] font-medium", dashText(isLight))}>Recently Re-engaged</p>
              </div>
              <p className={cn("mt-2 text-[12px]", dashMuted(isLight))}>
                No re-engaged leads right now. When an assigned lead replies to Vaani, it will appear here immediately.
              </p>
              <button
                type="button"
                onClick={() => simulateReengagement(leads[0]?.leadId || "")}
                className={cn(spSecondaryBtn(isLight), "mt-3 h-7 gap-1.5 px-2.5 text-[11px]")}
              >
                <RefreshCw size={11} />
                Simulate re-engagement (demo)
              </button>
            </div>
          )}

          <div className={cn(panel, "flex flex-wrap items-center justify-between gap-3 p-4")}>
            <div>
              <p className={cn("text-[15px] font-semibold", dashText(isLight))}>My Leads</p>
              <p className={cn("mt-0.5 text-[12px]", dashMuted(isLight))}>
                {leads.length} assigned · open the leads workspace to filter and update
              </p>
            </div>
            <button type="button" onClick={() => goToLeads()} className={cn(spPrimaryBtn(isLight), "gap-1.5")}>
              Open My Leads
            </button>
          </div>

          {/* Closed deals + Not interested */}
          <div className="grid gap-3 lg:grid-cols-2">
            <div className={cn(panel, "p-4")}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <p className={cn("text-[15px] font-semibold", dashText(isLight))}>Closed · deals done</p>
                  <p className={cn("mt-0.5 text-[12px]", dashMuted(isLight))}>
                    Plots sold / bookings closed
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => goToLeads("Closed")}
                  className={cn(spSecondaryBtn(isLight), "h-7 px-2.5 text-[11px]")}
                >
                  View all
                </button>
              </div>
              {leads.filter(isClosedWonLead).length === 0 ? (
                <p className={cn("text-[12px]", dashMuted(isLight))}>No closed deals yet.</p>
              ) : (
                <div className="space-y-2">
                  {leads.filter(isClosedWonLead).slice(0, 4).map((lead) => (
                    <button
                      key={lead.id}
                      type="button"
                      onClick={() => openLead(lead)}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition",
                        isLight
                          ? "border-black/10 bg-black/[0.03] hover:bg-black/[0.05]"
                          : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]",
                      )}
                    >
                      <div className="min-w-0">
                        <p className={cn("truncate text-[13px] font-medium", dashText(isLight))}>{lead.name}</p>
                        <p className={cn("truncate text-[11px]", dashMuted(isLight))}>
                          {lead.propertyPreference || "Deal closed"} · {lead.budget || "—"}
                        </p>
                      </div>
                      <span className={cn(
                        "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase",
                        isLight
                          ? "border-emerald-500/30 bg-emerald-500/10 text-[#047857]"
                          : "border-emerald-400/35 bg-emerald-500/15 text-emerald-100",
                      )}>
                        Closed
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className={cn(panel, "p-4")}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <p className={cn("text-[15px] font-semibold", dashText(isLight))}>Not interested</p>
                  <p className={cn("mt-0.5 text-[12px]", dashMuted(isLight))}>
                    Lost / not interested leads
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => goToLeads("Not Interested")}
                  className={cn(spSecondaryBtn(isLight), "h-7 px-2.5 text-[11px]")}
                >
                  View all
                </button>
              </div>
              {leads.filter(isNotInterestedLead).length === 0 ? (
                <p className={cn("text-[12px]", dashMuted(isLight))}>No not-interested leads.</p>
              ) : (
                <div className="space-y-2">
                  {leads.filter(isNotInterestedLead).slice(0, 4).map((lead) => (
                    <button
                      key={lead.id}
                      type="button"
                      onClick={() => openLead(lead)}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition",
                        isLight
                          ? "border-black/10 bg-black/[0.03] hover:bg-black/[0.05]"
                          : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]",
                      )}
                    >
                      <div className="min-w-0">
                        <p className={cn("truncate text-[13px] font-medium", dashText(isLight))}>{lead.name}</p>
                        <p className={cn("truncate text-[11px]", dashMuted(isLight))}>
                          {lead.conversationSummary?.slice(0, 70) || "Marked not interested"}
                          {(lead.conversationSummary?.length || 0) > 70 ? "…" : ""}
                        </p>
                      </div>
                      <span className={cn(
                        "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase",
                        isLight
                          ? "border-red-400/40 bg-red-500/10 text-[#b91c1c]"
                          : "border-red-400/35 bg-red-500/15 text-red-200",
                      )}>
                        Lost
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {section === "leads" && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className={cn("text-[16px] font-semibold", dashText(isLight))}>My Leads</p>
              <p className={cn("mt-0.5 text-[12px]", dashMuted(isLight))}>
                Singapore One Street · {filteredLeads.length} shown
              </p>
            </div>
            <button type="button" onClick={() => setShowCreate(true)} className={cn(spPrimaryBtn(isLight), "gap-1.5")}>
              <Plus size={14} />
              Create Lead
            </button>
          </div>

          <div className={cn(panel, "p-4")}>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["all", "All time"],
                  ["today", "Today"],
                  ["week", "This week"],
                  ["month", "This month"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPeriodFilter(key)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors",
                    periodFilter === key
                      ? isLight
                        ? "border-black/15 bg-black/[0.07] text-[#111]"
                        : "border-white/20 bg-white/[0.1] text-white"
                      : isLight
                        ? "border-black/10 bg-white/70 text-[#4b5563]"
                        : "border-white/12 bg-white/[0.04] text-[#d4d4d4]",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {FILTERS.map((f) => {
                const darkActive =
                  f === "All" || f === "New"
                    ? "border-violet-400/45 bg-violet-500/20 text-violet-100"
                    : f === "Action Required" || f === "SLA Breached"
                      ? "border-orange-400/45 bg-orange-500/20 text-orange-100"
                      : f === "Follow-up Due"
                        ? "border-amber-400/45 bg-amber-500/20 text-amber-100"
                        : f === "No Reply"
                          ? "border-sky-400/45 bg-sky-500/20 text-sky-100"
                          : f === "Re-engaged"
                            ? "border-fuchsia-400/45 bg-fuchsia-500/20 text-fuchsia-100"
                            : f === "Site Visit"
                              ? "border-emerald-400/45 bg-emerald-500/20 text-emerald-100"
                              : f === "Closed"
                                ? "border-neutral-400/45 bg-white/10 text-neutral-200"
                                : f === "Not Interested"
                                  ? "border-red-400/45 bg-red-500/20 text-red-100"
                                  : "border-violet-400/45 bg-violet-500/20 text-violet-100";
                const lightActive =
                  f === "All" || f === "New"
                    ? "border-violet-400/50 bg-violet-500/15 text-violet-800"
                    : f === "Action Required" || f === "SLA Breached"
                      ? "border-orange-400/50 bg-orange-500/15 text-orange-800"
                      : f === "Follow-up Due"
                        ? "border-amber-400/50 bg-amber-500/15 text-amber-900"
                        : f === "No Reply"
                          ? "border-sky-400/50 bg-sky-500/15 text-sky-800"
                          : f === "Re-engaged"
                            ? "border-fuchsia-400/50 bg-fuchsia-500/15 text-fuchsia-800"
                            : f === "Site Visit"
                              ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-800"
                              : f === "Closed"
                                ? "border-black/20 bg-black/[0.06] text-[#111]"
                                : f === "Not Interested"
                                  ? "border-red-400/50 bg-red-500/15 text-red-800"
                                  : "border-violet-400/50 bg-violet-500/15 text-violet-800";
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilter(f)}
                    className={cn(
                      "shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-all duration-200",
                      filter === f
                        ? isLight ? lightActive : darkActive
                        : isLight
                          ? "border-black/12 bg-white/80 text-[#374151] hover:bg-white"
                          : "border-white/15 bg-white/5 text-[#b4b4b4] hover:text-[#ddd]",
                    )}
                  >
                    {f}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 grid gap-2 md:grid-cols-6">
              <div className="md:col-span-2">
                <div className="relative">
                  <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-[#777]" />
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search name / phone / email"
                    className="pl-8"
                  />
                </div>
              </div>
              <Select value={stageFilter} onValueChange={(v) => setStageFilter(v ?? "all")}>
                <SelectTrigger><SelectValue placeholder="Stage" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All stages</SelectItem>
                  <SelectItem value="new">New</SelectItem>
                  <SelectItem value="qualified">Qualified</SelectItem>
                  <SelectItem value="follow_up">Follow-up</SelectItem>
                  <SelectItem value="site_visit_scheduled">Site Visit Scheduled</SelectItem>
                  <SelectItem value="site_visit_completed">Site Visit Completed</SelectItem>
                  <SelectItem value="waiting_customer">Waiting Customer</SelectItem>
                  <SelectItem value="closed">Closed</SelectItem>
                  <SelectItem value="lost">Not Interested / Lost</SelectItem>
                </SelectContent>
              </Select>
              <Select value={interestFilter} onValueChange={(v) => setInterestFilter(v ?? "all")}>
                <SelectTrigger><SelectValue placeholder="Interest" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All interest</SelectItem>
                  <SelectItem value="Hot">Hot</SelectItem>
                  <SelectItem value="Warm">Warm</SelectItem>
                  <SelectItem value="Cold">Cold</SelectItem>
                  <SelectItem value="Unknown">Unknown</SelectItem>
                </SelectContent>
              </Select>
              <Select value={engagementFilter} onValueChange={(v) => setEngagementFilter(v ?? "all")}>
                <SelectTrigger><SelectValue placeholder="Engagement" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All engagement</SelectItem>
                  <SelectItem value="Highly Active">Highly Active</SelectItem>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="Slow Response">Slow Response</SelectItem>
                  <SelectItem value="No Reply">No Reply</SelectItem>
                  <SelectItem value="Re-engaged">Re-engaged</SelectItem>
                  <SelectItem value="Inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
              <Select value={sortBy} onValueChange={(v) => setSortBy(v ?? "newest")}>
                <SelectTrigger><SelectValue placeholder="Sort by" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest</SelectItem>
                  <SelectItem value="probability">Highest probability</SelectItem>
                  <SelectItem value="deadline">Nearest deadline</SelectItem>
                  <SelectItem value="overdue">Overdue first</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="mt-4 hidden overflow-x-auto lg:block">
              <table className="w-max min-w-full border-collapse">
                <thead>
                  <tr className="border-b border-white/10">
                    {["Lead", "Stage", "Interest", "Engagement", "Property", "Budget", "Loan", "Last contact", "Follow-up", "Probability", "SLA timer", "Action"].map((h) => (
                      <th key={h} className="px-3 py-2 text-left text-[10px] uppercase tracking-[0.12em] text-[#6f6f6f]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredLeads.map((lead) => (
                    <tr key={lead.id} className="border-b border-white/5 hover:bg-white/[0.03]">
                      <td className="px-3 py-3 min-w-[200px]">
                        <button type="button" className="flex items-center gap-2.5 text-left" onClick={() => openLead(lead)}>
                          <LeadAvatar name={lead.name} isLight={isLight} />
                          <div className="min-w-0">
                            <div className={cn("truncate text-[13px] font-medium", dashText(isLight))}>{lead.name}</div>
                            <div className={cn("truncate text-[11px]", dashMuted(isLight))}>{lead.phone}</div>
                          </div>
                        </button>
                      </td>
                      <td className={cn("px-3 py-3 text-[12px]", dashSubtext(isLight))}>{lead.stage.replace(/_/g, " ")}</td>
                      <td className="px-3 py-3">
                        <InterestTag interest={lead.interest} />
                      </td>
                      <td className="px-3 py-3">
                        <Badge text={lead.engagement} tone={lead.engagement} isLight={isLight} />
                      </td>
                      <td className={cn("px-3 py-3 text-[12px]", dashSubtext(isLight))}>{lead.propertyPreference || "—"}</td>
                      <td className={cn("px-3 py-3 text-[12px]", dashSubtext(isLight))}>{lead.budget || "—"}</td>
                      <td className="px-3 py-3">
                        <LoanBadge value={lead.financingRequired} isLight={isLight} />
                      </td>
                      <td className={cn("px-3 py-3 text-[12px]", dashMuted(isLight))}>{fmtAt(lead.lastContactAt)}</td>
                      <td className={cn("px-3 py-3 text-[12px]", dashMuted(isLight))}>{fmtAt(lead.nextFollowUpAt)}</td>
                      <td className={cn("px-3 py-3 text-[12px]", dashSubtext(isLight))}>{lead.probability}%</td>
                      <td className="px-3 py-3"><SlaChip lead={lead} isLight={isLight} /></td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openNote(lead)}
                            className={cn(spPrimaryBtn(isLight), "h-8 gap-1.5 px-3 text-[11px]")}
                          >
                            Add Note
                          </button>
                          <button
                            type="button"
                            onClick={() => setScheduleFollowUpLead(lead)}
                            className={cn(
                              "inline-flex h-8 items-center gap-1 rounded-md border border-violet-500/35 bg-violet-500/15 px-3 text-[11px] font-medium text-violet-200 transition hover:bg-violet-500/25",
                            )}
                          >
                            <CalendarClock size={11} />
                            Follow-up
                          </button>
                          <button
                            type="button"
                            onClick={() => openLead(lead)}
                            className={cn(spSecondaryBtn(isLight), "h-8 px-3 text-[11px]")}
                          >
                            View
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-3 space-y-2 lg:hidden">
              {filteredLeads.map((lead) => (
                <div key={lead.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <LeadAvatar name={lead.name} isLight={isLight} />
                      <div className="min-w-0">
                        <p className={cn("truncate text-[13px] font-medium", dashText(isLight))}>{lead.name}</p>
                        <p className={cn("truncate text-[11px]", dashMuted(isLight))}>{lead.phone}</p>
                      </div>
                    </div>
                    <SlaChip lead={lead} isLight={isLight} />
                  </div>
                  <p className={cn("mt-2 text-[11px]", dashSubtext(isLight))}>{lead.conversationSummary}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge text={lead.status} tone={lead.status} isLight={isLight} />
                    <InterestTag interest={lead.interest} />
                    <Badge text={lead.engagement} tone={lead.engagement} isLight={isLight} />
                    {lead.financingRequired === "Yes" || lead.financingRequired === "No" ? (
                      <span className={cn(
                        "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium",
                        lead.financingRequired === "Yes"
                          ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-100"
                          : "border-white/15 bg-white/5 text-[#999]",
                      )}>
                        Loan: {lead.financingRequired}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openNote(lead)}
                      className={cn(spPrimaryBtn(isLight), "h-8 gap-1.5 px-3 text-[11px]")}
                    >
                      Add Note
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleFollowUpLead(lead)}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-violet-500/35 bg-violet-500/15 px-3 text-[11px] font-medium text-violet-200 transition hover:bg-violet-500/25"
                    >
                      <CalendarClock size={11} />
                      Follow-up
                    </button>
                    <button
                      type="button"
                      onClick={() => openLead(lead)}
                      className={cn(spSecondaryBtn(isLight), "h-8 px-3 text-[11px]")}
                    >
                      View Details
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {section === "followups" && (
        <div className="space-y-4">
          {/* Header */}
          <div className={cn(panel, "p-4")}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <CalendarClock size={18} className="text-violet-400" />
                  <p className={cn("text-[15px] font-semibold", dashText(isLight))}>My Follow-ups</p>
                </div>
                <p className={cn("mt-0.5 text-[12px]", dashMuted(isLight))}>
                  Personal tasks separate from Vaani&apos;s automated nurture.{" "}
                  <span className={cn(counts.fuOverdue > 0 ? "text-red-400" : "", "font-medium")}>
                    {counts.fuOverdue > 0 ? `${counts.fuOverdue} overdue · ` : ""}
                  </span>
                  {filteredSpFollowUps.length} shown
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScheduleFollowUpLead(leads[0] ?? null)}
                className={cn(spPrimaryBtn(isLight), "gap-1.5")}
              >
                <Plus size={14} />
                Schedule Follow-up
              </button>
            </div>

            {/* Tabs */}
            <div className="mt-3 flex flex-wrap gap-2">
              {([
                ["all", "All"],
                ["due", "Due / Overdue"],
                ["upcoming", "Upcoming"],
                ["overdue", "Overdue"],
                ["completed", "Completed"],
                ["cancelled", "Cancelled"],
              ] as const).map(([key, label]) => {
                const isActive = spFuTab === key;
                const accentCls =
                  key === "overdue" ? "border-red-400/45 bg-red-500/20 text-red-100" :
                  key === "due" ? "border-amber-400/45 bg-amber-500/20 text-amber-100" :
                  key === "completed" ? "border-emerald-400/45 bg-emerald-500/20 text-emerald-100" :
                  "border-violet-400/45 bg-violet-500/20 text-violet-100";
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSpFuTab(key)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors",
                      isActive
                        ? isLight ? "border-black/15 bg-black/[0.07] text-[#111]" : accentCls
                        : isLight ? "border-black/10 bg-white/70 text-[#4b5563]" : "border-white/12 bg-white/[0.04] text-[#d4d4d4]",
                    )}
                  >
                    {label}
                    {key === "overdue" && counts.fuOverdue > 0 ? (
                      <span className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                        {counts.fuOverdue}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* Search */}
            <div className="relative mt-3 max-w-xs">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#777]" />
              <Input
                value={spFuQuery}
                onChange={(e) => setSpFuQuery(e.target.value)}
                placeholder="Search by lead, phone, or title"
                className="pl-8 text-[12px]"
              />
            </div>
          </div>

          {/* Follow-up cards */}
          <div className="space-y-2">
            {filteredSpFollowUps.length === 0 ? (
              <div className={cn(panel, "p-10 text-center")}>
                <CalendarClock size={32} className={cn("mx-auto mb-3 opacity-30", dashMuted(isLight))} />
                <p className={cn("text-[13px] font-medium", dashText(isLight))}>No follow-ups here</p>
                <p className={cn("mt-1 text-[12px]", dashMuted(isLight))}>
                  {spFuQuery ? "Try a different search." : "Schedule a follow-up from any lead to get started."}
                </p>
                <button
                  type="button"
                  onClick={() => setScheduleFollowUpLead(leads[0] ?? null)}
                  className={cn(spPrimaryBtn(isLight), "mt-4 gap-1.5 text-[11px]")}
                >
                  <Plus size={12} />
                  Schedule Follow-up
                </button>
              </div>
            ) : filteredSpFollowUps.map((f) => {
              const lead = leads.find((l) => l.leadId === f.leadId) ?? null;
              const reminderLabel = followUpReminderLabel(f.scheduledAt, f.status);
              const isOverdue = f.status === "overdue";
              const isDue = f.status === "due";
              const isCompleted = f.status === "completed";
              const isCancelled = f.status === "cancelled" || f.status === "rescheduled";

              return (
                <div
                  key={f.id}
                  className={cn(
                    panel,
                    "p-3.5 transition-all",
                    isOverdue && !isLight ? "border-red-500/30 ring-1 ring-red-500/20" : "",
                    isOverdue && isLight ? "border-red-300/60" : "",
                    isDue && !isLight ? "border-amber-500/30" : "",
                    f.reengagedWhileOpen ? (isLight ? "border-fuchsia-300/50" : "border-fuchsia-500/30") : "",
                  )}
                >
                  {/* Re-engaged warning banner */}
                  {f.reengagedWhileOpen && (
                    <div className={cn(
                      "mb-2.5 flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]",
                      isLight ? "border-fuchsia-300/50 bg-fuchsia-500/8 text-fuchsia-700" : "border-fuchsia-400/30 bg-fuchsia-500/15 text-fuchsia-200",
                    )}>
                      <Zap size={11} />
                      Customer replied through Vaani before this follow-up. Review conversation before calling.
                    </div>
                  )}

                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <LeadAvatar name={f.leadName} isLight={isLight} size="md" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className={cn("text-[14px] font-medium", dashText(isLight))}>{f.leadName}</p>
                          <StatusBadge status={f.status} isLight={isLight} />
                          <PriorityBadge priority={f.priority} isLight={isLight} />
                          {f.type !== "call" ? (
                            <Badge text={FOLLOWUP_TYPE_LABELS[f.type]} tone="normal" isLight={isLight} />
                          ) : null}
                        </div>
                        <p className={cn("mt-1 text-[13px] font-medium", dashText(isLight))}>{f.title}</p>
                        <p className={cn("mt-0.5 text-[12px]", dashMuted(isLight))}>
                          {f.leadPhone}
                          {" · "}
                          {new Date(f.scheduledAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                          {" · "}
                          <span className={cn(isOverdue ? "text-red-400" : isDue ? "text-amber-400" : "", "font-medium")}>
                            {reminderLabel}
                          </span>
                        </p>
                        <p className={cn("mt-0.5 text-[12px]", dashSubtext(isLight))}>{f.reason}</p>
                        {f.internalNote ? (
                          <p className={cn("mt-1 text-[11px] italic", isLight ? "text-amber-800" : "text-amber-200/90")}>
                            Internal: {f.internalNote.slice(0, 100)}{f.internalNote.length > 100 ? "…" : ""}
                          </p>
                        ) : null}
                        {isCompleted && f.completionOutcome ? (
                          <div
                            className={cn(
                              "mt-2 rounded-lg border px-3 py-2",
                              isLight
                                ? "border-emerald-300/50 bg-emerald-500/10"
                                : "border-emerald-400/30 bg-emerald-500/15",
                            )}
                          >
                            <p className={cn(
                              "text-[13px] font-semibold",
                              isLight ? "text-emerald-900" : "text-emerald-100",
                            )}>
                              Outcome: {FOLLOWUP_OUTCOME_LABELS[f.completionOutcome] ?? f.completionOutcome}
                            </p>
                            {f.note ? (
                              <p className={cn(
                                "mt-1 text-[13px] leading-snug",
                                isLight ? "text-[#1f2937]" : "text-[#f3f3f3]",
                              )}>
                                {f.note}
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                        {isCancelled && f.cancellationReason ? (
                          <div
                            className={cn(
                              "mt-2 rounded-lg border px-3 py-2",
                              isLight
                                ? "border-red-300/50 bg-red-500/10"
                                : "border-red-400/30 bg-red-500/15",
                            )}
                          >
                            <p className={cn(
                              "text-[13px] font-semibold",
                              isLight ? "text-red-900" : "text-red-100",
                            )}>
                              Cancelled
                            </p>
                            <p className={cn(
                              "mt-1 text-[13px] leading-snug",
                              isLight ? "text-[#1f2937]" : "text-[#f3f3f3]",
                            )}>
                              {f.cancellationReason}
                            </p>
                          </div>
                        ) : null}
                        {f.rescheduleHistory?.length ? (
                          <p className={cn("mt-0.5 text-[11px]", dashMuted(isLight))}>
                            Rescheduled {f.rescheduleHistory.length}×
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!isCompleted && !isCancelled ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setCompleteFollowUp(f)}
                            className={cn(
                              "inline-flex h-7 items-center rounded-md border px-2.5 text-[11px] font-medium transition",
                              isLight
                                ? "border-emerald-500/30 bg-emerald-500/10 text-[#047857] hover:bg-emerald-500/20"
                                : "border-emerald-500/40 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25",
                            )}
                          >
                            <CheckCircle2 size={12} className="mr-1.5" />
                            Complete
                          </button>
                          <button
                            type="button"
                            onClick={() => setRescheduleFollowUp(f)}
                            className={cn(
                              "inline-flex h-7 items-center rounded-md border px-2.5 text-[11px] font-medium transition",
                              isLight
                                ? "border-sky-500/30 bg-sky-500/10 text-[#075985] hover:bg-sky-500/20"
                                : "border-sky-500/35 bg-sky-500/10 text-sky-100 hover:bg-sky-500/20",
                            )}
                          >
                            <CalendarClock size={12} className="mr-1.5" />
                            Reschedule
                          </button>
                          <button
                            type="button"
                            onClick={() => setInternalNoteFollowUp(f)}
                            className={cn(spSecondaryBtn(isLight), "h-7 px-2.5 text-[11px]")}
                          >
                            Internal note
                          </button>
                          <button
                            type="button"
                            onClick={() => setCancelFollowUpTarget(f)}
                            className={cn(
                              "inline-flex h-7 items-center rounded-md border px-2.5 text-[11px] font-medium transition",
                              isLight
                                ? "border-red-400/40 bg-red-500/10 text-[#b91c1c] hover:bg-red-500/20"
                                : "border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20",
                            )}
                          >
                            Cancel
                          </button>
                        </>
                      ) : null}
                      {lead ? (
                        <button
                          type="button"
                          onClick={() => openLead(lead)}
                          className={cn(spSecondaryBtn(isLight), "h-7 px-2.5 text-[11px]")}
                        >
                          View Lead
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {section === "sitevisits" && (
        <div className="space-y-4">
          <div className={cn(panel, "p-3.5 sm:p-4")}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className={cn("text-[15px] font-semibold", dashText(isLight))}>Site Visits</p>
                <p className={cn("mt-0.5 text-[12px]", dashMuted(isLight))}>
                  Complete, no-show, cancel, or reschedule assigned visits.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCreateVisit(true);
                  setCreateVisitLeadId(leads[0]?.leadId || "");
                  setCreateVisitNote("");
                  setLeadPickerOpen(false);
                  setLeadSearch("");
                }}
                className={cn(spPrimaryBtn(isLight), "gap-1.5")}
              >
                <CalendarPlus size={14} />
                Create Visit
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {(
                [
                  ["booked", "Booked"],
                  ["completed", "Completed"],
                  ["no_show", "No show"],
                  ["cancelled", "Cancelled"],
                  ["rescheduled", "Rescheduled"],
                  ["all", "All"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setVisitTab(key)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-[12px] font-medium backdrop-blur-md transition-colors",
                    visitTab === key
                      ? isLight
                        ? "border-black/15 bg-black/[0.07] text-[#111]"
                        : "border-white/20 bg-white/[0.1] text-white"
                      : isLight
                        ? "border-black/10 bg-white/70 text-[#4b5563] hover:bg-white"
                        : "border-white/12 bg-white/[0.04] text-[#d4d4d4] hover:bg-white/[0.08]",
                  )}
                >
                  {label}
                  <span className={cn("ml-1.5 tabular-nums", isLight ? "text-[#6f7377]" : "text-[#888]")}>
                    {visitFilterCounts[key]}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className={cn(panel, "p-4")}>
            <div className="space-y-2">
              {scopedVisits.length === 0 ? (
                <p className={cn("py-8 text-center text-[13px]", dashMuted(isLight))}>
                  No site visits in this filter. Create one after talking to a lead, or mention a site visit in a contact note.
                </p>
              ) : (
                scopedVisits.map((v) => {
                  const at = new Date(v.visitAt);
                  const done = v.status === "Completed" || v.status === "No-show" || v.status === "Cancelled";
                  return (
                    <div
                      key={v.id}
                      className={cn(
                        "rounded-xl border p-3",
                        isLight ? "border-black/8 bg-white/60" : "border-white/10 bg-white/[0.03]",
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className={cn("text-[13px] font-medium", isLight ? "text-[#111]" : "text-white")}>{v.leadName}</p>
                          <p className={cn("text-[11px]", dashMuted(isLight))}>
                            {v.leadPhone || "—"} · {v.project}
                          </p>
                          <p className={cn("mt-1 text-[12px]", isLight ? "text-[#303236]" : "text-[#ddd]")}>
                            {formatSiteVisitIst(v.visitAt)}
                          </p>
                          <p className={cn("text-[11px]", dashMuted(isLight))}>
                            {formatDistanceToNow(at, { addSuffix: true })}
                          </p>
                          {v.rescheduleCount > 0 ? (
                            <button
                              type="button"
                              onClick={() => setHistoryVisit(v)}
                              className={cn(
                                "mt-2 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium",
                                isLight
                                  ? "border-sky-500/25 bg-sky-500/8 text-[#075985]"
                                  : "border-sky-500/25 bg-sky-500/8 text-sky-200",
                              )}
                            >
                              <History className="size-3" />
                              Rescheduled {v.rescheduleCount}×
                            </button>
                          ) : null}
                        </div>
                        <Badge text={v.status} tone={v.status} isLight={isLight} />
                      </div>
                      {!done ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            className={cn(
                              "inline-flex h-8 items-center gap-1 rounded-lg border px-3 text-[11px] font-medium backdrop-blur-md",
                              isLight
                                ? "border-emerald-500/30 bg-emerald-500/10 text-[#047857]"
                                : "border-emerald-400/35 bg-emerald-500/15 text-[#6ee7b7]",
                            )}
                            onClick={() => {
                              updateSiteVisitStatus(v.leadId, "Completed", "Visit completed");
                              setVisitTab("completed");
                            }}
                          >
                            <CheckCircle2 size={14} />
                            Complete
                          </button>
                          <button
                            type="button"
                            className={cn(
                              "inline-flex h-8 items-center gap-1 rounded-lg border px-3 text-[11px] font-medium backdrop-blur-md",
                              isLight
                                ? "border-red-500/30 bg-red-500/10 text-[#b42318]"
                                : "border-red-400/35 bg-red-500/15 text-[#fca5a5]",
                            )}
                            onClick={() => {
                              updateSiteVisitStatus(v.leadId, "No-show", "Customer no-show");
                              setVisitTab("no_show");
                            }}
                          >
                            <UserX size={14} />
                            No show
                          </button>
                          <button
                            type="button"
                            className={cn(
                              "inline-flex h-8 items-center gap-1 rounded-lg border px-3 text-[11px] font-medium backdrop-blur-md",
                              isLight
                                ? "border-black/15 bg-black/[0.04] text-[#4b5563]"
                                : "border-white/15 bg-white/[0.05] text-[#d4d4d4]",
                            )}
                            onClick={() => {
                              updateSiteVisitStatus(v.leadId, "Cancelled", "Visit cancelled");
                              setVisitTab("cancelled");
                            }}
                          >
                            <Ban size={14} />
                            Cancel
                          </button>
                          <button
                            type="button"
                            className={cn(
                              "inline-flex h-8 items-center gap-1 rounded-lg border px-3 text-[11px] font-medium backdrop-blur-md",
                              isLight
                                ? "border-sky-500/30 bg-sky-500/10 text-[#075985]"
                                : "border-sky-400/35 bg-sky-500/15 text-[#7dd3fc]",
                            )}
                            onClick={() => {
                              setRescheduleLeadId(v.leadId);
                              setPickerMode("reschedule");
                            }}
                          >
                            <CalendarPlus size={14} />
                            Reschedule
                          </button>
                        </div>
                      ) : (
                        <p className={cn("mt-3 text-[11px]", dashMuted(isLight))}>
                          Use filters above to switch between booked, completed, no-show, and cancelled.
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {section === "notifications" && (
        <div className={cn(panel, "p-4")}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className={cn("text-[15px] font-semibold", dashText(isLight))}>Notifications</p>
              <p className={cn("mt-0.5 text-[12px]", dashMuted(isLight))}>
                {unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}
              </p>
            </div>
            <button
              type="button"
              onClick={markAllNotificationsRead}
              disabled={unreadCount === 0}
              className={cn(spPrimaryBtn(isLight), "disabled:cursor-not-allowed disabled:opacity-40")}
            >
              Mark all as read
            </button>
          </div>
          <div className="mt-3 grid gap-2">
            {notifications.length === 0 ? (
              <p className={cn("py-6 text-center text-[13px]", dashMuted(isLight))}>No notifications yet.</p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={cn(
                    "rounded-lg border p-3",
                    n.unread
                      ? isLight
                        ? "border-violet-500/25 bg-violet-500/10"
                        : "border-violet-400/30 bg-violet-500/10"
                      : isLight
                        ? "border-black/10 bg-white/60"
                        : "border-white/10 bg-white/[0.03]",
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={cn("text-[13px] font-medium", dashText(isLight))}>{n.title}</p>
                        {n.unread ? (
                          <span className="rounded-full bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-violet-200">
                            Unread
                          </span>
                        ) : null}
                      </div>
                      <p className={cn("mt-1 text-[12px]", dashMuted(isLight))}>{n.detail}</p>
                      <p className={cn("mt-1 text-[11px]", dashMuted(isLight))}>
                        {new Date(n.at).toLocaleString("en-IN")}
                      </p>
                    </div>
                    {n.unread ? (
                      <button
                        type="button"
                        onClick={() => markNotificationRead(n.id)}
                        className={cn(spSecondaryBtn(isLight), "h-8 shrink-0 px-3 text-[11px]")}
                      >
                        Mark as read
                      </button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {section === "profile" && (
        <div className={cn(panel, "p-4")}>
          <p className={cn("text-[15px] font-semibold", dashText(isLight))}>Profile</p>
          <p className={cn("mt-2 text-[13px]", dashSubtext(isLight))}>
            Role: Salesperson · Project scope: Singapore One Street. Admin configuration and other salesperson data are hidden in this role.
          </p>
        </div>
      )}

      {showDetail && activeLead && (
        <LeadDetailModal
          lead={activeLead}
          onClose={() => setShowDetail(false)}
          onEdit={(patch, reason) => editLead(activeLead.leadId, patch, reason)}
          onScheduleFollowUp={() => { setShowDetail(false); setScheduleFollowUpLead(activeLead); }}
        />
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 sm:items-center">
          <div className={cn(panel, "w-full max-w-xl p-4")}>
            <div className="mb-3 flex items-center justify-between">
              <p className={cn("text-[16px] font-semibold", dashText(isLight))}>Create Lead</p>
              <button className="text-[#888]" onClick={() => setShowCreate(false)}><X size={18} /></button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input placeholder="Name *" value={createForm.name} onChange={(e) => setCreateForm((p) => ({ ...p, name: e.target.value }))} />
              <Input placeholder="Phone *" value={createForm.phone} onChange={(e) => setCreateForm((p) => ({ ...p, phone: e.target.value }))} />
              <Input placeholder="Email" value={createForm.email} onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))} />
              <Input value="Singapore One Street" disabled />
              <Input placeholder="Source" value={createForm.source} onChange={(e) => setCreateForm((p) => ({ ...p, source: e.target.value }))} />
              <Input value="Priyanka" disabled />
              <Input placeholder="Property preference" value={createForm.propertyPreference} onChange={(e) => setCreateForm((p) => ({ ...p, propertyPreference: e.target.value }))} />
              <Input placeholder="Budget (₹)" value={createForm.budget} onChange={(e) => setCreateForm((p) => ({ ...p, budget: e.target.value }))} />
              <Input placeholder="Purpose" value={createForm.purpose} onChange={(e) => setCreateForm((p) => ({ ...p, purpose: e.target.value }))} />
              <Select
                value={createForm.financingRequired}
                onValueChange={(v) => setCreateForm((p) => ({ ...p, financingRequired: (v as "Yes" | "No" | "Unknown") || "Unknown" }))}
              >
                <SelectTrigger><SelectValue placeholder="Loan" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Yes">Loan: Yes</SelectItem>
                  <SelectItem value="No">Loan: No</SelectItem>
                  <SelectItem value="Unknown">Loan: Unknown</SelectItem>
                </SelectContent>
              </Select>
              <Input placeholder="Notes" value={createForm.notes} onChange={(e) => setCreateForm((p) => ({ ...p, notes: e.target.value }))} />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className={cn(
                  "inline-flex h-9 items-center rounded-md border px-4 text-[12px] font-medium",
                  isLight ? "border-black/12 bg-white/80 text-[#111]" : "border-white/15 bg-white/[0.04] text-[#d4d4d4]",
                )}
              >
                Cancel
              </button>
              <button type="button" onClick={saveCreateLead} className={cn(spPrimaryBtn(isLight))}>
                Create
              </button>
            </div>
          </div>
        </div>
      )}

      {noteLead && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 sm:items-center">
          <div className={cn(panel, "flex max-h-[90vh] w-full max-w-2xl flex-col overflow-visible p-4")}>
            <div className="mb-3 flex shrink-0 items-center justify-between">
              <p className={cn("text-[16px] font-semibold", dashText(isLight))}>
                {noteMode === "followup" ? "Log Follow-up" : "Add Contact Note"} · {noteLead.name}
              </p>
              <button className="text-[#888]" onClick={resetNote}><X size={18} /></button>
            </div>
            <div className="min-h-0 space-y-3 overflow-y-auto pr-0.5">
              {noteMode === "followup" ? (
                <>
                  <div>
                    <p className={cn("mb-1 text-[12px] font-medium", dashSubtext(isLight))}>
                      1. What happened on this follow-up? *
                    </p>
                    <Select value={outcome} onValueChange={(v) => setOutcome(v as ContactOutcome)}>
                      <SelectTrigger className="h-9 w-full"><SelectValue placeholder="Select outcome" /></SelectTrigger>
                      <SelectContent alignItemWithTrigger={false} className="z-[80] min-w-[280px]">
                        {["Answered","Unanswered","Busy","Switched Off","Call Rejected","Requested Callback","Already Contacted","Not Interested"].map((o) => (
                          <SelectItem key={o} value={o}>{o}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {outcome &&
                  outcome !== "Unanswered" &&
                  outcome !== "Busy" &&
                  outcome !== "Switched Off" &&
                  outcome !== "Call Rejected" ? (
                    <div>
                      <p className={cn("mb-1 text-[12px] font-medium", dashSubtext(isLight))}>
                        Note{outcome === "Answered" || outcome === "Already Contacted" ? " *" : ""}
                      </p>
                      <textarea
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                        placeholder="Customer asked for payment plan, will decide after site visit..."
                        className={cn(
                          "min-h-[90px] w-full rounded-lg border px-3 py-2 text-sm",
                          isLight ? "border-black/12 bg-white text-[#111]" : "border-white/15 bg-white/5 text-white",
                        )}
                      />
                    </div>
                  ) : null}

                  {outcome && outcome !== "Not Interested" ? (
                    <div>
                      <p className={cn("mb-1 text-[12px] font-medium", dashSubtext(isLight))}>
                        2. What to do next? *
                      </p>
                      {outcome === "Requested Callback" ? (
                        <button
                          type="button"
                          onClick={() => setPickerMode("note_callback")}
                          className={cn(
                            "mb-2 flex w-full items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-[13px] transition",
                            isLight
                              ? "border-black/12 bg-white text-[#111] hover:bg-black/[0.03]"
                              : "border-white/15 bg-white/5 text-white hover:bg-white/10",
                          )}
                        >
                          <CalendarClock size={15} className="shrink-0 text-sky-400" />
                          {callbackDate && callbackTime ? (
                            <span className="font-medium">
                              {new Date(`${callbackDate}T${callbackTime}`).toLocaleString("en-IN", {
                                day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
                              })}
                            </span>
                          ) : (
                            <span className={dashMuted(isLight)}>Tap to open calendar & time picker</span>
                          )}
                        </button>
                      ) : (
                        <>
                          <Select value={retryPlan} onValueChange={(v) => setRetryPlan(v ?? "")}>
                            <SelectTrigger className="h-9 w-full"><SelectValue placeholder="Choose next step" /></SelectTrigger>
                            <SelectContent alignItemWithTrigger={false} className="z-[80] min-w-[260px]">
                              <SelectItem value="retry_2h">Retry in 2 hours</SelectItem>
                              <SelectItem value="retry_today">Retry later today</SelectItem>
                              <SelectItem value="retry_tomorrow">Retry tomorrow</SelectItem>
                              <SelectItem value="retry_week">Follow up in 1 week</SelectItem>
                              <SelectItem value="custom">Pick from calendar</SelectItem>
                            </SelectContent>
                          </Select>
                          {retryPlan === "custom" ? (
                            <button
                              type="button"
                              onClick={() => setPickerMode("note_followup")}
                              className={cn(
                                "mt-2 flex w-full items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-[13px] transition",
                                isLight
                                  ? "border-black/12 bg-white text-[#111] hover:bg-black/[0.03]"
                                  : "border-white/15 bg-white/5 text-white hover:bg-white/10",
                              )}
                            >
                              <CalendarClock size={15} className="shrink-0 text-sky-400" />
                              {followUpAt ? (
                                <span className="font-medium">
                                  {new Date(followUpAt).toLocaleString("en-IN", {
                                    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
                                  })}
                                </span>
                              ) : (
                                <span className={dashMuted(isLight)}>Tap to open calendar & time picker</span>
                              )}
                            </button>
                          ) : null}
                        </>
                      )}
                    </div>
                  ) : null}
                </>
              ) : null}

              {noteMode === "contact" ? (
              <>
              <div>
                <p className={cn("mb-1 text-[12px] font-medium", dashSubtext(isLight))}>What happened when you contacted the lead? *</p>
                <Select value={outcome} onValueChange={(v) => setOutcome(v as ContactOutcome)}>
                  <SelectTrigger className="h-9 w-full"><SelectValue placeholder="Select outcome" /></SelectTrigger>
                  <SelectContent alignItemWithTrigger={false} className="z-[80] min-w-[280px]">
                    {["Answered","Unanswered","Busy","Switched Off","Call Rejected","Invalid Number","Requested Callback","Already Contacted","Not Interested"].map((o) => (
                      <SelectItem key={o} value={o}>{o}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {(outcome === "Answered" || outcome === "Already Contacted" || outcome === "Not Interested") && (
                <>
                  <div>
                    <p className={cn("mb-1 text-[12px] font-medium", dashSubtext(isLight))}>What happened during the conversation? *</p>
                    <textarea
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Customer ko 3 BHK nahi chahiye..."
                      className={cn(
                        "min-h-[90px] w-full rounded-lg border px-3 py-2 text-sm",
                        isLight ? "border-black/12 bg-white text-[#111]" : "border-white/15 bg-white/5 text-white",
                      )}
                    />
                  </div>
                  <div>
                    <p className={cn("mb-1 text-[12px] font-medium", dashSubtext(isLight))}>Next action *</p>
                    <Select value={nextAction} onValueChange={(v) => setNextAction(v as NextAction)}>
                      <SelectTrigger className="h-9 w-full"><SelectValue placeholder="Choose next action" /></SelectTrigger>
                      <SelectContent alignItemWithTrigger={false} className="z-[80] min-w-[280px]">
                        {["Schedule Follow-up","Schedule Site Visit","Send Brochure","Share Payment Plan","Discuss Home Loan","Send Price Details","Waiting for Customer","Move to Nurture","Mark Not Interested","No Further Action"].map((a) => (
                          <SelectItem key={a} value={a}>{a}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {nextAction === "Schedule Follow-up" ? (
                    <div>
                      <p className={cn("mb-1 text-[12px] font-medium", dashSubtext(isLight))}>Follow-up time period *</p>
                      <Select value={retryPlan} onValueChange={(v) => setRetryPlan(v ?? "")}>
                        <SelectTrigger className="h-9 w-full"><SelectValue placeholder="Choose period" /></SelectTrigger>
                        <SelectContent alignItemWithTrigger={false} className="z-[80] min-w-[260px]">
                          <SelectItem value="retry_2h">In 2 hours</SelectItem>
                          <SelectItem value="retry_today">Later today</SelectItem>
                          <SelectItem value="retry_tomorrow">Tomorrow</SelectItem>
                          <SelectItem value="retry_week">In 1 week</SelectItem>
                          <SelectItem value="custom">Pick from calendar</SelectItem>
                        </SelectContent>
                      </Select>
                      {retryPlan === "custom" ? (
                        <button
                          type="button"
                          onClick={() => setPickerMode("note_followup")}
                          className={cn(
                            "mt-2 flex w-full items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-[13px] transition",
                            isLight
                              ? "border-black/12 bg-white text-[#111] hover:bg-black/[0.03]"
                              : "border-white/15 bg-white/5 text-white hover:bg-white/10",
                          )}
                        >
                          <CalendarClock size={15} className="shrink-0 text-sky-400" />
                          {followUpAt ? (
                            <span className="font-medium">
                              {new Date(followUpAt).toLocaleString("en-IN", {
                                day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
                              })}
                            </span>
                          ) : (
                            <span className={dashMuted(isLight)}>Tap to open calendar & time picker</span>
                          )}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </>
              )}

              {outcome === "Unanswered" && (
                <>
                  <p className={cn("text-[12px]", dashSubtext(isLight))}>Attempt #{noteLead.attemptCount + 1} · {new Date().toLocaleString("en-IN")}</p>
                  <Select value={retryPlan} onValueChange={(v) => setRetryPlan(v ?? "")}>
                    <SelectTrigger className="h-9 w-full"><SelectValue placeholder="Next action for unanswered" /></SelectTrigger>
                    <SelectContent alignItemWithTrigger={false} className="z-[80] min-w-[280px]">
                      <SelectItem value="retry_2h">Retry after 2 hours</SelectItem>
                      <SelectItem value="retry_today">Retry later today</SelectItem>
                      <SelectItem value="retry_tomorrow">Retry tomorrow</SelectItem>
                      <SelectItem value="retry_week">Retry in 1 week</SelectItem>
                      <SelectItem value="custom">Pick from calendar</SelectItem>
                      <SelectItem value="wa_external">Send WhatsApp externally</SelectItem>
                      <SelectItem value="invalid">Mark invalid number</SelectItem>
                    </SelectContent>
                  </Select>
                  {(retryPlan === "custom" || retryPlan === "wa_external") ? (
                    <button
                      type="button"
                      onClick={() => setPickerMode("note_followup")}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-[13px] transition",
                        isLight
                          ? "border-black/12 bg-white text-[#111] hover:bg-black/[0.03]"
                          : "border-white/15 bg-white/5 text-white hover:bg-white/10",
                      )}
                    >
                      <CalendarClock size={15} className="shrink-0 text-sky-400" />
                      {followUpAt ? (
                        <span className="font-medium">
                          {new Date(followUpAt).toLocaleString("en-IN", {
                            day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
                          })}
                        </span>
                      ) : (
                        <span className={dashMuted(isLight)}>Tap to open calendar & time picker</span>
                      )}
                    </button>
                  ) : null}
                  <textarea
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Optional note"
                    className={cn(
                      "min-h-[70px] w-full rounded-lg border px-3 py-2 text-sm",
                      isLight ? "border-black/12 bg-white text-[#111]" : "border-white/15 bg-white/5 text-white",
                    )}
                  />
                </>
              )}

              {outcome === "Requested Callback" && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setPickerMode("note_callback")}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-[13px] transition",
                      isLight
                        ? "border-black/12 bg-white text-[#111] hover:bg-black/[0.03]"
                        : "border-white/15 bg-white/5 text-white hover:bg-white/10",
                    )}
                  >
                    <CalendarClock size={15} className="shrink-0 text-sky-400" />
                    {callbackDate && callbackTime ? (
                      <span className="font-medium">
                        {new Date(`${callbackDate}T${callbackTime}`).toLocaleString("en-IN", {
                          day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
                        })}
                      </span>
                    ) : (
                      <span className={dashMuted(isLight)}>Tap to open calendar & time picker</span>
                    )}
                  </button>
                  <textarea
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Optional reason"
                    className={cn(
                      "min-h-[70px] w-full rounded-lg border px-3 py-2 text-sm",
                      isLight ? "border-black/12 bg-white text-[#111]" : "border-white/15 bg-white/5 text-white",
                    )}
                  />
                </div>
              )}

              {outcome === "Answered" && noteText.trim().length >= 25 && (
                <div className="rounded-lg border border-violet-400/25 bg-violet-500/10 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-[12px] font-semibold text-violet-100">Suggested Lead Updates</p>
                    <label className="inline-flex items-center gap-2 text-[11px] text-[#ddd]">
                      <input type="checkbox" checked={suggestionsOn} onChange={(e) => setSuggestionsOn(e.target.checked)} />
                      Confirm all
                    </label>
                  </div>
                  <div className="space-y-1">
                    {buildSuggestedUpdates(noteLead, noteText).map((s) => (
                      <label key={s.key} className="flex items-start gap-2 rounded-md border border-white/10 bg-black/20 px-2 py-1.5 text-[11px] text-[#ddd]">
                        <input
                          type="checkbox"
                          checked={pickedSuggestions[s.key] !== false}
                          onChange={(e) =>
                            setPickedSuggestions((p) => ({ ...p, [s.key]: e.target.checked }))
                          }
                        />
                        <span>
                          <span className="font-medium">{s.label}</span>: {s.oldValue} → {s.newValue}
                        </span>
                      </label>
                    ))}
                    {buildSuggestedUpdates(noteLead, noteText).length === 0 ? (
                      <p className="text-[11px] text-[#b5b5b5]">No field updates detected from this note.</p>
                    ) : null}
                  </div>
                </div>
              )}

              {(noteVisitHint || nextAction === "Schedule Site Visit") && (
                <div
                  className={cn(
                    "rounded-lg border px-3 py-2 text-[12px]",
                    isLight
                      ? "border-emerald-500/30 bg-emerald-500/10 text-[#047857]"
                      : "border-emerald-400/30 bg-emerald-500/10 text-[#a7f3d0]",
                  )}
                >
                  {noteVisitHint ? (
                    <>
                      Site visit will be booked from your note for{" "}
                      <span className="font-semibold">
                        {new Date(noteVisitHint.at).toLocaleString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </span>
                      . It will appear under Site Visits.
                    </>
                  ) : (
                    <>
                      Site visit will be booked for tomorrow 11:00 AM (no date/time found in the note yet). Type a
                      date and time in the note to override — e.g. &quot;site visit on 2 Aug at 4:30 pm&quot;.
                    </>
                  )}
                </div>
              )}
              </>
              ) : null}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={resetNote} className={cn(spSecondaryBtn(isLight))}>
                Cancel
              </button>
              <button type="button" onClick={saveNote} className={cn(spPrimaryBtn(isLight))}>
                {noteMode === "followup" ? "Save follow-up" : "Save Contact Outcome"}
              </button>
            </div>
          </div>
        </div>
      )}
      {showCreateVisit && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 sm:items-center">
          <div className={cn(panel, "w-full max-w-lg overflow-visible p-4")}>
            <div className="mb-3 flex items-center justify-between">
              <p className={cn("text-[16px] font-semibold", dashText(isLight))}>Create Site Visit</p>
              <button
                type="button"
                className="text-[#888]"
                onClick={() => {
                  setShowCreateVisit(false);
                  setLeadPickerOpen(false);
                  setLeadSearch("");
                }}
              >
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3">
              <div className="relative">
                <p className={cn("mb-1 text-[12px]", dashSubtext(isLight))}>Assigned lead *</p>
                <button
                  type="button"
                  onClick={() => setLeadPickerOpen((v) => !v)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-[13px] backdrop-blur-md transition-colors",
                    isLight
                      ? "border-black/10 bg-white/80 text-[#111] hover:bg-white"
                      : "border-white/12 bg-white/[0.04] text-[#f5f5f5] hover:bg-white/[0.07]",
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">
                    {createVisitLead ? (
                      <>
                        <span className="font-medium">{createVisitLead.name}</span>
                        <span className={cn("ml-1.5", isLight ? "text-[#6f7377]" : "text-[#a3a3a3]")}>
                          · {createVisitLead.phone}
                        </span>
                      </>
                    ) : (
                      <span className={isLight ? "text-[#6f7377]" : "text-[#888]"}>Search and select lead</span>
                    )}
                  </span>
                  <Search size={14} className={isLight ? "text-[#6f7377]" : "text-[#888]"} />
                </button>

                {leadPickerOpen ? (
                  <div
                    className={cn(
                      "absolute left-0 right-0 top-[calc(100%+6px)] z-[60] overflow-hidden rounded-xl border shadow-2xl backdrop-blur-xl",
                      isLight
                        ? "border-black/10 bg-white/95"
                        : "border-white/12 bg-[#121212]/96",
                    )}
                  >
                    <div className={cn("border-b p-2", isLight ? "border-black/8" : "border-white/8")}>
                      <div className="relative">
                        <Search
                          size={14}
                          className={cn(
                            "absolute left-2.5 top-1/2 -translate-y-1/2",
                            isLight ? "text-[#6f7377]" : "text-[#888]",
                          )}
                        />
                        <input
                          autoFocus
                          value={leadSearch}
                          onChange={(e) => setLeadSearch(e.target.value)}
                          placeholder="Search by name, phone, email…"
                          className={cn(
                            "h-9 w-full rounded-lg border pl-8 pr-3 text-[13px] outline-none",
                            isLight
                              ? "border-black/10 bg-black/[0.03] text-[#111] placeholder:text-[#8b8f94]"
                              : "border-white/10 bg-white/[0.04] text-white placeholder:text-[#777]",
                          )}
                        />
                      </div>
                    </div>
                    <div className="max-h-56 overflow-y-auto overscroll-contain p-1">
                      {searchableLeads.length === 0 ? (
                        <p className={cn("px-3 py-4 text-center text-[12px]", dashMuted(isLight))}>
                          No leads match “{leadSearch}”.
                        </p>
                      ) : (
                        searchableLeads.map((l) => {
                          const selected = l.leadId === createVisitLeadId;
                          return (
                            <button
                              key={l.leadId}
                              type="button"
                              onClick={() => {
                                setCreateVisitLeadId(l.leadId);
                                setLeadPickerOpen(false);
                                setLeadSearch("");
                              }}
                              className={cn(
                                "flex w-full flex-col gap-0.5 rounded-lg px-3 py-2.5 text-left transition-colors",
                                selected
                                  ? isLight
                                    ? "bg-black/[0.06]"
                                    : "bg-white/[0.08]"
                                  : isLight
                                    ? "hover:bg-black/[0.04]"
                                    : "hover:bg-white/[0.05]",
                              )}
                            >
                              <span className={cn("truncate text-[13px] font-medium", isLight ? "text-[#111]" : "text-white")}>
                                {l.name}
                              </span>
                              <span className={cn("truncate text-[11px]", isLight ? "text-[#6f7377]" : "text-[#a3a3a3]")}>
                                {l.phone}
                                {l.email && l.email !== "—" ? ` · ${l.email}` : ""}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
              <textarea
                value={createVisitNote}
                onChange={(e) => setCreateVisitNote(e.target.value)}
                placeholder="Optional note (e.g. pickup required, visitors count)"
                className={cn(
                  "min-h-[70px] w-full rounded-xl border px-3 py-2 text-sm outline-none",
                  isLight
                    ? "border-black/10 bg-white/80 text-[#111] placeholder:text-[#8b8f94]"
                    : "border-white/12 bg-white/[0.04] text-white placeholder:text-[#777]",
                )}
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowCreateVisit(false);
                  setLeadPickerOpen(false);
                  setLeadSearch("");
                }}
                className={cn(
                  "inline-flex h-9 items-center rounded-md border px-4 text-[12px] font-medium",
                  isLight ? "border-black/12 bg-white/80 text-[#111]" : "border-white/15 bg-white/[0.04] text-[#d4d4d4]",
                )}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!createVisitLeadId}
                onClick={() => {
                  setShowCreateVisit(false);
                  setLeadPickerOpen(false);
                  setLeadSearch("");
                  setPickerMode("create");
                }}
                className={cn(spPrimaryBtn(isLight), "disabled:opacity-50")}
              >
                Pick date & time
              </button>
            </div>
          </div>
        </div>
      )}

      <VisitReschedulePicker
        open={
          pickerMode === "create" ||
          pickerMode === "reschedule" ||
          pickerMode === "note_followup" ||
          pickerMode === "note_callback"
        }
        initialTimestamp={
          pickerMode === "reschedule" && rescheduleVisit
            ? new Date(rescheduleVisit.visitAt).getTime()
            : pickerMode === "note_followup" && followUpAt
              ? new Date(followUpAt).getTime()
              : pickerMode === "note_callback" && callbackDate && callbackTime
                ? new Date(`${callbackDate}T${callbackTime}`).getTime()
                : null
        }
        leadName={
          pickerMode === "create"
            ? createVisitLead?.name
            : pickerMode === "reschedule"
              ? rescheduleVisit?.leadName
              : noteLead?.name
        }
        onClose={() => {
          setPickerMode(null);
          setRescheduleLeadId(null);
        }}
        onConfirm={(iso) => {
          if (pickerMode === "create" && createVisitLeadId) {
            createSiteVisit(createVisitLeadId, iso, createVisitNote || undefined);
            setCreateVisitNote("");
            router.push("/salesperson/site-visits");
            setVisitTab("booked");
          } else if (pickerMode === "reschedule" && rescheduleLeadId) {
            rescheduleSiteVisit(rescheduleLeadId, iso);
            setVisitTab("rescheduled");
          } else if (pickerMode === "note_followup") {
            setFollowUpAt(iso);
            if (retryPlan !== "wa_external") setRetryPlan("custom");
          } else if (pickerMode === "note_callback") {
            const d = new Date(iso);
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, "0");
            const dd = String(d.getDate()).padStart(2, "0");
            const hh = String(d.getHours()).padStart(2, "0");
            const mi = String(d.getMinutes()).padStart(2, "0");
            setCallbackDate(`${yyyy}-${mm}-${dd}`);
            setCallbackTime(`${hh}:${mi}`);
          }
          setPickerMode(null);
          setRescheduleLeadId(null);
        }}
      />

      <VisitRescheduleHistorySheet
        open={Boolean(historyVisit)}
        leadName={historyVisit?.leadName}
        currentScheduledAt={historyVisit?.visitAt}
        rescheduleCount={historyVisit?.rescheduleCount}
        history={historyVisit?.rescheduleHistory ?? []}
        onClose={() => setHistoryVisit(null)}
      />

      {/* Salesperson Follow-up Modals — completely separate from Vaani nurture */}
      {scheduleFollowUpLead ? (
        <ScheduleFollowUpModal
          lead={scheduleFollowUpLead}
          onClose={() => setScheduleFollowUpLead(null)}
        />
      ) : null}

      {completeFollowUp ? (
        <CompleteFollowUpModal
          followUp={completeFollowUp}
          lead={leads.find((l) => l.leadId === completeFollowUp.leadId) ?? null}
          onClose={() => setCompleteFollowUp(null)}
          onCompleted={({ scheduledNext, scheduledSiteVisit }) => {
            if (scheduledSiteVisit) {
              router.push("/salesperson/site-visits");
              return;
            }
            if (scheduledNext) setSpFuTab("upcoming");
          }}
        />
      ) : null}

      {rescheduleFollowUp ? (
        <RescheduleFollowUpModal
          followUp={rescheduleFollowUp}
          onClose={() => setRescheduleFollowUp(null)}
        />
      ) : null}

      {internalNoteFollowUp ? (
        <InternalFollowUpNoteModal
          followUp={internalNoteFollowUp}
          onClose={() => setInternalNoteFollowUp(null)}
        />
      ) : null}

      {cancelFollowUpTarget ? (
        <CancelFollowUpModal
          followUp={cancelFollowUpTarget}
          onClose={() => setCancelFollowUpTarget(null)}
        />
      ) : null}

      {reengagementComplete ? (
        <ReengagementCompleteModal
          lead={reengagementComplete.lead}
          reengagementId={reengagementComplete.reengagementId}
          onClose={() => setReengagementComplete(null)}
          onDone={({ scheduledFollowUp, scheduledSiteVisit }) => {
            if (scheduledSiteVisit) router.push("/salesperson/site-visits");
            else if (scheduledFollowUp) router.push("/salesperson/follow-ups");
          }}
        />
      ) : null}
    </div>
  );
}

function LeadAvatar({
  name,
  isLight,
  size = "sm",
}: {
  name: string;
  isLight: boolean;
  size?: "sm" | "md";
}) {
  const dim = size === "md" ? "h-10 w-10 text-[12px]" : "h-8 w-8 text-[11px]";
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-semibold ring-1",
        dim,
        isLight
          ? "bg-violet-500/15 text-[#5b21b6] ring-violet-400/30"
          : "bg-violet-500/15 text-violet-100 ring-violet-400/25",
      )}
    >
      {leadInitials(name)}
    </div>
  );
}

function MetricCard({
  title,
  value,
  sub,
  icon: Icon,
  onClick,
  isLight,
  accent,
}: {
  title: string;
  value: number;
  sub: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  onClick: () => void;
  isLight: boolean;
  accent?: "red" | "amber" | "emerald" | "fuchsia" | "violet";
}) {
  const accentBorder = accent === "red" ? "border-red-400/30" :
    accent === "amber" ? "border-amber-400/30" :
    accent === "emerald" ? "border-emerald-400/25" :
    accent === "fuchsia" ? "border-fuchsia-400/30" :
    accent === "violet" ? "border-violet-400/30" :
    "border-white/[0.08]";
  const accentIconCls = accent === "red" ? "text-red-400" :
    accent === "amber" ? "text-amber-400" :
    accent === "emerald" ? "text-emerald-400" :
    accent === "fuchsia" ? "text-fuchsia-400" :
    accent === "violet" ? "text-violet-400" :
    isLight ? "text-[#6f7377]" : "text-[#a3a3a3]";

  return (
    <button
      onClick={onClick}
      className={cn(
        "relative isolate overflow-hidden rounded-2xl border p-4 text-left backdrop-blur-xl transition-transform duration-150 hover:-translate-y-0.5",
        isLight
          ? "dash-liquid-glass border-black/[0.08] text-[#111]"
          : cn("bg-gradient-to-b from-white/[0.06] to-white/[0.02] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]", accentBorder),
      )}
    >
      <div className="relative z-[1] flex items-center justify-between">
        <p className={cn("text-[11px] font-semibold uppercase tracking-[0.12em]", isLight ? "text-[#6f7377]" : "text-[#a3a3a3]")}>
          {title}
        </p>
        <Icon size={16} className={accentIconCls} />
      </div>
      <p className={cn(
        "relative z-[1] mt-2 text-[26px] font-semibold tabular-nums",
        value > 0 && accent === "red" ? "text-red-400" :
        value > 0 && accent === "amber" ? "text-amber-300" :
        isLight ? "text-[#111]" : "text-white",
      )}>
        {value}
      </p>
      <p className={cn("relative z-[1] mt-1 text-[11px]", isLight ? "text-[#6f7377]" : "text-[#888]")}>{sub}</p>
    </button>
  );
}

function StatusBadge({ status, isLight }: { status: SalespersonFollowUp["status"]; isLight: boolean }) {
  const map: Record<string, string> = {
    overdue: isLight
      ? "border-red-300/60 bg-red-500/10 text-red-700"
      : "border-red-500/40 bg-red-500/20 text-red-200",
    due: isLight
      ? "border-amber-300/60 bg-amber-500/10 text-amber-700"
      : "border-amber-400/40 bg-amber-500/20 text-amber-100",
    scheduled: isLight
      ? "border-violet-300/50 bg-violet-500/10 text-violet-700"
      : "border-violet-400/35 bg-violet-500/15 text-violet-200",
    completed: isLight
      ? "border-emerald-300/50 bg-emerald-500/10 text-emerald-700"
      : "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
    cancelled: isLight
      ? "border-black/12 bg-black/[0.04] text-[#666]"
      : "border-white/15 bg-white/5 text-[#999]",
    rescheduled: isLight
      ? "border-sky-300/50 bg-sky-500/10 text-sky-700"
      : "border-sky-400/35 bg-sky-500/15 text-sky-200",
  };
  const label: Record<string, string> = {
    overdue: "Overdue", due: "Due now", scheduled: "Upcoming",
    completed: "Completed", cancelled: "Cancelled", rescheduled: "Rescheduled",
  };
  return (
    <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide", map[status] ?? map.scheduled)}>
      {label[status] ?? status}
    </span>
  );
}

function PriorityBadge({ priority, isLight }: { priority: SalespersonFollowUp["priority"]; isLight: boolean }) {
  const map: Record<string, string> = {
    urgent: isLight ? "border-red-300/60 bg-red-500/10 text-red-700" : "border-red-500/40 bg-red-500/15 text-red-200",
    high: isLight ? "border-orange-300/50 bg-orange-500/10 text-orange-700" : "border-orange-400/35 bg-orange-500/15 text-orange-200",
    medium: isLight ? "border-amber-300/40 bg-amber-500/8 text-amber-700" : "border-amber-400/30 bg-amber-500/10 text-amber-300",
    low: isLight ? "border-black/12 bg-black/[0.03] text-[#666]" : "border-white/12 bg-white/[0.04] text-[#888]",
  };
  return (
    <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize", map[priority] ?? map.medium)}>
      {priority}
    </span>
  );
}

function LoanBadge({ value, isLight }: { value: string; isLight: boolean }) {
  const v = value === "Yes" || value === "No" ? value : null;
  if (!v) {
    return <span className={cn("text-[12px]", dashMuted(isLight))}>—</span>;
  }
  return (
    <span
      className={cn(
        "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium",
        v === "Yes"
          ? isLight
            ? "border-emerald-300/50 bg-emerald-500/10 text-emerald-700"
            : "border-emerald-400/35 bg-emerald-500/15 text-emerald-100"
          : isLight
            ? "border-black/12 bg-black/[0.04] text-[#666]"
            : "border-white/15 bg-white/5 text-[#999]",
      )}
    >
      {v}
    </span>
  );
}

function InterestTag({ interest }: { interest: string }) {
  const key = interest.toLowerCase();
  if (key === "hot") return <LeadStatusPill status="hot" compact />;
  if (key === "warm") return <LeadStatusPill status="warm" compact />;
  if (key === "cold") return <LeadStatusPill status="cold" compact />;
  // Unknown — same "new" fallback style as main dashboard LeadStatusPill
  return <LeadStatusPill status="new" compact />;
}

/** Same chip language as main Sarthak LeadsClient — theme-aware for light readability. */
function Badge({ text, tone, isLight }: { text: string; tone: string; isLight: boolean }) {
  const t = tone.toLowerCase();

  if (t === "hot" || t === "warm" || t === "cold") {
    return <InterestTag interest={tone} />;
  }

  // Dark = exact LeadsClient classes; light = readable remaps matching dashboard-light leads chips
  let cls = isLight
    ? "border-black/12 bg-black/[0.04] text-[#4b5563]"
    : "border-white/15 bg-white/5 text-[#999]";

  if (t.includes("highly active") || t === "active" || t.includes("logged") || t.includes("completed") || t.includes("confirmed")) {
    cls = isLight
      ? "border-emerald-600/30 bg-emerald-500/15 text-[#047857]"
      : "border-emerald-400/35 bg-emerald-500/15 text-emerald-100";
  } else if (t.includes("re-engaged") || t.includes("reengaged")) {
    cls = isLight
      ? "border-fuchsia-600/30 bg-fuchsia-500/15 text-[#9d174d]"
      : "border-fuchsia-400/45 bg-fuchsia-500/20 text-fuchsia-100";
  } else if (t.includes("slow") || t.includes("warn") || t.includes("due") || t.includes("overdue") || t.includes("proposed") || t.includes("rescheduled")) {
    cls = isLight
      ? "border-amber-600/30 bg-amber-500/15 text-[#92400e]"
      : "border-amber-400/35 bg-amber-500/15 text-amber-100";
  } else if (t.includes("breach") || t.includes("lost") || t.includes("no-show") || t.includes("no show") || t.includes("cancelled")) {
    cls = isLight
      ? "border-red-600/30 bg-red-500/15 text-[#b42318]"
      : "border-red-500/40 bg-red-500/15 text-red-300";
  } else if (t.includes("site visit") || t.includes("scheduled") || t.includes("upcoming")) {
    cls = isLight
      ? "border-emerald-600/30 bg-emerald-500/15 text-[#047857]"
      : "border-emerald-400/45 bg-emerald-500/20 text-emerald-100";
  } else if (t.includes("new") || t.includes("action") || t.includes("waiting")) {
    cls = isLight
      ? "border-violet-600/30 bg-violet-500/15 text-[#5b21b6]"
      : "border-violet-400/45 bg-violet-500/20 text-violet-100";
  } else if (t.includes("closed") || t.includes("done")) {
    cls = isLight
      ? "border-emerald-600/30 bg-emerald-500/15 text-[#047857]"
      : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200";
  } else if (t.includes("no reply") || t.includes("inactive") || t.includes("unknown") || t.includes("normal")) {
    cls = isLight
      ? "border-black/12 bg-black/[0.04] text-[#4b5563]"
      : "border-white/15 bg-white/5 text-[#999]";
  } else if (t.includes("sla") || t.includes("follow-up")) {
    cls = isLight
      ? "border-amber-600/30 bg-amber-500/15 text-[#92400e]"
      : "border-amber-400/35 bg-amber-500/15 text-amber-100";
  }

  return (
    <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium", cls)}>
      {text}
    </span>
  );
}

function fmtAt(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function slaStateWeight(lead: SalesLead) {
  const due = new Date(lead.firstResponseDueAt).getTime();
  const mins = (due - Date.now()) / 60000;
  if (mins < 0) return 4;
  if (mins < 2) return 3;
  if (mins < 5) return 2;
  return 1;
}

function SlaChip({ lead, isLight }: { lead: SalesLead; isLight: boolean }) {
  const [now] = useState(() => Date.now());
  const due = new Date(lead.firstResponseDueAt).getTime();
  const mins = (due - now) / 60000;
  const isDone = lead.attemptCount > 0;
  if (isDone) return <Badge text="Logged" tone="done" isLight={isLight} />;
  if (mins < 0) return <Badge text="SLA breached" tone="breach" isLight={isLight} />;
  if (mins < 2) return <Badge text={`${Math.max(0, Math.floor(mins))}m urgent`} tone="breach" isLight={isLight} />;
  if (mins < 5) return <Badge text={`${Math.ceil(mins)}m left`} tone="warn" isLight={isLight} />;
  return <Badge text={`${Math.ceil(mins)}m remaining`} tone="normal" isLight={isLight} />;
}

function LeadDetailModal({
  lead,
  onClose,
  onEdit,
  onScheduleFollowUp,
}: {
  lead: SalesLead;
  onClose: () => void;
  onEdit: (patch: Partial<SalesLead>, reason?: string) => void;
  onScheduleFollowUp?: () => void;
}) {
  const { isLight } = useDashboardTheme();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    propertyPreference: lead.propertyPreference || "",
    budget: lead.budget || "",
    purpose: lead.purpose || "",
    purchaseTimeline: lead.purchaseTimeline || "",
    financingRequired: lead.financingRequired,
    interest: lead.interest,
    engagement: lead.engagement,
    nextFollowUpAt: lead.nextFollowUpAt ? lead.nextFollowUpAt.slice(0, 16) : "",
    siteVisitAt: lead.siteVisitAt ? lead.siteVisitAt.slice(0, 16) : "",
    status: lead.status,
    notes: "",
  });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 sm:items-center">
      <div className={cn(dashPanel(isLight), "w-full max-w-4xl p-4")}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className={cn("text-[16px] font-semibold", dashText(isLight))}>{lead.name} · Lead Detail</p>
          <div className="flex items-center gap-2">
            {onScheduleFollowUp ? (
              <button
                type="button"
                onClick={onScheduleFollowUp}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-violet-500/35 bg-violet-500/15 px-3 text-[11px] font-medium text-violet-200 transition hover:bg-violet-500/25"
              >
                <CalendarClock size={12} />
                Schedule Follow-up
              </button>
            ) : null}
            <button onClick={onClose} className="text-[#888]"><X size={18} /></button>
          </div>
        </div>

        <div className="grid gap-3 lg:grid-cols-3">
          <section className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
            <p className={cn("text-[12px] font-semibold", dashText(isLight))}>Lead overview</p>
            <p className={cn("mt-2 text-[12px]", dashSubtext(isLight))}>
              {lead.phone} · {lead.email}
              <br />
              Project: {lead.project}
              <br />
              Qualification: {lead.qualification}
              <br />
              Stage: {lead.stage.replace(/_/g, " ")}
              <br />
              Status: {lead.status}
              <br />
              Engagement: {lead.engagement}
              <br />
              Interest: {lead.interest}
              <br />
              Probability: {lead.probability}%
            </p>
          </section>
          <section className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
            <p className={cn("text-[12px] font-semibold", dashText(isLight))}>Requirement</p>
            <p className={cn("mt-2 text-[12px]", dashSubtext(isLight))}>
              Property: {lead.propertyPreference || "—"}
              <br />
              Budget: {lead.budget || "—"}
              <br />
              Loan: {lead.financingRequired === "Yes" || lead.financingRequired === "No" ? lead.financingRequired : "—"}
              <br />
              Purpose: {lead.purpose || "—"}
              <br />
              Timeline: {lead.purchaseTimeline || "—"}
              <br />
              Preferred location: {lead.preferredLocation || "—"}
              <br />
              Site visit: {lead.siteVisitAt ? new Date(lead.siteVisitAt).toLocaleString("en-IN") : "—"}
            </p>
          </section>
          <section className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
            <p className={cn("text-[12px] font-semibold", dashText(isLight))}>Vaani conversation</p>
            <p className={cn("mt-2 text-[12px]", dashSubtext(isLight))}>
              <span className="font-semibold text-white">Summary:</span> {lead.conversationSummary}
              <br /><br />
              <span className="font-semibold text-white">Insight:</span> {lead.conversationInsight}
              <br /><br />
              <span className="font-semibold text-white">Last interaction:</span> {fmtAt(lead.lastContactAt)}
              <br />
              <span className="font-semibold text-white">Language:</span> {lead.language}
            </p>
          </section>
        </div>

        <div className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className={cn("text-[12px] font-semibold", dashText(isLight))}>Salesperson activity timeline</p>
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className={cn(spSecondaryBtn(isLight), "h-8 px-3 text-[11px]")}
            >
              {editing ? "Close edit" : "Edit Lead"}
            </button>
          </div>
          {editing ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <Input value={form.propertyPreference} onChange={(e) => setForm((p) => ({ ...p, propertyPreference: e.target.value }))} placeholder="Property preference" />
              <Input value={form.budget} onChange={(e) => setForm((p) => ({ ...p, budget: e.target.value }))} placeholder="Budget" />
              <Input value={form.purpose} onChange={(e) => setForm((p) => ({ ...p, purpose: e.target.value }))} placeholder="Purpose" />
              <Input value={form.purchaseTimeline} onChange={(e) => setForm((p) => ({ ...p, purchaseTimeline: e.target.value }))} placeholder="Purchase timeline" />
              <Select value={form.financingRequired} onValueChange={(v) => setForm((p) => ({ ...p, financingRequired: (v as SalesLead["financingRequired"]) || "Unknown" }))}>
                <SelectTrigger><SelectValue placeholder="Loan" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Yes">Loan: Yes</SelectItem>
                  <SelectItem value="No">Loan: No</SelectItem>
                  <SelectItem value="Unknown">Loan: Unknown</SelectItem>
                </SelectContent>
              </Select>
              <Input type="datetime-local" value={form.nextFollowUpAt} onChange={(e) => setForm((p) => ({ ...p, nextFollowUpAt: e.target.value }))} />
              <Input type="datetime-local" value={form.siteVisitAt} onChange={(e) => setForm((p) => ({ ...p, siteVisitAt: e.target.value }))} />
              <Select value={form.interest} onValueChange={(v) => setForm((p) => ({ ...p, interest: v as SalesLead["interest"] }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["Hot","Warm","Cold","Unknown"].map((s)=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={form.engagement} onValueChange={(v) => setForm((p) => ({ ...p, engagement: v as SalesLead["engagement"] }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["Highly Active","Active","Slow Response","No Reply","Re-engaged","Inactive"].map((s)=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={form.status} onValueChange={(v) => setForm((p) => ({ ...p, status: v as SalesLead["status"] }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["New","Action Required","Follow-up Due","Waiting for Customer","Site Visit Scheduled","SLA Breached","Closed","Lost"].map((s)=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
              <Input value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} placeholder="Edit reason (for timeline)" />
              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    onEdit(
                      {
                        propertyPreference: form.propertyPreference || null,
                        budget: form.budget || null,
                        purpose: form.purpose || null,
                        purchaseTimeline: form.purchaseTimeline || null,
                        financingRequired: form.financingRequired,
                        interest: form.interest,
                        engagement: form.engagement,
                        status: form.status,
                        nextFollowUpAt: form.nextFollowUpAt ? new Date(form.nextFollowUpAt).toISOString() : null,
                        siteVisitAt: form.siteVisitAt ? new Date(form.siteVisitAt).toISOString() : null,
                      },
                      form.notes || "Manual lead edit",
                    );
                    setEditing(false);
                  }}
                  className={cn(spPrimaryBtn(isLight))}
                >
                  Save lead edits
                </button>
              </div>
            </div>
          ) : (
            <div className="max-h-[260px] overflow-auto space-y-1.5">
              {lead.timeline.length === 0 ? (
                <p className={cn("text-[12px]", dashMuted(isLight))}>No timeline activity yet.</p>
              ) : (
                lead.timeline.map((e) => (
                  <div key={e.id} className="rounded-md border border-white/10 px-2.5 py-2 text-[12px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-white">{e.title}</span>
                      <span className={cn(dashMuted(isLight))}>{new Date(e.at).toLocaleString("en-IN")}</span>
                    </div>
                    <p className={cn("mt-0.5", dashSubtext(isLight))}>
                      By {e.by}
                      {e.oldValue || e.newValue ? ` · ${e.oldValue || "—"} → ${e.newValue || "—"}` : ""}
                      {e.sourceNote ? ` · ${e.sourceNote}` : ""}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

