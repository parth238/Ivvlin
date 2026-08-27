"use client";

import type { LeadStatus } from "@/lib/types";
import { useDashboardTheme } from "@/contexts/DashboardThemeContext";

type Props = {
  status: LeadStatus | "hot" | "warm" | "new" | "cold";
  compact?: boolean;
};

const compactBase =
  "inline-flex shrink-0 items-center gap-1 rounded-full border font-medium uppercase tracking-wide";
const compactSize = "px-1.5 py-0.5 text-[9px]";
const defaultSize = "gap-2 px-3 py-1 text-[12px]";

export default function LeadStatusPill({ status, compact = false }: Props) {
  const { isLight } = useDashboardTheme();
  const size = compact ? compactSize : defaultSize;
  const dot = compact ? "h-1.5 w-1.5" : "h-2 w-2";

  if (status === "hot") {
    return (
      <span
        className={`${compactBase} ${size} ${
          isLight
            ? "border-orange-500/40 bg-orange-100/80 text-orange-950 font-semibold"
            : "border-[#FF6B35]/45 bg-[#FF6B35]/15 text-[#FF8A5C]"
        }`}
      >
        <span className={`${dot} rounded-full bg-[#FF6B35]`} aria-hidden="true" />
        Hot
      </span>
    );
  }

  if (status === "warm") {
    return (
      <span
        className={`${compactBase} ${size} ${
          isLight
            ? "border-amber-500/40 bg-amber-100/80 text-amber-950 font-semibold"
            : "border-amber-500/40 bg-amber-500/15 text-amber-200"
        }`}
      >
        <span className={`${dot} rounded-full bg-amber-500`} aria-hidden="true" />
        Warm
      </span>
    );
  }

  if (status === "cold") {
    return (
      <span
        className={`${compactBase} ${size} ${
          isLight
            ? "border-sky-500/40 bg-sky-100/80 text-sky-950 font-semibold"
            : "border-sky-500/40 bg-sky-500/15 text-sky-200"
        }`}
      >
        <span className={`${dot} rounded-full bg-sky-500`} aria-hidden="true" />
        Cold
      </span>
    );
  }

  if (status === "lost") {
    return (
      <span
        className={`${compactBase} ${size} ${
          isLight
            ? "border-red-500/40 bg-red-100/80 text-red-950 font-semibold"
            : "border-red-500/40 bg-red-500/15 text-red-300"
        }`}
      >
        <span className={`${dot} rounded-full bg-red-500`} aria-hidden="true" />
        Lost
      </span>
    );
  }

  if (status === "closed") {
    return (
      <span
        className={`${compactBase} ${size} ${
          isLight
            ? "border-emerald-500/40 bg-emerald-100/80 text-emerald-950 font-semibold"
            : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
        }`}
      >
        <span className={`${dot} rounded-full bg-emerald-500`} aria-hidden="true" />
        Closed
      </span>
    );
  }

  return (
    <span
      className={`${compactBase} ${size} ${
        isLight
          ? "border-violet-500/40 bg-violet-100/80 text-violet-950 font-semibold"
          : "border-violet-400/45 bg-violet-500/20 text-violet-100"
      }`}
    >
      <span className={`${dot} rounded-full bg-violet-400`} aria-hidden="true" />
      New
    </span>
  );
}

