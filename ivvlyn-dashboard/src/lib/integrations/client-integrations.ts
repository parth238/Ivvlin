import type { SupabaseClient } from "@supabase/supabase-js";

/** Live SSP tenant — Docker/env fallback only for this client during migration. */
export const SSP_CLIENT_ID = "370d4053-be24-4368-8f8b-68d8d9da4b03";
export const AIREN_CLIENT_ID = "1fe4e5ee-beef-493c-8b2d-4e2b64561e47";

export type IntegrationProvider = "interakt" | "meta" | "zoho" | "vaani";

export type ClientIntegrationRow = {
  id: string;
  client_id: string;
  provider: IntegrationProvider;
  is_active: boolean;
  config: Record<string, unknown>;
  secrets: Record<string, unknown>;
  updated_at?: string;
};

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function secretStr(secrets: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    const v = secrets[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
}

function configStr(config: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    const v = config[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
}

/** Service-role only — `get_client_integration` returns secrets. */
export async function fetchClientIntegration(
  svc: SupabaseClient,
  clientId: string,
  provider: IntegrationProvider,
): Promise<ClientIntegrationRow | null> {
  if (!clientId) return null;
  const { data, error } = await svc.rpc("get_client_integration", {
    p_client_id: clientId,
    p_provider: provider,
  });
  if (error || data == null) return null;
  const row = typeof data === "object" ? (data as Record<string, unknown>) : null;
  if (!row?.client_id || !row?.provider) return null;
  return {
    id: String(row.id ?? ""),
    client_id: String(row.client_id),
    provider: row.provider as IntegrationProvider,
    is_active: Boolean(row.is_active),
    config: asRecord(row.config),
    secrets: asRecord(row.secrets),
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  };
}

export async function resolveInteraktApiKey(
  svc: SupabaseClient,
  clientId: string,
): Promise<{ apiKey: string; countryCode: string; source: "supabase" | "env_fallback" | "none" }> {
  const integ = await fetchClientIntegration(svc, clientId, "interakt");
  const fromDb = secretStr(integ?.secrets ?? {}, "interakt_api_key", "api_key");
  const countryCode =
    configStr(integ?.config ?? {}, "country_code") ||
    process.env.INTERAKT_COUNTRY_CODE?.trim() ||
    "+91";

  if (fromDb) return { apiKey: fromDb, countryCode, source: "supabase" };

  // Env fallback only for SSP during migration — never for Airen / other tenants.
  if (clientId === SSP_CLIENT_ID) {
    const envKey = String(process.env.INTERAKT_API_KEY ?? "").trim();
    if (envKey) return { apiKey: envKey, countryCode, source: "env_fallback" };
  }

  return { apiKey: "", countryCode, source: "none" };
}

export type ZohoCredentials = {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
  accountsDomain: string;
  crmApiDomain: string;
  source: "supabase" | "env_fallback" | "none";
};

export async function resolveZohoCredentials(
  svc: SupabaseClient,
  clientId: string,
): Promise<ZohoCredentials> {
  const integ = await fetchClientIntegration(svc, clientId, "zoho");
  const secrets = integ?.secrets ?? {};
  const config = integ?.config ?? {};

  const refreshToken = secretStr(secrets, "zoho_refresh_token", "refresh_token");
  const oauthClientId = secretStr(secrets, "zoho_client_id", "client_id") || configStr(config, "zoho_client_id");
  const clientSecret = secretStr(secrets, "zoho_client_secret", "client_secret");
  const accountsDomain =
    configStr(config, "accounts_domain") ||
    process.env.ZOHO_ACCOUNTS_DOMAIN?.trim() ||
    "https://accounts.zoho.in";
  const crmApiDomain =
    configStr(config, "crm_api_domain") ||
    process.env.ZOHO_CRM_API_DOMAIN?.trim() ||
    "https://www.zohoapis.in";

  if (refreshToken && oauthClientId && clientSecret) {
    return {
      refreshToken,
      clientId: oauthClientId,
      clientSecret,
      accountsDomain,
      crmApiDomain,
      source: "supabase",
    };
  }

  if (clientId === SSP_CLIENT_ID) {
    const refresh = process.env.ZOHO_REFRESH_TOKEN?.trim() || "";
    const cid = process.env.ZOHO_CLIENT_ID?.trim() || "";
    const secret = process.env.ZOHO_CLIENT_SECRET?.trim() || "";
    if (refresh && cid && secret) {
      return {
        refreshToken: refresh,
        clientId: cid,
        clientSecret: secret,
        accountsDomain,
        crmApiDomain,
        source: "env_fallback",
      };
    }
  }

  return {
    refreshToken: "",
    clientId: "",
    clientSecret: "",
    accountsDomain,
    crmApiDomain,
    source: "none",
  };
}

/** Resolve tenant from Interakt webhook secret when body omits client_id. */
export async function resolveClientIdFromInteraktSecret(
  svc: SupabaseClient,
  secret: string,
): Promise<string | null> {
  const s = String(secret || "").trim();
  if (!s) return null;
  const { data, error } = await svc.rpc("resolve_client_id_from_interakt_webhook_secret", {
    p_secret: s,
  });
  if (error || !data) return null;
  return String(data);
}

export async function resolveClientIdFromWaNumber(
  svc: SupabaseClient,
  phone: string,
): Promise<string | null> {
  const p = String(phone || "").trim();
  if (!p) return null;
  const { data, error } = await svc.rpc("resolve_client_id_from_wa_number", { p_phone: p });
  if (error || !data) return null;
  return String(data);
}
