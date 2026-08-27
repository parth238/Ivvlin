import { NextResponse } from "next/server";
import { isVoiceWorkerRequestAuthorized, validPhone } from "@/lib/voice/livekit-session";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  createOrReuseVaaniTestLead,
  loadVaaniTestProject,
  VAANI_TEST_CLIENT_ID,
} from "@/lib/voice/test-persistence";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Action = "record_turn" | "update_lead" | "book_visit" | "end_session";
type Body = {
  action?: Action;
  voiceCallId?: string;
  idempotencyKey?: string;
  direction?: "inbound" | "outbound";
  text?: string;
  createdAt?: string;
  changes?: Record<string, unknown>;
  factQuote?: string;
  scheduledAt?: string;
  confirmationQuote?: string;
};

type VoiceCall = {
  id: string;
  created_at: string;
  lead_id: string | null;
  project_id: string;
  transcript: string | null;
  metadata: Record<string, unknown> | null;
};

const cleanText = (value: unknown, max = 2000) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

function processedKeys(metadata: Record<string, unknown> | null): string[] {
  const value = metadata?.processed_action_keys;
  return Array.isArray(value) ? value.filter((key): key is string => typeof key === "string").slice(-99) : [];
}

async function markProcessed(
  db: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  call: VoiceCall,
  key: string,
  extra: Record<string, unknown> = {},
) {
  const { data: latest } = await db
    .from("voice_calls")
    .select("metadata")
    .eq("id", call.id)
    .eq("client_id", VAANI_TEST_CLIENT_ID)
    .maybeSingle();
  const metadata = ((latest as { metadata?: Record<string, unknown> | null } | null)?.metadata ?? call.metadata) || {};
  await db
    .from("voice_calls")
    .update({
      metadata: {
        ...metadata,
        ...extra,
        processed_action_keys: [...processedKeys(metadata), key].slice(-100),
      },
    })
    .eq("id", call.id)
    .eq("client_id", VAANI_TEST_CLIENT_ID);
}

function leadPatch(changes: Record<string, unknown>): Record<string, string> {
  const patch: Record<string, string> = {};
  const name = cleanText(changes.name, 120);
  if (name) patch.name = name;
  const phone = validPhone(changes.phone);
  if (phone) patch.phone = phone;
  const budget = cleanText(changes.budget, 120);
  if (budget) patch.budget = budget;
  const rawIntent = cleanText(changes.property_interest, 60).toLowerCase();
  if (/invest/.test(rawIntent)) patch.property_interest = "Invest";
  else if (/residen|self|live|home/.test(rawIntent)) patch.property_interest = "Residential";
  return patch;
}

/** HMAC-only worker boundary. It can mutate only the three approved test tables. */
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
  const voiceCallId = cleanText(body.voiceCallId, 80);
  const idempotencyKey = cleanText(body.idempotencyKey, 180);
  if (!action || !["record_turn", "update_lead", "book_visit", "end_session"].includes(action) || !voiceCallId || !idempotencyKey) {
    return NextResponse.json({ ok: false, message: "Invalid test voice action." }, { status: 400 });
  }

  const db = createServiceRoleClient();
  if (!db) return NextResponse.json({ ok: false, message: "Database unavailable." }, { status: 503 });
  const { data: callData, error: callError } = await db
    .from("voice_calls")
    .select("id,created_at,lead_id,project_id,transcript,metadata")
    .eq("id", voiceCallId)
    .eq("client_id", VAANI_TEST_CLIENT_ID)
    .maybeSingle();
  if (callError || !callData) return NextResponse.json({ ok: false, message: callError?.message || "Voice call not found." }, { status: 404 });
  const call = callData as VoiceCall;
  if (processedKeys(call.metadata).includes(idempotencyKey)) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  try {
    if (action === "record_turn") {
      const message = cleanText(body.text, 5000);
      if (!message) throw new Error("Transcript text is required.");
      const speaker = body.direction === "outbound" ? "Vaani" : "Caller";
      const transcript = [cleanText(call.transcript, 100_000), `${speaker}: ${message}`].filter(Boolean).join("\n");
      const { error } = await db
        .from("voice_calls")
        .update({ transcript })
        .eq("id", call.id)
        .eq("client_id", VAANI_TEST_CLIENT_ID);
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true, saved: true, direction: body.direction });
    }

    if (action === "update_lead") {
      const quote = cleanText(body.factQuote, 500);
      const changes = body.changes && typeof body.changes === "object" ? body.changes : {};
      const patch = leadPatch(changes);
      if (!quote) throw new Error("A direct caller quote is required before saving lead details.");
      if (!Object.keys(patch).length) throw new Error("No supported lead details were supplied.");
      const currentPending = call.metadata?.pending_lead;
      const pendingLead = currentPending && typeof currentPending === "object" && !Array.isArray(currentPending)
        ? currentPending as Record<string, unknown>
        : {};
      await markProcessed(db, call, idempotencyKey, {
        pending_lead: { ...pendingLead, ...patch },
        pending_lead_quote: quote,
      });
      return NextResponse.json({ ok: true, queuedUntilCallEnd: true, updated: Object.keys(patch) });
    }

    if (action === "book_visit") {
      const scheduledAt = cleanText(body.scheduledAt, 80);
      const confirmationQuote = cleanText(body.confirmationQuote, 500);
      const when = new Date(scheduledAt);
      if (!scheduledAt || Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
        throw new Error("That visit slot is already in the past. Ask the caller for a future date and exact IST time.");
      }
      if (!confirmationQuote) throw new Error("The caller must explicitly confirm the repeated site-visit slot.");

      await markProcessed(db, call, idempotencyKey, {
        pending_site_visit: {
          scheduled_at: when.toISOString(),
          confirmation_quote: confirmationQuote,
        },
      });
      return NextResponse.json({ ok: true, queuedUntilCallEnd: true, scheduledAt: when.toISOString() });
    }

    const { data: latestCallData } = await db
      .from("voice_calls")
      .select("id,created_at,lead_id,project_id,transcript,metadata")
      .eq("id", call.id)
      .eq("client_id", VAANI_TEST_CLIENT_ID)
      .maybeSingle();
    const latestCall = (latestCallData as VoiceCall | null) ?? call;
    const metadata = latestCall.metadata ?? {};
    const pendingValue = metadata.pending_lead;
    const pendingLead = pendingValue && typeof pendingValue === "object" && !Array.isArray(pendingValue)
      ? leadPatch(pendingValue as Record<string, unknown>)
      : {};
    const contactName = pendingLead.name || cleanText(metadata.contact_name, 120);
    const contactPhone = pendingLead.phone || cleanText(metadata.contact_phone, 24);
    const transport = metadata.transport === "phone" ? "phone" : "browser";
    const { project, error: projectError } = await loadVaaniTestProject(db);
    if (!project || project.id !== latestCall.project_id) throw new Error(projectError || "The fixed project could not be loaded.");
    const { lead, error: leadCreateError } = await createOrReuseVaaniTestLead(db, {
      name: contactName,
      phone: contactPhone,
      project,
      transport,
    });
    if (!lead) throw new Error(leadCreateError || "Could not create the test lead after the call.");

    const quote = cleanText(metadata.pending_lead_quote, 500);
    if (Object.keys(pendingLead).length) {
      const isWarm = Boolean(pendingLead.budget || pendingLead.property_interest);
      const { error: leadDetailsError } = await db
        .from("leads_test")
        .update({
          ...pendingLead,
          ...(isWarm ? { stage: "qualified", status: "warm", score: 75 } : {}),
          ai_summary: quote
            ? `Vaani captured ${Object.keys(pendingLead).join(", ")}. Caller said: ${quote}`
            : `Vaani captured ${Object.keys(pendingLead).join(", ")}.`,
          last_contact_at: new Date().toISOString(),
        })
        .eq("id", lead.id)
        .eq("client_id", VAANI_TEST_CLIENT_ID);
      if (leadDetailsError) throw new Error(leadDetailsError.message);
    }

    let visitId: string | null = null;
    const visitValue = metadata.pending_site_visit;
    const pendingVisit = visitValue && typeof visitValue === "object" && !Array.isArray(visitValue)
      ? visitValue as Record<string, unknown>
      : null;
    const scheduledAt = cleanText(pendingVisit?.scheduled_at, 80);
    if (pendingVisit && scheduledAt && !Number.isNaN(new Date(scheduledAt).getTime())) {
      const externalVisitId = `voice-call:${latestCall.id}`;
      const visit = {
        scheduled_at: new Date(scheduledAt).toISOString(),
        status: "confirmed",
        client_id: VAANI_TEST_CLIENT_ID,
        // This FK currently targets production leads; association is kept via
        // external_visit_id -> voice_calls -> leads_test.
        lead_id: null,
        project_id: project.id,
        project_name: project.display_name || project.name || "Aakash Greens",
        assigned_to: project.salesperson_name || null,
        assigned_phone: project.salesperson_phone || null,
        salesperson_phone: project.salesperson_phone || null,
        maps_link: project.map_link || null,
        source: "vaani_voice",
        external_visit_id: externalVisitId,
        reschedule_history: [],
      };
      const { data: existingVisit } = await db
        .from("site_visits_test")
        .select("id")
        .eq("external_visit_id", externalVisitId)
        .maybeSingle();
      visitId = existingVisit ? (existingVisit as { id: string }).id : crypto.randomUUID();
      const { error: visitError } = existingVisit
        ? await db.from("site_visits_test").update(visit).eq("id", visitId)
        : await db.from("site_visits_test").insert({ id: visitId, ...visit });
      if (visitError) throw new Error(visitError.message);
      const { error: visitLeadError } = await db
        .from("leads_test")
        .update({
          stage: "site_visit_booked",
          status: "hot",
          score: 100,
          next_follow_up: new Date(scheduledAt).toISOString(),
          last_contact_at: new Date().toISOString(),
        })
        .eq("id", lead.id)
        .eq("client_id", VAANI_TEST_CLIENT_ID);
      if (visitLeadError) throw new Error(visitLeadError.message);
    }

    const endedAt = new Date();
    const createdAt = new Date(latestCall.created_at);
    const duration = Number.isNaN(createdAt.getTime()) ? null : Math.max(0, Math.round((endedAt.getTime() - createdAt.getTime()) / 1000));
    const { data: savedLead } = await db
      .from("leads_test")
      .select("name,phone,budget,property_interest,stage,ai_summary")
      .eq("id", lead.id)
      .eq("client_id", VAANI_TEST_CLIENT_ID)
      .maybeSingle();
    const { error } = await db
      .from("voice_calls")
      .update({
        status: "completed",
        lead_id: lead.id,
        ended_at: endedAt.toISOString(),
        call_duration_seconds: duration,
        summary: { lead: savedLead, site_visit_id: visitId },
        metadata: {
          ...metadata,
          test_lead_id: lead.id,
          ivvlin_lead_id: lead.lead_id,
          site_visit_id: visitId,
          lead_created_at_call_end: true,
          processed_action_keys: [...processedKeys(metadata), idempotencyKey].slice(-100),
        },
      })
      .eq("id", call.id)
      .eq("client_id", VAANI_TEST_CLIENT_ID);
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, ended: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Test voice action failed.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
