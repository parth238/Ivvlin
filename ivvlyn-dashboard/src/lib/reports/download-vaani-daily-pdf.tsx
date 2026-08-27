"use client";

import { pdf } from "@react-pdf/renderer";
import { VaaniDailyReportDocument } from "@/lib/reports/pdf/VaaniDailyReportDocument";
import type { VaaniDailyReportPayload } from "@/lib/salesperson/aggregate-vaani-daily";

function safeFilename(name: string) {
  return name.replace(/[^\w\-]+/g, "-").replace(/-+/g, "-");
}

export async function downloadVaaniDailyPdf(data: VaaniDailyReportPayload): Promise<void> {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const logoUrl = `${origin}/assets/ivvlyn-logo.png`;
  const blob = await pdf(<VaaniDailyReportDocument data={data} logoUrl={logoUrl} />).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Vaani-Daily-Report-${safeFilename(data.projectName)}-${safeFilename(data.dayLabel)}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
