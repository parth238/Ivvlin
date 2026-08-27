"use client";

import { useMemo, useState } from "react";
import { Download, FileBarChart2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDashboardTheme } from "@/contexts/DashboardThemeContext";
import { dashMuted, dashPanel, dashSubtext, dashText } from "@/lib/dashboard/theme-classes";
import { cn } from "@/lib/utils";
import {
  aggregateSalespersonPerformanceReport,
  SALESPERSON_OPTIONS,
  type PerformancePeriod,
} from "@/lib/salesperson/aggregate-performance-report";
import { downloadSalespersonPerformancePdf } from "@/lib/reports/download-salesperson-performance-pdf";
import type { SalespersonFollowUp } from "@/lib/salesperson/followup-types";
import type { SalesLead } from "@/lib/salesperson/types";

function spPrimaryBtn(isLight: boolean) {
  return isLight
    ? "dash-premium-button inline-flex h-9 items-center rounded-md px-4 text-[12px] font-medium transition-colors"
    : "inline-flex h-9 items-center rounded-md border border-[#555] bg-gradient-to-b from-[#4e4e4e] to-[#2c2c2c] px-4 text-[12px] font-medium text-[#f3f3f3] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(0,0,0,0.5)] transition hover:from-[#5a5a5a] hover:to-[#333]";
}

const PERIOD_OPTIONS: { value: PerformancePeriod; label: string }[] = [
  { value: "1d", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "all", label: "All time" },
];

interface Props {
  leads: SalesLead[];
  followUps: SalespersonFollowUp[];
}

export default function SalespersonPerformancePanel({ leads, followUps }: Props) {
  const { isLight } = useDashboardTheme();
  const panel = dashPanel(isLight);
  const [salespersonId, setSalespersonId] = useState(SALESPERSON_OPTIONS[0]?.id ?? "priyanka");
  const [period, setPeriod] = useState<PerformancePeriod>("30d");
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  const salesperson = SALESPERSON_OPTIONS.find((s) => s.id === salespersonId) ?? SALESPERSON_OPTIONS[0]!;

  const report = useMemo(
    () =>
      aggregateSalespersonPerformanceReport({
        salesperson,
        leads,
        followUps,
        period,
      }),
    [salesperson, leads, followUps, period],
  );

  const s = report.summary;

  async function handleExport() {
    setError("");
    setExporting(true);
    try {
      await downloadSalespersonPerformancePdf(report);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to export PDF");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className={cn(panel, "p-4")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <FileBarChart2 size={16} className={isLight ? "text-[#111]" : "text-[#e5e5e5]"} />
            <p className={cn("text-[15px] font-semibold", dashText(isLight))}>
              Salesperson performance
            </p>
          </div>
          <p className={cn("mt-0.5 text-[12px]", dashMuted(isLight))}>
            Missed follow-ups, completion rate, avg follow-ups per lead — export like Vaani reports.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div>
            <p className={cn("mb-1 text-[11px] font-medium", dashSubtext(isLight))}>Salesperson</p>
            <Select value={salespersonId} onValueChange={(v) => setSalespersonId(v ?? salespersonId)}>
              <SelectTrigger className="h-9 w-[200px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false} className="z-[80]">
                {SALESPERSON_OPTIONS.map((opt) => (
                  <SelectItem key={opt.id} value={opt.id}>
                    {opt.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <p className={cn("mb-1 text-[11px] font-medium", dashSubtext(isLight))}>Period</p>
            <Select value={period} onValueChange={(v) => setPeriod((v as PerformancePeriod) || "30d")}>
              <SelectTrigger className="h-9 w-[160px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false} className="z-[80]">
                {PERIOD_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className={cn(spPrimaryBtn(isLight), "gap-1.5 disabled:opacity-50")}
          >
            <Download size={14} />
            {exporting ? "Preparing PDF…" : "Export report"}
          </button>
        </div>
      </div>

      {error ? (
        <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-400">
          {error}
        </p>
      ) : null}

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
        ].map((m) => (
          <div
            key={m.label}
            className={cn(
              "rounded-lg border px-3 py-2.5",
              m.warn
                ? isLight
                  ? "border-red-300/50 bg-red-500/8"
                  : "border-red-400/30 bg-red-500/10"
                : isLight
                  ? "border-black/10 bg-black/[0.03]"
                  : "border-white/10 bg-white/[0.03]",
            )}
          >
            <p className={cn("text-[10px] uppercase tracking-wide", dashMuted(isLight))}>{m.label}</p>
            <p className={cn(
              "mt-1 text-[18px] font-semibold tabular-nums",
              m.warn
                ? isLight ? "text-red-700" : "text-red-200"
                : dashText(isLight),
            )}>
              {m.value}
            </p>
          </div>
        ))}
      </div>

      {report.missedLeadRows.length > 0 ? (
        <div className="mt-4">
          <p className={cn("mb-2 text-[13px] font-semibold", dashText(isLight))}>
            Leads with missed / late follow-ups
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <thead>
                <tr className={cn("border-b", isLight ? "border-black/10" : "border-white/10")}>
                  {["Lead", "Missed", "Overdue", "Late", "Total FUs", "Status"].map((h) => (
                    <th key={h} className={cn("px-2 py-2 text-[10px] uppercase tracking-wide", dashMuted(isLight))}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.missedLeadRows.slice(0, 8).map((r) => (
                  <tr key={r.leadId} className={cn("border-b", isLight ? "border-black/5" : "border-white/5")}>
                    <td className={cn("px-2 py-2 text-[12px] font-medium", dashText(isLight))}>{r.leadName}</td>
                    <td className={cn("px-2 py-2 text-[12px]", isLight ? "text-red-700" : "text-red-300")}>{r.missedDeadlines}</td>
                    <td className={cn("px-2 py-2 text-[12px]", dashSubtext(isLight))}>{r.followUpsOverdue}</td>
                    <td className={cn("px-2 py-2 text-[12px]", dashSubtext(isLight))}>{r.lateCompletions}</td>
                    <td className={cn("px-2 py-2 text-[12px]", dashSubtext(isLight))}>{r.followUpsTotal}</td>
                    <td className={cn("px-2 py-2 text-[12px]", dashMuted(isLight))}>{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={cn("mt-2 text-[11px]", dashMuted(isLight))}>
            Full lead-level detail (including each missed deadline) is included in the exported PDF.
          </p>
        </div>
      ) : (
        <p className={cn("mt-4 text-[12px]", dashMuted(isLight))}>
          No missed deadlines for {salesperson.name} in this period.
        </p>
      )}
    </div>
  );
}
