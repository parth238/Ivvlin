import OpenAI from "openai";
import { NextResponse } from "next/server";
import { getUserWithProfile } from "@/lib/auth/getUser";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { makeProjectCard, makeVaaniSystemPrompt, type VaaniProject } from "@/lib/voice/vaani-system-prompt";

type ChatLine = { role: "user" | "assistant"; content: string };

export async function POST(req: Request) {
  const auth = await getUserWithProfile();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const rumikKey = process.env.RUMIK_API_KEY?.trim();
  if (!auth) return NextResponse.json({ message: "Sign in first." }, { status: 401 });
  if (!groqKey || !rumikKey) return NextResponse.json({ message: "GROQ_API_KEY or RUMIK_API_KEY is not configured." }, { status: 503 });
  const body = await req.json().catch(() => null) as { projectId?: string; messages?: ChatLine[] } | null;
  const projectId = body?.projectId?.trim();
  const messages = (body?.messages ?? []).filter((m): m is ChatLine =>
    (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim().length > 0,
  ).slice(-12).map((m) => ({ ...m, content: m.content.trim().slice(0, 1200) }));
  if (!projectId || !messages.length) return NextResponse.json({ message: "A project and message are required." }, { status: 400 });
  const svc = createServiceRoleClient();
  if (!svc) return NextResponse.json({ message: "Database unavailable." }, { status: 503 });
  // Rumik Lab is intentionally cross-tenant for internal testing. The selected
  // project is still loaded with its owning client before the agent responds.
  const { data: project } = await svc
    .from("projects")
    .select("id,client_id,name,display_name,location_text,description,configurations,possession_date,price_range_display,brochure_url,map_link,video_url,rera_number,salesperson_name")
    .eq("id", projectId)
    .eq("is_active", true)
    .maybeSingle();
  const { data: client } = project
    ? await svc.from("clients").select("business_name,agent_name").eq("id", project.client_id).maybeSingle()
    : { data: null };
  if (!client || !project) return NextResponse.json({ message: "Active project not found in this workspace." }, { status: 404 });
  const p = project as VaaniProject;
  const c = client as { business_name: string; agent_name: string | null };
  const groq = new OpenAI({ apiKey: groqKey, baseURL: "https://api.groq.com/openai/v1" });
  const completion = await groq.chat.completions.create({
    model: "llama-3.3-70b-versatile",
    temperature: 0.55,
    max_tokens: 180,
    messages: [
      { role: "system", content: makeVaaniSystemPrompt({ businessName: c.business_name, agentName: c.agent_name || "Vaani", projectName: p.display_name || p.name || "this project", projectCard: makeProjectCard(p) }) },
      ...messages,
    ],
  });
  const text = (completion.choices[0]?.message.content || "Maaf kijiye, ek baar phir boliye.").replace(/\s+/g, " ").trim().slice(0, 1100);
  const speech = await fetch("https://silk-api.rumik.ai/v1/tts", {
    method: "POST",
    headers: { Authorization: `Bearer ${rumikKey}`, "Content-Type": "application/json" },
    // Let Mulberry follow the voice direction rather than locking it to a flat
    // preset voice. The wording is deliberately lively without sounding like an ad.
    body: JSON.stringify({ model: "mulberry", text, description: "confident, warm and lively Indian female real-estate consultant; expressive Hindi and Hinglish; clear upbeat energy, natural conversational rhythm, friendly smile in the voice, never monotone or slow" }),
    cache: "no-store",
  });
  if (!speech.ok) {
    const detail = await speech.json().catch(() => ({})) as { error?: string; message?: string };
    return NextResponse.json({ message: `Rumik TTS failed (${speech.status}): ${detail.error || detail.message || "unknown provider error"}` }, { status: 502 });
  }
  return new Response(speech.body, { headers: { "Content-Type": speech.headers.get("content-type") || "audio/wav", "Cache-Control": "no-store", "X-Vaani-Text": encodeURIComponent(text) } });
}
