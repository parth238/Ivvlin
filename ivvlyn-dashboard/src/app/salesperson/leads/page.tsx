import { Suspense } from "react";
import SalespersonDashboardClient from "@/components/salesperson/SalespersonDashboardClient";

export default function SalespersonLeadsPage() {
  return (
    <Suspense fallback={<div className="text-[13px] text-[#888]">Loading leads…</div>}>
      <SalespersonDashboardClient initialSection="leads" />
    </Suspense>
  );
}
