import { createHmac } from "crypto";
import { NextResponse } from "next/server";
import { getUserWithProfile } from "@/lib/auth/getUser";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const runtime = "nodejs";

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** Creates a one-minute, scoped credential for the separate persistent voice worker. */
export async function POST(req: Request) {
  const auth = await getUserWithProfile();
  const secret = process.env.VOICE_WORKER_SESSION_SECRET?.trim();
  const body = await req.json().catch(() => null) as { projectId?: string; leadId?: string } | null;
  const projectId = body?.projectId?.trim();
  const leadId = body?.leadId?.trim() || null;
  if (!auth?.clientId) return NextResponse.json({ message: "Sign in to a client workspace first." }, { status: 401 });
  if (!secret) return NextResponse.json({ message: "VOICE_WORKER_SESSION_SECRET is not configured." }, { status: 503 });
  if (!projectId) return NextResponse.json({ message: "Choose a project first." }, { status: 400 });
  const db = createServiceRoleClient();
  if (!db) return NextResponse.json({ message: "Database unavailable." }, { status: 503 });
  const { data: project } = await db.from("projects").select("id").eq("id", projectId).eq("client_id", auth.clientId).eq("is_active", true).maybeSingle();
  if (!project) return NextResponse.json({ message: "Active project not found in this workspace." }, { status: 404 });
  if (leadId) {
    const { data: lead } = await db.from("leads").select("lead_id,primary_project_id").eq("client_id", auth.clientId).eq("lead_id", leadId).maybeSingle();
    if (!lead) return NextResponse.json({ message: "Lead not found in this workspace." }, { status: 404 });
    if (lead.primary_project_id && lead.primary_project_id !== projectId) return NextResponse.json({ message: "Lead is locked to a different project." }, { status: 409 });
  }
  const payload = encode({ clientId: auth.clientId, projectId, leadId, exp: Math.floor(Date.now() / 1000) + 60 });
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return NextResponse.json({ token: `${payload}.${signature}`, workerUrl: process.env.NEXT_PUBLIC_VOICE_WORKER_URL?.trim() || "ws://localhost:3001/voice" });
}
