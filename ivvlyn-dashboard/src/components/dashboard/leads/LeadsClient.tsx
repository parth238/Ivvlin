"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MessageCircle, Download, Pencil, Plus, X, Clock } from "lucide-react";
import type { Lead, Channel } from "@/lib/types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useDashboardTheme } from "@/contexts/DashboardThemeContext";
import { mapDbLeadRowToLead } from "@/lib/leads/map-db-lead";
import {
  classifyLeadBucket,
  leadCreatedToday,
  leadIsCold,
  leadIsHot,
  leadIsWarm,
  leadTemperatureStatus,
  parseLeadsFilterParam,
  PIPELINE_BUCKET_LABEL,
  PIPELINE_BUCKET_STYLE,
  type LeadsFilterParam,
  type PipelineBucket,
} from "@/lib/dashboard/pipeline-buckets";
import {
  formatCallbackCell,
  formatBudgetDisplay,
  formatSiteVisitCell,
  leadEngagementLabel,
  leadFollowupStageLabel,
  leadIsReEngaged,
  leadNextAction,
  resolveAssignedSalesperson,
  resolveLeadProjectName,
} from "@/lib/leads/lead-table-fields";
import { leadChatSummaryPreviewFromLead } from "@/lib/leads/chat-summary";
import { openLeadForm } from "@/components/dashboard/leads/LeadFormHost";
import { emptyLeadForm, type LeadFormState } from "@/components/dashboard/leads/LeadFormDialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import ScoreBar from "@/components/dashboard/ScoreBar";
import LeadStatusPill from "@/components/dashboard/LeadStatusPill";
import ChannelBadge from "@/components/dashboard/ChannelBadge";
import RelativeTime from "@/components/ui/relative-time";
import { buildConversationsPath } from "@/lib/conversations/inbox-filter";
import { cn } from "@/lib/utils";
import { leadInitials } from "@/lib/format/lead-initials";
import type { CrmDataMode } from "@/lib/dashboard/crm-data-mode";

type FilterKey = LeadsFilterParam;

type VisitInfo = { scheduled_at: string; status: string | null };

type Props = {
  /** Tenant id — enables live postgres_changes for SSP, Airen, etc. */
  clientId?: string;
  leads: Lead[];
  siteVisitLeadIds: string[];
  visitByLeadId?: Record<string, VisitInfo>;
  projectSalespersonByName?: Record<string, string>;
  initialBucket: FilterKey;
  counts: {
    all: number;
    hot: number;
    warm: number;
    cold: number;
    site_visit: number;
    lost: number;
    new?: number;
    qualified?: number;
    closed?: number;
    reengaged?: number;
  };
  /** Hide on salesperson dashboards. Default true for main client dashboard. */
  showAssignedTo?: boolean;
  dataMode?: CrmDataMode;
};

type SortKey = "newest" | "score" | "last_active" | "visit_date";
type ChannelKey = "all" | Channel;

type TimelineItem = {
  id: string;
  at: string;
  kind: string;
  label: string;
  detail: string;
};

const VISIBLE_CHIPS: { value: FilterKey; label: string; countKey: keyof Props["counts"] }[] = [
  { value: "all", label: "All", countKey: "all" },
  { value: "hot", label: "Hot", countKey: "hot" },
  { value: "warm", label: "Warm", countKey: "warm" },
  { value: "cold", label: "Cold", countKey: "cold" },
  { value: "site_visit", label: "Site visit", countKey: "site_visit" },
  { value: "reengaged", label: "Re-engaged", countKey: "reengaged" },
];

const EXTRA_PIPELINE_CHIPS: PipelineBucket[] = ["closed"];

const CHIP_ACTIVE: Partial<Record<FilterKey, string>> = {
  all: "border-violet-400/45 bg-violet-500/20 text-violet-100",
  hot: "border-orange-400/45 bg-orange-500/20 text-orange-100",
  warm: "border-amber-400/45 bg-amber-500/20 text-amber-100",
  cold: "border-sky-400/45 bg-sky-500/20 text-sky-100",
  site_visit: "border-emerald-400/45 bg-emerald-500/20 text-emerald-100",
  reengaged: "border-fuchsia-400/45 bg-fuchsia-500/20 text-fuchsia-100",
  new: "border-violet-400/45 bg-violet-500/20 text-violet-100",
  qualified: "border-sky-400/45 bg-sky-500/20 text-sky-100",
  closed: "border-neutral-400/45 bg-white/10 text-neutral-200",
};

const CHANNEL_OPTIONS: { value: ChannelKey; label: string }[] = [
  { value: "all", label: "All channels" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "instagram", label: "Instagram" },
  { value: "voice", label: "Voice" },
];

/** Uniform column widths so the table doesn’t look cramped / uneven. */
const COL = {
  lead: "min-w-[180px]",
  score: "min-w-[110px]",
  status: "min-w-[100px]",
  channel: "min-w-[110px]",
  source: "min-w-[120px]",
  project: "min-w-[150px]",
  budget: "min-w-[110px]",
  loan: "min-w-[88px]",
  action: "min-w-[130px]",
  visit: "min-w-[160px]",
  callback: "min-w-[160px]",
  assigned: "min-w-[120px]",
  engagement: "min-w-[110px]",
  followup: "min-w-[120px]",
  summary: "min-w-[220px]",
  timeline: "min-w-[120px]",
  last: "min-w-[120px]",
  chat: "min-w-[110px]",
} as const;

function lastContactForLead(lead: Lead) {
  return lead.last_contact ?? lead.last_reply_at ?? lead.created_at ?? null;
}

function filterMatches(lead: Lead, filter: FilterKey, siteVisitLeadIds: Set<string>) {
  if (filter === "all") return true;
  if (filter === "today") return leadCreatedToday(lead.created_at);
  if (filter === "hot") return leadIsHot(lead);
  if (filter === "warm") return leadIsWarm(lead);
  if (filter === "cold") return leadIsCold(lead);
  if (filter === "reengaged") return leadIsReEngaged(lead);
  return classifyLeadBucket(lead, siteVisitLeadIds) === filter;
}

function formatLeadPhone(phone: string | null | undefined): string | null {
  const raw = String(phone ?? "").replace(/\D/g, "");
  if (!raw) return null;
  if (raw.length === 12 && raw.startsWith("91")) {
    return `+91 ${raw.slice(2, 7)} ${raw.slice(7)}`;
  }
  if (raw.length === 10) {
    return `+91 ${raw.slice(0, 5)} ${raw.slice(5)}`;
  }
  return raw.startsWith("+") ? raw : `+${raw}`;
}

function formFromLead(lead: Lead): LeadFormState {
  return {
    lead_id: lead.lead_id,
    name: lead.name ?? "",
    phone: lead.phone ?? "",
    email: lead.email ?? "",
    budget: lead.budget ?? "",
    loan_required: lead.loan_required ?? "Unknown",
    property_interest: lead.property_interest ?? "",
    primary_project_name: lead.primary_project_name ?? "",
    bhk_preference: lead.bhk_preference ?? "",
    location_preference: lead.location_preference ?? "",
    source: lead.source ?? "Manual",
    source_other: "",
    assigned_to: lead.primary_salesperson_name || lead.assigned_to || "",
    message: lead.message ?? "",
    internal_note: lead.owner_summary || lead.message || "",
  };
}

function LoanCell({ value, isLight }: { value: string | null | undefined; isLight?: boolean }) {
  const v = value === "Yes" || value === "No" ? value : null;
  if (!v) {
    return <span className={isLight ? "text-[#888]" : "text-[#666]"}>—</span>;
  }
  return (
    <span
      className={cn(
        "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium",
        v === "Yes"
          ? isLight
            ? "border-emerald-600/40 bg-emerald-100/80 text-emerald-900 font-semibold"
            : "border-emerald-400/35 bg-emerald-500/15 text-emerald-100"
          : isLight
            ? "border-black/15 bg-black/[0.05] text-[#555]"
            : "border-white/15 bg-white/5 text-[#999]",
      )}
    >
      {v}
    </span>
  );
}

export default function LeadsClient({
  clientId,
  leads: leadsProp,
  siteVisitLeadIds,
  visitByLeadId = {},
  projectSalespersonByName = {},
  initialBucket,
  counts: countsProp,
  showAssignedTo = true,
  dataMode = "prod",
}: Props) {
  const { isLight } = useDashboardTheme();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [leads, setLeads] = useState<Lead[]>(leadsProp);
  const [liveVisitByLeadId, setLiveVisitByLeadId] = useState<Record<string, VisitInfo>>(visitByLeadId);
  const [liveSiteVisitIds, setLiveSiteVisitIds] = useState<string[]>(siteVisitLeadIds);

  useEffect(() => {
    setLeads(leadsProp);
  }, [leadsProp]);

  useEffect(() => {
    setLiveVisitByLeadId(visitByLeadId);
  }, [visitByLeadId]);

  useEffect(() => {
    setLiveSiteVisitIds(siteVisitLeadIds);
  }, [siteVisitLeadIds]);

  useEffect(() => {
    if (dataMode === "demo" || !clientId) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase
      .channel(`leads-table-${clientId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "leads", filter: `client_id=eq.${clientId}` },
        (payload) => {
          const mapped = mapDbLeadRowToLead(payload.new as Record<string, unknown>, clientId);
          if (!mapped.lead_id) return;
          setLeads((prev) => {
            if (prev.some((l) => l.lead_id === mapped.lead_id || l.id === mapped.id)) {
              return prev.map((l) => (l.lead_id === mapped.lead_id || l.id === mapped.id ? { ...l, ...mapped } : l));
            }
            return [mapped, ...prev];
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "leads", filter: `client_id=eq.${clientId}` },
        (payload) => {
          const mapped = mapDbLeadRowToLead(payload.new as Record<string, unknown>, clientId);
          if (!mapped.lead_id) return;
          setLeads((prev) => {
            const idx = prev.findIndex((l) => l.lead_id === mapped.lead_id || l.id === mapped.id);
            if (idx < 0) return [mapped, ...prev];
            const next = [...prev];
            next[idx] = { ...next[idx], ...mapped };
            return next;
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "site_visits", filter: `client_id=eq.${clientId}` },
        (payload) => {
          const row = payload.new as { lead_id?: string; scheduled_at?: string; status?: string | null };
          const lid = String(row.lead_id ?? "").trim();
          if (!lid) return;
          setLiveSiteVisitIds((prev) => (prev.includes(lid) ? prev : [lid, ...prev]));
          if (row.scheduled_at) {
            setLiveVisitByLeadId((prev) => ({
              ...prev,
              [lid]: { scheduled_at: row.scheduled_at!, status: row.status ?? null },
            }));
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "site_visits", filter: `client_id=eq.${clientId}` },
        (payload) => {
          const row = payload.new as { lead_id?: string; scheduled_at?: string; status?: string | null };
          const lid = String(row.lead_id ?? "").trim();
          if (!lid || !row.scheduled_at) return;
          setLiveSiteVisitIds((prev) => (prev.includes(lid) ? prev : [lid, ...prev]));
          setLiveVisitByLeadId((prev) => ({
            ...prev,
            [lid]: { scheduled_at: row.scheduled_at!, status: row.status ?? null },
          }));
        },
      );

    channel.subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [clientId, dataMode]);

  useEffect(() => {
    if (dataMode !== "demo") return;
    const refreshId = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 10_000);
    return () => window.clearInterval(refreshId);
  }, [dataMode, router]);

  const siteVisitSet = useMemo(() => {
    const s = new Set(liveSiteVisitIds);
    for (const l of leads) {
      if (classifyLeadBucket(l, s) === "site_visit") s.add(l.lead_id);
    }
    return s;
  }, [liveSiteVisitIds, leads]);

  const visitMap = useMemo(() => {
    const m = new Map<string, VisitInfo>();
    for (const [k, v] of Object.entries(liveVisitByLeadId)) m.set(k, v);
    return m;
  }, [liveVisitByLeadId]);

  const projectSpMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const [k, v] of Object.entries(projectSalespersonByName)) m.set(k, v);
    return m;
  }, [projectSalespersonByName]);

  const counts = useMemo(() => {
    if (!clientId) return countsProp;
    return {
      all: leads.length,
      hot: leads.filter(leadIsHot).length,
      warm: leads.filter(leadIsWarm).length,
      cold: leads.filter(leadIsCold).length,
      site_visit: leads.filter((l) => classifyLeadBucket(l, siteVisitSet) === "site_visit").length,
      lost: leads.filter((l) => String(l.status ?? "").toLowerCase() === "lost").length,
      new: leads.filter((l) => classifyLeadBucket(l, siteVisitSet) === "new").length,
      qualified: leads.filter((l) => classifyLeadBucket(l, siteVisitSet) === "qualified").length,
      closed: leads.filter((l) => classifyLeadBucket(l, siteVisitSet) === "closed").length,
      reengaged: leads.filter(leadIsReEngaged).length,
    };
  }, [clientId, countsProp, leads, siteVisitSet]);

  function openInbox(leadId: string) {
    router.push(buildConversationsPath(leadId, "all"));
  }

  function setFilter(next: FilterKey) {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("bucket");
    params.delete("filter");
    if (next !== "all") {
      if (next === "today" || next === "cold" || next === "reengaged") params.set("filter", next);
      else params.set("bucket", next);
    }
    const qs = params.toString();
    router.replace(qs ? `/dashboard/leads?${qs}` : "/dashboard/leads", { scroll: false });
  }

  const filterFromUrl = useMemo((): FilterKey => {
    const fromFilter = parseLeadsFilterParam(searchParams.get("filter") ?? undefined);
    if (fromFilter && fromFilter !== "new" && fromFilter !== "qualified") return fromFilter;
    const fromBucket = parseLeadsFilterParam(searchParams.get("bucket") ?? undefined);
    if (fromBucket && fromBucket !== "new" && fromBucket !== "qualified") return fromBucket;
    // These legacy pipeline buckets are intentionally no longer exposed in the
    // leads UI; old bookmarked URLs should land on the complete visible list.
    return initialBucket === "new" || initialBucket === "qualified" ? "all" : initialBucket;
  }, [searchParams, initialBucket]);

  const [filter, setFilterState] = useState<FilterKey>(filterFromUrl);
  const [channelFilter, setChannelFilter] = useState<ChannelKey>("all");
  const [sortKey, setSortKey] = useState<SortKey>("newest");
  const [query, setQuery] = useState("");
  const [summaryLead, setSummaryLead] = useState<Lead | null>(null);
  const [summaryText, setSummaryText] = useState<string>("");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [timelineLead, setTimelineLead] = useState<Lead | null>(null);
  const [timelineItems, setTimelineItems] = useState<TimelineItem[]>([]);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineSummary, setTimelineSummary] = useState<string | null>(null);

  useEffect(() => {
    setFilterState(filterFromUrl);
  }, [filterFromUrl]);

  function onFilterClick(next: FilterKey) {
    setFilterState(next);
    setFilter(next);
  }

  async function openSummary(lead: Lead) {
    setSummaryLead(lead);
    setSummaryText(leadChatSummaryPreviewFromLead(lead, 200));
    if (dataMode === "demo") {
      setSummaryLoading(false);
      return;
    }
    setSummaryLoading(true);
    try {
      const res = await fetch(`/api/dashboard/leads/${encodeURIComponent(lead.lead_id)}/summary`);
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        full?: string;
        summary?: string;
        insight?: string;
      } | null;
      if (json?.ok && json.full) {
        setSummaryText(json.full);
      } else if (json?.ok && (json.summary || json.insight)) {
        setSummaryText(
          `Summary:\n${json.summary ?? ""}\n\nInsight:\n${json.insight ?? ""}`.trim(),
        );
      }
    } finally {
      setSummaryLoading(false);
    }
  }

  async function openTimeline(lead: Lead) {
    setTimelineLead(lead);
    setTimelineItems([]);
    setTimelineSummary(null);
    setTimelineLoading(true);
    try {
      const res = await fetch(`/api/dashboard/leads/${encodeURIComponent(lead.lead_id)}/timeline`);
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        summary?: string | null;
        items?: TimelineItem[];
      } | null;
      if (json?.ok) {
        setTimelineItems(json.items ?? []);
        setTimelineSummary(json.summary ?? null);
      }
    } finally {
      setTimelineLoading(false);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const phoneDigits = q.replace(/\D/g, "");
    let list = leads.filter((l) => filterMatches(l, filter, siteVisitSet));

    if (channelFilter !== "all") {
      list = list.filter((l) => l.channel === channelFilter);
    }

    if (q.length) {
      list = list.filter((l) => {
        const n = (l.name ?? "").toLowerCase();
        const p = String(l.phone ?? "").replace(/\D/g, "");
        const proj = resolveLeadProjectName(l).toLowerCase();
        return (
          n.includes(q) ||
          proj.includes(q) ||
          (phoneDigits.length >= 3 ? p.includes(phoneDigits) : p.includes(q))
        );
      });
    }

    list = [...list];
    list.sort((a, b) => {
      if (sortKey === "score") return (b.score ?? 0) - (a.score ?? 0);
      if (sortKey === "last_active") {
        const at = lastContactForLead(a) ? new Date(lastContactForLead(a) as string).getTime() : 0;
        const bt = lastContactForLead(b) ? new Date(lastContactForLead(b) as string).getTime() : 0;
        return bt - at;
      }
      if (sortKey === "visit_date") {
        const av = visitMap.get(a.lead_id)?.scheduled_at
          ? new Date(visitMap.get(a.lead_id)!.scheduled_at).getTime()
          : a.visit_date
            ? new Date(`${a.visit_date}T00:00:00`).getTime()
            : 0;
        const bv = visitMap.get(b.lead_id)?.scheduled_at
          ? new Date(visitMap.get(b.lead_id)!.scheduled_at).getTime()
          : b.visit_date
            ? new Date(`${b.visit_date}T00:00:00`).getTime()
            : 0;
        return bv - av;
      }
      const at = a.created_at ? new Date(a.created_at).getTime() : 0;
      const bt = b.created_at ? new Date(b.created_at).getTime() : 0;
      return bt - at;
    });

    return list;
  }, [leads, filter, siteVisitSet, channelFilter, sortKey, query, visitMap]);

  const extraChips = EXTRA_PIPELINE_CHIPS.filter(
    (b) => !VISIBLE_CHIPS.some((c) => c.value === b) && (counts[b] ?? 0) > 0,
  );

  const activeFilterLabel = useMemo(() => {
    if (filter === "today") return "New today";
    if (filter === "all") return "All";
    if (filter === "cold") return "Cold";
    if (filter === "reengaged") return "Re-engaged";
    if (filter === "hot" || filter === "warm") return filter.charAt(0).toUpperCase() + filter.slice(1);
    if (filter === "site_visit") return "Site visit";
    return PIPELINE_BUCKET_LABEL[filter as PipelineBucket] ?? filter;
  }, [filter]);

  const thClass = cn(
    "sticky top-0 z-[1] whitespace-nowrap px-4 py-3.5 text-left align-middle text-[10px] font-semibold uppercase tracking-[0.12em]",
    isLight
      ? "border-b border-black/[0.10] bg-white/95 text-[#555] shadow-sm backdrop-blur-md"
      : "border-b border-white/10 bg-[#0c0c0e] text-[#6a6a6a]",
  );
  const tdClass = cn(
    "px-4 py-3.5 align-middle text-left text-[12px] leading-snug",
    isLight ? "border-b border-black/[0.08] text-[#111]" : "border-b border-white/[0.05] text-[#ccc]",
  );
  const cellBtn = cn(
    "inline-flex items-center justify-center rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
    isLight
      ? "border-black/15 bg-black/[0.04] text-[#111] hover:bg-black/[0.08]"
      : "border-white/15 bg-white/5 text-[#ddd] hover:bg-white/10",
  );
  const inputClass = cn(
    "h-10 rounded-lg border text-[13px] focus-visible:ring-violet-500/30",
    isLight
      ? "border-black/15 bg-white text-[#111] placeholder:text-[#777]"
      : "border-white/15 bg-white/5 text-white placeholder:text-[#8b8b8b]",
  );

  function renderLeadCells(l: Lead) {
    const last = lastContactForLead(l);
    const phone = formatLeadPhone(l.phone);
    const engagement = leadEngagementLabel(l);
    const followup = leadFollowupStageLabel(l);
    const action = leadNextAction(l, siteVisitSet);
    const visitCell = formatSiteVisitCell(l, visitMap, siteVisitSet);
    const assigned = resolveAssignedSalesperson(l, projectSpMap);
    const summaryPreview = leadChatSummaryPreviewFromLead(l);
    const projectName = resolveLeadProjectName(l);

    return (
      <>
        <td className={cn(tdClass, COL.lead)}>
          <div className="flex items-center gap-2.5">
            <div
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                isLight
                  ? "bg-violet-600/10 text-violet-900 ring-1 ring-violet-600/20"
                  : "bg-violet-500/15 text-violet-100 ring-1 ring-violet-400/25",
              )}
            >
              {leadInitials(l.name)}
            </div>
            <div className="min-w-0">
              <div className={cn("truncate text-[13px] font-medium", isLight ? "text-[#111]" : "text-white")}>
                {l.name ?? "Lead"}
              </div>
              <div className={cn("truncate text-[11px]", isLight ? "text-[#666]" : "text-[#888]")}>
                {phone ?? "No phone"}
              </div>
            </div>
          </div>
        </td>

        <td className={cn(tdClass, COL.score)}>
          <ScoreBar score={typeof l.score === "number" ? l.score : 0} />
        </td>

        <td className={cn(tdClass, COL.status)}>
          <LeadStatusPill status={leadTemperatureStatus(l)} />
        </td>

        <td className={cn(tdClass, COL.channel)}>
          <ChannelBadge channel={l.channel} />
        </td>

        <td className={cn(tdClass, COL.source, "max-w-[140px] truncate", isLight ? "text-[#666]" : "text-[#999]")}>
          {l.source ?? "—"}
        </td>

        <td className={cn(tdClass, COL.project, "whitespace-nowrap", isLight ? "text-[#111]" : "text-[#e5e5e5]")}>
          <span className="font-medium" title={projectName}>
            {projectName}
          </span>
        </td>

        <td className={cn(tdClass, COL.budget, "whitespace-nowrap font-medium", isLight ? "text-[#111]" : "text-[#eee]")}>
          {formatBudgetDisplay(l.budget)}
        </td>

        <td className={cn(tdClass, COL.loan)}>
          <LoanCell value={l.loan_required} isLight={isLight} />
        </td>

        <td className={cn(tdClass, COL.action)}>
          <span
            className={cn(
              "text-[12px] font-medium",
              isLight ? "text-amber-800 font-semibold" : "text-amber-100/90",
            )}
          >
            {action}
          </span>
        </td>

        <td className={cn(tdClass, COL.visit, "whitespace-normal", isLight ? "text-[#222]" : "text-[#ddd]")}>
          {visitCell}
        </td>

        <td className={cn(tdClass, COL.callback, "whitespace-nowrap")}>
          {(() => {
            const cb = formatCallbackCell(l);
            if (cb.isScheduled) {
              return (
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                    isLight
                      ? "border-sky-600/30 bg-sky-50 text-sky-800"
                      : "border-sky-400/35 bg-sky-500/15 text-sky-100",
                  )}
                  title={`Callback scheduled: ${cb.text}`}
                >
                  <Clock size={11} className={cn("shrink-0", isLight ? "text-sky-700" : "text-sky-300")} />
                  {cb.text}
                </span>
              );
            }
            if (cb.isPending) {
              return (
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                    isLight
                      ? "border-amber-600/30 bg-amber-50 text-amber-800"
                      : "border-amber-400/35 bg-amber-500/15 text-amber-100",
                  )}
                  title="Customer requested callback (time pending)"
                >
                  <Clock size={11} className={cn("shrink-0", isLight ? "text-amber-700" : "text-amber-300")} />
                  Time pending
                </span>
              );
            }
            return <span className={isLight ? "text-[#888]" : "text-[#666]"}>—</span>;
          })()}
        </td>

        {showAssignedTo ? (
          <td className={cn(tdClass, COL.assigned, isLight ? "text-[#222]" : "text-[#ddd]")}>{assigned}</td>
        ) : null}

        <td className={cn(tdClass, COL.engagement)}>
          <span
            className={cn(
              "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium",
              engagement === "Active"
                ? isLight
                  ? "border-emerald-600/40 bg-emerald-100/80 text-emerald-900 font-semibold"
                  : "border-emerald-400/35 bg-emerald-500/15 text-emerald-100"
                : isLight
                  ? "border-black/15 bg-black/[0.05] text-[#555]"
                  : "border-white/15 bg-white/5 text-[#999]",
            )}
          >
            {engagement}
          </span>
        </td>

        <td className={cn(tdClass, COL.followup)}>
          <span
            className={cn(
              "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium",
              followup === "Done"
                ? isLight
                  ? "border-violet-600/40 bg-violet-100/80 text-violet-900 font-semibold"
                  : "border-violet-400/35 bg-violet-500/15 text-violet-100"
                : followup === "Yes"
                  ? isLight
                    ? "border-amber-600/40 bg-amber-100/80 text-amber-900 font-semibold"
                    : "border-amber-400/35 bg-amber-500/15 text-amber-100"
                  : isLight
                    ? "border-black/15 bg-black/[0.05] text-[#555]"
                    : "border-white/15 bg-white/5 text-[#999]",
            )}
          >
            {followup}
          </span>
        </td>

        <td className={cn(tdClass, COL.summary, "max-w-[260px]")}>
          <button
            type="button"
            className={cn(
              "block w-full truncate text-left text-[11px] leading-snug underline-offset-2 hover:underline",
              isLight ? "text-[#222] hover:text-black font-medium" : "text-[#ccc] hover:text-white",
            )}
            title={summaryPreview}
            onClick={(e) => {
              e.stopPropagation();
              void openSummary(l);
            }}
          >
            {summaryPreview}
          </button>
        </td>

        <td className={cn(tdClass, COL.timeline)}>
          {dataMode === "demo" ? (
            <span className={isLight ? "text-[#888]" : "text-[#666]"}>Read only</span>
          ) : (
            <button
              type="button"
              className={cellBtn}
              onClick={(e) => {
                e.stopPropagation();
                void openTimeline(l);
              }}
            >
              Timeline
            </button>
          )}
        </td>

        <td className={cn(tdClass, COL.last, "whitespace-nowrap", isLight ? "text-[#666]" : "text-[#999]")}>
          {last ? <RelativeTime at={last} /> : "—"}
        </td>

        <td className={cn(tdClass, COL.chat)}>
          <div className="flex flex-col items-start gap-1">
            <button
              type="button"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors",
                isLight
                  ? "border-violet-600/30 bg-violet-50 text-violet-800 hover:bg-violet-100"
                  : "border-violet-400/30 bg-violet-500/10 text-violet-100 hover:bg-violet-500/20",
              )}
              onClick={(e) => {
                e.stopPropagation();
                openInbox(l.lead_id);
              }}
            >
              <MessageCircle size={14} />
              Chat
            </button>
            {dataMode !== "demo" ? (
              <button
                type="button"
                className={cn(
                  "inline-flex items-center gap-1 text-[10px]",
                  isLight ? "text-[#666] hover:text-black" : "text-[#888] hover:text-white",
                )}
                onClick={(e) => {
                  e.stopPropagation();
                  openLeadForm({ mode: "edit", initial: formFromLead(l) });
                }}
              >
                <Pencil size={11} />
                Edit
              </button>
            ) : null}
          </div>
        </td>
      </>
    );
  }

  return (
    <div
      className={cn(
        "leads-page flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden p-1 sm:p-4",
        isLight
          ? "bg-[linear-gradient(160deg,#f4f5f5_0%,#ffffff_45%,#dde0e2_100%)] text-[#111]"
          : "bg-[radial-gradient(circle_at_20%_0%,rgba(139,92,246,0.12),transparent_45%),radial-gradient(circle_at_80%_10%,rgba(56,189,248,0.08),transparent_35%),#050507] text-white",
      )}
    >
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border backdrop-blur-xl",
          isLight
            ? "border-black/10 bg-white/85 shadow-[0_4px_25px_rgba(0,0,0,0.06)]"
            : "border-white/10 bg-white/5 shadow-[0_10px_30px_rgba(0,0,0,0.35)]",
        )}
      >
        <div
          className={cn(
            "shrink-0 space-y-4 border-b p-4",
            isLight ? "border-black/10 bg-black/[0.02]" : "border-white/10 bg-white/[0.03]",
          )}
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h1 className={cn("text-[18px] font-semibold", isLight ? "text-[#111]" : "text-white")}>Leads</h1>
                {dataMode === "demo" ? (
                  <span className="rounded-full border border-violet-400/30 bg-violet-500/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-violet-200">
                    Demo data
                  </span>
                ) : null}
              </div>
              <p className={cn("mt-0.5 text-[12px]", isLight ? "text-[#666]" : "text-[#888]")}>
                {counts.all} in pipeline · {filtered.length} shown
                {filter !== "all" ? ` · ${activeFilterLabel}` : ""}
                {typeof counts.reengaged === "number" ? ` · ${counts.reengaged} re-engaged` : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {dataMode !== "demo" ? <button
                type="button"
                onClick={() => openLeadForm({ mode: "add", initial: emptyLeadForm() })}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-medium transition-colors",
                  isLight
                    ? "border-violet-600/30 bg-violet-50 text-violet-800 hover:bg-violet-100"
                    : "border-violet-400/35 bg-violet-500/15 text-violet-100 hover:bg-violet-500/25",
                )}
              >
                <Plus size={13} />
                Add lead
              </button> : null}
              {dataMode !== "demo" ? <Link
                href="/dashboard/reports"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-medium transition-colors",
                  isLight
                    ? "border-black/15 bg-black/[0.04] text-[#111] hover:bg-black/[0.08]"
                    : "border-white/15 bg-white/5 text-white hover:bg-white/10",
                )}
              >
                <Download size={13} />
                PDF report
              </Link> : null}
              <div className="w-full sm:w-[220px]">
                <Select value={sortKey} onValueChange={(v) => setSortKey(v as SortKey)}>
                  <SelectTrigger className={inputClass}>
                    <SelectValue placeholder="Sort by" />
                  </SelectTrigger>
                  <SelectContent
                    className={cn(
                      "border",
                      isLight ? "border-black/10 bg-white text-[#111]" : "border-white/10 bg-[#111] text-white",
                    )}
                  >
                    <SelectItem value="newest">Newest first</SelectItem>
                    <SelectItem value="score">Score: high to low</SelectItem>
                    <SelectItem value="last_active">Last active</SelectItem>
                    <SelectItem value="visit_date">Visit date</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, phone, or project"
            className={inputClass}
          />

          <div>
            <div className={cn("mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em]", isLight ? "text-[#666]" : "text-[#5c5c5c]")}>
              Temperature / status
            </div>
            <div className="flex flex-wrap gap-1.5">
              {VISIBLE_CHIPS.map(({ value, label, countKey }) => {
                const bucketStyle =
                  value !== "all" && value !== "cold" && value !== "reengaged"
                    ? PIPELINE_BUCKET_STYLE[value as PipelineBucket]
                    : null;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => onFilterClick(value)}
                    className={cn(
                      "shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-all duration-200",
                      filter === value
                        ? CHIP_ACTIVE[value]
                        : cn(
                            isLight
                              ? "border-black/10 bg-black/[0.03] text-[#444] hover:border-black/20 hover:text-black"
                              : "border-white/15 bg-white/5 text-[#b4b4b4] hover:text-[#ddd]",
                            bucketStyle?.hoverBorder,
                            value === "site_visit" &&
                              filter !== value &&
                              "hover:border-emerald-500/40 hover:shadow-[0_0_12px_rgba(16,185,129,0.25)]",
                            value === "hot" &&
                              filter !== value &&
                              "hover:border-orange-500/40 hover:shadow-[0_0_12px_rgba(255,107,53,0.25)]",
                            value === "warm" &&
                              filter !== value &&
                              "hover:border-amber-500/40 hover:shadow-[0_0_12px_rgba(245,158,11,0.25)]",
                            value === "reengaged" &&
                              filter !== value &&
                              "hover:border-fuchsia-500/40 hover:shadow-[0_0_12px_rgba(217,70,239,0.25)]",
                          ),
                    )}
                  >
                    {label} ({counts[countKey] ?? 0})
                  </button>
                );
              })}
              {extraChips.map((bucket) => {
                const style = PIPELINE_BUCKET_STYLE[bucket];
                return (
                  <button
                    key={bucket}
                    type="button"
                    onClick={() => onFilterClick(bucket)}
                    className={cn(
                      "shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-all duration-200",
                      filter === bucket
                        ? CHIP_ACTIVE[bucket]
                        : cn(
                            isLight
                              ? "border-black/10 bg-black/[0.03] text-[#444] hover:border-black/20 hover:text-black"
                              : "border-white/15 bg-white/5 text-[#b4b4b4] hover:text-[#ddd]",
                            style.hoverBorder,
                            style.glow,
                          ),
                    )}
                  >
                    {PIPELINE_BUCKET_LABEL[bucket]} ({counts[bucket] ?? 0})
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className={cn("mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em]", isLight ? "text-[#666]" : "text-[#5c5c5c]")}>
              Channel
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CHANNEL_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setChannelFilter(opt.value)}
                  className={cn(
                    "shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors",
                    channelFilter === opt.value
                      ? isLight
                        ? "border-violet-600/40 bg-violet-100 text-violet-900 font-semibold"
                        : "border-violet-400/45 bg-violet-500/20 text-violet-100"
                      : isLight
                        ? "border-black/10 bg-black/[0.03] text-[#444] hover:border-black/20 hover:text-black"
                        : "border-white/15 bg-white/5 text-[#b4b4b4] hover:border-white/25 hover:text-[#ddd]",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="leads-table-scroll min-h-0 flex-1 overflow-auto">
          {filtered.length === 0 ? (
            <div className={cn("m-4 rounded-xl border border-dashed p-12 text-center text-[13px]", isLight ? "border-black/15 bg-black/[0.02] text-[#666]" : "border-white/15 bg-white/[0.03] text-[#777]")}>
              No leads match this view.
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-max min-w-full border-collapse text-sm">
                  <thead>
                    <tr>
                      <th className={cn(thClass, COL.lead)}>Lead</th>
                      <th className={cn(thClass, COL.score)}>Score</th>
                      <th className={cn(thClass, COL.status)}>Status</th>
                      <th className={cn(thClass, COL.channel)}>Channel</th>
                      <th className={cn(thClass, COL.source)}>Source</th>
                      <th className={cn(thClass, COL.project)}>Project</th>
                      <th className={cn(thClass, COL.budget)}>Budget</th>
                      <th className={cn(thClass, COL.loan)}>Loan</th>
                      <th className={cn(thClass, COL.action)}>Action</th>
                      <th className={cn(thClass, COL.visit)}>Site visit</th>
                      <th className={cn(thClass, COL.callback)}>Callback / Reschedule</th>
                      {showAssignedTo ? <th className={cn(thClass, COL.assigned)}>Assigned to</th> : null}
                      <th className={cn(thClass, COL.engagement)}>Engagement</th>
                      <th className={cn(thClass, COL.followup)}>Followup stage</th>
                      <th className={cn(thClass, COL.summary)}>Chat summary</th>
                      <th className={cn(thClass, COL.timeline)}>Activity timeline</th>
                      <th className={cn(thClass, COL.last)}>Last contact</th>
                      <th className={cn(thClass, COL.chat)}>Chat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((l, idx) => (
                      <tr
                        key={`lead-${l.id || l.lead_id}-${idx}`}
                        className={cn(
                          "transition-colors [content-visibility:auto] [contain-intrinsic-size:auto_56px]",
                          isLight ? "hover:bg-black/[0.03]" : "hover:bg-white/[0.03]",
                        )}
                      >
                        {renderLeadCells(l)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-2 p-3 md:hidden">
                {filtered.map((l, idx) => {
                  const phone = formatLeadPhone(l.phone);
                  const action = leadNextAction(l, siteVisitSet);
                  return (
                    <div
                      key={`lead-m-${l.id || l.lead_id}-${idx}`}
                      className={cn(
                        "w-full rounded-xl border p-3 text-left",
                        isLight
                          ? "border-black/10 bg-white shadow-sm"
                          : "border-white/10 bg-white/[0.04]",
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={cn(
                            "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold",
                            isLight
                              ? "bg-violet-600/10 text-violet-900 ring-1 ring-violet-600/20"
                              : "bg-violet-500/15 text-violet-100 ring-1 ring-violet-400/25",
                          )}
                        >
                          {leadInitials(l.name)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className={cn("truncate text-[14px] font-semibold", isLight ? "text-[#111]" : "text-white")}>
                                {l.name ?? "Lead"}
                              </div>
                              <div className={cn("mt-0.5 text-[12px]", isLight ? "text-[#666]" : "text-[#888]")}>{phone ?? "No phone"}</div>
                            </div>
                            <LeadStatusPill status={leadTemperatureStatus(l)} />
                          </div>
                          <div className={cn("mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]", isLight ? "text-[#555]" : "text-[#aaa]")}>
                            <div>
                              <span className={isLight ? "text-[#777]" : "text-[#666]"}>Project</span>
                              <div className={cn("font-medium", isLight ? "text-[#111]" : "text-[#ddd]")}>{resolveLeadProjectName(l)}</div>
                            </div>
                            <div>
                              <span className={isLight ? "text-[#777]" : "text-[#666]"}>Budget</span>
                              <div className={isLight ? "text-[#111] font-medium" : "text-[#ddd] font-medium"}>{formatBudgetDisplay(l.budget)}</div>
                            </div>
                            <div>
                              <span className={isLight ? "text-[#777]" : "text-[#666]"}>Loan</span>
                              <div className="mt-0.5"><LoanCell value={l.loan_required} isLight={isLight} /></div>
                            </div>
                            <div>
                              <span className={isLight ? "text-[#777]" : "text-[#666]"}>Action</span>
                              <div className={cn("font-medium", isLight ? "text-amber-800 font-semibold" : "text-amber-100/90")}>{action}</div>
                            </div>
                            <div>
                              <span className={isLight ? "text-[#777]" : "text-[#666]"}>Site visit</span>
                              <div className={isLight ? "text-[#111]" : "text-[#ddd]"}>
                                {formatSiteVisitCell(l, visitMap, siteVisitSet)}
                              </div>
                            </div>
                            {showAssignedTo ? (
                              <div>
                                <span className={isLight ? "text-[#777]" : "text-[#666]"}>Assigned</span>
                                <div className={isLight ? "text-[#111]" : "text-[#ddd]"}>
                                  {resolveAssignedSalesperson(l, projectSpMap)}
                                </div>
                              </div>
                            ) : null}
                            <div>
                              <span className={isLight ? "text-[#777]" : "text-[#666]"}>Engagement</span>
                              <div className={isLight ? "text-[#111]" : "text-[#ddd]"}>{leadEngagementLabel(l)}</div>
                            </div>
                            <div>
                              <span className={isLight ? "text-[#777]" : "text-[#666]"}>Followup</span>
                              <div className={isLight ? "text-[#111]" : "text-[#ddd]"}>{leadFollowupStageLabel(l)}</div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className={cn(
                              "mt-2 block w-full truncate text-left text-[11px] underline-offset-2 hover:underline",
                              isLight ? "text-[#222] hover:text-black font-medium" : "text-[#bbb] hover:text-white",
                            )}
                            onClick={() => void openSummary(l)}
                          >
                            {leadChatSummaryPreviewFromLead(l, 90)}
                          </button>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              className={cellBtn}
                              onClick={() => void openTimeline(l)}
                            >
                              Timeline
                            </button>
                            <button
                              type="button"
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium",
                                isLight
                                  ? "border-violet-600/30 bg-violet-50 text-violet-800"
                                  : "border-violet-400/30 bg-violet-500/10 text-violet-100",
                              )}
                              onClick={() => openInbox(l.lead_id)}
                            >
                              <MessageCircle size={14} />
                              Chat
                            </button>
                            <button
                              type="button"
                              className={cellBtn}
                              onClick={() => {
                                openLeadForm({ mode: "edit", initial: formFromLead(l) });
                              }}
                            >
                              Edit
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {summaryLead ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <button
            type="button"
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            aria-label="Close"
            onClick={() => setSummaryLead(null)}
          />
          <div
            role="dialog"
            aria-modal
            className={cn(
              "relative z-10 w-full max-w-md overflow-hidden rounded-t-[24px] border shadow-2xl sm:rounded-[24px]",
              isLight ? "border-black/10 bg-white" : "border-white/10 bg-[#1c1c1e]",
            )}
          >
            <div className={cn("flex items-center justify-between border-b px-5 py-4", isLight ? "border-black/10" : "border-white/[0.08]")}>
              <div>
                <p className={cn("text-[15px] font-semibold", isLight ? "text-[#111]" : "text-white")}>Chat summary</p>
                <p className={cn("text-[12px]", isLight ? "text-[#666]" : "text-neutral-500")}>{summaryLead.name ?? summaryLead.lead_id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSummaryLead(null)}
                className={cn("rounded-full p-1.5", isLight ? "text-[#666] hover:bg-black/5 hover:text-black" : "text-neutral-400 hover:bg-white/10 hover:text-white")}
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="max-h-[min(420px,60vh)] overflow-y-auto px-5 py-4">
              <div className={cn("whitespace-pre-wrap text-[13px] leading-relaxed", isLight ? "text-[#222]" : "text-[#ddd]")}>
                {summaryLoading ? "Reading conversation and writing summary…" : summaryText}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {timelineLead ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <button
            type="button"
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            aria-label="Close"
            onClick={() => setTimelineLead(null)}
          />
          <div
            role="dialog"
            aria-modal
            className={cn(
              "relative z-10 w-full max-w-lg overflow-hidden rounded-t-[24px] border shadow-2xl sm:rounded-[24px]",
              isLight ? "border-black/10 bg-white" : "border-white/10 bg-[#1c1c1e]",
            )}
          >
            <div className={cn("flex items-center justify-between border-b px-5 py-4", isLight ? "border-black/10" : "border-white/[0.08]")}>
              <div>
                <p className={cn("text-[15px] font-semibold", isLight ? "text-[#111]" : "text-white")}>Activity timeline</p>
                <p className={cn("text-[12px]", isLight ? "text-[#666]" : "text-neutral-500")}>{timelineLead.name ?? timelineLead.lead_id}</p>
              </div>
              <button
                type="button"
                onClick={() => setTimelineLead(null)}
                className={cn("rounded-full p-1.5", isLight ? "text-[#666] hover:bg-black/5 hover:text-black" : "text-neutral-400 hover:bg-white/10 hover:text-white")}
              >
                <X className="size-5" />
              </button>
            </div>
            {timelineSummary ? (
              <div className={cn("border-b px-5 py-3 text-[12px]", isLight ? "border-black/10 text-[#444]" : "border-white/[0.06] text-[#bbb]")}>
                {timelineSummary}
              </div>
            ) : null}
            <ul className={cn("max-h-[min(480px,65vh)] divide-y overflow-y-auto px-5 py-2", isLight ? "divide-black/[0.06]" : "divide-white/[0.06]")}>
              {timelineLoading ? (
                <li className={cn("py-8 text-center text-[12px]", isLight ? "text-[#666]" : "text-neutral-500")}>Loading timeline…</li>
              ) : timelineItems.length === 0 ? (
                <li className={cn("py-8 text-center text-[12px]", isLight ? "text-[#666]" : "text-neutral-500")}>No activity yet.</li>
              ) : (
                timelineItems.map((item) => (
                  <li key={item.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn("text-[11px] font-medium", isLight ? "text-violet-700 font-semibold" : "text-violet-200")}>{item.label}</span>
                      <span className={cn("text-[10px]", isLight ? "text-[#666]" : "text-neutral-500")}>
                        {item.at ? new Date(item.at).toLocaleString("en-IN") : ""}
                      </span>
                    </div>
                    {item.detail ? (
                      <p className={cn("mt-1 text-[12px]", isLight ? "text-[#333]" : "text-[#aaa]")}>{item.detail}</p>
                    ) : null}
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}
