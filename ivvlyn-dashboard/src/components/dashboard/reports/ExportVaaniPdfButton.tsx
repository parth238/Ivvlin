"use client";

import { useMemo, useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import type { VaaniMonthlyReportPayload } from "@/lib/reports/vaani-monthly-types";
import { downloadVaaniMonthlyPdf } from "@/lib/reports/download-vaani-monthly-pdf";
import { useDashboardTheme } from "@/contexts/DashboardThemeContext";
import { dashExportBtn, dashSelect } from "@/lib/dashboard/theme-classes";
import { cn } from "@/lib/utils";

type PeriodOption = { key: string; label: string };
type PeriodType = "daily" | "weekly" | "monthly";

type Props = {
  months: PeriodOption[];
  weeks: PeriodOption[];
  days: PeriodOption[];
  defaultMonth: string;
  defaultWeek: string;
  defaultDay: string;
  className?: string;
};

export default function ExportVaaniPdfButton({
  months,
  weeks,
  days,
  defaultMonth,
  defaultWeek,
  defaultDay,
  className,
}: Props) {
  const { isLight } = useDashboardTheme();
  const [periodType, setPeriodType] = useState<PeriodType>("monthly");
  const [month, setMonth] = useState(defaultMonth);
  const [week, setWeek] = useState(defaultWeek);
  const [day, setDay] = useState(defaultDay);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const periodOptions = useMemo(() => {
    if (periodType === "daily") return days;
    if (periodType === "weekly") return weeks;
    return months;
  }, [periodType, days, weeks, months]);

  const periodValue =
    periodType === "daily" ? day : periodType === "weekly" ? week : month;

  async function onExport() {
    setLoading(true);
    setToast(null);
    try {
      const endpoint =
        periodType === "daily"
          ? `/api/dashboard/reports/vaani-daily?day=${encodeURIComponent(day)}`
          : periodType === "weekly"
            ? `/api/dashboard/reports/vaani-weekly?week=${encodeURIComponent(week)}`
            : `/api/dashboard/reports/vaani-monthly?month=${encodeURIComponent(month)}`;
      const res = await fetch(endpoint, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load report data");
      const json = (await res.json()) as { ok: boolean; report?: VaaniMonthlyReportPayload };
      if (!json.ok || !json.report) throw new Error("Invalid report response");
      await downloadVaaniMonthlyPdf(json.report);
      setToast("PDF downloaded successfully");
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Export failed");
    } finally {
      setLoading(false);
      setTimeout(() => setToast(null), 4000);
    }
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <div
        className={cn(
          "inline-flex rounded-lg border p-0.5",
          isLight ? "border-black/12 bg-white/90" : "border-white/15 bg-[#1a1a1a]",
        )}
      >
        {(["daily", "weekly", "monthly"] as const).map((t) => {
          const active = periodType === t;
          return (
            <button
              key={t}
              type="button"
              disabled={loading}
              onClick={() => setPeriodType(t)}
              className={cn(
                "rounded-md px-3 py-1.5 text-[12px] font-medium capitalize transition-colors disabled:opacity-50",
                active
                  ? isLight
                    ? "bg-[#111111] text-white dash-keep-white shadow-sm"
                    : "bg-[#fafafa] text-[#0a0a0a]"
                  : isLight
                    ? "text-[#6f7377] hover:text-[#111111]"
                    : "text-[#a3a3a3] hover:text-white",
              )}
            >
              {t}
            </button>
          );
        })}
      </div>
      <select
        value={periodValue}
        onChange={(e) => {
          const v = e.target.value;
          if (periodType === "daily") setDay(v);
          else if (periodType === "weekly") setWeek(v);
          else setMonth(v);
        }}
        disabled={loading || periodOptions.length === 0}
        className={cn(dashSelect(isLight), "min-w-[160px] disabled:opacity-50")}
      >
        {periodOptions.map((m) => (
          <option key={m.key} value={m.key}>
            {m.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => void onExport()}
        disabled={loading || !periodValue}
        className={cn(dashExportBtn(isLight), "disabled:opacity-60")}
      >
        {loading ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />}
        {loading ? "Generating…" : "Export PDF Report"}
      </button>
      {toast ? (
        <span
          className={cn(
            "text-[12px]",
            toast.includes("success")
              ? isLight
                ? "text-emerald-600"
                : "text-emerald-400"
              : isLight
                ? "text-red-600"
                : "text-red-400",
          )}
        >
          {toast}
        </span>
      ) : null}
    </div>
  );
}
