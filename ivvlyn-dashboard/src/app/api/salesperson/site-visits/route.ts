import { NextResponse } from "next/server";
import { getUserWithProfile } from "@/lib/auth/getUser";
import { createSupabaseServerClient } from "@/lib/supabase/server";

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

export async function POST(req: Request) {
  const session = await requireSalespersonSession();
  if ("error" in session) return session.error;
  const { auth, supabase } = session;

  const body = (await req.json().catch(() => null)) as {
    lead_id?: string;
    scheduled_at?: string;
    note?: string;
    status?: string;
  } | null;

  const leadId = String(body?.lead_id ?? "").trim();
  const scheduledAt = String(body?.scheduled_at ?? "").trim();
  if (!leadId || !scheduledAt) {
    return NextResponse.json({ ok: false, message: "lead_id and scheduled_at required" }, { status: 400 });
  }

  const { data: lead } = await supabase
    .from("leads")
    .select("lead_id")
    .eq("client_id", auth.clientId)
    .eq("lead_id", leadId)
    .maybeSingle();
  if (!(lead as { lead_id?: string } | null)?.lead_id) {
    return NextResponse.json({ ok: false, message: "Lead not found" }, { status: 404 });
  }

  const { data, error } = await supabase
    .from("site_visits")
    .insert({
      client_id: auth.clientId,
      lead_id: leadId,
      scheduled_at: scheduledAt,
      status: body?.status || "scheduled",
      feedback: body?.note || null,
    })
    .select("id, lead_id, scheduled_at, status")
    .maybeSingle();

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 500 });

  await supabase
    .from("leads")
    .update({ stage: "site_visit_booked", next_follow_up: scheduledAt })
    .eq("client_id", auth.clientId)
    .eq("lead_id", leadId);

  return NextResponse.json({ ok: true, visit: data });
}

export async function PATCH(req: Request) {
  const session = await requireSalespersonSession();
  if ("error" in session) return session.error;
  const { auth, supabase } = session;

  const body = (await req.json().catch(() => null)) as {
    lead_id?: string;
    scheduled_at?: string;
    status?: string;
  } | null;

  const leadId = String(body?.lead_id ?? "").trim();
  if (!leadId) return NextResponse.json({ ok: false, message: "lead_id required" }, { status: 400 });

  const patch: Record<string, unknown> = {};
  if (body?.scheduled_at) patch.scheduled_at = body.scheduled_at;
  if (body?.status) patch.status = body.status;
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ ok: false, message: "No updates" }, { status: 400 });
  }

  const { data: existing } = await supabase
    .from("site_visits")
    .select("id")
    .eq("client_id", auth.clientId)
    .eq("lead_id", leadId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const visitId = (existing as { id?: string } | null)?.id;
  if (!visitId) return NextResponse.json({ ok: false, message: "Visit not found" }, { status: 404 });

  const { data, error } = await supabase
    .from("site_visits")
    .update(patch)
    .eq("id", visitId)
    .eq("client_id", auth.clientId)
    .select("id, lead_id, scheduled_at, status")
    .maybeSingle();

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 500 });

  if (body?.scheduled_at) {
    await supabase
      .from("leads")
      .update({ next_follow_up: body.scheduled_at, stage: "site_visit_booked" })
      .eq("client_id", auth.clientId)
      .eq("lead_id", leadId);
  }

  return NextResponse.json({ ok: true, visit: data });
}
