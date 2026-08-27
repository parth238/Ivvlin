import { AccessToken, AgentDispatchClient, LiveKitAPI } from "livekit-server-sdk";
import { NextResponse } from "next/server";
import { getClientProfileForUser } from "@/lib/inbox/assert-client-lead";
import {
  type VoiceLead,
  type VoiceSessionRow,
  voiceSessionMetadata,
} from "@/lib/voice/livekit-session";
import { issueVobizCallControlToken } from "@/lib/voice/vobiz-call-control";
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

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const normalizeE164 = (value: unknown) => {
  let phone = text(value).replace(/[\s().-]/g, "");
  if (!phone) return "";
  if (/^\d{10}$/.test(phone)) phone = `+91${phone}`;
  else if (/^91\d{10}$/.test(phone)) phone = `+${phone}`;
  else if (/^0\d{10}$/.test(phone)) phone = `+91${phone.slice(1)}`;
  else if (!phone.startsWith("+")) phone = `+${phone}`;
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : "";
};

type Body = {
  projectId?: string;
  projectName?: string;
  confirm?: boolean;
  customPhone?: string;
  customName?: string;
  clientId?: string;
};

/** Places a billable Vobiz call and stores its test lead/transcript in Supabase. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Body | null;
  const phone = normalizeE164(body?.customPhone);
  const contactName = text(body?.customName).slice(0, 120);
  const requestedClientId = text(body?.clientId) || null;
  const livekitUrl = text(process.env.LIVEKIT_URL);
  const apiKey = text(process.env.LIVEKIT_API_KEY);
  const apiSecret = text(process.env.LIVEKIT_API_SECRET);
  const trunkId = text(process.env.LIVEKIT_SIP_OUTBOUND_TRUNK_ID);
  const fromNumber = normalizeE164(process.env.VOBIZ_NUMBER);
  const agentName = text(process.env.LIVEKIT_RUMIK_AGENT_NAME) || text(process.env.LIVEKIT_AGENT_NAME) || "vaani-voice";

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ message: "Server error." }, { status: 500 });
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ message: "Sign in to a client workspace first." }, { status: 401 });
  const profile = await getClientProfileForUser(supabase, userData.user.id, {
    allowAdminClientId: requestedClientId,
  });
  if ("error" in profile) return NextResponse.json({ message: profile.error }, { status: profile.status });
  if (profile.clientId !== VAANI_TEST_CLIENT_ID) {
    return NextResponse.json({ message: "This voice campaign is restricted to the Aakash Greens test workspace." }, { status: 403 });
  }

  if (!body?.confirm) return NextResponse.json({ message: "Explicit confirmation is required before placing a billable call." }, { status: 400 });
  if (!contactName || !phone) return NextResponse.json({ message: "Enter the contact name and E.164 phone number." }, { status: 400 });
  
  const missingEnv = [
    !livekitUrl && "LIVEKIT_URL",
    !apiKey && "LIVEKIT_API_KEY",
    !apiSecret && "LIVEKIT_API_SECRET",
    !trunkId && "LIVEKIT_SIP_OUTBOUND_TRUNK_ID",
    !fromNumber && "VOBIZ_NUMBER",
  ].filter(Boolean);

  if (missingEnv.length > 0) {
    return NextResponse.json({
      message: `LiveKit/Vobiz SIP runtime is not fully configured. Missing: ${missingEnv.join(", ")}`,
    }, { status: 503 });
  }

  const db = createServiceRoleClient();
  if (!db) return NextResponse.json({ message: "Supabase service role is not configured." }, { status: 503 });
  const { project, error: projectError } = await loadVaaniTestProject(db);
  if (!project) return NextResponse.json({ message: projectError || "Aakash Greens project could not be loaded." }, { status: 503 });
  const room = `vaani-vobiz-${crypto.randomUUID()}`;
  const pendingId = `pending-${crypto.randomUUID()}`;
  const lead: VoiceLead = {
    id: pendingId,
    lead_id: pendingId,
    name: contactName,
    phone,
    primary_project_id: project.id,
    budget: null,
    bhk_preference: null,
    loan_required: null,
    purchase_timeline: null,
    ai_summary: null,
  };
  const { id: voiceCallId, error: callError } = await createVaaniTestVoiceCall(db, {
    contactName,
    phone,
    project,
    room,
    transport: "phone",
  });
  if (!voiceCallId) return NextResponse.json({ message: callError || "Could not create the transcript record." }, { status: 500 });
  const session: VoiceSessionRow = {
    id: `local-${crypto.randomUUID()}`,
    client_id: VAANI_TEST_CLIENT_ID,
    project_id: project.id,
    lead_uuid: lead.id,
    lead_id: lead.lead_id,
    mode: "lead",
    transport: "phone",
    display_name: contactName,
    livekit_room: room,
    status: "active",
  };
  const phoneParticipantIdentity = `voice-${session.id}`;
  const metadata = JSON.stringify(voiceSessionMetadata({
    session,
    clientName: VAANI_TEST_BUSINESS_NAME,
    project,
    lead,
    voiceCallId,
    persistence: "test_tables",
    includeProjectFacts: true,
    sipParticipantIdentity: phoneParticipantIdentity,
  }));
  const apiUrl = (text(process.env.LIVEKIT_API_URL) || livekitUrl).replace(/^ws/i, "http");

  try {
    await new AgentDispatchClient(apiUrl, apiKey, apiSecret).createDispatch(room, agentName, { metadata });
    const api = new LiveKitAPI({ host: livekitUrl, apiKey, secret: apiSecret });
    const participant = await api.sip.createSipParticipant(trunkId, phone, room, {
      // Vobiz requires a provisioned caller ID. Do not leave this to provider
      // defaults: an empty SIP From header can be accepted by LiveKit yet be
      // rejected or immediately terminated by the outbound carrier.
      fromNumber,
      participantIdentity: phoneParticipantIdentity,
      participantName: contactName,
      participantMetadata: metadata,
      ringingTimeout: 45,
      waitUntilAnswered: false,
    });
    await db
      .from("voice_calls")
      .update({ provider_call_id: participant.sipCallId || room })
      .eq("id", voiceCallId)
      .eq("client_id", VAANI_TEST_CLIENT_ID);
    const monitorToken = new AccessToken(apiKey, apiSecret, {
      identity: `voice-monitor-${userData.user.id}-${crypto.randomUUID()}`,
      metadata,
    });
    monitorToken.addGrant({ room, roomJoin: true, canPublish: false, canSubscribe: true, canPublishData: false });
    return NextResponse.json({
      ok: true,
      url: livekitUrl,
      room,
      sessionId: session.id,
      voiceCallId,
      token: await monitorToken.toJwt(),
      participantIdentity: phoneParticipantIdentity,
      sipCallId: participant.sipCallId || null,
      callControlToken: issueVobizCallControlToken({
        clientId: profile.clientId,
        room,
        participantIdentity: phoneParticipantIdentity,
      }),
      persistence: "test_tables",
    });
  } catch (error) {
    console.error("LiveKit Vobiz outbound call failed", error);
    await db.from("voice_calls").update({ status: "failed", ended_at: new Date().toISOString() }).eq("id", voiceCallId);
    const sipError = error as { sipCode?: number; sipReason?: string; code?: string; message?: string };
    const sipCode = Number.isInteger(sipError.sipCode) ? sipError.sipCode : null;
    const sipReason = text(sipError.sipReason).slice(0, 240) || null;
    const reason = sipReason || text(sipError.message).slice(0, 240) || "The provider rejected the outbound SIP call.";
    return NextResponse.json({
      message: sipCode ? `Vobiz SIP call rejected (${sipCode}): ${reason}` : `Vobiz call could not start: ${reason}`,
      sipCode,
      sipReason,
    }, { status: 502 });
  }
}
