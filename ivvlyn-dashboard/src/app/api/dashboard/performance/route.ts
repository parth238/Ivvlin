import { NextResponse } from "next/server";
import { getUserWithProfile } from "@/lib/auth/getUser";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { mapDbLeadToSalesLead } from "@/lib/salesperson/map-db-lead";
import type { SalesLead } from "@/lib/salesperson/types";
import type { SalespersonOption } from "@/lib/salesperson/performance-report-types";

const LEADS_SELECT =
  "id, lead_id, name, phone, email, score, status, stage, channel, primary_source, sources, created_at, last_contact_at, last_reply_at, bhk_preference, location_preference, budget, loan_required, property_interest, ad_project, primary_project_name, assigned_to, assigned_to_user_id, next_follow_up, message, follow_up_step, primary_salesperson_name";

/** Live performance payload for the logged-in client (SSP, Airen, …). */
export async function GET() {
  const auth = await getUserWithProfile();
  if (!auth?.clientId || auth.role !== "client") {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }

  const db = createServiceRoleClient() ?? (await createSupabaseServerClient());
  if (!db) {
    return NextResponse.json({ ok: false, message: "Supabase not configured" }, { status: 500 });
  }

  const clientId = auth.clientId;

  const [leadsRes, visitsRes, salespeopleRes, clientRes] = await Promise.all([
    db
      .from("leads")
      .select(LEADS_SELECT)
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(2000),
    db
      .from("site_visits")
      .select("lead_id, scheduled_at, status")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(3000),
    db
      .from("salespeople")
      .select("id, full_name, email, profile_id, is_active")
      .eq("client_id", clientId)
      .eq("is_active", true)
      .order("full_name", { ascending: true }),
    db.from("clients").select("business_name, salesperson_name").eq("id", clientId).maybeSingle(),
  ]);

  if (leadsRes.error) {
    return NextResponse.json({ ok: false, message: leadsRes.error.message }, { status: 500 });
  }

  const visitByLead = new Map<string, { lead_id?: string; scheduled_at?: string | null; status?: string | null }>();
  for (const v of visitsRes.data ?? []) {
    const lid = String((v as { lead_id?: string }).lead_id ?? "");
    if (!lid || visitByLead.has(lid)) continue;
    visitByLead.set(lid, v as { lead_id?: string; scheduled_at?: string | null; status?: string | null });
  }

  const leads: SalesLead[] = (leadsRes.data ?? []).map((row) =>
    mapDbLeadToSalesLead(
      row as Record<string, unknown>,
      visitByLead.get(String((row as { lead_id?: string }).lead_id ?? "")),
    ),
  );

  const businessName =
    (clientRes.data as { business_name?: string | null } | null)?.business_name?.trim() || "Team";
  const fallbackSp =
    (clientRes.data as { salesperson_name?: string | null } | null)?.salesperson_name?.trim() || "Sales Team";

  let salespeople: SalespersonOption[] = (salespeopleRes.data ?? []).map((s) => {
    const row = s as { id: string; full_name: string; email?: string | null };
    return {
      id: row.id,
      name: row.full_name,
      email: row.email || "",
      projectName: businessName,
    };
  });

  if (salespeople.length === 0) {
    salespeople = [
      {
        id: "team",
        name: fallbackSp,
        email: "",
        projectName: businessName,
      },
    ];
  }

  return NextResponse.json({
    ok: true,
    clientId,
    businessName,
    salespeople,
    leads,
  });
}
