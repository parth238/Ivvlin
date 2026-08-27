import { Suspense } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireClientAuth } from "@/lib/auth/requireClientAuth";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { Lead } from "@/lib/types";
import LeadsPageClient from "@/components/dashboard/leads/LeadsPageClient";
import { mapDbLeadRowToLead } from "@/lib/leads/map-db-lead";
import { leadIsReEngaged } from "@/lib/leads/lead-table-fields";
import {
  classifyLeadBucket,
  leadIsCold,
  leadIsHot,
  leadIsWarm,
  parseLeadsFilterParam,
  type LeadsFilterParam,
} from "@/lib/dashboard/pipeline-buckets";
import { CRM_DATA_MODE } from "@/lib/dashboard/crm-data-mode";
import { isBrokerFormLead } from "@/lib/leads/broker-form-lead";

export default async function LeadsPage({
  searchParams,
}: {
  searchParams?: Promise<{ bucket?: string; filter?: string }>;
}) {
  const auth = await requireClientAuth();
  const clientId = auth.clientId;

  const db = createServiceRoleClient() ?? (await createSupabaseServerClient());
  if (!db) {
    return (
      <div className="p-8 text-white">
        <div className="text-[22px] font-medium">Leads</div>
        <div className="mt-2 text-[13px] text-[#737373]">Configure Supabase env vars to load real data.</div>
      </div>
    );
  }

  const LEADS_SELECT_FULL =
    "id, client_id, lead_id:ivvlin_lead_id, name, phone, email, score, status, stage, channel, primary_source, sources, created_at, last_contact_at, last_reply_at, last_customer_message_at, last_agent_response_at, bhk_preference, location_preference, budget, loan_required, property_interest, ad_project, primary_project_name, mode, vaani_managed, assigned_to, assigned_to_user_id, next_follow_up, message, preferred_lang, follow_up_step, follow_up_paused, dnd, instagram_psid, inbox_status, callback_time, callback_scheduled_at, ai_summary, ai_summary_updated_at";
  const LEADS_SELECT_NO_LOAN =
    "id, client_id, lead_id:ivvlin_lead_id, name, phone, email, score, status, stage, channel, primary_source, sources, created_at, last_contact_at, last_reply_at, last_customer_message_at, bhk_preference, location_preference, budget, property_interest, ad_project, primary_project_name, mode, vaani_managed, assigned_to, assigned_to_user_id, next_follow_up, message, preferred_lang, follow_up_step, follow_up_paused, dnd, instagram_psid, inbox_status, callback_time, callback_scheduled_at, ai_summary, ai_summary_updated_at";

  const leadsTable = CRM_DATA_MODE === "demo" ? "leads_test" : "leads";
  const visitsTable = CRM_DATA_MODE === "demo" ? "site_visits_test" : "site_visits";
  const visitsSelect =
    CRM_DATA_MODE === "demo"
      ? "lead_id, scheduled_at, status, external_visit_id"
      : "lead_id, scheduled_at, status";
  const voiceCallsPromise =
    CRM_DATA_MODE === "demo"
      ? db
          .from("voice_calls")
          .select("id,lead_id")
          .eq("client_id", clientId)
          .limit(5000)
      : Promise.resolve({ data: [], error: null });

  const [visitsRes, leadsResInitial, projectsRes, voiceCallsRes] = await Promise.all([
    db
      .from(visitsTable)
      .select(visitsSelect)
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(5000),
    db
      .from(leadsTable)
      .select(LEADS_SELECT_FULL)
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(5000),
    db
      .from("projects")
      .select("name, display_name, salesperson_name")
      .eq("client_id", clientId)
      .eq("is_active", true),
    voiceCallsPromise,
  ]);

  let leadsRes: {
    data: Record<string, unknown>[] | null;
    error: { message: string } | null;
  } = leadsResInitial as {
    data: Record<string, unknown>[] | null;
    error: { message: string } | null;
  };
  if (
    leadsRes.error &&
    /loan_required/i.test(leadsRes.error.message || "")
  ) {
    console.warn("[leads] loan_required missing — retrying without column");
    const retry = await db
      .from(leadsTable)
      .select(LEADS_SELECT_NO_LOAN)
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(5000);
    leadsRes = retry as {
      data: Record<string, unknown>[] | null;
      error: { message: string } | null;
    };
  }
  if (
    leadsRes.error &&
    /ad_project/i.test(leadsRes.error.message || "")
  ) {
    console.warn("[leads] ad_project missing — retrying without column");
    const withoutAd = LEADS_SELECT_FULL.replace(", ad_project", "").replace(
      "ad_project, ",
      "",
    );
    const retry = await db
      .from(leadsTable)
      .select(withoutAd)
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(5000);
    leadsRes = retry as {
      data: Record<string, unknown>[] | null;
      error: { message: string } | null;
    };
  }
  if (leadsRes.error && /vaani_managed/i.test(leadsRes.error.message || "")) {
    // Older local schemas may not have this flag. Keep the page usable there;
    // production SSP has it and therefore applies the silent-Zoho exclusion.
    console.warn("[leads] vaani_managed missing — retrying without column");
    const withoutVaani = (leadsRes.error && /loan_required/i.test(leadsRes.error.message || "")
      ? LEADS_SELECT_NO_LOAN
      : LEADS_SELECT_FULL
    ).replace(", vaani_managed", "");
    const retry = await db
      .from(leadsTable)
      .select(withoutVaani)
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(5000);
    leadsRes = retry as {
      data: Record<string, unknown>[] | null;
      error: { message: string } | null;
    };
  }

  if (leadsRes.error) {
    console.error("[leads] query failed", leadsRes.error.message);
    return (
      <div className="p-8 text-white">
        <div className="text-[22px] font-medium">Leads</div>
        <div className="mt-2 text-[13px] text-red-300">
          Could not load leads ({leadsRes.error.message}). Refresh and try again.
        </div>
      </div>
    );
  }

  if (visitsRes.error) {
    console.error(`[leads] ${visitsTable} query failed`, visitsRes.error.message);
  }

  const visitRows = visitsRes.data ?? [];
  const leadsRows = leadsRes.data ?? [];
  // SSP's client-facing CRM contains only the two active projects. Broker-form
  // and Vaani-disabled rows remain in the database for Zoho forwarding, but
  // must not appear in this dashboard or affect its counts.
  const visibleLeadRows = leadsRows.filter((raw) => {
    const row = raw as Record<string, unknown>;
    const projectText = [row.primary_project_name, row.property_interest, row.ad_project]
      .map((value) => String(value ?? "").toLowerCase())
      .join(" ")
      .replace(/[\u2010-\u2015_/-]+/g, " ");
    const isActiveProject = /\bmiracle\b/.test(projectText) || /\bone\s*street\b/.test(projectText) || /\bonestreet\b/.test(projectText);
    const vaaniManaged = row.vaani_managed;
    const silentlyForwarded = vaaniManaged === false || String(vaaniManaged ?? "").trim().toLowerCase() === "false";
    return isActiveProject && !silentlyForwarded && !isBrokerFormLead(row);
  });
  const projectRows = projectsRes.data ?? [];

  const leadRefByUuid = new Map<string, string>();
  for (const raw of visibleLeadRows) {
    const row = raw as { id?: string | null; lead_id?: string | null };
    const uuid = String(row.id ?? "").trim();
    const leadRef = String(row.lead_id ?? "").trim();
    if (uuid && leadRef) leadRefByUuid.set(uuid, leadRef);
  }
  const callLeadById = new Map<string, string>();
  for (const raw of voiceCallsRes.data ?? []) {
    const row = raw as { id?: string | null; lead_id?: string | null };
    const callId = String(row.id ?? "").trim();
    const linkedLeadId = String(row.lead_id ?? "").trim();
    const leadRef = leadRefByUuid.get(linkedLeadId) ?? linkedLeadId;
    if (callId && leadRef) callLeadById.set(callId, leadRef);
  }

  const siteVisitLeadIds = new Set<string>();
  const visitByLeadId: Record<string, { scheduled_at: string; status: string | null }> = {};
  for (const v of visitRows) {
    const row = v as {
      lead_id?: string | null;
      scheduled_at?: string | null;
      status?: string | null;
      external_visit_id?: string | null;
    };
    const directId = String(row.lead_id ?? "").trim();
    const externalCallId = String(row.external_visit_id ?? "").replace(/^voice-call:/, "").trim();
    const directLeadRef = leadRefByUuid.get(directId) ?? directId;
    const id = directLeadRef || callLeadById.get(externalCallId) || "";
    if (!id) continue;
    siteVisitLeadIds.add(id);
    // Keep the newest non-cancelled visit when multiple exist
    const st = String(row.status ?? "").toLowerCase();
    if (st === "cancelled") continue;
    if (!row.scheduled_at) continue;
    const existing = visitByLeadId[id];
    if (!existing) {
      visitByLeadId[id] = { scheduled_at: row.scheduled_at, status: row.status ?? null };
      continue;
    }
    const prev = new Date(existing.scheduled_at).getTime();
    const next = new Date(row.scheduled_at).getTime();
    if (!Number.isNaN(next) && (Number.isNaN(prev) || next > prev)) {
      visitByLeadId[id] = { scheduled_at: row.scheduled_at, status: row.status ?? null };
    }
  }

  // Stage-based site visits still count even without a site_visits row
  for (const r of visibleLeadRows) {
    const row = r as { lead_id?: string; stage?: string | null };
    const stage = String(row.stage ?? "").toLowerCase();
    if (row.lead_id && (stage.includes("site_visit") || stage.includes("visit_scheduled") || stage === "visited")) {
      siteVisitLeadIds.add(row.lead_id);
    }
  }

  const projectSalespersonByName: Record<string, string> = {};
  const projectsForForm: Array<{
    name: string;
    display_name: string;
    salesperson_name: string | null;
  }> = [];
  for (const p of projectRows) {
    const row = p as {
      name?: string | null;
      display_name?: string | null;
      salesperson_name?: string | null;
    };
    const display = String(row.display_name ?? row.name ?? "").trim();
    const name = String(row.name ?? display).trim();
    const sp = String(row.salesperson_name ?? "").trim();
    if (display || name) {
      projectsForForm.push({
        name: name || display,
        display_name: display || name,
        salesperson_name: sp || null,
      });
    }
    if (!sp) continue;
    for (const key of [row.name, row.display_name]) {
      const k = String(key ?? "")
        .trim()
        .toLowerCase();
      if (k) projectSalespersonByName[k] = sp;
    }
  }

  const leads = (visibleLeadRows as Array<Record<string, unknown>>).map(
    (r) => mapDbLeadRowToLead(r, clientId) as Lead,
  );

  const bucketCounts = leads.reduce(
    (acc, lead) => {
      acc[classifyLeadBucket(lead, siteVisitLeadIds)] += 1;
      return acc;
    },
    { new: 0, qualified: 0, warm: 0, hot: 0, site_visit: 0, closed: 0 },
  );

  const counts = {
    all: leads.length,
    hot: leads.filter(leadIsHot).length,
    warm: leads.filter(leadIsWarm).length,
    cold: leads.filter(leadIsCold).length,
    site_visit: bucketCounts.site_visit,
    lost: leads.filter((l) => String(l.status ?? "").toLowerCase() === "lost").length,
    new: bucketCounts.new,
    qualified: bucketCounts.qualified,
    closed: bucketCounts.closed,
    reengaged: leads.filter(leadIsReEngaged).length,
  };

  const resolved = searchParams ? await searchParams : undefined;
  const initialBucket = ((): LeadsFilterParam => {
    const fromFilter = parseLeadsFilterParam(resolved?.filter);
    if (fromFilter) return fromFilter;
    const fromBucket = parseLeadsFilterParam(resolved?.bucket);
    if (fromBucket) return fromBucket;
    return "all";
  })();

  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center p-8 text-[13px] text-[#888]">
          Loading leads…
        </div>
      }
    >
      <LeadsPageClient
        clientId={clientId}
        leads={leads}
        siteVisitLeadIds={[...siteVisitLeadIds]}
        visitByLeadId={visitByLeadId}
        projectSalespersonByName={projectSalespersonByName}
        projects={projectsForForm}
        initialBucket={initialBucket}
        counts={counts}
        showAssignedTo
        dataMode={CRM_DATA_MODE}
      />
    </Suspense>
  );
}
