"use client";

import type { Channel } from "@/lib/types";
import { useDashboardTheme } from "@/contexts/DashboardThemeContext";
import { cn } from "@/lib/utils";

type Props = {
  channel: Channel;
};

export default function ChannelBadge({ channel }: Props) {
  const { isLight } = useDashboardTheme();

  if (channel === "instagram") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[12px] font-medium",
          isLight
            ? "border-sky-300 bg-sky-50 text-sky-900"
            : "border-[#12304f] bg-[#0D1A2A] text-[#3B82F6]",
        )}
      >
        <span className="h-2.5 w-2.5 rounded-full bg-[#3B82F6]" aria-hidden="true" />
        IG
      </span>
    );
  }

  if (channel === "voice") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[12px] font-medium",
          isLight
            ? "border-violet-300 bg-violet-50 text-violet-900"
            : "border-violet-400/30 bg-violet-500/10 text-violet-200",
        )}
      >
        <span className="h-2.5 w-2.5 rounded-full bg-violet-400" aria-hidden="true" />
        Voice
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[12px] font-medium",
        isLight
          ? "border-emerald-300 bg-emerald-50 text-emerald-900"
          : "border-[#10311f] bg-[#0D2818] text-[#16A34A]",
      )}
    >
      <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" aria-hidden="true" />
      WA
    </span>
  );
}

