import type { SupabaseClient } from "@supabase/supabase-js";
import { CONVERSATIONS_THREAD_SELECT } from "@/lib/conversations/conversations-select";
import { fetchN8nMessagesForLeadKeys, mergeThreadMessagesByTime, messageTableLeadUuidKeys, n8nMessageToThreadMessage } from "@/lib/conversations/n8n-messages";
import { rowToThreadMessage, isInternalInboxMarker, type ConversationRowInput } from "@/lib/conversations/thread-map";
import type { ThreadMessageShape } from "@/lib/conversations/thread-map";
import { formatMessageBodyForDisplay } from "@/lib/messaging/format-message-body";
import { VOICE_CALLS_DEMO_CUTOFF_ISO } from "@/lib/dashboard/crm-data-mode";

const FOLLOWUP_ACTIVITY_TYPES = [
  "whatsapp_properties",
  "whatsapp_urgent",
  "whatsapp_social_proof",
  "whatsapp_comparison",
  "whatsapp_breakup",
  "email_comparison",
  "reminder_24hr",
  "reminder_2hr",
  "post_visit_followup",
  "sms_urgent",
] as const;

function activityToThreadMessage(
  row: {
    id: string;
    timestamp?: string | null;
    created_at?: string | null;
    content?: string | null;
    channel?: string | null;
    direction?: string | null;
    type?: string | null;
  },
  idx: number,
): ThreadMessageShape | null {
  const body = formatMessageBodyForDisplay(String(row.content ?? "").trim());
  if (!body) return null;
  const created = row.timestamp ?? row.created_at ?? new Date().toISOString();
  const dir = String(row.direction ?? "").toLowerCase();
  const direction: "inbound" | "outbound" = dir === "inbound" ? "inbound" : "outbound";
  return {
    id: `activity:${row.id}:${idx}`,
    created_at: created,
    direction,
    message: body,
    is_automated: true,
    channel: (row.channel as ThreadMessageShape["channel"]) ?? "whatsapp",
    status: null,
    lifecycle_state: row.type ?? undefined,
  };
}

/** Load inbox thread: `conversations` + `messages` + follow-up `activities` merged. */
export async function loadMergedThreadForLead(
  supabase: SupabaseClient,
  svc: SupabaseClient | null,
  clientId: string,
  leadId: string,
  leadUuid?: string | null,
): Promise<ThreadMessageShape[]> {
  const db = svc ?? supabase;
  const trimmed = String(leadId ?? "").trim();
  if (!trimmed) return [];

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed);

  type ResolvedLeadKeyRow = {
    id?: string;
    lead_id?: string;
    phone?: string | null;
    message?: string | null;
    created_at?: string | null;
    channel?: string | null;
  };
  let leadRow: ResolvedLeadKeyRow | null = null;

  if (leadUuid) {
    const { data } = await db
      .from("leads")
      .select("id, lead_id:ivvlin_lead_id, phone, message, created_at, channel")
      .eq("client_id", clientId)
      .eq("id", leadUuid)
      .maybeSingle();
    leadRow = data as ResolvedLeadKeyRow | null;
  }
  if (!leadRow && isUuid) {
    const { data } = await db
      .from("leads")
      .select("id, lead_id:ivvlin_lead_id, phone, message, created_at, channel")
      .eq("client_id", clientId)
      .eq("id", trimmed)
      .maybeSingle();
    leadRow = data as ResolvedLeadKeyRow | null;
  }
  if (!leadRow) {
    const { data } = await db
      .from("leads")
      .select("id, lead_id:ivvlin_lead_id, phone, message, created_at, channel")
      .eq("client_id", clientId)
      .eq("ivvlin_lead_id", trimmed)
      .maybeSingle();
    leadRow = data as ResolvedLeadKeyRow | null;
  }
  if (!leadRow && !isUuid) {
    const { data } = await db
      .from("leads")
      .select("id, lead_id:ivvlin_lead_id, phone, message, created_at, channel")
      .eq("client_id", clientId)
      .eq("phone", trimmed)
      .maybeSingle();
    leadRow = data as ResolvedLeadKeyRow | null;
  }

  const resolvedUuid = leadRow?.id ?? (isUuid ? trimmed : leadUuid ?? null);
  const resolvedTextId = leadRow?.lead_id ?? (isUuid ? null : trimmed);
  const phone = leadRow?.phone?.trim() ?? null;

  const mergeKeys = Array.from(
    new Set([trimmed, leadUuid, resolvedUuid, resolvedTextId, phone].filter(Boolean) as string[]),
  );

  const convPromise = db
    .from("conversations")
    .select(CONVERSATIONS_THREAD_SELECT)
    .in("lead_id", mergeKeys)
    .order("timestamp", { ascending: true, nullsFirst: true })
    .limit(200);

  // Follow-up rows are often inserted by n8n without client_id; RLS hides them from the user client.
  const activityPromise = db
    .from("activities")
    .select("id, timestamp, created_at, content, channel, direction, type")
    .in("lead_id", mergeKeys)
    .in("type", [...FOLLOWUP_ACTIVITY_TYPES])
    .order("timestamp", { ascending: true, nullsFirst: true })
    .limit(100);

  const n8nPromise = fetchN8nMessagesForLeadKeys(db, mergeKeys);

  const [convRes, activityRes, n8nRows] = await Promise.all([convPromise, activityPromise, n8nPromise]);

  const n8nThread = n8nRows
    .map((r, i) => n8nMessageToThreadMessage(r, i))
    .filter((m): m is ThreadMessageShape => m != null);
  const hasN8nMessages = n8nThread.length > 0;

  let threadMessages = ((convRes.data ?? []) as ConversationRowInput[])
    .filter((r) => !isInternalInboxMarker(r))
    .filter((r) => {
      if (!hasN8nMessages) return true;
      const dir = String(r.direction ?? "").toLowerCase();
      // Inbound customer text lives in `messages` — conversations duplicates Meta/legacy rows.
      return dir !== "inbound";
    })
    .map((r) => rowToThreadMessage(r));

  threadMessages = mergeThreadMessagesByTime(threadMessages, n8nThread);

  const activityThread = ((activityRes.data ?? []) as Array<{
    id: string;
    timestamp?: string | null;
    created_at?: string | null;
    content?: string | null;
    channel?: string | null;
    direction?: string | null;
    type?: string | null;
  }>)
    .map((r, i) => activityToThreadMessage(r, i))
    .filter((m): m is ThreadMessageShape => m != null);
  threadMessages = mergeThreadMessagesByTime(threadMessages, activityThread);

  if (threadMessages.length === 0 && leadRow?.message?.trim()) {
    const intakeTime = leadRow.created_at || new Date().toISOString();
    threadMessages.push({
      id: `lead-intake-${leadRow.id || trimmed}`,
      created_at: intakeTime,
      direction: "inbound",
      message: leadRow.message.trim(),
      is_automated: false,
      channel: (leadRow.channel as ThreadMessageShape["channel"]) || "whatsapp",
      status: "delivered",
    });
  }

  return threadMessages;
}

/** Load a transcript-only demo session. These rows deliberately have no CRM lead. */
export async function loadVoiceDemoThread(
  supabase: SupabaseClient,
  svc: SupabaseClient | null,
  clientId: string,
  voiceSessionId: string,
): Promise<ThreadMessageShape[]> {
  const db = svc ?? supabase;
  const { data: session } = await db
    .from("voice_sessions")
    .select("id")
    .eq("id", voiceSessionId)
    .eq("client_id", clientId)
    .eq("mode", "demo")
    .maybeSingle();
  if (!session) return [];
  const { data, error } = await db
    .from("messages")
    .select("id,lead_id,message_body,direction,created_at,sender_type,channel")
    .eq("voice_session_id", voiceSessionId)
    .eq("client_id", clientId)
    .order("created_at", { ascending: true })
    .limit(300);
  if (error) throw error;
  return ((data ?? []) as Parameters<typeof n8nMessageToThreadMessage>[0][])
    .map((row, index) => n8nMessageToThreadMessage(row, index))
    .filter((message): message is ThreadMessageShape => message != null);
}

type VoiceTranscriptTurn = {
  speaker: "vaani" | "caller";
  text: string;
};

function parseVoiceTranscript(transcript: string | null): VoiceTranscriptTurn[] {
  const turns: VoiceTranscriptTurn[] = [];
  for (const rawLine of String(transcript ?? "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = /^(Vaani|Caller|You|User|Assistant|Lead)\s*:\s*(.*)$/i.exec(line);
    if (match) {
      const rawSpeaker = match[1].toLowerCase();
      const speaker = rawSpeaker === "vaani" || rawSpeaker === "assistant" ? "vaani" : "caller";
      const text = match[2].trim();
      if (text) turns.push({ speaker, text });
      continue;
    }
    const previous = turns.at(-1);
    if (previous) previous.text = `${previous.text}\n${line}`;
  }
  return turns;
}

/** Convert one voice_calls transcript into the existing Inbox bubble model. */
export async function loadVoiceCallThread(
  supabase: SupabaseClient,
  svc: SupabaseClient | null,
  clientId: string,
  voiceCallId: string,
): Promise<ThreadMessageShape[]> {
  const db = svc ?? supabase;
  const { data, error } = await db
    .from("voice_calls")
    .select("id,created_at,ended_at,status,transcript")
    .eq("id", voiceCallId)
    .eq("client_id", clientId)
    .gte("created_at", VOICE_CALLS_DEMO_CUTOFF_ISO)
    .maybeSingle();
  if (error) throw error;
  if (!data) return [];

  const call = data as {
    id: string;
    created_at: string;
    ended_at: string | null;
    status: string | null;
    transcript: string | null;
  };
  const turns = parseVoiceTranscript(call.transcript);
  if (!turns.length) return [];

  const startMs = new Date(call.created_at).getTime();
  const validStart = Number.isNaN(startMs) ? Date.now() : startMs;
  const endCandidate = call.ended_at ? new Date(call.ended_at).getTime() : Number.NaN;
  const validEnd = Number.isNaN(endCandidate)
    ? validStart + Math.max(turns.length - 1, 1) * 1000
    : Math.max(endCandidate, validStart);
  const stepMs = turns.length > 1 ? Math.max((validEnd - validStart) / (turns.length - 1), 1) : 0;

  return turns.map((turn, index) => ({
    id: `voice-call:${call.id}:${index}`,
    created_at: new Date(validStart + stepMs * index).toISOString(),
    direction: turn.speaker === "vaani" ? "outbound" : "inbound",
    message: turn.text,
    is_automated: turn.speaker === "vaani",
    sender_type: turn.speaker === "vaani" ? "vaani_ai" : "lead",
    channel: "voice",
    status: turn.speaker === "vaani" ? (call.status === "completed" ? "delivered" : "sent") : "read",
  }));
}
