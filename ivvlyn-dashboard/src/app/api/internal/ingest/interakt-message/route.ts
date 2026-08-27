import { NextResponse } from "next/server";
import { assertInternalIngestSecret } from "@/lib/messaging/assert-internal-ingest";
import {
  insertLeadMessage,
  parseInteraktWebhookMessage,
  resolveLeadUuidByPhone,
} from "@/lib/messaging/log-lead-message";
import {
  resolveClientIdFromInteraktSecret,
  resolveClientIdFromWaNumber,
} from "@/lib/integrations/client-integrations";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

/**
 * Log Interakt webhook messages (chatbot + customer + API) into `public.messages`.
 * n8n calls this in parallel from Webhook - Interakt Inbound (fast ack path).
 *
 * Body: raw Interakt webhook JSON `{ type, data }` OR pre-parsed:
 * `{ client_id, phone, message_body, direction, sender_type, provider_message_id, created_at }`
 */
export async function POST(req: Request) {
  const deny = assertInternalIngestSecret(req);
  if (deny) return deny;

  const svc = createServiceRoleClient();
  if (!svc) {
    return NextResponse.json({ ok: false, message: "Service role not configured" }, { status: 503 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid JSON" }, { status: 400 });
  }

  let clientId =
    typeof body.client_id === "string" && body.client_id.trim() ? body.client_id.trim() : "";

  // Prefer explicit client_id; else resolve from webhook secret / WA number in Supabase.
  if (!clientId) {
    const webhookSecret =
      (typeof body.interakt_webhook_secret === "string" && body.interakt_webhook_secret.trim()) ||
      (typeof body.webhook_secret === "string" && body.webhook_secret.trim()) ||
      req.headers.get("x-interakt-webhook-secret") ||
      "";
    if (webhookSecret) {
      clientId = (await resolveClientIdFromInteraktSecret(svc, webhookSecret)) || "";
    }
  }

  let phone = typeof body.phone === "string" ? body.phone.trim() : "";
  let message_body = typeof body.message_body === "string" ? body.message_body.trim() : "";
  let direction: "inbound" | "outbound" | null =
    body.direction === "inbound" ? "inbound" : body.direction === "outbound" ? "outbound" : null;
  let sender_type = typeof body.sender_type === "string" ? body.sender_type.trim() : "";
  let provider_message_id =
    typeof body.provider_message_id === "string" ? body.provider_message_id.trim() : undefined;
  let created_at = typeof body.created_at === "string" ? body.created_at : undefined;
  let interakt_type = typeof body.interakt_type === "string" ? body.interakt_type : undefined;

  if (!message_body && body.type) {
    const parsed = parseInteraktWebhookMessage(body);
    if (parsed.skip) {
      return NextResponse.json({ ok: true, skipped: true, reason: parsed.reason, interakt_type: parsed.interakt_type });
    }
    phone = parsed.phone ?? "";
    message_body = parsed.message_body ?? "";
    direction = parsed.direction ?? null;
    sender_type = parsed.sender_type ?? "";
    provider_message_id = parsed.provider_message_id;
    created_at = parsed.created_at;
    interakt_type = parsed.interakt_type;
  }

  if (!clientId && phone) {
    clientId = (await resolveClientIdFromWaNumber(svc, phone)) || "";
  }

  // Legacy SSP n8n may omit client_id — env fallback only, never a hardcoded tenant.
  if (!clientId) {
    clientId = process.env.SSP_CLIENT_ID?.trim() || "";
  }

  if (!clientId) {
    return NextResponse.json(
      { ok: false, message: "client_id required (pass body.client_id or resolve via Interakt webhook secret / WA number)" },
      { status: 400 },
    );
  }

  if (!phone || !message_body || !direction || !sender_type) {
    return NextResponse.json({ ok: false, message: "phone, message_body, direction, sender_type required" }, { status: 400 });
  }

  const lead = await resolveLeadUuidByPhone(svc, clientId, phone);
  if (!lead) {
    // New leads: n8n may still be persisting — brief retry before giving up.
    for (const delayMs of [1500, 3000]) {
      await new Promise((r) => setTimeout(r, delayMs));
      const retry = await resolveLeadUuidByPhone(svc, clientId, phone);
      if (retry) {
        const result = await insertLeadMessage(svc, {
          leadUuid: retry.lead_uuid,
          message_body,
          direction: direction as "inbound" | "outbound",
          sender_type,
          provider_message_id,
          created_at,
        });
        if (!result.ok && !result.duplicate) {
          return NextResponse.json({ ok: false, message: result.error ?? "insert_failed" }, { status: 500 });
        }
        return NextResponse.json({
          ok: true,
          duplicate: result.duplicate ?? false,
          message_id: result.id,
          lead_id: retry.lead_id,
          interakt_type,
          retried: true,
        });
      }
    }
    return NextResponse.json({ ok: true, skipped: true, reason: "lead_not_found", phone });
  }

  const resolvedDirection: "inbound" | "outbound" = direction;

  const result = await insertLeadMessage(svc, {
    leadUuid: lead.lead_uuid,
    message_body,
    direction: resolvedDirection,
    sender_type,
    provider_message_id,
    created_at,
  });

  if (!result.ok && !result.duplicate) {
    return NextResponse.json({ ok: false, message: result.error ?? "insert_failed" }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    duplicate: result.duplicate ?? false,
    message_id: result.id,
    lead_id: lead.lead_id,
    interakt_type,
  });
}
