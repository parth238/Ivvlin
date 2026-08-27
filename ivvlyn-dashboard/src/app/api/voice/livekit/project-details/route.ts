import { NextResponse } from "next/server";
import { buildProjectFacts, isVoiceWorkerRequestAuthorized } from "@/lib/voice/livekit-session";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { loadVaaniTestProject, VAANI_TEST_CLIENT_ID } from "@/lib/voice/test-persistence";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Returns the one fixed project's approved facts only when Vaani asks for them. */
export async function POST(req: Request) {
  const rawBody = await req.text();
  if (!isVoiceWorkerRequestAuthorized(req, rawBody)) {
    return NextResponse.json({ ok: false, message: "Unauthorized voice worker." }, { status: 401 });
  }
  let body: { clientId?: string; projectId?: string };
  try {
    body = JSON.parse(rawBody) as { clientId?: string; projectId?: string };
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid JSON." }, { status: 400 });
  }
  if (body.clientId?.trim() !== VAANI_TEST_CLIENT_ID || !body.projectId?.trim()) {
    return NextResponse.json({ ok: false, message: "Invalid fixed-project request." }, { status: 400 });
  }
  const db = createServiceRoleClient();
  if (!db) return NextResponse.json({ ok: false, message: "Database unavailable." }, { status: 503 });
  const { project, error } = await loadVaaniTestProject(db);
  if (!project || project.id !== body.projectId.trim()) {
    return NextResponse.json({ ok: false, message: error || "Approved project not found." }, { status: 404 });
  }
  return NextResponse.json({
    ok: true,
    project: project.display_name || project.name || "Aakash Greens",
    approved_facts: buildProjectFacts(project),
  });
}
