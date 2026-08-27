/**
 * Direct Zoho CRM lead upsert for dashboard-created leads.
 * Credentials resolve from Supabase `client_integrations` (Zoho) per tenant;
 * SSP may fall back to Docker env during migration.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveZohoCredentials, type ZohoCredentials } from "@/lib/integrations/client-integrations";

export type ZohoUpsertLeadInput = {
  lead_id: string;
  name: string;
  phone: string;
  email?: string | null;
  primary_project_name?: string | null;
  property_interest?: string | null;
  primary_source?: string | null;
  budget?: string | null;
  message?: string | null;
  stage?: string | null;
  status?: string | null;
};

export type ZohoUpsertResult =
  | { ok: true; zoho_lead_id: string }
  | { ok: false; error: string; skipped?: boolean };

function digitsPhone(raw: string): string {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.length === 10 && /^[6-9]/.test(d)) d = `91${d}`;
  return d;
}

function splitName(raw: string): { firstName: string; lastName: string } {
  const name = String(raw || "").trim() || "WhatsApp Lead";
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { firstName: "", lastName: parts[0] || "WhatsApp Lead" };
  return { firstName: parts.slice(0, -1).join(" "), lastName: parts[parts.length - 1]! };
}

function leadSourceLabel(raw: string | null | undefined): string {
  const s = String(raw || "").toLowerCase();
  if (s.includes("ctwa") || s.includes("click to whatsapp")) return "WhatsApp CTWA";
  if (/(meta|facebook|instagram|leadgen|leadform)/.test(s)) return "Meta Lead Form";
  if (s.includes("manual") || s.includes("dashboard")) return "WhatsApp";
  if (s.includes("website")) return "Website";
  return "WhatsApp";
}

async function zohoAccessToken(creds: ZohoCredentials): Promise<string> {
  if (!creds.refreshToken || !creds.clientId || !creds.clientSecret) {
    throw new Error("Zoho OAuth credentials missing for this client");
  }
  const accounts = creds.accountsDomain.replace(/\/$/, "");
  const body = new URLSearchParams({
    refresh_token: creds.refreshToken,
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    grant_type: "refresh_token",
  });
  const res = await fetch(`${accounts}/oauth/v2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const json = (await res.json().catch(() => null)) as { access_token?: string; error?: string } | null;
  const token = String(json?.access_token ?? "").trim();
  if (!token) throw new Error(json?.error || "Zoho token refresh failed");
  return token;
}

function buildRecord(lead: ZohoUpsertLeadInput): Record<string, string> {
  const { firstName, lastName } = splitName(lead.name);
  const project =
    String(lead.primary_project_name || lead.property_interest || "").trim() || "Not specified";
  const phone = digitsPhone(lead.phone);
  const record: Record<string, string> = {
    Last_Name: lastName,
    Phone: phone.startsWith("91") ? `+${phone}` : phone,
    Lead_Source: leadSourceLabel(lead.primary_source),
    Description: [
      "Vaani dashboard manual lead",
      `Lead ID: ${lead.lead_id}`,
      `Project: ${project}`,
      `Stage: ${lead.stage || "new"}`,
      `Status: ${lead.status || "new"}`,
      lead.budget ? `Budget: ${lead.budget}` : "",
      lead.message ? `Note: ${String(lead.message).slice(0, 400)}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  };
  if (firstName) record.First_Name = firstName;
  if (lead.email?.trim()) record.Email = lead.email.trim();
  return record;
}

/** Upsert lead into Zoho CRM for a specific tenant. */
export async function upsertLeadToZoho(
  lead: ZohoUpsertLeadInput,
  opts: { svc: SupabaseClient; clientId: string },
): Promise<ZohoUpsertResult> {
  try {
    if (!digitsPhone(lead.phone)) {
      return { ok: false, error: "phone required for Zoho" };
    }

    const creds = await resolveZohoCredentials(opts.svc, opts.clientId);
    if (creds.source === "none") {
      return { ok: false, error: "Zoho not configured for this client", skipped: true };
    }

    const token = await zohoAccessToken(creds);
    const apiBase = creds.crmApiDomain.replace(/\/$/, "");
    const res = await fetch(`${apiBase}/crm/v2/Leads/upsert`, {
      method: "POST",
      headers: {
        Authorization: `Zoho-oauthtoken ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        data: [buildRecord(lead)],
        duplicate_check_fields: ["Phone"],
        trigger: ["workflow"],
      }),
    });
    const json = (await res.json().catch(() => null)) as {
      data?: Array<{
        code?: string;
        status?: string;
        details?: { id?: string };
        message?: string;
      }>;
      message?: string;
    } | null;

    const row = json?.data?.[0];
    const zohoId = String(row?.details?.id ?? "").trim();
    if (!res.ok || !zohoId) {
      return {
        ok: false,
        error: row?.message || json?.message || `Zoho upsert failed (${res.status})`,
      };
    }
    return { ok: true, zoho_lead_id: zohoId };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Zoho upsert failed" };
  }
}
