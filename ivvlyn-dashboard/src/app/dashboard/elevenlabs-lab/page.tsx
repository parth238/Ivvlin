import { ElevenLabsVaaniLab } from "@/components/dashboard/voice/ElevenLabsVaaniLab";
import { getUserWithProfile } from "@/lib/auth/getUser";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function ElevenLabsLabPage() {
  const auth = await getUserWithProfile();
  const supabase = createServiceRoleClient();
  const { data: client } = auth?.clientId && supabase
    ? await supabase.from("clients").select("business_name").eq("id", auth.clientId).maybeSingle()
    : { data: null };
  const isSarthak = /sarthak\s+singapore/i.test(String((client as { business_name?: string | null } | null)?.business_name || ""));
  if (!isSarthak) {
    return <div className="p-3 pt-0 sm:p-8"><section className="rounded-xl border border-[#1A1A1A] bg-[#0D0D0D] p-5 text-white"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-300">Vaani lab</p><h1 className="mt-1 text-xl font-semibold">No demo projects configured</h1><p className="mt-2 text-sm text-[#a3a3a3]">The ElevenLabs dummy-project lab is currently configured for Sarthak Singapore only. Aerin has no active projects to test yet.</p></section></div>;
  }
  const { data } = auth?.clientId && supabase
    ? await supabase.from("leads").select("lead_id,name,primary_project_name").eq("client_id", auth.clientId).not("primary_project_name", "is", null).order("created_at", { ascending: false }).limit(100)
    : { data: [] };
  const leads = (data ?? []).flatMap((row) => {
    const lead = row as { lead_id: string | null; name: string | null; primary_project_name: string | null };
    if (!lead.lead_id) return [];
    return [{ id: lead.lead_id, name: lead.name || "Unnamed lead", project: lead.primary_project_name || "Locked project" }];
  });
  const { data: projectRows } = auth?.clientId && supabase ? await supabase.from("projects").select("id,name,display_name").eq("client_id", auth.clientId).eq("is_active", true).order("display_name") : { data: [] };
  const projects = (projectRows ?? []).map((row) => { const p = row as { id: string; name: string | null; display_name: string | null }; return { id: p.id, name: p.display_name || p.name || "Unnamed project" }; });
  return <div className="p-3 pt-0 sm:p-8"><ElevenLabsVaaniLab leads={leads} projects={projects} /></div>;
}
