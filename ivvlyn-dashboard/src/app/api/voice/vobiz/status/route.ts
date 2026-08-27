import { RoomServiceClient } from "livekit-server-sdk";
import { NextResponse } from "next/server";
import { getClientProfileForUser } from "@/lib/inbox/assert-client-lead";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { verifyVobizCallControlToken } from "@/lib/voice/vobiz-call-control";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = {
  room?: string;
  participantIdentity?: string;
  controlToken?: string;
  clientId?: string;
};

const text = (value: unknown, max = 240) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** Returns the real SIP-leg state without persisting a transcript or lead. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Body | null;
  const room = text(body?.room, 120);
  const participantIdentity = text(body?.participantIdentity, 120);
  const controlToken = text(body?.controlToken, 180);
  if (!/^vaani-vobiz-[a-f0-9-]{36}$/i.test(room) || !/^voice-local-[a-f0-9-]{36}$/i.test(participantIdentity) || !controlToken) {
    return NextResponse.json({ message: "Invalid local phone-call status request." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ message: "Server error." }, { status: 500 });
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ message: "Sign in to a client workspace first." }, { status: 401 });
  const profile = await getClientProfileForUser(supabase, userData.user.id, { allowAdminClientId: text(body?.clientId, 100) || null });
  if ("error" in profile) return NextResponse.json({ message: profile.error }, { status: profile.status });
  if (!verifyVobizCallControlToken({ clientId: profile.clientId, room, participantIdentity, token: controlToken })) {
    return NextResponse.json({ message: "This call-control link has expired or is invalid." }, { status: 403 });
  }

  const url = text(process.env.LIVEKIT_API_URL || process.env.LIVEKIT_URL).replace(/^ws/i, "http");
  const apiKey = text(process.env.LIVEKIT_API_KEY);
  const apiSecret = text(process.env.LIVEKIT_API_SECRET);
  if (!url || !apiKey || !apiSecret) return NextResponse.json({ message: "LiveKit call control is not configured." }, { status: 503 });
  try {
    const rooms = new RoomServiceClient(url, apiKey, apiSecret);
    const participants = await rooms.listParticipants(room);
    const sipParticipant = participants.find((participant) => participant.identity === participantIdentity);
    return NextResponse.json({ ok: true, active: Boolean(sipParticipant) });
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 240) : "Could not check the phone call.";
    return NextResponse.json({ message }, { status: 502 });
  }
}
