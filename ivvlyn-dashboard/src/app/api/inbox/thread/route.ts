import { NextResponse } from "next/server";
import { assertLeadBelongsToClient, getClientProfileForUser } from "@/lib/inbox/assert-client-lead";
import {
  loadMergedThreadForLead,
  loadVoiceCallThread,
  loadVoiceDemoThread,
} from "@/lib/conversations/load-thread";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Merged `conversations` + n8n `messages` thread for one lead (auth + tenant + lead ownership). */
export async function GET(req: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ ok: false }, { status: 500 });

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ ok: false }, { status: 401 });

  const url = new URL(req.url);
  const leadId = url.searchParams.get("leadId")?.trim();
  const leadUuidParam = url.searchParams.get("leadUuid")?.trim() || null;
  const voiceSessionId = url.searchParams.get("voiceSessionId")?.trim() || null;
  const voiceCallId = url.searchParams.get("voiceCallId")?.trim() || null;
  const adminClientId = url.searchParams.get("clientId")?.trim() || null;

  if (!leadId && !voiceSessionId && !voiceCallId) {
    return NextResponse.json(
      { ok: false, message: "leadId, voiceSessionId, or voiceCallId required" },
      { status: 400 },
    );
  }

  const prof = await getClientProfileForUser(supabase, userData.user.id, {
    allowAdminClientId: adminClientId,
  });
  if ("error" in prof) return NextResponse.json({ ok: false, message: prof.error }, { status: prof.status });

  const svc = createServiceRoleClient();
  const db = svc ?? supabase;

  if (voiceCallId) {
    try {
      const messages = await loadVoiceCallThread(supabase, svc, prof.clientId, voiceCallId);
      return NextResponse.json({ ok: true, messages, voiceCallId });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "voice_call_thread_failed";
      console.error("[inbox/thread]", msg);
      return NextResponse.json({ ok: false, message: msg }, { status: 500 });
    }
  }

  if (voiceSessionId) {
    try {
      const messages = await loadVoiceDemoThread(supabase, svc, prof.clientId, voiceSessionId);
      return NextResponse.json({ ok: true, messages, voiceSessionId });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "voice_thread_failed";
      console.error("[inbox/thread]", msg);
      return NextResponse.json({ ok: false, message: msg }, { status: 500 });
    }
  }

  const ownership = await assertLeadBelongsToClient(db, prof.clientId, leadId!);
  if (!ownership) return NextResponse.json({ ok: false, message: "Lead not found" }, { status: 404 });

  const leadUuid = leadUuidParam && leadUuidParam === ownership.leadUuid ? leadUuidParam : ownership.leadUuid;

  try {
    const messages = await loadMergedThreadForLead(supabase, svc, prof.clientId, leadId!, leadUuid);
    return NextResponse.json({ ok: true, messages, leadUuid });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "thread_failed";
    console.error("[inbox/thread]", msg);
    return NextResponse.json({ ok: false, message: msg }, { status: 500 });
  }
}
