"use client";

import { useMemo, useState } from "react";
import { Download, Sparkles, UserRound } from "lucide-react";
import { useDashboardTheme } from "@/contexts/DashboardThemeContext";
import { dashMuted, dashPanel, dashSubtext, dashText } from "@/lib/dashboard/theme-classes";
import { cn } from "@/lib/utils";
import {
  aggregateSalespersonPerformanceReport,
  SALESPERSON_OPTIONS,
} from "@/lib/salesperson/aggregate-performance-report";
import { aggregateVaaniDailyForSalesperson } from "@/lib/salesperson/aggregate-vaani-daily";
import { downloadSalespersonPerformancePdf } from "@/lib/reports/download-salesperson-performance-pdf";
import { downloadVaaniDailyPdf } from "@/lib/reports/download-vaani-daily-pdf";
import { SALESPERSON_NAME, SALESPERSON_PROJECT } from "@/lib/salesperson/mock-data";
import type { SalespersonFollowUp, ReengagementEvent } from "@/lib/salesperson/followup-types";
import type { SalesLead } from "@/lib/salesperson/types";

function spPrimaryBtn(isLight: boolean) {
  return isLight
    ? "dash-premium-button inline-flex h-9 items-center rounded-md px-4 text-[12px] font-medium transition-colors"
    : "inline-flex h-9 items-center rounded-md border border-[#555] bg-gradient-to-b from-[#4e4e4e] to-[#2c2c2c] px-4 text-[12px] font-medium text-[#f3f3f3] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(0,0,0,0.5)] transition hover:from-[#5a5a5a] hover:to-[#333]";
}

interface Props {
  leads: SalesLead[];
  followUps: SalespersonFollowUp[];
  reengagements: ReengagementEvent[];
}

export default function DailyReportsPanel({ leads, followUps, reengagements }: Props) {
  const { isLight } = useDashboardTheme();
  const panel = dashPanel(isLight);
  const [busy, setBusy] = useState<"vaani" | "sp" | null>(null);
  const [error, setError] = useState("");

  const salesperson = SALESPERSON_OPTIONS[0]!;

  const spDaily = useMemo(
    () =>
      aggregateSalespersonPerformanceReport({
        salesperson,
        leads,
        followUps,
        period: "1d",
      }),
    [salesperson, leads, followUps],
  );

  const vaaniDaily = useMemo(
    () =>
      aggregateVaaniDailyForSalesperson({
        leads,
        reengagements,
        salespersonName: SALESPERSON_NAME,
        projectName: SALESPERSON_PROJECT,
      }),
    [leads, reengagements],
  );

  async function exportVaani() {
    setError("");
    setBusy("vaani");
    try {
      await downloadVaaniDailyPdf(vaaniDaily);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to export Vaani daily PDF");
    } finally {
      setBusy(null);
    }
  }

  async function exportSp() {
    setError("");
    setBusy("sp");
    try {
      await downloadSalespersonPerformancePdf(spDaily);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to export salesperson daily PDF");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className={cn(panel, "p-4")}>
      <div className="mb-3">
        <p className={cn("text-[15px] font-semibold", dashText(isLight))}>Daily reports</p>
        <p className={cn("mt-0.5 text-[12px]", dashMuted(isLight))}>
          Export today’s Vaani activity and salesperson follow-up performance — every day.
        </p>
      </div>

      {error ? (
        <p className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-400">
          {error}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div
          className={cn(
            "rounded-xl border p-3.5",
            isLight ? "border-black/10 bg-black/[0.03]" : "border-white/10 bg-white/[0.03]",
          )}
        >
          <div className="flex items-center gap-2">
            <Sparkles size={15} className="text-amber-400" />
            <p className={cn("text-[13px] font-semibold", dashText(isLight))}>Vaani · Today</p>
          </div>
          <p className={cn("mt-1 text-[11px]", dashSubtext(isLight))}>{vaaniDaily.dayLabel}</p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <p className={dashMuted(isLight)}>Re-engaged</p>
              <p className={cn("text-[16px] font-semibold tabular-nums", dashText(isLight))}>
                {vaaniDaily.summary.reengagedToday}
              </p>
            </div>
            <div>
              <p className={dashMuted(isLight)}>Active / engaged</p>
              <p className={cn("text-[16px] font-semibold tabular-nums", dashText(isLight))}>
                {vaaniDaily.summary.activeEngaged}
              </p>
            </div>
            <div>
              <p className={dashMuted(isLight)}>Hot leads</p>
              <p className={cn("text-[16px] font-semibold tabular-nums", dashText(isLight))}>
                {vaaniDaily.summary.hotLeads}
              </p>
            </div>
            <div>
              <p className={dashMuted(isLight)}>No reply</p>
              <p className={cn("text-[16px] font-semibold tabular-nums", dashText(isLight))}>
                {vaaniDaily.summary.noReply}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={exportVaani}
            disabled={busy !== null}
            className={cn(spPrimaryBtn(isLight), "mt-3 w-full justify-center gap-1.5 disabled:opacity-50")}
          >
            <Download size={14} />
            {busy === "vaani" ? "Preparing…" : "Export Vaani daily PDF"}
          </button>
        </div>

        <div
          className={cn(
            "rounded-xl border p-3.5",
            isLight ? "border-black/10 bg-black/[0.03]" : "border-white/10 bg-white/[0.03]",
          )}
        >
          <div className="flex items-center gap-2">
            <UserRound size={15} className={isLight ? "text-[#111]" : "text-[#e5e5e5]"} />
            <p className={cn("text-[13px] font-semibold", dashText(isLight))}>Salesperson · Today</p>
          </div>
          <p className={cn("mt-1 text-[11px]", dashSubtext(isLight))}>{spDaily.periodLabel}</p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <p className={dashMuted(isLight)}>Missed deadlines</p>
              <p className={cn(
                "text-[16px] font-semibold tabular-nums",
                spDaily.summary.missedDeadlines > 0
                  ? isLight ? "text-red-700" : "text-red-300"
                  : dashText(isLight),
              )}>
                {spDaily.summary.missedDeadlines}
              </p>
            </div>
            <div>
              <p className={dashMuted(isLight)}>Completed FUs</p>
              <p className={cn("text-[16px] font-semibold tabular-nums", dashText(isLight))}>
                {spDaily.summary.followUpsCompleted}
              </p>
            </div>
            <div>
              <p className={dashMuted(isLight)}>Overdue open</p>
              <p className={cn("text-[16px] font-semibold tabular-nums", dashText(isLight))}>
                {spDaily.summary.followUpsOverdue}
              </p>
            </div>
            <div>
              <p className={dashMuted(isLight)}>Avg FU / lead</p>
              <p className={cn("text-[16px] font-semibold tabular-nums", dashText(isLight))}>
                {spDaily.summary.avgFollowUpsPerLead}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={exportSp}
            disabled={busy !== null}
            className={cn(spPrimaryBtn(isLight), "mt-3 w-full justify-center gap-1.5 disabled:opacity-50")}
          >
            <Download size={14} />
            {busy === "sp" ? "Preparing…" : "Export salesperson daily PDF"}
          </button>
        </div>
      </div>
    </div>
  );
}
