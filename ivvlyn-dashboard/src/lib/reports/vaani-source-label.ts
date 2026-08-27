import type { SourceRow, VaaniSourceLabel } from "@/lib/reports/vaani-monthly-types";

export const SOURCE_LABELS: VaaniSourceLabel[] = [
  "Meta Ads",
  "CTWA",
  "WhatsApp",
  "Website",
  "Manual upload",
  "Referral",
  "Google Ads",
  "Other",
];

export function normalizeVaaniSource(
  primarySource: string | null | undefined,
  sources: string | null | undefined,
  channel: string | null | undefined,
): VaaniSourceLabel {
  const s = `${primarySource ?? ""} ${sources ?? ""} ${channel ?? ""}`.toLowerCase();

  // CTWA before Meta / WhatsApp — "WhatsApp CTWA" must not land in either bucket.
  if (s.includes("ctwa") || s.includes("click to whatsapp") || s.includes("click-to-whatsapp")) {
    return "CTWA";
  }
  if (
    s.includes("leadgen") ||
    s.includes("lead_form") ||
    s.includes("lead form") ||
    s.includes("meta lead") ||
    s.includes("meta_lead") ||
    s.includes("meta_form") ||
    s.includes("facebook ad") ||
    s.includes("facebook") ||
    s.includes("fb ad") ||
    s.includes("meta ad") ||
    s.includes("meta ads") ||
    /\bmeta\b/.test(s) ||
    /\bfb\b/.test(s)
  ) {
    return "Meta Ads";
  }
  if (s.includes("google")) return "Google Ads";
  if (s.includes("referral") || s.includes("refer")) return "Referral";
  if (s.includes("manual") || s.includes("upload") || s.includes("csv") || s.includes("import")) {
    return "Manual upload";
  }
  if (s.includes("website") || s.includes("organic") || s.includes("landing") || s.includes("web")) {
    return "Website";
  }
  if (s.includes("whatsapp") || s.includes("interakt") || s.includes("wa ")) return "WhatsApp";
  return "Other";
}

export function emptySourceRows(): Record<VaaniSourceLabel, SourceRow> {
  const out = {} as Record<VaaniSourceLabel, SourceRow>;
  for (const source of SOURCE_LABELS) {
    out[source] = { source, leads: 0, engaged: 0, qualified: 0, siteVisits: 0, conversionPct: 0 };
  }
  return out;
}
