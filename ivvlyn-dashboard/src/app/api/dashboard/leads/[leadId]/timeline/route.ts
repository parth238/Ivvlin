import { NextResponse } from "next/server";
import { assertLeadBelongsToClient, getClientProfileForUser } from "@/lib/inbox/assert-client-lead";
import { generateLeadChatSummary, type ChatTurn } from "@/lib/leads/chat-summary";
import { mapDbLeadRowToLead } from "@/lib/leads/map-db-lead";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

type Ctx = { params: Promise<{ leadId: string }> };

/** Activity + message timeline for a lead (client portal). */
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
      "id, lead_id:ivvlin_lead_id, name, created_at, stage, status, score, message, budget, bhk_preference, location_preference, property_interest, primary_project_name, follow_up_step, mode, assigned_to",
    )
    .eq("client_id", prof.clientId)
    .eq("id", ok.leadUuid)
    .maybeSingle();

  const leadUuid = ok.leadUuid;
  const mergeKeys = Array.from(new Set([id, ok.leadId, ok.leadUuid].filter(Boolean)));

  const [{ data: activities }, { data: conversations }, { data: messages }] = await Promise.all([
    db
      .from("activities")
      .select("id, type, content, channel, direction, created_at, timestamp")
      .in("lead_id", mergeKeys)
      .order("created_at", { ascending: false })
      .limit(80),
    db
      .from("conversations")
      .select("id, direction, content, message, timestamp, channel")
      .in("lead_id", mergeKeys)
      .order("timestamp", { ascending: false })
      .limit(60),
    leadUuid
      ? db
          .from("messages")
          .select("id, direction, message_body, sender_type, created_at")
          .eq("lead_id", leadUuid)
          .order("created_at", { ascending: false })
          .limit(60)
      : Promise.resolve({ data: [] }),
  ]);

  type TimelineItem = {
    id: string;
    at: string;
    kind: string;
    label: string;
    detail: string;
  };

  const items: TimelineItem[] = [];

  for (const a of activities ?? []) {
    const row = a as {
      id: string;
      type?: string | null;
      content?: string | null;
      created_at?: string | null;
      timestamp?: string | null;
      direction?: string | null;
    };
    items.push({
      id: `act-${row.id}`,
      at: row.timestamp || row.created_at || "",
      kind: "activity",
      label: String(row.type ?? "activity"),
      detail: String(row.content ?? "").slice(0, 240),
    });
  }

  for (const c of conversations ?? []) {
    const row = c as {
      id: string;
      direction?: string | null;
      content?: string | null;
      message?: string | null;
      timestamp?: string | null;
    };
    const body = String(row.content ?? row.message ?? "").trim();
    items.push({
      id: `conv-${row.id}`,
      at: row.timestamp || "",
      kind: row.direction === "outbound" ? "outbound" : "inbound",
      label: row.direction === "outbound" ? "Vaani / Team" : "Customer",
      detail: body.slice(0, 240),
    });
  }

  for (const m of messages ?? []) {
    const row = m as {
      id: string;
      direction?: string | null;
      message_body?: string | null;
      sender_type?: string | null;
      created_at?: string | null;
    };
    items.push({
      id: `msg-${row.id}`,
      at: row.created_at || "",
      kind: row.direction === "outbound" ? "outbound" : "inbound",
      label: row.sender_type || (row.direction === "outbound" ? "Vaani" : "Customer"),
      detail: String(row.message_body ?? "").slice(0, 240),
    });
  }

  items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  const mapped = mapDbLeadRowToLead((leadRow ?? {}) as Record<string, unknown>, prof.clientId);
  const turns: ChatTurn[] = items.map((i) => ({
    kind: i.kind,
    detail: i.detail,
    at: i.at,
    label: i.label,
  }));
  const generated = await generateLeadChatSummary({ lead: mapped, turns });

  return NextResponse.json({
    ok: true,
    lead_id: id,
    summary: generated.full,
    items: items.slice(0, 100),
  });
}
