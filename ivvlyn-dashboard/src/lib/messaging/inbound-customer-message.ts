import type { SupabaseClient } from "@supabase/supabase-js";
import { mergeConversationMetadata } from "@/lib/conversations/merge-metadata";
import { mapWaStatusToLifecycle } from "@/lib/messaging/meta-webhook";
import { scoreLeadFromMessages, type MessageRow } from "@/lib/leads/score-from-messages";
import { generateLeadChatSummary, type ChatTurn } from "@/lib/leads/chat-summary";
import { mapDbLeadRowToLead } from "@/lib/leads/map-db-lead";

/** Compare Meta `from` with DB phone — digits only, optional leading 91 for IN. */
export function normalizePhoneDigits(input: string): string {
  let d = input.replace(/\D/g, "");
  if (d.length === 10) d = `91${d}`;
  if (d.startsWith("0") && d.length > 10) d = d.replace(/^0+/, "");
  return d;
}

export async function conversationIdByWaMessageId(
  svc: SupabaseClient,
  clientId: string,
  waMsgId: string
): Promise<string | null> {
  const { data: byMeta } = await svc
    .from("conversations")
    .select("id")
    .eq("client_id", clientId)
    .filter("metadata->>whatsapp_message_id", "eq", waMsgId)
    .maybeSingle();
  const id1 = (byMeta as { id?: string } | null)?.id;
  if (id1) return id1;
  const { data: byLegacy } = await svc
    .from("conversations")
    .select("id")
    .eq("client_id", clientId)
    .eq("provider_message_id", waMsgId)
    .maybeSingle();
  return (byLegacy as { id?: string } | null)?.id ?? null;
}

export async function fetchLeadMode(
  svc: SupabaseClient,
  clientId: string,
  leadId: string
): Promise<"ai" | "human" | null> {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(leadId);
  const q = svc.from("leads").select("mode").eq("client_id", clientId);
  const { data } = isUuid ? await q.eq("id", leadId).maybeSingle() : await q.eq("ivvlin_lead_id", leadId).maybeSingle();
  const m = (data as { mode?: string } | null)?.mode;
  return m === "human" || m === "ai" ? m : null;
}

export async function resolveLeadIdByCustomerPhone(
  svc: SupabaseClient,
  clientId: string,
  fromDigits: string,
): Promise<string | null> {
  const digits = normalizePhoneDigits(fromDigits);
  if (!digits) return null;

  const variants = new Set<string>([digits, `+${digits}`]);
  if (digits.startsWith("91") && digits.length > 10) {
    variants.add(digits.slice(2));
  } else if (digits.length === 10) {
    variants.add(`91${digits}`);
    variants.add(`+91${digits}`);
  }

  const orExpr = [...variants]
    .filter(Boolean)
    .map((v) => `phone.eq.${v}`)
    .join(",");

  const { data: leadRows } = await svc
    .from("leads")
    .select("lead_id:ivvlin_lead_id, phone")
    .eq("client_id", clientId)
    .or(orExpr)
    .limit(5);

  const leadsList = (leadRows ?? []) as Array<{ lead_id: string; phone: string | null }>;
  return (
    leadsList.find((l) => l.phone && normalizePhoneDigits(l.phone) === digits)?.lead_id ??
    leadsList[0]?.lead_id ??
    null
  );
}

export type InsertInboundParams = {
  clientId: string;
  leadId: string;
  contactPhone: string;
  whatsappMessageId: string;
  text: string;
  /** Extra metadata merged into row.metadata */
  metadataExtras?: Record<string, unknown>;
};

/**
 * Inserts one inbound WhatsApp conversation row + touches SLA on leads (same behavior as Meta webhook).
 * Caller must ensure idempotency (webhook_idempotency and/or duplicate wa message id check).
 */
export async function insertInboundWhatsAppConversation(
  svc: SupabaseClient,
  p: InsertInboundParams
): Promise<void> {
  const now = new Date().toISOString();
  const mode = await fetchLeadMode(svc, p.clientId, p.leadId);
  const metadata: Record<string, unknown> = {
    whatsapp_message_id: p.whatsappMessageId,
    is_automated: false,
    delivery_status: "delivered",
    ...(mode ? { lead_mode: mode } : {}),
    human_takeover_active: mode === "human",
    ...p.metadataExtras,
  };

  await svc.from("conversations").insert({
    client_id: p.clientId,
    lead_id: p.leadId,
    channel: "whatsapp",
    direction: "inbound",
    content: p.text || "[empty]",
    timestamp: now,
    sender: "customer",
    metadata,
    conversation_status: "open",
    contact_phone: p.contactPhone,
    last_message_at: now,
    updated_at: now,
  });

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p.leadId);
  const leadLookup = svc
    .from("leads")
    .select("id, ivvlin_lead_id, score, stage, status, message, client_id, phone, name, primary_project_name, property_interest")
    .eq("client_id", p.clientId);
  const { data: leadRow } = isUuid
    ? await leadLookup.eq("id", p.leadId).maybeSingle()
    : await leadLookup.eq("ivvlin_lead_id", p.leadId).maybeSingle();

  const leadUuid = (leadRow as { id?: string } | null)?.id ?? (isUuid ? p.leadId : null);
  const textLeadId = (leadRow as { ivvlin_lead_id?: string } | null)?.ivvlin_lead_id ?? (!isUuid ? p.leadId : null);
  const mergeKeys = Array.from(new Set([p.leadId, leadUuid, textLeadId].filter(Boolean))) as string[];

  // Fetch full conversation history for scoring + summary
  const [{ data: convRows }, { data: msgRows }] = await Promise.all([
    svc
      .from("conversations")
      .select("id, direction, content, message, timestamp, sender")
      .in("lead_id", mergeKeys)
      .order("timestamp", { ascending: true })
      .limit(100),
    leadUuid
      ? svc
          .from("messages")
          .select("id, direction, message_body, created_at, sender_type")
          .eq("lead_id", leadUuid)
          .order("created_at", { ascending: true })
          .limit(100)
      : Promise.resolve({ data: [] }),
  ]);

  const allInbound: MessageRow[] = [];
  const allOutbound: MessageRow[] = [];
  const turns: ChatTurn[] = [];

  for (const c of convRows ?? []) {
    const row = c as { direction?: string | null; content?: string | null; message?: string | null; timestamp?: string | null };
    const body = String(row.content ?? row.message ?? "").trim();
    if (!body) continue;
    const isOut = String(row.direction ?? "").toLowerCase() === "outbound";
    const item: MessageRow = { direction: isOut ? "outbound" : "inbound", message_body: body, created_at: row.timestamp || now };
    if (isOut) allOutbound.push(item);
    else allInbound.push(item);
    turns.push({ kind: isOut ? "outbound" : "inbound", detail: body, at: row.timestamp || now });
  }

  for (const m of msgRows ?? []) {
    const row = m as { direction?: string | null; message_body?: string | null; created_at?: string | null; sender_type?: string | null };
    const body = String(row.message_body ?? "").trim();
    if (!body) continue;
    const isOut = String(row.direction ?? "").toLowerCase() === "outbound" || String(row.sender_type ?? "").includes("ai");
    const item: MessageRow = { direction: isOut ? "outbound" : "inbound", message_body: body, created_at: row.created_at || now, sender_type: row.sender_type };
    if (isOut) allOutbound.push(item);
    else allInbound.push(item);
    turns.push({ kind: isOut ? "outbound" : "inbound", detail: body, at: row.created_at || now });
  }

  // Calculate live score, status, stage, callback details
  const scored = scoreLeadFromMessages(
    allInbound,
    allOutbound,
    leadRow ? { stage: (leadRow as { stage?: string }).stage, score: (leadRow as { score?: number }).score } : undefined,
  );

  let dynamicSummary: string | null = null;
  if (leadRow) {
    try {
      const mappedLead = mapDbLeadRowToLead(leadRow as Record<string, unknown>, p.clientId);
      const sumResult = await generateLeadChatSummary({ lead: mappedLead, turns });
      dynamicSummary = sumResult.preview || sumResult.summary || null;
    } catch {
      // fallback if summary generation errors
    }
  }

  const slaMins = 15;
  const dueAt = new Date(Date.now() + slaMins * 60_000).toISOString();

  const updatePayload: Record<string, unknown> = {
    first_response_due_at: dueAt,
    sla_breached_at: null,
    last_customer_message_at: now,
    last_reply_at: scored.last_reply_at || now,
    score: scored.score,
    status: scored.status,
    stage: scored.stage,
    ...(scored.bhk_preference ? { bhk_preference: scored.bhk_preference } : {}),
    ...(scored.location_preference ? { location_preference: scored.location_preference } : {}),
    ...(scored.budget ? { budget: scored.budget } : {}),
    ...(scored.loan_required ? { loan_required: scored.loan_required } : {}),
    ...(scored.callback_time ? { callback_time: scored.callback_time } : {}),
    ...(scored.callback_scheduled_at ? { callback_scheduled_at: scored.callback_scheduled_at } : {}),
    ...(dynamicSummary ? { ai_summary: dynamicSummary, ai_summary_updated_at: now } : {}),
  };

  const leadUpdateQuery = svc.from("leads").update(updatePayload).eq("client_id", p.clientId);
  if (leadUuid) {
    await leadUpdateQuery.eq("id", leadUuid);
  } else if (textLeadId) {
    await leadUpdateQuery.eq("ivvlin_lead_id", textLeadId);
  } else if (isUuid) {
    await leadUpdateQuery.eq("id", p.leadId);
  } else {
    await leadUpdateQuery.eq("ivvlin_lead_id", p.leadId);
  }

  // Fallback for environments where read callbacks are delayed/missing:
  // if customer replied, they necessarily saw at least one prior outbound.
  const { data: latestOutbound } = await svc
    .from("conversations")
    .select("id, metadata")
    .eq("client_id", p.clientId)
    .in("lead_id", mergeKeys)
    .eq("direction", "outbound")
    .order("timestamp", { ascending: false })
    .limit(1)
    .maybeSingle();
  const outId = (latestOutbound as { id?: string } | null)?.id;
  if (outId) {
    await applyConversationDeliveryStatus(svc, outId, "read");
  }
}

export async function applyForwardedDeliveryStatus(
  svc: SupabaseClient,
  clientId: string,
  whatsappMessageId: string,
  statusRaw: string
): Promise<{ updated: boolean }> {
  const life = mapWaStatusToLifecycle(statusRaw);
  if (!life) return { updated: false };
  const convId = await conversationIdByWaMessageId(svc, clientId, whatsappMessageId);
  if (!convId) return { updated: false };
  return applyConversationDeliveryStatus(svc, convId, life);
}

function statusRank(v: string | null | undefined): number {
  const s = (v ?? "").toLowerCase();
  if (s === "sent") return 1;
  if (s === "delivered") return 2;
  if (s === "read") return 3;
  if (s === "failed") return 4;
  return 0;
}

export async function applyConversationDeliveryStatus(
  svc: SupabaseClient,
  conversationId: string,
  next: "sent" | "delivered" | "read" | "failed"
): Promise<{ updated: boolean }> {
  const { data: row } = await svc.from("conversations").select("metadata").eq("id", conversationId).maybeSingle();
  const metadata =
    typeof (row as { metadata?: unknown } | null)?.metadata === "object" &&
    (row as { metadata?: unknown } | null)?.metadata !== null &&
    !Array.isArray((row as { metadata?: unknown } | null)?.metadata)
      ? ((row as { metadata: Record<string, unknown> }).metadata as Record<string, unknown>)
      : {};
  const prev =
    typeof metadata.delivery_status === "string"
      ? metadata.delivery_status
      : typeof metadata.queue_status === "string"
        ? metadata.queue_status
        : null;

  const prevRank = statusRank(prev);
  const nextRank = statusRank(next);
  if (prevRank > nextRank) return { updated: false };
  if (prevRank === 4 && nextRank < 4) return { updated: false };

  await mergeConversationMetadata(svc, conversationId, {
    delivery_status: next,
    ...(next !== "failed" ? { queue_status: "sent" } : {}),
    last_delivery_update: new Date().toISOString(),
  });
  return { updated: true };
}
