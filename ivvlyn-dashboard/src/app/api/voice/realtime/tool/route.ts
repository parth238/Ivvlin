import { NextResponse } from "next/server";
import { getUserWithProfile } from "@/lib/auth/getUser";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

const allowed = new Set(["get_project_details", "get_current_pricing_status"]);

export async function POST(req: Request) {
  const auth = await getUserWithProfile();
  const body = await req.json().catch(() => ({})) as { projectId?: string; toolName?: string };
  if (!auth?.clientId) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  if (!body.projectId || !body.toolName || !allowed.has(body.toolName)) return NextResponse.json({ ok: false, error: "Invalid tool request" }, { status: 400 });
  const svc = createServiceRoleClient();
  if (!svc) return NextResponse.json({ ok: false, error: "Database unavailable" }, { status: 503 });
  const { data, error } = await svc.from("projects").select("display_name,location_text,description,configurations,possession_date,price_range_display,brochure_url,map_link,video_url,salesperson_name").eq("client_id", auth.clientId).eq("id", body.projectId).maybeSingle();
  if (error || !data) return NextResponse.json({ ok: false, error: "Project not found" }, { status: 404 });
  const p = data as Record<string, string | null>;
  if (body.toolName === "get_current_pricing_status") {
    return NextResponse.json({ ok: true, pricing_status: p.price_range_display || "Pricing must be confirmed by the sales advisor.", rule: "Never infer a numeric price or availability. Offer a callback or visit for current unit-specific information." });
  }
  return NextResponse.json({ ok: true, verified_project_facts: p, rule: "Use only these facts. If a requested fact is absent, say the advisor will confirm it." });
}
