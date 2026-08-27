import { notFound } from "next/navigation";
import { VaaniVoiceWorkspace } from "@/components/dashboard/voice/RumikVaaniLab";
import { createAdminDataClient, fetchAdminClientById } from "@/lib/admin/clients-query";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { loadVaaniTestProject, VAANI_TEST_CLIENT_ID } from "@/lib/voice/test-persistence";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminTenantVoicePage({ params }: { params: Promise<{ clientId: string }> }) {
  await requireAdmin();
  const { clientId } = await params;
  const db = await createAdminDataClient();
  if (!db || !(await fetchAdminClientById(db, clientId))) notFound();
  const { project } = clientId === VAANI_TEST_CLIENT_ID ? await loadVaaniTestProject(db) : { project: null };
  const projects = project ? [{ id: project.id, name: project.display_name || project.name || "Aakash Greens" }] : [];
  return <div className="p-3 pt-0 sm:p-8"><VaaniVoiceWorkspace projects={projects} clientId={clientId} /></div>;
}
