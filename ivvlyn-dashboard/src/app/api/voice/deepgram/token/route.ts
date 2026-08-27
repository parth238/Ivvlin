import { NextResponse } from "next/server";
import { getUserWithProfile } from "@/lib/auth/getUser";

/** A short-lived browser credential. The permanent Deepgram key never leaves the server. */
export async function POST() {
  const auth = await getUserWithProfile();
  const key = process.env.DEEPGRAM_API_KEY?.trim();
  if (!auth?.clientId) return NextResponse.json({ message: "Sign in to a client workspace first." }, { status: 401 });
  if (!key) return NextResponse.json({ message: "DEEPGRAM_API_KEY is not configured." }, { status: 503 });

  const upstream = await fetch("https://api.deepgram.com/v1/auth/grant", {
    method: "POST",
    headers: { Authorization: `Token ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ttl_seconds: 60 }),
    cache: "no-store",
  });
  const body = await upstream.json().catch(() => ({})) as { access_token?: string; expires_in?: number; err_msg?: string };
  if (!upstream.ok || !body.access_token) return NextResponse.json({ message: body.err_msg || "Could not create a Deepgram session token." }, { status: 502 });
  return NextResponse.json({ token: body.access_token, expiresIn: body.expires_in ?? 30 });
}
