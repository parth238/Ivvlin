import { Suspense } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireClientAuth } from "@/lib/auth/requireClientAuth";
import DashboardRealtime from "@/components/dashboard/realtime/DashboardRealtime";
import LeadCreditsClient from "@/components/dashboard/lead-credits/LeadCreditsClient";
import { fetchLeadCreditsReport } from "@/lib/dashboard/lead-credits-history";

export default async function LeadCreditsPage() {
  const auth = await requireClientAuth();
  const clientId = auth.clientId;

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return (
      <div className="p-8 text-white">
        <h1 className="text-[20px] font-medium">Lead credits</h1>
        <p className="mt-2 text-[13px] text-[#737373]">Configure Supabase env vars to load credit history.</p>
      </div>
    );
  }

  const report = await fetchLeadCreditsReport(supabase, clientId);

  return (
    <>
      <DashboardRealtime clientId={clientId} />
      <div className="p-3 pt-2 sm:p-8">
        <Suspense fallback={<div className="text-[13px] text-[#888]">Loading credits…</div>}>
          <LeadCreditsClient report={report} />
        </Suspense>
      </div>
    </>
  );
}
