"use client";

import { useDashboardTheme } from "@/contexts/DashboardThemeContext";
import { temperatureFromScore } from "@/lib/leads/temperature";
import { cn } from "@/lib/utils";

type Props = {
  score: number;
};

function scoreColor(score: number, isLight: boolean) {
  const t = temperatureFromScore(score);
  if (t === "hot") return { color: isLight ? "#c2410c" : "#FF6B35" };
  if (t === "warm") return { color: isLight ? "#b45309" : "#F59E0B" };
  return { color: isLight ? "#1d4ed8" : "#60A5FA" };
}

export default function ScoreBar({ score }: Props) {
  const { isLight } = useDashboardTheme();
  const c = scoreColor(score, isLight);
  const width = Math.max(0, Math.min(100, score));

  return (
    <div className="flex items-center gap-3">
      <div
        className={cn(
          "h-1.5 w-24 overflow-hidden rounded-full border",
          isLight ? "border-black/15 bg-black/[0.06]" : "border-white/10 bg-white/5",
        )}
      >
        <div className="h-full rounded-full" style={{ width: `${width}%`, background: c.color }} />
      </div>
      <div className="text-[12px] font-semibold tabular-nums" style={{ color: c.color }}>
        {score}
      </div>
    </div>
  );
}

