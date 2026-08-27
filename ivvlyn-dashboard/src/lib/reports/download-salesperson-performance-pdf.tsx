"use client";

import { pdf } from "@react-pdf/renderer";
import { SalespersonPerformanceReportDocument } from "@/lib/reports/pdf/SalespersonPerformanceReportDocument";
import type { SalespersonPerformanceReportPayload } from "@/lib/salesperson/performance-report-types";

function safeFilename(name: string) {
  return name.replace(/[^\w\-]+/g, "-").replace(/-+/g, "-");
}

export async function downloadSalespersonPerformancePdf(
  data: SalespersonPerformanceReportPayload,
): Promise<void> {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const logoUrl = `${origin}/assets/ivvlyn-logo.png`;
  const blob = await pdf(
    <SalespersonPerformanceReportDocument data={data} logoUrl={logoUrl} />,
  ).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Salesperson-${data.reportKind === "daily" ? "Daily" : data.reportKind === "weekly" ? "Weekly" : data.reportKind === "monthly" ? "Monthly" : "Performance"}-${safeFilename(data.salespersonName)}-${safeFilename(data.periodLabel)}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
