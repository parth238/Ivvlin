import { istDateParts, istWallClockToUtcIso } from "@/lib/site-visits/ist-time";

export type LeadUsagePeriod = {
  label: string;
  dataLabel: string;
  startIso: string;
  includedEndIso: string;
  overageEndIso: string;
  dataEndIso: string;
};

const JULY_TRANSITION_START = "2026-06-21T18:30:00.000Z";
const JULY_INCLUDED_END = "2026-07-22T18:29:59.999Z";
const JULY_OVERAGE_END = "2026-07-31T18:29:59.999Z";

function usageDataLabel(startIso: string, dataEndIso: string): string {
  const fmt = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const start = istDateParts(startIso);
  const end = istDateParts(dataEndIso);
  const startLabel = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
  }).format(new Date(startIso));
  return start.year === end.year ? `${startLabel} – ${fmt.format(new Date(dataEndIso))}` : `${fmt.format(new Date(startIso))} – ${fmt.format(new Date(dataEndIso))}`;
}

/**
 * Billing windows:
 * - Transition: 22 Jun – 31 Jul 2026 (1000 credits)
 * - From 1 Aug 2026: calendar month IST (1st → end of month), same 1000 credits
 */
export function resolveLeadUsagePeriod(now = new Date()): LeadUsagePeriod {
  if (now >= new Date(JULY_TRANSITION_START) && now <= new Date(JULY_OVERAGE_END)) {
    const dataEndIso = new Date(Math.min(now.getTime(), new Date(JULY_OVERAGE_END).getTime())).toISOString();
    return {
      label: "22 Jun – 31 Jul 2026",
      dataLabel: usageDataLabel(JULY_TRANSITION_START, dataEndIso),
      startIso: JULY_TRANSITION_START,
      includedEndIso: JULY_INCLUDED_END,
      overageEndIso: JULY_OVERAGE_END,
      dataEndIso,
    };
  }
  const { year, month } = istDateParts(now);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const startIso = istWallClockToUtcIso(year, month, 1, 0, 0);
  const endIso = new Date(new Date(istWallClockToUtcIso(nextYear, nextMonth, 1, 0, 0)).getTime() - 1).toISOString();
  const dataEndIso = new Date(Math.min(now.getTime(), new Date(endIso).getTime())).toISOString();
  return {
    label: new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(now),
    dataLabel: usageDataLabel(startIso, dataEndIso),
    startIso,
    includedEndIso: endIso,
    overageEndIso: endIso,
    dataEndIso,
  };
}
