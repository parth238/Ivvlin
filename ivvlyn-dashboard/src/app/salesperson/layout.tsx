import type { ReactNode } from "react";
import { Suspense } from "react";
import { DashboardThemeProvider } from "@/contexts/DashboardThemeContext";
import SalespersonShellClient from "@/components/salesperson/SalespersonShellClient";
import { SalespersonProvider } from "@/components/salesperson/SalespersonProvider";
import { requireSalespersonAuth } from "@/lib/auth/requireSalespersonAuth";

export default async function SalespersonLayout({ children }: { children: ReactNode }) {
  const auth = await requireSalespersonAuth();
  return (
    <DashboardThemeProvider>
      <SalespersonProvider clientId={auth.clientId} salespersonName={auth.fullName}>
        <SalespersonShellClient>
          <Suspense fallback={<div className="text-[13px] text-[#888]">Loading…</div>}>{children}</Suspense>
        </SalespersonShellClient>
      </SalespersonProvider>
    </DashboardThemeProvider>
  );
}
