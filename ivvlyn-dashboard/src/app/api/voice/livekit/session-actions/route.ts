import { NextResponse } from "next/server";
import { appendRescheduleHistory } from "@/lib/site-visits/reschedule-history";
import { isVoiceWorkerRequestAuthorized, validPhone } from "@/lib/voice/livekit-session";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Action = "record_turn" | "update_lead" | "book_visit" | "end_session";
type Body = {
  action?: Action;
  voiceSessionId?: string;
  idempotencyKey?: string;
  direction?: "inbound" | "outbound";
  text?: string;
  createdAt?: string;
  changes?: Record<string, unknown>;
  factQuote?: string;
  scheduledAt?: string;
  confirmationQuote?: string;
  visitId?: string;
};

type VoiceSession = {
  id: string;
  client_id: string;
  project_id: string;
  lead_uuid: string | null;
  lead_id: string | null;
  mode: "lead" | "demo";
  transport: "browser" | "phone";
  display_name: string;
};

const text = (value: unknown, max = 2000) => (typeof value === "string" ? value.trim().slice(0, max) : "");

async function completeAction(
  db: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  id: string,
  result: Record<string, unknown>,
) {
  await db
    .from("voice_tool_actions")
    .update({ status: "completed", result, updated_at: new Date().toISOString() })
    .eq("id", id);
}

async function failAction(
  db: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  id: string,
  message: string,
) {
  await db
    .from("voice_tool_actions")
    .update({ status: "failed", result: { message }, updated_at: new Date().toISOString() })
    .eq("id", id);
}

function leadPatch(changes: Record<string, unknown>): Record<string, string> {
  const patch: Record<string, string> = {};
  const add = (column: string, value: unknown, max = 180) => {
    const clean = text(value, max);
    if (clean) patch[column] = clean;
  };
  add("name", changes.name, 120);
  const phone = validPhone(changes.phone);
  if (phone) patch.phone = phone;
  add("email", changes.email, 160);
  add("budget", changes.budget, 120);
  add("bhk_preference", changes.bhk_preference, 120);
  add("size_preference", changes.size_preference, 120);
  add("location_preference", changes.location_preference, 180);
  add("property_interest", changes.property_interest, 180);
  add("purchase_timeline", changes.purchase_timeline, 120);
  const loan = text(changes.loan_required, 12).toLowerCase();
  if (["yes", "no", "unknown"].includes(loan)) patch.loan_required = loan[0].toUpperCase() + loan.slice(1);
  return patch;
}

/** Private, HMAC-authenticated mutation boundary used only by the LiveKit worker. */
export async function POST(req: Request) {
  const rawBody = await req.text();
  if (!isVoiceWorkerRequestAuthorized(req, rawBody)) {
    return NextResponse.json({ ok: false, message: "Unauthorized voice worker." }, { status: 401 });
  }

  let body: Body;
  try {
    body = JSON.parse(rawBody) as Body;
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid JSON." }, { status: 400 });
  }

  const action = body.action;
  const sessionId = text(body.voiceSessionId, 80);
  const idempotencyKey = text(body.idempotencyKey, 180);
  if (!action || !["record_turn", "update_lead", "book_visit", "end_session"].includes(action) || !sessionId || !idempotencyKey) {
    return NextResponse.json({ ok: false, message: "Invalid voice action." }, { status: 400 });
  }

  const db = createServiceRoleClient();
  if (!db) return NextResponse.json({ ok: false, message: "Database unavailable." }, { status: 503 });
  const { data: sessionData } = await db
    .from("voice_sessions")
    .select("id,client_id,project_id,lead_uuid,lead_id,mode,transport,display_name")
    .eq("id", sessionId)
    .maybeSingle();
  const session = sessionData as VoiceSession | null;
  if (!session) return NextResponse.json({ ok: false, message: "Voice session not found." }, { status: 404 });

  const { data: existing } = await db
    .from("voice_tool_actions")
    .select("id,status,result")
    .eq("voice_session_id", session.id)
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();
  if (existing) {
    const row = existing as { status: string; result: Record<string, unknown> | null };
    if (row.status === "completed") return NextResponse.json({ ok: true, duplicate: true, ...(row.result ?? {}) });
    return NextResponse.json({ ok: false, message: "Voice action is already pending or failed." }, { status: 409 });
  }

  const { data: actionData, error: actionError } = await db
    .from("voice_tool_actions")
    .insert({
      client_id: session.client_id,
      voice_session_id: session.id,
      action,
      idempotency_key: idempotencyKey,
      request: body,
    })
    .select("id")
    .single();
  if (actionError || !actionData) {
    return NextResponse.json({ ok: false, message: actionError?.message || "Could not claim voice action." }, { status: 409 });
  }
  const actionId = (actionData as { id: string }).id;

  try {
    if (action === "end_session") {
      const endedAt = new Date().toISOString();
      await db
        .from("voice_sessions")
        .update({ status: "ended", ended_at: endedAt, updated_at: endedAt })
        .eq("id", session.id);
      const result = { ended: true };
      await completeAction(db, actionId, result);
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === "record_turn") {
      const direction = body.direction === "outbound" ? "outbound" : "inbound";
      const message = text(body.text, 4000);
      const createdAt = text(body.createdAt, 80);
      if (!message) throw new Error("Transcript text is required.");
      if (createdAt && Number.isNaN(new Date(createdAt).getTime())) throw new Error("Invalid transcript timestamp.");

      const providerMessageId = `livekit:${session.id}:${idempotencyKey}`;
      const { error } = await db.from("messages").insert({
        lead_id: session.lead_uuid,
        client_id: session.client_id,
        voice_session_id: session.id,
        message_body: message,
        direction,
        sender_type: direction === "outbound" ? "vaani_ai" : session.mode === "demo" ? "demo" : "lead",
        provider_message_id: providerMessageId,
        channel: "voice",
        created_at: createdAt || new Date().toISOString(),
      });
      if (error && String(error.code ?? "") !== "23505") throw new Error(error.message);
      await db
        .from("voice_sessions")
        .update({ status: "active", updated_at: new Date().toISOString() })
        .eq("id", session.id);
      const result = { saved: true, direction };
      await completeAction(db, actionId, result);
      return NextResponse.json({ ok: true, ...result });
    }

    if (session.mode !== "lead" || !session.lead_uuid || !session.lead_id) {
      throw new Error("CRM tools are disabled for demo voice sessions.");
    }

    if (action === "update_lead") {
      const factQuote = text(body.factQuote, 500);
      const changes = body.changes && typeof body.changes === "object" ? body.changes : {};
      const patch = leadPatch(changes);
      if (!factQuote) throw new Error("An explicit caller fact is required before updating a lead.");
      if (!Object.keys(patch).length) throw new Error("No supported lead details were supplied.");
      const now = new Date().toISOString();
      const { error } = await db
        .from("leads")
        .update({ ...patch, last_contact_at: now })
        .eq("id", session.lead_uuid)
        .eq("client_id", session.client_id);
      if (error) throw new Error(error.message);
      await db.from("activities").insert({
        client_id: session.client_id,
        lead_id: session.lead_id,
        type: "voice_lead_updated",
        channel: "voice",
        direction: "internal",
        content: `Vaani saved caller-stated details: ${Object.keys(patch).join(", ")}`,
        metadata: { voice_session_id: session.id, fact_quote: factQuote, fields: Object.keys(patch) },
        timestamp: now,
      });
      const result = { updated: Object.keys(patch) };
      await completeAction(db, actionId, result);
      return NextResponse.json({ ok: true, ...result });
    }

    const scheduledAt = text(body.scheduledAt, 80);
    const confirmationQuote = text(body.confirmationQuote, 500);
    const when = new Date(scheduledAt);
    if (!scheduledAt || Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) throw new Error("A future exact visit time is required.");
    if (!confirmationQuote) throw new Error("The caller must explicitly confirm the exact visit time.");

    const visitId = text(body.visitId, 80);
    const { data: existingVisit } = visitId
      ? await db
          .from("site_visits")
          .select("id,scheduled_at,reschedule_count,reschedule_history")
          .eq("id", visitId)
          .eq("client_id", session.client_id)
          .eq("lead_id", session.lead_id)
          .maybeSingle()
      : await db
          .from("site_visits")
          .select("id,scheduled_at,reschedule_count,reschedule_history")
          .eq("client_id", session.client_id)
          .eq("lead_id", session.lead_id)
          .in("status", ["scheduled", "confirmed"])
          .order("scheduled_at", { ascending: false })
          .limit(1)
          .maybeSingle();
    const visit = existingVisit as {
      id: string;
      scheduled_at: string;
      reschedule_count?: number | null;
      reschedule_history?: unknown;
    } | null;
    const now = new Date().toISOString();
    let resolvedVisitId: string;
    if (visit) {
      const { error } = await db
        .from("site_visits")
        .update({
          status: "confirmed",
          scheduled_at: when.toISOString(),
          rescheduled_at: now,
          reschedule_count: (visit.reschedule_count ?? 0) + 1,
          reschedule_history: appendRescheduleHistory(visit.reschedule_history, visit.scheduled_at, when.toISOString(), "vaani_voice"),
          no_show_message_sent: false,
          updated_at: now,
        })
        .eq("id", visit.id);
      if (error) throw new Error(error.message);
      resolvedVisitId = visit.id;
    } else {
      const { data, error } = await db
        .from("site_visits")
        .insert({ client_id: session.client_id, lead_id: session.lead_id, scheduled_at: when.toISOString(), status: "confirmed" })
        .select("id")
        .single();
      if (error || !data) throw new Error(error?.message || "Could not create the site visit.");
      resolvedVisitId = (data as { id: string }).id;
    }
    const { error: leadError } = await db
      .from("leads")
      .update({ stage: "site_visit_booked", score: 100, status: "hot", next_follow_up: when.toISOString(), last_contact_at: now })
      .eq("id", session.lead_uuid)
      .eq("client_id", session.client_id);
    if (leadError) throw new Error(leadError.message);
    const result = { visitId: resolvedVisitId, scheduledAt: when.toISOString(), rescheduled: Boolean(visit) };
    await completeAction(db, actionId, result);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Voice action failed.";
    await failAction(db, actionId, message);
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
