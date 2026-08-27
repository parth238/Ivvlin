import { RoomServiceClient } from "livekit-server-sdk";
import { NextResponse } from "next/server";
import { isVoiceWorkerRequestAuthorized } from "@/lib/voice/livekit-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = {
  room?: string;
  participantIdentity?: string;
  reason?: string;
};

const text = (value: unknown, max = 200) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** Private worker endpoint: it removes the SIP participant only, never the agent or dashboard monitor. */
export async function POST(req: Request) {
  const rawBody = await req.text();
  if (!isVoiceWorkerRequestAuthorized(req, rawBody)) {
    return NextResponse.json({ ok: false, message: "Unauthorized voice worker." }, { status: 401 });
  }
  const body = JSON.parse(rawBody) as Body;
  const room = text(body.room, 120);
  const participantIdentity = text(body.participantIdentity, 120);
  if (!/^vaani-vobiz-[a-f0-9-]{36}$/i.test(room) || !/^voice-local-[a-f0-9-]{36}$/i.test(participantIdentity)) {
    return NextResponse.json({ ok: false, message: "Invalid local phone-call identity." }, { status: 400 });
  }

  const url = text(process.env.LIVEKIT_API_URL || process.env.LIVEKIT_URL).replace(/^ws/i, "http");
  const apiKey = text(process.env.LIVEKIT_API_KEY);
  const apiSecret = text(process.env.LIVEKIT_API_SECRET);
  if (!url || !apiKey || !apiSecret) return NextResponse.json({ ok: false, message: "LiveKit call control is not configured." }, { status: 503 });

  try {
    const rooms = new RoomServiceClient(url, apiKey, apiSecret);
    await rooms.removeParticipant(room, participantIdentity);
    return NextResponse.json({ ok: true, ended: true });
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 240) : "Could not end the phone call.";
    return NextResponse.json({ ok: false, message }, { status: 502 });
  }
}
