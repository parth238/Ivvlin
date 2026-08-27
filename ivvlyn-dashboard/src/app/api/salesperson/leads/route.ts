import { NextResponse } from "next/server";
import { getUserWithProfile } from "@/lib/auth/getUser";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { mapDbLeadToSalesLead, salesLeadPatchToDb } from "@/lib/salesperson/map-db-lead";
import type { SalesLead } from "@/lib/salesperson/types";

const LEADS_SELECT =
  "id, lead_id, name, phone, email, score, status, stage, channel, primary_source, sources, created_at, last_contact_at, last_reply_at, bhk_preference, location_preference, budget, loan_required, property_interest, ad_project, primary_project_name, assigned_to, assigned_to_user_id, next_follow_up, message, follow_up_step, primary_salesperson_name";

async function requireSalespersonSession() {
  const auth = await getUserWithProfile();
  if (!auth?.clientId || auth.role !== "salesperson") {
    return { error: NextResponse.json({ ok: false, message: "Forbidden" }, { status: 403 }) };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { error: NextResponse.json({ ok: false, message: "Supabase not configured" }, { status: 500 }) };
  }
  return { auth, supabase };
}

export async function GET() {
  const session = await requireSalespersonSession();
  if ("error" in session) return session.error;
  const { auth, supabase } = session;

  const [leadsRes, visitsRes] = await Promise.all([
    supabase
      .from("leads")
      .select(LEADS_SELECT)
      .eq("client_id", auth.clientId)
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("site_visits")
      .select("lead_id, scheduled_at, status")
      .eq("client_id", auth.clientId)
      .order("created_at", { ascending: false })
      .limit(1000),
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
    mapDbLeadToSalesLead(row as Record<string, unknown>, visitByLead.get(String((row as { lead_id?: string }).lead_id ?? ""))),
  );

  return NextResponse.json({
    ok: true,
    clientId: auth.clientId,
    salespersonName: auth.fullName || auth.email || "Salesperson",
    leads,
  });
}

export async function PATCH(req: Request) {
  const session = await requireSalespersonSession();
  if ("error" in session) return session.error;
  const { auth, supabase } = session;

  const body = (await req.json().catch(() => null)) as {
    lead_id?: string;
    patch?: Partial<SalesLead>;
  } | null;

  const leadId = String(body?.lead_id ?? "").trim();
  if (!leadId) return NextResponse.json({ ok: false, message: "lead_id required" }, { status: 400 });
  if (!body?.patch || typeof body.patch !== "object") {
    return NextResponse.json({ ok: false, message: "patch required" }, { status: 400 });
  }

  const dbPatch = salesLeadPatchToDb(body.patch);
  if (Object.keys(dbPatch).length === 0) {
    return NextResponse.json({ ok: false, message: "No updates" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("leads")
    .update(dbPatch)
    .eq("client_id", auth.clientId)
    .eq("lead_id", leadId)
    .select(LEADS_SELECT)
    .maybeSingle();

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ ok: false, message: "Not found" }, { status: 404 });

  return NextResponse.json({
    ok: true,
    lead: mapDbLeadToSalesLead(data as Record<string, unknown>),
  });
}
