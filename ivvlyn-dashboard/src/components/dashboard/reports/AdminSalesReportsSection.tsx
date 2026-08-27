"use client";

import { useEffect, useMemo, useState } from "react";
import SalespersonPerformancePanel from "@/components/salesperson/SalespersonPerformancePanel";
import DailyReportsPanel from "@/components/salesperson/DailyReportsPanel";
import {
  buildMockSalesLeads,
  buildMockNotifications,
} from "@/lib/salesperson/mock-data";
import { buildMockFollowUps, buildMockReengagements } from "@/lib/salesperson/followup-service";
import type { SalesLead } from "@/lib/salesperson/types";
import type { SalespersonFollowUp, ReengagementEvent } from "@/lib/salesperson/followup-types";

/**
 * Admin / client dashboard section: salesperson performance + daily Vaani/SP reports.
 * Uses the salesperson mock layer until Supabase-backed performance APIs exist.
 */
export default function AdminSalesReportsSection() {
  const [data] = useState(() => {
    const now = new Date();
    const built = buildMockSalesLeads(now);
    return {
      leads: built,
      followUps: buildMockFollowUps(built),
      reengagements: buildMockReengagements(built),
    };
  });

  return (
    <div className="space-y-4">
      <SalespersonPerformancePanel leads={data.leads} followUps={data.followUps} />
      <DailyReportsPanel
        leads={data.leads}
        followUps={data.followUps}
        reengagements={data.reengagements}
      />
    </div>
  );
}
