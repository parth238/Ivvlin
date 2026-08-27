import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { aggregateVaaniBillingReport, aggregateVaaniMonthlyReport } from "@/lib/reports/aggregate-vaani-monthly";
import { istMonthKey } from "@/lib/site-visits/ist-time";

export async function GET(req: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "Supabase not configured" }, { status: 503 });
  }

  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("client_id, role")
    .eq("id", sessionData.session.user.id)
    .maybeSingle();

  const clientId = (profile as { client_id?: string | null } | null)?.client_id;
  const role = (profile as { role?: string | null } | null)?.role;
  if (!clientId || role !== "client") {
    return NextResponse.json({ ok: false, message: "Forbidden" }, { status: 403 });
  }

  const url = new URL(req.url);
  const currentMonthKey = istMonthKey(new Date());
  const monthParam = url.searchParams.get("month");
  if (url.searchParams.get("billing") === "current" || monthParam === currentMonthKey) {
    const report = await aggregateVaaniBillingReport(supabase, clientId);
    return NextResponse.json({ ok: true, report });
  }
  const monthKey =
    monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : currentMonthKey;

  const report = await aggregateVaaniMonthlyReport(supabase, clientId, monthKey);
  return NextResponse.json({ ok: true, report });
}
