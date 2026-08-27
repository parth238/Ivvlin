import { NextResponse } from "next/server";
import { getUserWithProfile } from "@/lib/auth/getUser";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { buildElevenLabsDynamicVariables } from "@/lib/voice/elevenlabs-context";

const AGENT_ID = "agent_1601kya727wxesjs3df9ebezx97y";

export async function POST(req: Request) {
  const auth = await getUserWithProfile();
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!auth?.clientId) return NextResponse.json({ message: "Sign in to a client workspace first." }, { status: 401 });
  if (!key) return NextResponse.json({ message: "ELEVENLABS_API_KEY is not configured." }, { status: 503 });
  const requestBody = await req.json().catch(() => ({})) as { leadId?: string; demoProjectId?: string };
  const leadId = requestBody.leadId?.trim();
  const demoProjectId = requestBody.demoProjectId?.trim();
  if (!leadId && !demoProjectId) return NextResponse.json({ message: "Choose a lead or a demo project first." }, { status: 400 });
  const svc = createServiceRoleClient();
  if (!svc) return NextResponse.json({ message: "Supabase service role is not configured." }, { status: 503 });
  const { data: client } = await svc.from("clients").select("business_name").eq("id", auth.clientId).maybeSingle();
  if (!/sarthak\s+singapore/i.test(String((client as { business_name?: string | null } | null)?.business_name || ""))) {
    return NextResponse.json({ message: "The Vaani dummy lab is currently enabled only for Sarthak Singapore projects." }, { status: 403 });
  }
  type VoiceLead = { lead_id: string | null; name: string | null; primary_project_id?: string | null; primary_project_name: string | null; bhk_preference: string | null; size_preference?: string | null; budget: string | null; loan_required: string | null; purchase_timeline?: string | null; ai_summary?: string | null };
  const initial = leadId ? await svc
    .from("leads")
    .select("lead_id,name,primary_project_id,primary_project_name,bhk_preference,size_preference,budget,loan_required,purchase_timeline,ai_summary")
    .eq("client_id", auth.clientId).eq("lead_id", leadId).maybeSingle() : { data: null, error: null };
  let lead = initial.data as VoiceLead | null;
  let leadError = initial.error;
  // Allows a safe browser smoke test while the additive migration is awaiting
  // rollout; production gets the richer fields as soon as it is applied.
  if (leadId && leadError && /size_preference|purchase_timeline|ai_summary|primary_project_id/i.test(leadError.message)) {
    const fallback = await svc.from("leads")
      .select("lead_id,name,primary_project_name,bhk_preference,budget,loan_required")
      .eq("client_id", auth.clientId).eq("lead_id", leadId).maybeSingle();
    lead = fallback.data as VoiceLead | null;
    leadError = fallback.error;
  }
  if (leadId && (leadError || !lead)) return NextResponse.json({ message: "Lead not found in this workspace." }, { status: 404 });
  if (!lead) lead = { lead_id: `demo:${demoProjectId}`, name: "Demo caller", primary_project_name: null, bhk_preference: null, budget: null, loan_required: null };
  const l = lead as { primary_project_id?: string | null; primary_project_name?: string | null };
  let projectQuery = svc.from("projects").select("id,name,display_name,voice_context,salesperson_name,location_text,description,configurations,brochure_url,map_link").eq("client_id", auth.clientId).eq("is_active", true);
  projectQuery = demoProjectId ? projectQuery.eq("id", demoProjectId) : l.primary_project_id ? projectQuery.eq("id", l.primary_project_id) : projectQuery.or(`display_name.eq.${l.primary_project_name || ""},name.eq.${l.primary_project_name || ""}`);
  const { data: project, error: projectError } = await projectQuery.maybeSingle();
  if (projectError || !project) return NextResponse.json({ message: "This lead has no locked active project. Set primary_project_id before calling." }, { status: 409 });

  // Browser receives a short-lived signed URL and the already scoped context;
  // it never receives the ElevenLabs key or any other project's data.
  const url = new URL("https://api.elevenlabs.io/v1/convai/conversation/get-signed-url");
  url.searchParams.set("agent_id", AGENT_ID);
  const res = await fetch(url, { headers: { "xi-api-key": key }, cache: "no-store" });
  const elevenlabsBody = await res.json().catch(() => ({})) as { signed_url?: string; detail?: string };
  if (!res.ok || !elevenlabsBody.signed_url) return NextResponse.json({ message: elevenlabsBody.detail || "Could not create an ElevenLabs test session." }, { status: 502 });
  const toolToken = process.env.ELEVENLABS_TOOL_SECRET?.trim() || "";
  return NextResponse.json({
    signedUrl: elevenlabsBody.signed_url,
    dynamicVariables: buildElevenLabsDynamicVariables({ lead: lead as never, project: project as never, toolToken }),
  });
}
