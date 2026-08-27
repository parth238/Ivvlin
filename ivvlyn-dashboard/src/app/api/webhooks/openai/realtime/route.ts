import OpenAI from "openai";
import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { buildRealtimeSession, type VoiceCallContext } from "@/lib/voice/realtime-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SipHeader = { name?: string; value?: string };
const sipValue = (headers: SipHeader[], name: string) => headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value?.trim() ?? "";

export async function POST(req: Request) {
  const key = process.env.OPENAI_API_KEY?.trim();
  const secret = process.env.OPENAI_WEBHOOK_SECRET?.trim();
  if (!key || !secret) return NextResponse.json({ ok: false, message: "Voice gateway is not configured" }, { status: 503 });

  const raw = await req.text();
  const openai = new OpenAI({ apiKey: key, webhookSecret: secret });
  let event: { type?: string; data?: { call_id?: string; sip_headers?: SipHeader[] } };
  try { event = (await openai.webhooks.unwrap(raw, req.headers)) as unknown as typeof event; }
  catch { return NextResponse.json({ ok: false, message: "Invalid webhook signature" }, { status: 400 }); }
  if (event.type !== "realtime.call.incoming" || !event.data?.call_id) return NextResponse.json({ ok: true, ignored: true });

  const headers = event.data.sip_headers ?? [];
  const clientId = sipValue(headers, "x-ivvlyn-client-id");
  const leadId = sipValue(headers, "x-ivvlyn-lead-id") || null;
  const projectId = sipValue(headers, "x-ivvlyn-project-id") || null;
  const svc = createServiceRoleClient();
  if (!svc || !clientId) { await openai.realtime.calls.reject(event.data.call_id, { status_code: 403 }); return NextResponse.json({ ok: false, message: "Missing tenant routing headers" }, { status: 403 }); }

  const [{ data: client }, { data: lead }, { data: project }] = await Promise.all([
    svc.from("clients").select("id,business_name,agent_name").eq("id", clientId).maybeSingle(),
    leadId ? svc.from("leads").select("lead_id,name,budget,bhk_preference,primary_project_name").eq("client_id", clientId).eq("lead_id", leadId).maybeSingle() : Promise.resolve({ data: null }),
    projectId ? svc.from("projects").select("id,name,display_name,voice_context").eq("client_id", clientId).eq("id", projectId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!client || !project) { await openai.realtime.calls.reject(event.data.call_id, { status_code: 404 }); return NextResponse.json({ ok: false, message: "Unknown client or project" }, { status: 404 }); }
  const p = project as { id: string; name: string | null; display_name: string | null; voice_context?: string | null };
  const l = lead as { lead_id?: string; name?: string | null; budget?: string | null; bhk_preference?: string | null } | null;
  const c = client as { business_name: string; agent_name?: string | null };
  const context: VoiceCallContext = { clientId, leadId, projectId: p.id, clientName: c.business_name, agentName: c.agent_name || "Vaani", customerName: l?.name || "", projectName: p.display_name || p.name || "the project", projectCard: p.voice_context || "", knownBudget: l?.budget || "", knownBhk: l?.bhk_preference || "", knownTimeline: "" };
  await svc.from("voice_calls").upsert({ client_id: clientId, lead_id: leadId, project_id: p.id, openai_call_id: event.data.call_id, status: "started", metadata: { sip_headers_present: headers.map((h) => h.name) } }, { onConflict: "openai_call_id" });
  await openai.realtime.calls.accept(event.data.call_id, buildRealtimeSession(context));
  return NextResponse.json({ ok: true });
}
