import { NextResponse } from "next/server";
import { getUserWithProfile } from "@/lib/auth/getUser";

export const runtime = "nodejs";

/** Secure turn transcription fallback while the production WebSocket bridge is deployed. */
export async function POST(req: Request) {
  const auth = await getUserWithProfile();
  const key = process.env.DEEPGRAM_API_KEY?.trim();
  if (!auth?.clientId) return NextResponse.json({ message: "Sign in to a client workspace first." }, { status: 401 });
  if (!key) return NextResponse.json({ message: "DEEPGRAM_API_KEY is not configured." }, { status: 503 });
  const audio = await req.arrayBuffer();
  if (!audio.byteLength || audio.byteLength > 15 * 1024 * 1024) return NextResponse.json({ message: "Audio is empty or too long. Keep each turn under a minute." }, { status: 400 });
  const contentType = req.headers.get("content-type") || "audio/webm";
  const upstream = await fetch("https://api.deepgram.com/v1/listen?model=nova-3&language=hi&smart_format=true", {
    method: "POST", headers: { Authorization: `Token ${key}`, "Content-Type": contentType }, body: audio, cache: "no-store",
  });
  const body = await upstream.json().catch(() => ({})) as { results?: { channels?: Array<{ alternatives?: Array<{ transcript?: string }> }> }; err_msg?: string };
  if (!upstream.ok) return NextResponse.json({ message: body.err_msg || "Deepgram could not transcribe this recording." }, { status: 502 });
  const transcript = body.results?.channels?.[0]?.alternatives?.[0]?.transcript?.trim() || "";
  return NextResponse.json({ transcript });
}
