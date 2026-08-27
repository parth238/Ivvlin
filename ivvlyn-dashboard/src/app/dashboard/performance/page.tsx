import PerformanceClient from "@/components/dashboard/performance/PerformanceClient";
import { requireClientAuth } from "@/lib/auth/requireClientAuth";

export default async function PerformancePage() {
  await requireClientAuth();
  return (
    <div className="p-3 pt-0 sm:p-8">
      <PerformanceClient />
    </div>
  );
}
