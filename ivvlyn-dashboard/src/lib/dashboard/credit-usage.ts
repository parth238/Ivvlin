import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveLeadCreditLimit } from "@/lib/dashboard/credit-limit";
import { resolveLeadUsagePeriod } from "@/lib/dashboard/lead-usage-period";
import { fetchLeadCreditsReport } from "@/lib/dashboard/lead-credits-history";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type ClientCreditUsage = {
  used: number;
  limit: number;
  planName: string;
  usedThisMonth: number;
  totalLeads: number;
  extraThisMonth: number;
  pctUsed: number;
  alertLevel: "none" | "50" | "80" | "100";
};

export const DEFAULT_LEAD_CREDIT_LIMIT = 1000;

function planLabel(plan: string | null | undefined) {
  if (!plan) return "Premium Plan";
  const p = plan.trim();
  if (!p) return "Premium Plan";
  return p.charAt(0).toUpperCase() + p.slice(1);
}

function formatPct(used: number, limit: number): number {
  if (limit <= 0 || used <= 0) return 0;
  const raw = (used / limit) * 100;
  if (raw > 0 && raw < 1) return Math.round(raw * 10) / 10;
  return Math.round(raw);
}

/**
 * Shell stats for dashboard sidebar & metrics:
 * Fully aligned with the `/dashboard/lead-credits` reporting engine.
 */
export async function fetchClientCreditUsage(
  supabase: SupabaseClient,
  clientId: string,
): Promise<ClientCreditUsage> {
  const db = createServiceRoleClient() ?? supabase;

  try {
    const report = await fetchLeadCreditsReport(db, clientId);
    const usedThisMonth = report.billingPeriod.leadsUsed;
    const limit = report.billingPeriod.creditsLimit;
    const totalLeads = report.totalLeadsAllTime;
    const extraThisMonth = report.billingPeriod.extraBillable;
    const pctUsed = formatPct(usedThisMonth, limit);
    const alertLevel: ClientCreditUsage["alertLevel"] =
      pctUsed >= 100 ? "100" : pctUsed >= 80 ? "80" : pctUsed >= 50 ? "50" : "none";

    return {
      used: usedThisMonth,
      limit,
      planName: planLabel(report.planName),
      usedThisMonth,
      totalLeads,
      extraThisMonth,
      pctUsed,
      alertLevel,
    };
  } catch (e) {
    console.error("[fetchClientCreditUsage] fallback to basic counts", e);
    const period = resolveLeadUsagePeriod(new Date());
    const [clientRes, totalRes, periodRes] = await Promise.all([
      db
        .from("clients")
        .select("lead_credit_limit")
        .eq("id", clientId)
        .maybeSingle(),
      db.from("leads").select("id", { count: "exact", head: true }).eq("client_id", clientId),
      db
        .from("leads")
        .select("id", { count: "exact", head: true })
        .eq("client_id", clientId)
        .gte("created_at", period.startIso)
        .lte("created_at", period.overageEndIso),
    ]);

    const client = clientRes.data as { lead_credit_limit?: number | null } | null;
    const limit = resolveLeadCreditLimit(client?.lead_credit_limit);
    const usedThisMonth = periodRes.count ?? 0;
    const totalLeads = totalRes.count ?? 0;
    const extraThisMonth = Math.max(usedThisMonth - limit, 0);
    const pctUsed = formatPct(usedThisMonth, limit);
    const alertLevel: ClientCreditUsage["alertLevel"] =
      pctUsed >= 100 ? "100" : pctUsed >= 80 ? "80" : pctUsed >= 50 ? "50" : "none";

    return {
      used: usedThisMonth,
      limit,
      planName: planLabel(null),
      usedThisMonth,
      totalLeads,
      extraThisMonth,
      pctUsed,
      alertLevel,
    };
  }
}
