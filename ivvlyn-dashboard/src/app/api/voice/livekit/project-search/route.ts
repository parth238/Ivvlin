import { NextResponse } from "next/server";
import { isVoiceWorkerRequestAuthorized } from "@/lib/voice/livekit-session";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** HMAC-authenticated, tenant-scoped project lookup for the LiveKit worker. */
export async function POST(req: Request) {
  const rawBody = await req.text();
  if (!isVoiceWorkerRequestAuthorized(req, rawBody)) return NextResponse.json({ projects: [], message: "Unauthorized voice worker." }, { status: 401 });
  let body: { clientId?: string; query?: string };
  try {
    body = JSON.parse(rawBody) as { clientId?: string; query?: string };
  } catch {
    return NextResponse.json({ projects: [], message: "Invalid JSON." }, { status: 400 });
  }
  const clientId = String(body.clientId ?? "").trim();
  const query = String(body.query ?? "").trim().slice(0, 120);
  if (!clientId || !query) return NextResponse.json({ projects: [], message: "clientId and query are required." }, { status: 400 });
  const db = createServiceRoleClient();
  if (!db) return NextResponse.json({ projects: [], message: "Database unavailable." }, { status: 503 });
  const pattern = `%${query.replace(/[%_]/g, "")}%`;
  const { data, error } = await db
    .from("projects")
    .select("id,name,display_name,location_text,configurations,price_range_display,voice_context")
    .eq("client_id", clientId)
    .eq("is_active", true)
    .or(`name.ilike.${pattern},display_name.ilike.${pattern},location_text.ilike.${pattern}`)
    .limit(5);
  if (error) return NextResponse.json({ projects: [], message: error.message }, { status: 500 });
  return NextResponse.json({
    projects: (data ?? []).map((row) => {
      const project = row as Record<string, string | null>;
      return {
        id: project.id,
        name: project.display_name || project.name,
        location: project.location_text || null,
        configurations: project.configurations || null,
        price_status: project.price_range_display || null,
        approved_facts: project.voice_context || null,
      };
    }),
  });
}
