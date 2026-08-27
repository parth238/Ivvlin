import { VaaniVoiceWorkspace } from "@/components/dashboard/voice/RumikVaaniLab";
import { requireClientAuth } from "@/lib/auth/requireClientAuth";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { loadVaaniTestProject } from "@/lib/voice/test-persistence";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function VaaniVoicePage() {
  await requireClientAuth();
  const db = createServiceRoleClient();
  const { project } = db ? await loadVaaniTestProject(db) : { project: null };
  const projects = project ? [{ id: project.id, name: project.display_name || project.name || "Aakash Greens" }] : [];
  return <div className="p-3 pt-0 sm:p-8"><VaaniVoiceWorkspace projects={projects} /></div>;
}
