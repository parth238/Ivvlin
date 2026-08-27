"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, MessageCircle } from "lucide-react";
import type { LeadCreditMonth, LeadCreditsReport } from "@/lib/dashboard/lead-credits-history";
import RelativeTime from "@/components/ui/relative-time";
import LeadStatusPill from "@/components/dashboard/LeadStatusPill";
import { buildConversationsPath } from "@/lib/conversations/inbox-filter";
import { useDashboardTheme } from "@/contexts/DashboardThemeContext";
import { cn } from "@/lib/utils";

type Props = {
  report: LeadCreditsReport;
};

function pctUsed(used: number, limit: number) {
  if (limit <= 0) return 0;
  return Math.min(Math.round((used / limit) * 100), 100);
}

function stageLabel(stage: string | null) {
  if (!stage) return "—";
  return stage.replace(/_/g, " ");
}

function MonthPanel({
  month,
  defaultOpen,
  isLight,
}: {
  month: LeadCreditMonth;
  defaultOpen: boolean;
  isLight: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section
      className={cn(
        "overflow-hidden rounded-2xl border backdrop-blur-xl",
        isLight ? "border-black/10 bg-white/80 shadow-sm" : "border-white/10 bg-white/[0.04]",
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex w-full items-start justify-between gap-4 px-4 py-4 text-left transition-colors sm:px-5",
          isLight ? "hover:bg-black/[0.02]" : "hover:bg-white/[0.03]",
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className={cn("text-[15px] font-semibold", isLight ? "text-[#111]" : "text-white")}>
              {month.monthLabel}
            </h2>
            {month.isCurrentMonth ? (
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide",
                  isLight
                    ? "border-violet-600/30 bg-violet-50 text-violet-800"
                    : "border-violet-400/40 bg-violet-500/15 text-violet-200",
                )}
              >
                Current
              </span>
            ) : null}
          </div>
          <p className={cn("mt-1 text-[12px]", isLight ? "text-[#666]" : "text-[#9ca3af]")}>
            {month.leadsUsed} billable leads
            {month.leadsUsed > 0 ? ` · ${month.qualifiedCount} qualified` : ""}
          </p>
          <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-[11px]">
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 font-medium",
                isLight
                  ? "border-violet-600/30 bg-violet-50 text-violet-800"
                  : "border-violet-400/35 bg-violet-500/15 text-violet-200",
              )}
            >
              {month.qualifiedCount} qualified (Hot + Warm)
            </span>
            {month.hotCount > 0 ? (
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 font-medium",
                  isLight
                    ? "border-orange-500/40 bg-orange-50 text-orange-800"
                    : "border-[#FF6B35]/40 bg-[#FF6B35]/15 text-[#FF8A5C]",
                )}
              >
                {month.hotCount} high-intent
              </span>
            ) : null}
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 font-medium",
                isLight
                  ? "border-emerald-600/30 bg-emerald-50 text-emerald-800"
                  : "border-emerald-500/35 bg-emerald-500/10 text-emerald-200",
              )}
            >
              {month.siteVisitsFromLeads} site visit{month.siteVisitsFromLeads === 1 ? "" : "s"}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className={cn("text-[18px] font-semibold tabular-nums", isLight ? "text-[#111]" : "text-white")}>
              {month.leadsUsed}
            </p>
            <p className={cn("text-[10px] uppercase tracking-wide", isLight ? "text-[#666]" : "text-[#666]")}>
              billable
            </p>
          </div>
          <ChevronDown
            size={18}
            className={cn(
              "transition-transform",
              isLight ? "text-[#666]" : "text-[#777]",
              open ? "rotate-180" : "",
            )}
            aria-hidden
          />
        </div>
      </button>

      {open ? (
        <div className={cn("border-t px-2 py-3 sm:px-4", isLight ? "border-black/10" : "border-white/10")}>
          {month.leads.length === 0 ? (
            <p className={cn("px-2 py-6 text-center text-[13px]", isLight ? "text-[#666]" : "text-[#666]")}>
              No leads captured this month.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-[12px]">
                <thead>
                  <tr
                    className={cn(
                      "border-b text-[10px] uppercase tracking-[0.12em]",
                      isLight ? "border-black/10 text-[#666]" : "border-white/10 text-[#666]",
                    )}
                  >
                    <th className="px-2 py-2 font-medium">Lead</th>
                    <th className="px-2 py-2 font-medium">Score</th>
                    <th className="px-2 py-2 font-medium">Stage</th>
                    <th className="px-2 py-2 font-medium">Vaani outcome</th>
                    <th className="px-2 py-2 font-medium">Site visit</th>
                    <th className="px-2 py-2 font-medium">Captured</th>
                    <th className="px-2 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody>
                  {month.leads.map((lead) => (
                    <tr
                      key={lead.lead_id}
                      className={cn(
                        "border-b last:border-0",
                        isLight ? "border-black/[0.06] hover:bg-black/[0.02]" : "border-white/5 hover:bg-white/[0.02]",
                      )}
                    >
                      <td className="px-2 py-2.5">
                        <p className={cn("font-medium", isLight ? "text-[#111]" : "text-white")}>
                          {lead.name ?? "Lead"}
                        </p>
                        <p className={cn("text-[11px]", isLight ? "text-[#666]" : "text-[#777]")}>
                          {lead.phone ?? lead.lead_id}
                        </p>
                      </td>
                      <td className={cn("px-2 py-2.5 tabular-nums", isLight ? "text-[#222]" : "text-[#ccc]")}>
                        {lead.score ?? "—"}
                      </td>
                      <td className={cn("px-2 py-2.5 capitalize", isLight ? "text-[#444]" : "text-[#aaa]")}>
                        {stageLabel(lead.stage)}
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="flex flex-col items-start gap-1">
                          <LeadStatusPill status={lead.display_status} compact />
                          {lead.vaani_qualified ? (
                            <span
                              className={cn(
                                "text-[9px] font-medium",
                                isLight ? "text-violet-700" : "text-violet-300/90",
                              )}
                            >
                              Hot / Warm qualified
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-2 py-2.5">
                        {lead.site_visit_booked ? (
                          <span
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-[10px] font-medium",
                              isLight
                                ? "border-emerald-600/30 bg-emerald-50 text-emerald-800"
                                : "border-emerald-500/35 bg-emerald-500/10 text-emerald-200",
                            )}
                          >
                            Booked
                          </span>
                        ) : (
                          <span className={cn("text-[11px]", isLight ? "text-[#888]" : "text-[#666]")}>—</span>
                        )}
                      </td>
                      <td className={cn("px-2 py-2.5 whitespace-nowrap", isLight ? "text-[#666]" : "text-[#888]")}>
                        <RelativeTime at={lead.created_at} />
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <Link
                          href={buildConversationsPath(lead.lead_id, "all")}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] transition-colors",
                            isLight
                              ? "border-black/15 bg-black/[0.04] text-[#111] hover:bg-black/[0.08]"
                              : "border-white/15 bg-white/5 text-[#ddd] hover:border-white/25 hover:text-white",
                          )}
                        >
                          <MessageCircle size={12} />
                          Inbox
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}

export default function LeadCreditsClient({ report }: Props) {
  const { isLight } = useDashboardTheme();
  const billing = report.billingPeriod;
  const usedPct = pctUsed(billing.leadsUsed, billing.creditsLimit);

  return (
    <div className="space-y-6">
      <div className="mb-6 sm:mb-8">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-violet-500">Subscription</p>
        <h1 className={cn("mt-2 text-[20px] font-semibold tracking-tight sm:text-[24px]", isLight ? "text-[#111]" : "text-white")}>
          Lead credits
        </h1>
        <p className={cn("mt-2 max-w-2xl text-[13px] leading-relaxed", isLight ? "text-[#666]" : "text-[#a3a3a3]")}>
          {report.monthlyLimit} credits per billing period · {report.planName}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div
          className={cn(
            "rounded-2xl border p-4 shadow-sm",
            isLight ? "border-black/10 bg-white/80" : "border-white/10 bg-white/[0.04]",
          )}
        >
          <p className={cn("text-[10px] uppercase tracking-[0.14em]", isLight ? "text-[#666]" : "text-[#666]")}>
            Billable leads · {billing.monthLabel}
          </p>
          <p className={cn("mt-2 text-[22px] font-semibold tabular-nums", isLight ? "text-[#111]" : "text-white")}>
            {billing.leadsUsed}
            <span className={cn("text-[14px] font-normal", isLight ? "text-[#666]" : "text-[#888]")}>
              {" "}
              / {report.monthlyLimit}
            </span>
          </p>
          <p className={cn("mt-1 text-[11px]", isLight ? "text-[#666]" : "text-[#888]")}>
            {billing.creditsRemaining} remaining · {usedPct}% used
          </p>
          <div className={cn("mt-3 h-1.5 overflow-hidden rounded-full", isLight ? "bg-black/10" : "bg-white/10")}>
            <div
              className={cn(
                "h-full rounded-full",
                billing.extraBillable > 0 ? "bg-red-500" : usedPct >= 80 ? "bg-amber-500" : "bg-violet-500",
              )}
              style={{ width: `${Math.min((billing.leadsUsed / billing.creditsLimit) * 100, 100)}%` }}
            />
          </div>
        </div>
        <div
          className={cn(
            "rounded-2xl border p-4 shadow-sm",
            isLight
              ? "border-amber-600/30 bg-amber-50/70"
              : "border-amber-500/25 bg-amber-500/[0.08]",
          )}
        >
          <p className={cn("text-[10px] uppercase tracking-[0.14em]", isLight ? "text-amber-800 font-semibold" : "text-amber-200/80")}>
            To bill (this period)
          </p>
          <p className={cn("mt-2 text-[22px] font-semibold tabular-nums", isLight ? "text-amber-950" : "text-white")}>
            {billing.leadsUsed}
          </p>
          <p className={cn("mt-1 text-[11px]", isLight ? "text-amber-900/90 font-medium" : "text-[#c4c9d4]")}>
            {billing.extraBillable > 0
              ? `${report.monthlyLimit} plan + ${billing.extraBillable} extra`
              : "Within plan quota"}
          </p>
        </div>
        <div
          className={cn(
            "rounded-2xl border p-4 shadow-sm",
            isLight
              ? "border-violet-600/30 bg-violet-50/70"
              : "border-violet-500/25 bg-violet-500/[0.08]",
          )}
        >
          <p className={cn("text-[10px] uppercase tracking-[0.14em]", isLight ? "text-violet-800 font-semibold" : "text-violet-300/80")}>
            Qualified (Hot + Warm)
          </p>
          <p className={cn("mt-2 text-[22px] font-semibold tabular-nums", isLight ? "text-violet-950" : "text-white")}>
            {billing.qualifiedCount}
          </p>
          <p className={cn("mt-1 text-[11px]", isLight ? "text-violet-900/90 font-medium" : "text-[#a78bfa]")}>
            Responded leads only · Hot 70+ · Warm 30–69
          </p>
        </div>
        <div
          className={cn(
            "rounded-2xl border p-4 shadow-sm",
            isLight
              ? "border-emerald-600/30 bg-emerald-50/70"
              : "border-emerald-500/20 bg-emerald-500/[0.06]",
          )}
        >
          <p className={cn("text-[10px] uppercase tracking-[0.14em]", isLight ? "text-emerald-800 font-semibold" : "text-emerald-300/80")}>
            Site visits (billing)
          </p>
          <p className={cn("mt-2 text-[22px] font-semibold tabular-nums", isLight ? "text-emerald-950" : "text-white")}>
            {billing.siteVisitsFromLeads}
          </p>
          <p className={cn("mt-1 text-[11px]", isLight ? "text-emerald-900/90 font-medium" : "text-[#888]")}>
            From billable leads in this period
          </p>
        </div>
      </div>

      <div
        className={cn(
          "rounded-2xl border px-4 py-3 text-[12px] leading-relaxed shadow-sm",
          isLight
            ? "border-violet-600/30 bg-violet-50/80 text-violet-950"
            : "border-violet-500/20 bg-violet-500/[0.06] text-[#c4b5fd]",
        )}
      >
        Billable for 22 Jun – 31 Jul:{" "}
        <span className={cn("font-semibold", isLight ? "text-violet-950" : "text-white")}>
          {billing.leadsUsed}
        </span>{" "}
        leads against {report.monthlyLimit} plan credits (
        {billing.extraBillable > 0 ? `${billing.extraBillable} extra` : "within plan"}).
        {report.pausedExcludedThisPeriod > 0
          ? ` From 7 Aug, only Singapore Miracle and Singapore One Street count; other projects are excluded (−${report.pausedExcludedThisPeriod}).`
          : ""}{" "}
        From 1 Aug, billing resets to a fresh calendar month with the same {report.monthlyLimit} credits.{" "}
        <a href="/dashboard/reports" className="underline font-medium">
          Download PDF reports
        </a>
      </div>

      <div className="space-y-3">
        <h2 className={cn("text-[11px] font-semibold uppercase tracking-[0.16em]", isLight ? "text-[#666]" : "text-[#666]")}>
          Monthly lead detail
        </h2>
        {report.months.map((month) => (
          <MonthPanel
            key={month.monthKey}
            month={month}
            defaultOpen={month.isCurrentMonth}
            isLight={isLight}
          />
        ))}
      </div>
    </div>
  );
}

