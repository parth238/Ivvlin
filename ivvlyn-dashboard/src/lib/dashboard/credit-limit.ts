import { MONTHLY_LEAD_CREDIT_LIMIT } from "@/lib/dashboard/lead-credits-history";

/** Legacy tenants may still have demo/old limits (200 / 500) in DB. */
export function resolveLeadCreditLimit(raw: number | null | undefined): number {
  if (typeof raw === "number" && raw > 0) {
    if (raw === 200 || raw === 500) return MONTHLY_LEAD_CREDIT_LIMIT;
    return raw;
  }
  return MONTHLY_LEAD_CREDIT_LIMIT;
}
