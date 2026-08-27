"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Bot, Calendar, Moon, PhoneCall, RefreshCw, Sun } from "lucide-react";
import { useDashboardTheme } from "@/contexts/DashboardThemeContext";
import { dashRowBorder, dashRowHover } from "@/lib/dashboard/theme-classes";
import { cn } from "@/lib/utils";

const iconMap = {
  Moon,
  Calendar,
  RefreshCw,
  PhoneCall,
  Bot,
};

export type BriefingItem = {
  icon: keyof typeof iconMap;
  text: string;
  details: string[];
  href?: string;
};

type Props = {
  items: BriefingItem[];
  showDetailedLink?: boolean;
  size?: "default" | "lg";
};

export default function MorningBriefing({
  items,
  showDetailedLink = true,
  size = "default",
}: Props) {
  const { isLight } = useDashboardTheme();
  const [selected, setSelected] = useState<BriefingItem | null>(null);
  const [dateText, setDateText] = useState("");
  useEffect(() => {
    setDateText(
      new Intl.DateTimeFormat("en-IN", {
        month: "short",
        day: "numeric",
      }).format(new Date()),
    );
  }, []);

  const selectedDetails = useMemo(() => {
    if (!selected) return [];
    return selected.details.length ? selected.details : ["No live details available for this item."];
  }, [selected]);

  const large = size === "lg";

  return (
    <>
      <div
        className={cn(
          "rounded-2xl border backdrop-blur-xl",
          large ? "p-4 sm:p-5" : "p-3.5 sm:p-4",
          isLight
            ? "dash-glass-card border-black/[0.08] bg-white/55 shadow-[0_8px_24px_rgba(0,0,0,0.06),inset_0_1px_0_rgba(255,255,255,0.9)]"
            : "border-white/[0.08] bg-white/[0.03] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]",
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sun size={15} className={isLight ? "text-amber-600" : "text-amber-400"} />
            <p
              className={cn(
                "font-semibold tracking-tight",
                large ? "text-[14px] sm:text-[15px]" : "text-[13px]",
                isLight ? "text-[#111111]" : "text-white",
              )}
            >
              Morning Briefing
            </p>
          </div>
          <p className={cn("text-[11px] tabular-nums", isLight ? "text-[#6f7377]" : "text-[#a3a3a3]")}>
            {dateText}
          </p>
        </div>

        <div className={cn(large ? "mt-3" : "mt-2.5")}>
          {items.map((item) => {
            const Icon = iconMap[item.icon];
            const active = selected?.text === item.text;
            return (
              <button
                key={item.text}
                type="button"
                onClick={() => setSelected(item)}
                className={cn(
                  "flex w-full items-center gap-2.5 border-b text-left transition-colors duration-150",
                  large ? "py-2.5" : "py-2",
                  dashRowBorder(isLight),
                  dashRowHover(isLight),
                  active &&
                    (isLight
                      ? "rounded-lg bg-black/[0.04]"
                      : "rounded-lg bg-white/[0.04]"),
                )}
              >
                <Icon
                  size={13}
                  className={cn(
                    "shrink-0",
                    active
                      ? isLight
                        ? "text-violet-700"
                        : "text-violet-300"
                      : isLight
                        ? "text-[#6f7377]"
                        : "text-[#888]",
                  )}
                />
                <p
                  className={cn(
                    "leading-snug",
                    large ? "text-[13px]" : "text-[12px]",
                    active
                      ? isLight
                        ? "font-medium text-[#111111]"
                        : "font-medium text-white"
                      : isLight
                        ? "text-[#303236]"
                        : "text-[#d4d4d4]",
                  )}
                >
                  {item.text}
                </p>
              </button>
            );
          })}
        </div>

        {showDetailedLink ? (
          <button
            type="button"
            onClick={() => {
              if (items[0]) setSelected(items[0]);
            }}
            className={cn(
              "mt-3 text-[11px] transition-colors duration-150",
              isLight ? "text-[#6f7377] hover:text-[#111]" : "text-[#888] hover:text-white",
            )}
          >
            View detailed briefing →
          </button>
        ) : null}
      </div>

      {selected ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 pb-safe sm:items-center sm:p-4">
          <div
            className={cn(
              "max-h-[min(88dvh,640px)] w-full max-w-xl overflow-y-auto rounded-2xl border p-4 sm:p-5 backdrop-blur-xl",
              isLight
                ? "dash-glass-card border-black/10 bg-white/90"
                : "border-white/10 bg-[#111111]/95",
            )}
          >
            <div className="flex items-center justify-between gap-3">
              <p className={cn("text-[14px] font-semibold", isLight ? "text-[#111]" : "text-white")}>
                {selected.text}
              </p>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className={cn(
                  "text-[12px]",
                  isLight ? "text-[#6f7377] hover:text-[#111]" : "text-[#888] hover:text-white",
                )}
              >
                Close
              </button>
            </div>

            <div className="mt-3 space-y-2">
              {selectedDetails.map((line) => (
                <p
                  key={line}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-[13px] leading-relaxed",
                    isLight
                      ? "border-black/8 bg-black/[0.03] text-[#303236]"
                      : "border-white/8 bg-white/[0.03] text-[#d4d4d4]",
                  )}
                >
                  {line}
                </p>
              ))}
            </div>

            {selected.href ? (
              <div className="mt-4 flex justify-end">
                <Link
                  href={selected.href}
                  onClick={() => setSelected(null)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-[12px] font-medium",
                    isLight
                      ? "border-black/12 bg-black/[0.04] text-[#111]"
                      : "border-violet-500/40 bg-violet-500/15 text-violet-200",
                  )}
                >
                  Open →
                </Link>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
