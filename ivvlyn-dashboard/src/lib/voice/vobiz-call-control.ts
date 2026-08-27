import { createHmac, timingSafeEqual } from "node:crypto";

const purpose = "vaani-vobiz-hangup";

function secret(): string {
  return process.env.VOICE_WORKER_SESSION_SECRET?.trim() || "";
}

function signedValue(clientId: string, room: string, participantIdentity: string, expiresAt: number): string {
  return `${purpose}.${clientId}.${room}.${participantIdentity}.${expiresAt}`;
}

/** Issues a short-lived, call-specific control token for the authenticated dashboard. */
export function issueVobizCallControlToken(input: {
  clientId: string;
  room: string;
  participantIdentity: string;
}): string | null {
  const key = secret();
  if (!key) return null;
  const expiresAt = Date.now() + 2 * 60 * 60 * 1000;
  const signature = createHmac("sha256", key)
    .update(signedValue(input.clientId, input.room, input.participantIdentity, expiresAt))
    .digest("hex");
  return `${expiresAt}.${signature}`;
}

/** Validates that a dashboard can end only the local SIP participant it created. */
export function verifyVobizCallControlToken(input: {
  clientId: string;
  room: string;
  participantIdentity: string;
  token: string;
}): boolean {
  const key = secret();
  const [expiresRaw, supplied] = input.token.split(".");
  const expiresAt = Number(expiresRaw);
  if (!key || !supplied || !Number.isSafeInteger(expiresAt) || expiresAt < Date.now() || expiresAt > Date.now() + 2 * 60 * 60 * 1000) return false;
  const expected = createHmac("sha256", key)
    .update(signedValue(input.clientId, input.room, input.participantIdentity, expiresAt))
    .digest("hex");
  return supplied.length === expected.length && timingSafeEqual(Buffer.from(supplied, "utf8"), Buffer.from(expected, "utf8"));
}
