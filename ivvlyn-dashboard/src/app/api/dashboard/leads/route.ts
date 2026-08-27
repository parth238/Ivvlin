import { NextResponse } from "next/server";
import { getClientProfileForUser } from "@/lib/inbox/assert-client-lead";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { canonicalizeLeadSource } from "@/lib/leads/lead-form-options";
import { upsertLeadToZoho } from "@/lib/zoho/upsert-lead";

type DbClient =
  | NonNullable<ReturnType<typeof createServiceRoleClient>>
  | NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;

function digitsPhone(raw: string): string {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.length === 10 && /^[6-9]/.test(d)) d = `91${d}`;
  return d;
}

function newLeadId(): string {
  return `L-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
}

function sourcesArray(raw: unknown): string[] {
  const s = String(raw ?? "Manual").trim() || "Manual";
  return [s];
}

function normalizeLoanRequired(v: unknown): "Yes" | "No" | "Unknown" | null {
  if (v == null || v === "") return null;
  const s = String(v).trim().toLowerCase();
  if (s === "yes" || s === "true" || s === "1" || s === "y") return "Yes";
  if (s === "no" || s === "false" || s === "0" || s === "n") return "No";
  if (s === "unknown") return "Unknown";
  return null;
}

async function logLeadActivity(
  db: DbClient,
  opts: {
    clientId: string;
    leadId: string;
    type: string;
    content: string;
    metadata?: Record<string, unknown>;
  },
) {
  try {
    await db.from("activities").insert({
      client_id: opts.clientId,
      lead_id: opts.leadId,
      type: opts.type,
      content: opts.content,
      channel: "dashboard",
      direction: "internal",
      is_automated: false,
      status: "ok",
      workflow_name: "dashboard_leads",
      metadata: opts.metadata ?? {},
      timestamp: new Date().toISOString(),
    });
  } catch {
    /* non-fatal */
  }
}

async function pushZohoAndLog(
  db: DbClient,
  clientId: string,
  lead: {
    lead_id: string;
    name: string;
    phone: string;
    email?: string | null;
    primary_project_name?: string | null;
    property_interest?: string | null;
    primary_source?: string | null;
    budget?: string | null;
    message?: string | null;
  },
): Promise<{ ok: boolean; zoho_lead_id?: string; error?: string; skipped?: boolean }> {
  const svc = createServiceRoleClient() ?? db;
  const result = await upsertLeadToZoho(
    {
      ...lead,
      stage: "new",
      status: "new",
    },
    { svc, clientId },
  );

  if (result.ok) {
    try {
      await db
        .from("leads")
        .update({ zoho_lead_id: result.zoho_lead_id })
        .eq("client_id", clientId)
        .eq("lead_id", lead.lead_id);
    } catch {
      /* non-fatal */
    }
    try {
      await db.from("sync_logs").insert({
        lead_id: lead.lead_id,
        client_id: clientId,
        integration: "zoho",
        action_type: "upsert",
        event_type: "dashboard_create",
        status: "success",
        error_message: "",
        zoho_lead_id: result.zoho_lead_id,
        payload: JSON.stringify({ zoho_via: "dashboard_add_lead" }),
      });
    } catch {
      /* non-fatal */
    }
    return { ok: true, zoho_lead_id: result.zoho_lead_id };
  }

  if (result.skipped) {
    return { ok: false, error: result.error, skipped: true };
  }

  try {
    await db.from("sync_logs").insert({
      lead_id: lead.lead_id,
      client_id: clientId,
      integration: "zoho",
      action_type: "upsert",
      event_type: "dashboard_create",
      status: "failed",
      error_message: result.error.slice(0, 500),
      payload: JSON.stringify({ zoho_via: "dashboard_add_lead" }),
    });
  } catch {
    /* non-fatal */
  }
  return { ok: false, error: result.error };
}

/** Create a lead manually (client portal) + push to Zoho in realtime. */
export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ ok: false }, { status: 500 });

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ ok: false }, { status: 401 });

  const prof = await getClientProfileForUser(supabase, userData.user.id);
  if ("error" in prof) return NextResponse.json({ ok: false, message: prof.error }, { status: prof.status });

  const body = (await req.json().catch(() => null)) as {
    name?: string;
    phone?: string;
    email?: string;
    budget?: string;
    loan_required?: string;
    property_interest?: string;
    primary_project_name?: string;
    bhk_preference?: string;
    location_preference?: string;
    source?: string;
    assigned_to?: string;
    message?: string;
    owner_summary?: string;
    internal_note?: string;
  } | null;

  const name = String(body?.name ?? "").trim();
  if (!name) {
    return NextResponse.json({ ok: false, message: "Name is required" }, { status: 400 });
  }

  const phone = digitsPhone(String(body?.phone ?? ""));
  if (phone.length < 10) {
    return NextResponse.json({ ok: false, message: "Valid phone required" }, { status: 400 });
  }

  const project =
    String(body?.primary_project_name ?? "").trim() ||
    String(body?.property_interest ?? "").trim() ||
    null;
  const source = canonicalizeLeadSource(body?.source ?? "Manual");
  const message =
    String(body?.internal_note ?? "").trim() ||
    String(body?.message ?? "").trim() ||
    String(body?.owner_summary ?? "").trim() ||
    null;
  const assignedTo = String(body?.assigned_to ?? "").trim() || null;

  const db = createServiceRoleClient() ?? supabase;
  const { data: existing } = await db
    .from("leads")
    .select("lead_id")
    .eq("client_id", prof.clientId)
    .eq("phone", phone)
    .maybeSingle();
  if ((existing as { lead_id?: string } | null)?.lead_id) {
    return NextResponse.json({ ok: false, message: "Lead with this phone already exists" }, { status: 409 });
  }

  const lead_id = newLeadId();
  const row: Record<string, unknown> = {
    lead_id,
    client_id: prof.clientId,
    name,
    phone,
    email: String(body?.email ?? "").trim() || null,
    budget: String(body?.budget ?? "").trim() || null,
    loan_required: normalizeLoanRequired(body?.loan_required),
    property_interest: String(body?.property_interest ?? "").trim() || project,
    primary_project_name: project,
    ad_project: project,
    bhk_preference: String(body?.bhk_preference ?? "").trim() || null,
    location_preference: String(body?.location_preference ?? "").trim() || null,
    primary_source: source,
    sources: sourcesArray(source),
    assigned_to: assignedTo,
    primary_salesperson_name: assignedTo,
    message,
    channel: "whatsapp",
    mode: "ai",
    stage: "new",
    status: "new",
    score: 25,
    follow_up_step: 0,
    vaani_managed: true,
  };

  let inserted: { id?: string; lead_id?: string } | null = null;
  const { data, error } = await db.from("leads").insert(row).select("id, lead_id").maybeSingle();
  if (error) {
    if (/loan_required|ad_project|vaani_managed|primary_salesperson_name/i.test(error.message)) {
      delete row.loan_required;
      delete row.ad_project;
      delete row.vaani_managed;
      delete row.primary_salesperson_name;
      const retry = await db.from("leads").insert(row).select("id, lead_id").maybeSingle();
      if (retry.error) {
        return NextResponse.json({ ok: false, message: retry.error.message }, { status: 500 });
      }
      inserted = retry.data as { id?: string; lead_id?: string } | null;
    } else {
      return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
    }
  } else {
    inserted = data as { id?: string; lead_id?: string } | null;
  }

  await logLeadActivity(db, {
    clientId: prof.clientId,
    leadId: lead_id,
    type: "lead_created",
    content: `Lead created from dashboard${project ? ` · ${project}` : ""}${assignedTo ? ` · assigned to ${assignedTo}` : ""}${message ? ` · note: ${message.slice(0, 160)}` : ""}`,
    metadata: { source, project, assigned_to: assignedTo },
  });

  // Realtime Zoho upsert before responding so CRM is updated immediately.
  const zoho = await pushZohoAndLog(db, prof.clientId, {
    lead_id,
    name,
    phone,
    email: row.email as string | null,
    primary_project_name: project,
    property_interest: (row.property_interest as string) || project,
    primary_source: source,
    budget: row.budget as string | null,
    message,
  });

  if (zoho.ok) {
    await logLeadActivity(db, {
      clientId: prof.clientId,
      leadId: lead_id,
      type: "zoho_synced",
      content: `Synced to Zoho (${zoho.zoho_lead_id})`,
      metadata: { zoho_lead_id: zoho.zoho_lead_id },
    });
  } else if (!zoho.skipped) {
    await logLeadActivity(db, {
      clientId: prof.clientId,
      leadId: lead_id,
      type: "zoho_sync_failed",
      content: `Zoho sync failed: ${zoho.error || "unknown"}`,
      metadata: { error: zoho.error },
    });
  }

  return NextResponse.json({ ok: true, lead: inserted, zoho });
}

/** Update lead fields after Vaani / manual edit. */
export async function PATCH(req: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ ok: false }, { status: 500 });

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ ok: false }, { status: 401 });

  const prof = await getClientProfileForUser(supabase, userData.user.id);
  if ("error" in prof) return NextResponse.json({ ok: false, message: prof.error }, { status: prof.status });

  const body = (await req.json().catch(() => null)) as {
    lead_id?: string;
    name?: string | null;
    phone?: string | null;
    email?: string | null;
    budget?: string | null;
    loan_required?: string | null;
    property_interest?: string | null;
    primary_project_name?: string | null;
    bhk_preference?: string | null;
    location_preference?: string | null;
    assigned_to?: string | null;
    source?: string | null;
    message?: string | null;
    owner_summary?: string | null;
    internal_note?: string | null;
    stage?: string | null;
    status?: string | null;
  } | null;

  const leadId = String(body?.lead_id ?? "").trim();
  if (!leadId) return NextResponse.json({ ok: false, message: "lead_id required" }, { status: 400 });

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(leadId);
  const db = createServiceRoleClient() ?? supabase;
  const leadLookup = db
    .from("leads")
    .select("id, lead_id:ivvlin_lead_id")
    .eq("client_id", prof.clientId);
  const { data: existing } = isUuid
    ? await leadLookup.eq("id", leadId).maybeSingle()
    : await leadLookup.eq("ivvlin_lead_id", leadId).maybeSingle();

  const foundLead = existing as { id?: string; lead_id?: string } | null;
  if (!foundLead?.id && !foundLead?.lead_id) {
    return NextResponse.json({ ok: false, message: "Not found" }, { status: 404 });
  }
  const leadUuid = foundLead?.id;

  const patch: Record<string, unknown> = {};
  const setStr = (key: string, val: unknown) => {
    if (val === undefined) return;
    if (val === null) {
      patch[key] = null;
      return;
    }
    const s = String(val).trim();
    patch[key] = s || null;
  };

  setStr("name", body?.name);
  if (body?.phone !== undefined) {
    const p = digitsPhone(String(body.phone ?? ""));
    if (p.length >= 10) patch.phone = p;
  }
  setStr("email", body?.email);
  setStr("budget", body?.budget);
  if (body?.loan_required !== undefined) {
    patch.loan_required = normalizeLoanRequired(body.loan_required);
  }
  setStr("property_interest", body?.property_interest);
  setStr("primary_project_name", body?.primary_project_name);
  setStr("bhk_preference", body?.bhk_preference);
  setStr("location_preference", body?.location_preference);
  if (body?.assigned_to !== undefined) {
    const sp = String(body.assigned_to ?? "").trim() || null;
    patch.assigned_to = sp;
    patch.primary_salesperson_name = sp;
  }
  if (body?.internal_note !== undefined) {
    setStr("message", body.internal_note);
  } else if (body?.owner_summary !== undefined) {
    setStr("message", body.owner_summary);
  } else {
    setStr("message", body?.message);
  }
  setStr("stage", body?.stage);
  setStr("status", body?.status);
  if (body?.source !== undefined) {
    const src = canonicalizeLeadSource(body.source);
    patch.primary_source = src;
    patch.sources = sourcesArray(src);
  }

  if (!Object.keys(patch).length) {
    return NextResponse.json({ ok: false, message: "No fields to update" }, { status: 400 });
  }

  const updateLeadRow = async (p: Record<string, unknown>) => {
    const q = db.from("leads").update(p).eq("client_id", prof.clientId);
    return leadUuid ? q.eq("id", leadUuid) : isUuid ? q.eq("id", leadId) : q.eq("ivvlin_lead_id", leadId);
  };

  let { error } = await updateLeadRow(patch);
  if (error && /primary_salesperson_name/i.test(error.message)) {
    delete patch.primary_salesperson_name;
    ({ error } = await updateLeadRow(patch));
  }
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 500 });

  const changed = Object.keys(patch).join(", ");
  await logLeadActivity(db, {
    clientId: prof.clientId,
    leadId,
    type: "lead_updated",
    content: `Lead updated from dashboard (${changed})`,
    metadata: { fields: Object.keys(patch) },
  });

  return NextResponse.json({ ok: true, lead_id: leadId });
}

/** Soft-delete a lead from the dashboard (marks closed/lost + timeline). */
export async function DELETE(req: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ ok: false }, { status: 500 });

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ ok: false }, { status: 401 });

  const prof = await getClientProfileForUser(supabase, userData.user.id);
  if ("error" in prof) return NextResponse.json({ ok: false, message: prof.error }, { status: prof.status });

  const body = (await req.json().catch(() => null)) as { lead_id?: string } | null;
  const leadId = String(body?.lead_id ?? "").trim();
  if (!leadId) return NextResponse.json({ ok: false, message: "lead_id required" }, { status: 400 });

  const db = createServiceRoleClient() ?? supabase;
  const { data: existing } = await db
    .from("leads")
    .select("id, lead_id, name")
    .eq("client_id", prof.clientId)
    .eq("lead_id", leadId)
    .maybeSingle();
  if (!(existing as { lead_id?: string } | null)?.lead_id) {
    return NextResponse.json({ ok: false, message: "Not found" }, { status: 404 });
  }

  const { error } = await db
    .from("leads")
    .update({
      status: "lost",
      stage: "closed_lost",
      follow_up_paused: true,
      dnd: true,
      mode: "human",
    })
    .eq("client_id", prof.clientId)
    .eq("lead_id", leadId);
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 500 });

  await logLeadActivity(db, {
    clientId: prof.clientId,
    leadId,
    type: "lead_deleted",
    content: `Lead deleted from dashboard (${(existing as { name?: string | null }).name || leadId})`,
    metadata: { soft_delete: true },
  });

  return NextResponse.json({ ok: true, lead_id: leadId });
}
