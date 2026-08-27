import { NextResponse } from "next/server";
import { assertLeadBelongsToClient, getClientProfileForUser } from "@/lib/inbox/assert-client-lead";
import { generateLeadChatSummary, type ChatTurn } from "@/lib/leads/chat-summary";
import { mapDbLeadRowToLead } from "@/lib/leads/map-db-lead";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

type Ctx = { params: Promise<{ leadId: string }> };

/** Conversation-based chat summary + insight for a lead. */
export async function GET(_req: Request, ctx: Ctx) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ ok: false }, { status: 500 });

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ ok: false }, { status: 401 });

  const prof = await getClientProfileForUser(supabase, userData.user.id);
  if ("error" in prof) return NextResponse.json({ ok: false, message: prof.error }, { status: prof.status });

  const { leadId } = await ctx.params;
  const id = String(leadId ?? "").trim();
  if (!id) return NextResponse.json({ ok: false, message: "lead_id required" }, { status: 400 });

  const ok = await assertLeadBelongsToClient(supabase, prof.clientId, id);
  if (!ok) return NextResponse.json({ ok: false, message: "Not found" }, { status: 404 });

  const db = createServiceRoleClient() ?? supabase;

  const { data: leadRow } = await db
    .from("leads")
    .select(
      "id, lead_id:ivvlin_lead_id, name, created_at, stage, status, score, message, budget, bhk_preference, location_preference, property_interest, primary_project_name, follow_up_step, mode, assigned_to, last_customer_message_at, last_reply_at, channel",
    )
    .eq("client_id", prof.clientId)
    .eq("id", ok.leadUuid)
    .maybeSingle();

  if (!leadRow) return NextResponse.json({ ok: false, message: "Not found" }, { status: 404 });

  const leadUuid = ok.leadUuid;
  const lead = mapDbLeadRowToLead(leadRow as Record<string, unknown>, prof.clientId);
  const mergeKeys = Array.from(new Set([id, ok.leadId, ok.leadUuid].filter(Boolean)));

  const [{ data: conversations }, { data: messages }] = await Promise.all([
    db
      .from("conversations")
      .select("id, direction, content, message, timestamp")
      .in("lead_id", mergeKeys)
      .order("timestamp", { ascending: true })
      .limit(80),
    leadUuid
      ? db
          .from("messages")
          .select("id, direction, message_body, created_at, sender_type")
          .eq("lead_id", leadUuid)
          .order("created_at", { ascending: true })
          .limit(80)
      : Promise.resolve({ data: [] }),
  ]);

  const turns: ChatTurn[] = [];

  for (const c of conversations ?? []) {
    const row = c as {
      id: string;
      direction?: string | null;
      content?: string | null;
      message?: string | null;
      timestamp?: string | null;
    };
    const body = String(row.content ?? row.message ?? "").trim();
    if (!body) continue;
    turns.push({
      kind: row.direction === "outbound" ? "outbound" : "inbound",
      detail: body,
      at: row.timestamp || undefined,
    });
  }

  for (const m of messages ?? []) {
    const row = m as {
      id: string;
      direction?: string | null;
      message_body?: string | null;
      created_at?: string | null;
    };
    const body = String(row.message_body ?? "").trim();
    if (!body) continue;
    turns.push({
      kind: row.direction === "outbound" ? "outbound" : "inbound",
      detail: body,
      at: row.created_at || undefined,
    });
  }

  // If no stored turns but lead.message exists (CTWA first touch), include as outbound seed
  if (!turns.length && lead.message?.trim()) {
    turns.push({ kind: "outbound", detail: lead.message.trim(), at: lead.created_at });
  }

  const result = await generateLeadChatSummary({ lead, turns });

  return NextResponse.json({
    ok: true,
    lead_id: id,
    summary: result.summary,
    insight: result.insight,
    full: result.full,
    preview: result.preview,
    meta: {
      customer_replies: turns.filter((t) => t.kind === "inbound").length,
      outbound_messages: turns.filter((t) => t.kind === "outbound").length,
      used_claude: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
    },
  });
}
