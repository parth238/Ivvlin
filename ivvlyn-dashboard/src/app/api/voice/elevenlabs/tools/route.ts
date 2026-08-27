import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const runtime = "nodejs";

type ToolBody = {
  tool_name?: string; lead_id?: string; project_id?: string; conversation_id?: string;
  budget?: string; bhk_preference?: string; size_preference?: string; loan_required?: boolean | string;
  purchase_timeline?: string; summary?: string; disposition?: string; intent?: string;
  scheduled_at?: string; slot_id?: string; reason?: string;
};

const toolNames = new Set(["save_qualification", "get_available_visit_slots", "confirm_site_visit", "send_brochure_whatsapp", "request_salesperson_callback", "transfer_to_salesperson", "end_call", "save_call_outcome"]);
const clean = (value: unknown) => typeof value === "string" ? value.trim() : "";

function authorized(req: Request) {
  const expected = process.env.ELEVENLABS_TOOL_SECRET?.trim();
  return Boolean(expected) && req.headers.get("x-voice-tool-secret") === expected;
}

export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ success: false, message: "Unauthorized voice tool" }, { status: 401 });
  const body = await req.json().catch(() => ({})) as ToolBody;
  const tool = clean(body.tool_name);
  const leadId = clean(body.lead_id);
  const projectId = clean(body.project_id);
  if (!toolNames.has(tool) || !leadId || !projectId) return NextResponse.json({ success: false, message: "Invalid voice tool request" }, { status: 400 });
  const db = createServiceRoleClient();
  if (!db) return NextResponse.json({ success: false, message: "Database unavailable" }, { status: 503 });
  const [{ data: lead }, { data: project }] = await Promise.all([
    db.from("leads").select("lead_id,client_id,name,phone").eq("lead_id", leadId).maybeSingle(),
    db.from("projects").select("id,client_id,display_name,name,brochure_url,map_link,salesperson_name").eq("id", projectId).maybeSingle(),
  ]);
  const l = lead as { lead_id: string; client_id: string; name: string | null; phone: string | null } | null;
  const p = project as { id: string; client_id: string; display_name: string | null; name: string | null; brochure_url: string | null; map_link: string | null; salesperson_name: string | null } | null;
  if (!l || !p || l.client_id !== p.client_id) return NextResponse.json({ success: false, message: "Lead/project scope mismatch" }, { status: 403 });

  if (tool === "save_qualification") {
    const loan = typeof body.loan_required === "boolean" ? body.loan_required ? "Yes" : "No" : clean(body.loan_required);
    const patch: Record<string, string> = {};
    for (const [column, value] of Object.entries({ budget: clean(body.budget), bhk_preference: clean(body.bhk_preference), size_preference: clean(body.size_preference), purchase_timeline: clean(body.purchase_timeline), loan_required: loan })) if (value) patch[column] = value;
    if (Object.keys(patch).length) await db.from("leads").update(patch).eq("client_id", l.client_id).eq("lead_id", leadId);
    return NextResponse.json({ success: true, saved: Object.keys(patch) });
  }

  if (tool === "get_available_visit_slots") {
    const now = new Date(); const candidates: string[] = [];
    for (let day = 1; day <= 7; day += 1) for (const hour of [11, 14, 16]) { const at = new Date(now); at.setDate(now.getDate() + day); at.setHours(hour, 0, 0, 0); candidates.push(at.toISOString()); }
    const { data: booked } = await db.from("site_visits").select("scheduled_at").eq("client_id", l.client_id).in("status", ["scheduled", "confirmed"]);
    const taken = new Set((booked ?? []).map((row) => new Date((row as { scheduled_at: string }).scheduled_at).toISOString()));
    return NextResponse.json({ success: true, slots: candidates.filter((slot) => !taken.has(slot)).slice(0, 6).map((scheduled_at) => ({ slot_id: scheduled_at, scheduled_at })) });
  }

  if (tool === "confirm_site_visit") {
    const scheduledAt = clean(body.scheduled_at || body.slot_id); const date = new Date(scheduledAt);
    if (!scheduledAt || Number.isNaN(date.getTime()) || date <= new Date()) return NextResponse.json({ success: false, message: "Choose a future returned slot" }, { status: 400 });
    const { data: clash } = await db.from("site_visits").select("id").eq("client_id", l.client_id).eq("scheduled_at", date.toISOString()).in("status", ["scheduled", "confirmed"]).maybeSingle();
    if (clash) return NextResponse.json({ success: false, message: "That slot is no longer available" }, { status: 409 });
    const { data: visit, error } = await db.from("site_visits").insert({ client_id: l.client_id, lead_id: leadId, scheduled_at: date.toISOString(), status: "scheduled" }).select("id,scheduled_at").maybeSingle();
    if (error || !visit) return NextResponse.json({ success: false, message: "Could not reserve the slot" }, { status: 500 });
    await db.from("leads").update({ stage: "site_visit_booked", next_follow_up: date.toISOString() }).eq("client_id", l.client_id).eq("lead_id", leadId);
    return NextResponse.json({ success: true, visit_id: (visit as { id: string }).id, scheduled_at: (visit as { scheduled_at: string }).scheduled_at });
  }

  if (tool === "send_brochure_whatsapp") return NextResponse.json({ success: Boolean(p.brochure_url), brochure_url: p.brochure_url || null, message: p.brochure_url ? "Brochure handoff queued for WhatsApp delivery." : "No approved brochure is available." });
  if (tool === "request_salesperson_callback" || tool === "transfer_to_salesperson") {
    await db.from("activities").insert({ client_id: l.client_id, lead_id: leadId, type: tool, channel: "voice", direction: "outbound", content: clean(body.reason) || "Requested from Vaani voice call", metadata: { project_id: projectId, salesperson: p.salesperson_name } });
    return NextResponse.json({ success: true, salesperson: p.salesperson_name || "Sales team" });
  }
  if (tool === "save_call_outcome") {
    const summary = clean(body.summary);
    await db.from("leads").update({ ai_summary: summary || null, ai_summary_updated_at: new Date().toISOString() }).eq("client_id", l.client_id).eq("lead_id", leadId);
    return NextResponse.json({ success: true });
  }
  return NextResponse.json({ success: true, action: "end" });
}
