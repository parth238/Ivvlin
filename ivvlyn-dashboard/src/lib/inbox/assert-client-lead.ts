import type { SupabaseClient } from "@supabase/supabase-js";

export async function getClientProfileForUser(
  supabase: SupabaseClient,
  userId: string,
  opts?: { allowAdminClientId?: string | null },
): Promise<{ clientId: string; role: string } | { error: string; status: number }> {
  const { data: profile } = await supabase.from("profiles").select("role, client_id").eq("id", userId).maybeSingle();

  const typed = profile as { role?: string | null; client_id?: string | null } | null;
  const role = String(typed?.role ?? "");

  if (role === "client" && typed?.client_id) {
    return { clientId: typed.client_id, role };
  }

  // Admin impersonation: inbox APIs may pass ?clientId= when viewing a tenant.
  const adminClientId = String(opts?.allowAdminClientId ?? "").trim();
  if (role === "admin" && adminClientId) {
    return { clientId: adminClientId, role };
  }

  return { error: "Forbidden", status: 403 };
}

export type LeadOwnership = {
  leadId: string;
  leadUuid: string;
};

export async function assertLeadBelongsToClient(
  supabase: SupabaseClient,
  clientId: string,
  leadId: string,
): Promise<LeadOwnership | null> {
  const trimmed = String(leadId ?? "").trim();
  if (!trimmed) return null;

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed);

  let row: { id?: string; lead_id?: string } | null = null;

  if (isUuid) {
    const { data } = await supabase
      .from("leads")
      .select("id, lead_id:ivvlin_lead_id")
      .eq("client_id", clientId)
      .eq("id", trimmed)
      .maybeSingle();
    row = data as { id?: string; lead_id?: string } | null;
  }

  if (!row) {
    const { data } = await supabase
      .from("leads")
      .select("id, lead_id:ivvlin_lead_id")
      .eq("client_id", clientId)
      .eq("ivvlin_lead_id", trimmed)
      .maybeSingle();
    row = data as { id?: string; lead_id?: string } | null;
  }

  if (!row && !isUuid) {
    const { data } = await supabase
      .from("leads")
      .select("id, lead_id:ivvlin_lead_id")
      .eq("client_id", clientId)
      .eq("phone", trimmed)
      .maybeSingle();
    row = data as { id?: string; lead_id?: string } | null;
  }

  if (!row?.id) return null;
  const resolvedLeadId = row.lead_id?.trim() || row.id;
  return { leadId: resolvedLeadId, leadUuid: row.id };
}
