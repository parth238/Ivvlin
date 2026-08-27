/** Shared lead form option lists (dashboard create/edit). */

export const LEAD_SOURCE_OPTIONS = [
  "WhatsApp",
  "WhatsApp CTWA",
  "Meta Lead Form",
  "Manual",
  "Website",
  "Referral",
  "Other",
] as const;

export type LeadSourceOption = (typeof LEAD_SOURCE_OPTIONS)[number];

export type LeadFormProjectOption = {
  name: string;
  display_name: string;
  salesperson_name: string | null;
};

/** Canonical CRM sources used across Vaani + Zoho taxonomy. */
export function canonicalizeLeadSource(raw: string | null | undefined): string {
  const s = String(raw ?? "")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .trim();
  if (!s) return "Manual";
  if (s.includes("ctwa") || s.includes("click to whatsapp")) return "WhatsApp CTWA";
  if (s.includes("meta") || s.includes("facebook") || s.includes("instagram") || s.includes("lead form") || s.includes("leadgen")) {
    return "Meta Lead Form";
  }
  if (s.includes("website") || s.includes("landing") || s.includes("organic")) return "Website";
  if (s.includes("referral") || s.includes("refer")) return "Referral";
  if (s.includes("manual") || s.includes("dashboard") || s.includes("upload")) return "Manual";
  if (s.includes("whatsapp") || s.includes("interakt") || s === "wa") return "WhatsApp";
  if (s === "other") return "Other";
  // Already a known label
  for (const opt of LEAD_SOURCE_OPTIONS) {
    if (opt.toLowerCase() === s) return opt;
  }
  return "Other";
}
