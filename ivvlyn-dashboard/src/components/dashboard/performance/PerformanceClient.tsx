"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, RefreshCw, UserRound } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDashboardTheme } from "@/contexts/DashboardThemeContext";
import { dashMuted, dashPanel, dashSubtext, dashText } from "@/lib/dashboard/theme-classes";
import { cn } from "@/lib/utils";
import {
  aggregateSalespersonPerformanceReport,
  reportKindToPeriod,
  type SalesReportKind,
} from "@/lib/salesperson/aggregate-performance-report";
import type { SalespersonOption } from "@/lib/salesperson/performance-report-types";
import { downloadSalespersonPerformancePdf } from "@/lib/reports/download-salesperson-performance-pdf";
import { downloadVaaniDailyPdf } from "@/lib/reports/download-vaani-daily-pdf";
import { aggregateVaaniDailyForSalesperson } from "@/lib/salesperson/aggregate-vaani-daily";
import { refreshStatuses } from "@/lib/salesperson/followup-service";
import type { SalesLead } from "@/lib/salesperson/types";
import type { SalespersonFollowUp, ReengagementEvent } from "@/lib/salesperson/followup-types";

function primaryBtn(isLight: boolean) {
  return isLight
    ? "dash-premium-button inline-flex h-9 items-center rounded-md px-4 text-[12px] font-medium transition-colors"
    : "inline-flex h-9 items-center rounded-md border border-[#555] bg-gradient-to-b from-[#4e4e4e] to-[#2c2c2c] px-4 text-[12px] font-medium text-[#f3f3f3] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(0,0,0,0.5)] transition hover:from-[#5a5a5a] hover:to-[#333]";
}

function secondaryBtn(isLight: boolean) {
  return isLight
    ? "inline-flex h-9 items-center rounded-md border border-black/12 bg-white/80 px-3 text-[12px] font-medium text-[#111] hover:bg-white"
    : "inline-flex h-9 items-center rounded-md border border-white/15 bg-white/[0.04] px-3 text-[12px] font-medium text-[#e5e5e5] hover:bg-white/[0.08]";
}

export default function PerformanceClient() {
  const { isLight } = useDashboardTheme();
  const panel = dashPanel(isLight);

  const [leads, setLeads] = useState<SalesLead[]>([]);
  const [followUps, setFollowUps] = useState<SalespersonFollowUp[]>([]);
  const [reengagements, setReengagements] = useState<ReengagementEvent[]>([]);
  const [salespeople, setSalespeople] = useState<SalespersonOption[]>([]);
  const [businessName, setBusinessName] = useState("Team");
  const [ready, setReady] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [exporting, setExporting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  async function loadLive() {
    setError("");
    try {
      const res = await fetch("/api/dashboard/performance", { cache: "no-store" });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
        businessName?: string;
        salespeople?: SalespersonOption[];
        leads?: SalesLead[];
      } | null;
      if (!res.ok || !json?.ok) {
        setError(json?.message || "Failed to load live performance data");
        setReady(true);
        return;
      }
      const sps = json.salespeople ?? [];
      setSalespeople(sps);
      setBusinessName(json.businessName || "Team");
      setLeads(json.leads ?? []);
      setFollowUps([]);
      setReengagements([]);
      setSelectedId((prev) => (prev && sps.some((s) => s.id === prev) ? prev : sps[0]?.id || "team"));
      setReady(true);
      setTick((t) => t + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
      setReady(true);
    }
  }

  useEffect(() => {
    void loadLive();
    const id = setInterval(() => {
      setFollowUps((prev) => refreshStatuses(prev));
      setTick((t) => t + 1);
    }, 30_000);
    return () => clearInterval(id);
  }, []);

  const salesperson =
    salespeople.find((s) => s.id === selectedId) ??
    salespeople[0] ?? {
      id: "team",
      name: "Sales Team",
      email: "",
      projectName: businessName,
    };

  const liveReport = useMemo(
    () =>
      aggregateSalespersonPerformanceReport({
        salesperson,
        leads,
        followUps,
        period: "30d",
      }),
    // tick forces refresh when statuses flip overdue/due
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [salesperson, leads, followUps, tick],
  );

  const teamCards = useMemo(() => {
    return salespeople.map((sp) => {
      const report = aggregateSalespersonPerformanceReport({
        salesperson: sp,
        leads,
        followUps,
        period: "30d",
      });
      return { sp, report };
    });
  }, [salespeople, leads, followUps, tick]);

  async function exportKind(kind: SalesReportKind) {
    setError("");
    setExporting(`${salesperson.id}-${kind}`);
    try {
      const report = aggregateSalespersonPerformanceReport({
        salesperson,
        leads,
        followUps,
        period: reportKindToPeriod(kind),
        reportKind: kind,
      });
      await downloadSalespersonPerformancePdf(report);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed");
    } finally {
      setExporting(null);
    }
  }

  async function exportVaaniDaily() {
    setError("");
    setExporting("vaani-daily");
    try {
      const report = aggregateVaaniDailyForSalesperson({
        leads,
        reengagements,
        salespersonName: salesperson.name || "Sales Team",
        projectName: salesperson.projectName || businessName,
      });
      await downloadVaaniDailyPdf(report);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Vaani daily export failed");
    } finally {
      setExporting(null);
    }
  }

  const s = liveReport.summary;

  if (!ready) {
    return (
      <div className={cn(panel, "p-8 text-center text-[13px]", dashMuted(isLight))}>
        Loading live salesperson performance…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className={cn("text-[10px] font-semibold uppercase tracking-[0.16em]", dashMuted(isLight))}>
            Performance
          </p>
          <h1 className={cn("mt-1 text-[20px] font-semibold", dashText(isLight))}>
            Salesperson performance
          </h1>
          <p className={cn("mt-1 text-[13px]", dashSubtext(isLight))}>
            Live CRM data for {businessName}. Export full daily, weekly, or monthly PDF reports.
          </p>
        </div>
        <button type="button" onClick={() => void loadLive()} className={cn(secondaryBtn(isLight), "gap-1.5")}>
          <RefreshCw size={13} />
          Refresh live
        </button>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-400">
          {error}
        </p>
      ) : null}

      {/* Team overview */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {teamCards.map(({ sp, report }) => {
          const active = sp.id === selectedId;
          const ms = report.summary;
          return (
            <button
              key={sp.id}
              type="button"
              onClick={() => setSelectedId(sp.id)}
              className={cn(
                "rounded-xl border p-4 text-left transition",
                active
                  ? isLight
                    ? "border-violet-400/50 bg-violet-500/10 ring-1 ring-violet-400/30"
                    : "border-violet-400/40 bg-violet-500/15 ring-1 ring-violet-400/25"
                  : isLight
                    ? "border-black/10 bg-white/70 hover:bg-white"
                    : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]",
              )}
            >
              <div className="flex items-center gap-2">
                <div className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-full text-[12px] font-semibold",
                  isLight ? "bg-violet-500/15 text-violet-800" : "bg-violet-500/20 text-violet-100",
                )}>
                  <UserRound size={16} />
                </div>
                <div className="min-w-0">
                  <p className={cn("truncate text-[14px] font-semibold", dashText(isLight))}>{sp.name}</p>
                  <p className={cn("truncate text-[11px]", dashMuted(isLight))}>{sp.projectName}</p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <div>
                  <p className={cn("text-[10px] uppercase", dashMuted(isLight))}>Missed</p>
                  <p className={cn(
                    "text-[16px] font-semibold tabular-nums",
                    ms.missedDeadlines > 0
                      ? isLight ? "text-red-700" : "text-red-300"
                      : dashText(isLight),
                  )}>
                    {ms.missedDeadlines}
                  </p>
                </div>
                <div>
                  <p className={cn("text-[10px] uppercase", dashMuted(isLight))}>Done</p>
                  <p className={cn("text-[16px] font-semibold tabular-nums", dashText(isLight))}>
                    {ms.followUpsCompleted}
                  </p>
                </div>
                <div>
                  <p className={cn("text-[10px] uppercase", dashMuted(isLight))}>Rate</p>
                  <p className={cn("text-[16px] font-semibold tabular-nums", dashText(isLight))}>
                    {ms.completionRatePct}%
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected salesperson detail */}
      <div className={cn(panel, "p-4")}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className={cn("text-[15px] font-semibold", dashText(isLight))}>
              Live · {salesperson.name}
            </p>
            <p className={cn("mt-0.5 text-[12px]", dashMuted(isLight))}>
              {salesperson.email} · {salesperson.projectName} · last 30 days snapshot
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={selectedId} onValueChange={(v) => setSelectedId(v ?? selectedId)}>
              <SelectTrigger className="h-9 w-[200px]"><SelectValue /></SelectTrigger>
              <SelectContent alignItemWithTrigger={false} className="z-[80]">
                {salespeople.map((o) => (
                  <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Assigned leads", value: s.assignedLeads },
            { label: "Missed deadlines", value: s.missedDeadlines, warn: s.missedDeadlines > 0 },
            { label: "Overdue open", value: s.followUpsOverdue, warn: s.followUpsOverdue > 0 },
            { label: "Completion rate", value: `${s.completionRatePct}%` },
            { label: "Avg FU / lead", value: s.avgFollowUpsPerLead },
            { label: "Completed FUs", value: s.followUpsCompleted },
            { label: "Reschedules", value: s.rescheduleEvents },
            { label: "Site visits booked", value: s.siteVisitsBooked },
            { label: "Visits completed", value: s.siteVisitsCompleted },
            { label: "SLA breached", value: s.slaBreachedLeads, warn: s.slaBreachedLeads > 0 },
            { label: "Re-engaged", value: s.reengagedLeads },
            { label: "Cancelled FUs", value: s.followUpsCancelled },
          ].map((m) => (
            <div
              key={m.label}
              className={cn(
                "rounded-lg border px-3 py-2.5",
                m.warn
                  ? isLight ? "border-red-300/50 bg-red-500/8" : "border-red-400/30 bg-red-500/10"
                  : isLight ? "border-black/10 bg-black/[0.03]" : "border-white/10 bg-white/[0.03]",
              )}
            >
              <p className={cn("text-[10px] uppercase tracking-wide", dashMuted(isLight))}>{m.label}</p>
              <p className={cn(
                "mt-1 text-[18px] font-semibold tabular-nums",
                m.warn ? (isLight ? "text-red-700" : "text-red-200") : dashText(isLight),
              )}>
                {m.value}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => exportKind("daily")}
            className={cn(primaryBtn(isLight), "gap-1.5 disabled:opacity-50")}
          >
            <Download size={14} />
            {exporting === `${salesperson.id}-daily` ? "Preparing…" : "Export daily PDF"}
          </button>
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => exportKind("weekly")}
            className={cn(primaryBtn(isLight), "gap-1.5 disabled:opacity-50")}
          >
            <Download size={14} />
            {exporting === `${salesperson.id}-weekly` ? "Preparing…" : "Export weekly PDF"}
          </button>
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => exportKind("monthly")}
            className={cn(primaryBtn(isLight), "gap-1.5 disabled:opacity-50")}
          >
            <Download size={14} />
            {exporting === `${salesperson.id}-monthly` ? "Preparing…" : "Export monthly PDF"}
          </button>
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={exportVaaniDaily}
            className={cn(secondaryBtn(isLight), "gap-1.5 disabled:opacity-50")}
          >
            <Download size={14} />
            {exporting === "vaani-daily" ? "Preparing…" : "Export Vaani daily PDF"}
          </button>
        </div>
        <p className={cn("mt-2 text-[11px]", dashMuted(isLight))}>
          PDFs include executive summary, pipeline, missed-deadline detail per lead, and full lead follow-up tables.
        </p>
      </div>

      {/* Missed leads table */}
      <div className={cn(panel, "p-4")}>
        <p className={cn("mb-2 text-[14px] font-semibold", dashText(isLight))}>
          Missed / late follow-ups · {salesperson.name}
        </p>
        {liveReport.missedLeadRows.length === 0 ? (
          <p className={cn("text-[12px]", dashMuted(isLight))}>No missed deadlines in this window.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <thead>
                <tr className={cn("border-b", isLight ? "border-black/10" : "border-white/10")}>
                  {["Lead", "Phone", "Missed", "Overdue", "Late", "Total FUs", "Status", "Details"].map((h) => (
                    <th key={h} className={cn("px-2 py-2 text-[10px] uppercase tracking-wide", dashMuted(isLight))}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {liveReport.missedLeadRows.map((r) => (
                  <tr key={r.leadId} className={cn("border-b align-top", isLight ? "border-black/5" : "border-white/5")}>
                    <td className={cn("px-2 py-2 text-[12px] font-medium", dashText(isLight))}>{r.leadName}</td>
                    <td className={cn("px-2 py-2 text-[12px]", dashMuted(isLight))}>{r.phone}</td>
                    <td className={cn("px-2 py-2 text-[12px]", isLight ? "text-red-700" : "text-red-300")}>{r.missedDeadlines}</td>
                    <td className={cn("px-2 py-2 text-[12px]", dashSubtext(isLight))}>{r.followUpsOverdue}</td>
                    <td className={cn("px-2 py-2 text-[12px]", dashSubtext(isLight))}>{r.lateCompletions}</td>
                    <td className={cn("px-2 py-2 text-[12px]", dashSubtext(isLight))}>{r.followUpsTotal}</td>
                    <td className={cn("px-2 py-2 text-[12px]", dashMuted(isLight))}>{r.status}</td>
                    <td className={cn("max-w-[240px] px-2 py-2 text-[11px] leading-snug", dashMuted(isLight))}>
                      {r.missedAtLabels.slice(0, 2).join(" · ")}
                      {r.missedAtLabels.length > 2 ? "…" : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
