import { AccessToken, AgentDispatchClient } from "livekit-server-sdk";
import { NextResponse } from "next/server";
import { getClientProfileForUser } from "@/lib/inbox/assert-client-lead";
import {
  type VoiceLead,
  type VoiceSessionRow,
  voiceSessionMetadata,
} from "@/lib/voice/livekit-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  createVaaniTestVoiceCall,
  loadVaaniTestProject,
  VAANI_TEST_BUSINESS_NAME,
  VAANI_TEST_CLIENT_ID,
} from "@/lib/voice/test-persistence";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = {
  projectId?: string;
  projectName?: string;
  leadName?: string;
  leadPhone?: string;
  clientId?: string;
};

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** Creates a tenant-scoped browser token and dispatches the Vaani LiveKit job. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Body | null;
  const leadName = text(body?.leadName).slice(0, 120);
  const leadPhone = text(body?.leadPhone);
  const requestedClientId = text(body?.clientId) || null;
  const url = process.env.LIVEKIT_URL?.trim();
  const apiKey = process.env.LIVEKIT_API_KEY?.trim();
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();
  const agentName = process.env.LIVEKIT_RUMIK_AGENT_NAME?.trim() || process.env.LIVEKIT_AGENT_NAME?.trim() || "vaani-voice";

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ message: "Server error." }, { status: 500 });
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ message: "Sign in first." }, { status: 401 });

  const profile = await getClientProfileForUser(supabase, userData.user.id, {
    allowAdminClientId: requestedClientId,
  });
  if ("error" in profile) return NextResponse.json({ message: profile.error }, { status: profile.status });
  if (profile.clientId !== VAANI_TEST_CLIENT_ID) {
    return NextResponse.json({ message: "This voice campaign is restricted to the Aakash Greens test workspace." }, { status: 403 });
  }
  if (!leadName) return NextResponse.json({ message: "Enter the contact name." }, { status: 400 });
  if (!leadPhone) return NextResponse.json({ message: "Enter the contact phone in E.164 format." }, { status: 400 });
  if (!url || !apiKey || !apiSecret) return NextResponse.json({ message: "LiveKit transport is not fully configured." }, { status: 503 });

  const db = createServiceRoleClient();
  if (!db) return NextResponse.json({ message: "Supabase service role is not configured." }, { status: 503 });
  const { project, error: projectError } = await loadVaaniTestProject(db);
  if (!project) return NextResponse.json({ message: projectError || "Aakash Greens project could not be loaded." }, { status: 503 });
  const room = `vaani-${crypto.randomUUID()}`;
  const pendingId = `pending-${crypto.randomUUID()}`;
  const lead: VoiceLead = {
    id: pendingId,
    lead_id: pendingId,
    name: leadName,
    phone: leadPhone,
    primary_project_id: project.id,
    budget: null,
    bhk_preference: null,
    loan_required: null,
    purchase_timeline: null,
    ai_summary: null,
  };
  const { id: voiceCallId, error: callError } = await createVaaniTestVoiceCall(db, {
    contactName: leadName,
    phone: leadPhone,
    project,
    room,
    transport: "browser",
  });
  if (!voiceCallId) return NextResponse.json({ message: callError || "Could not create the transcript record." }, { status: 500 });
  const displayName = lead.name?.trim() || "Voice lead";
  const session: VoiceSessionRow = {
    id: `local-${crypto.randomUUID()}`,
    client_id: VAANI_TEST_CLIENT_ID,
    project_id: project.id,
    lead_uuid: lead.id,
    lead_id: lead.lead_id,
    mode: "lead",
    transport: "browser",
    display_name: displayName,
    livekit_room: room,
    status: "active",
  };

  const metadata = JSON.stringify(
    voiceSessionMetadata({
      session,
      clientName: VAANI_TEST_BUSINESS_NAME,
      project,
      lead,
      voiceCallId,
      persistence: "test_tables",
      includeProjectFacts: true,
    }),
  );

  try {
    const apiUrl = (process.env.LIVEKIT_API_URL?.trim() || url).replace(/^ws/i, "http");
    await new AgentDispatchClient(apiUrl, apiKey, apiSecret).createDispatch(room, agentName, { metadata });
  } catch (error) {
    console.error("LiveKit agent dispatch failed", error);
    await db.from("voice_calls").update({ status: "failed", ended_at: new Date().toISOString() }).eq("id", voiceCallId);
    return NextResponse.json({ message: "Vaani's LiveKit agent is unavailable." }, { status: 503 });
  }

  const token = new AccessToken(apiKey, apiSecret, {
    identity: `web-${userData.user.id || crypto.randomUUID()}`,
    metadata,
  });
  token.addGrant({ room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true });
  return NextResponse.json({
    url,
    room,
    sessionId: session.id,
    voiceCallId,
    leadId: lead.lead_id,
    leadName: lead.name,
    persistence: "test_tables",
    token: await token.toJwt(),
  });
}
