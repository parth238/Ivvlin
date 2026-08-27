-- Client credential + template layer for multi-tenant Vaani.
-- SAFE for live SSP:
--   - Additive only (new tables/functions/indexes/seed rows)
--   - Does NOT alter existing clients columns used by live n8n
--   - Does NOT change RLS on leads/messages/visits
--   - n8n continues on Docker env until workflows are switched to read these tables
--   - Service role (n8n) bypasses RLS as today
--
-- Purpose:
--   1) client_integrations  — per-client Interakt/Meta/Zoho/Vaani config + secrets
--   2) client_message_templates — per-client approved WA template names (replaces SSP_WA_TPL_*)
--   3) Routing helpers — resolve client_id from meta_page_id / WhatsApp number / webhook secret
--   4) Seed SSP + Airen rows (secrets left empty here; filled via service-role upsert, not git)

-- ---------------------------------------------------------------------------
-- 1) client_integrations
-- ---------------------------------------------------------------------------
create table if not exists public.client_integrations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  provider text not null
    check (provider in ('interakt', 'meta', 'zoho', 'vaani')),
  is_active boolean not null default true,
  -- Non-secret routing/settings (page ids, phone, domains, flags, template lang, etc.)
  config jsonb not null default '{}'::jsonb,
  -- API keys / tokens / refresh tokens. Never expose via anon/authenticated.
  secrets jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint client_integrations_client_provider_uniq unique (client_id, provider)
);

comment on table public.client_integrations is
  'Per-client messaging/CRM credentials. n8n should fetch by client_id+provider; Docker env is fallback only during migration.';
comment on column public.client_integrations.config is
  'Non-secret settings + routing keys (meta_page_id, whatsapp_display_number, country_code, accounts_domain, etc.).';
comment on column public.client_integrations.secrets is
  'Sensitive tokens/keys. Readable only via service_role (RLS denies authenticated/anon).';

create index if not exists idx_client_integrations_client
  on public.client_integrations (client_id);

create index if not exists idx_client_integrations_provider_active
  on public.client_integrations (provider, is_active)
  where is_active = true;

create index if not exists idx_client_integrations_meta_page_id
  on public.client_integrations ((config ->> 'meta_page_id'))
  where provider = 'meta'
    and is_active = true
    and nullif(config ->> 'meta_page_id', '') is not null;

create unique index if not exists uq_client_integrations_meta_page_id_active
  on public.client_integrations ((config ->> 'meta_page_id'))
  where provider = 'meta'
    and is_active = true
    and nullif(config ->> 'meta_page_id', '') is not null;

create index if not exists idx_client_integrations_wa_display
  on public.client_integrations ((config ->> 'whatsapp_display_number'))
  where provider = 'interakt'
    and is_active = true
    and nullif(config ->> 'whatsapp_display_number', '') is not null;

create unique index if not exists uq_client_integrations_wa_display_active
  on public.client_integrations ((config ->> 'whatsapp_display_number'))
  where provider = 'interakt'
    and is_active = true
    and nullif(config ->> 'whatsapp_display_number', '') is not null;

create index if not exists idx_client_integrations_interakt_secret
  on public.client_integrations ((secrets ->> 'interakt_webhook_secret'))
  where provider = 'interakt'
    and is_active = true
    and nullif(secrets ->> 'interakt_webhook_secret', '') is not null;

create index if not exists idx_client_integrations_meta_form_ids
  on public.client_integrations using gin ((config -> 'meta_form_ids'))
  where provider = 'meta';

create or replace function public.ivv_set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_client_integrations_updated_at on public.client_integrations;
create trigger trg_client_integrations_updated_at
  before update on public.client_integrations
  for each row execute function public.ivv_set_updated_at();

alter table public.client_integrations enable row level security;
alter table public.client_integrations force row level security;

revoke all on table public.client_integrations from anon;
revoke all on table public.client_integrations from authenticated;
grant select, insert, update, delete on table public.client_integrations to service_role;

-- Admins manage integrations from dashboard (full row including secrets).
-- Tenants never get direct table access; use list_client_integrations_safe() RPC.
drop policy if exists client_integrations_admin_all on public.client_integrations;
create policy client_integrations_admin_all
  on public.client_integrations
  for all
  to authenticated
  using (public.ivv_current_is_admin())
  with check (public.ivv_current_is_admin());

grant select, insert, update, delete on table public.client_integrations to authenticated;

-- Safe listing for tenant dashboards (no raw secrets)
create or replace function public.list_client_integrations_safe(p_client_id uuid default null)
returns table (
  id uuid,
  client_id uuid,
  provider text,
  is_active boolean,
  config jsonb,
  created_at timestamptz,
  updated_at timestamptz,
  has_interakt_api_key boolean,
  has_interakt_webhook_secret boolean,
  has_meta_page_access_token boolean,
  has_meta_app_secret boolean,
  has_zoho_client_secret boolean,
  has_zoho_refresh_token boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_client uuid;
  v_admin boolean;
begin
  v_admin := public.ivv_current_is_admin();
  v_client := public.ivv_current_client_id();

  if not v_admin and v_client is null then
    raise exception 'not authorized';
  end if;

  if p_client_id is not null and not v_admin and p_client_id is distinct from v_client then
    raise exception 'not authorized for client';
  end if;

  return query
  select
    ci.id,
    ci.client_id,
    ci.provider,
    ci.is_active,
    ci.config,
    ci.created_at,
    ci.updated_at,
    (ci.secrets ? 'interakt_api_key'),
    (ci.secrets ? 'interakt_webhook_secret'),
    (ci.secrets ? 'meta_page_access_token'),
    (ci.secrets ? 'meta_app_secret'),
    (ci.secrets ? 'zoho_client_secret'),
    (ci.secrets ? 'zoho_refresh_token')
  from public.client_integrations ci
  where (v_admin and (p_client_id is null or ci.client_id = p_client_id))
     or (not v_admin and ci.client_id = v_client);
end;
$$;

revoke all on function public.list_client_integrations_safe(uuid) from public, anon;
grant execute on function public.list_client_integrations_safe(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2) client_message_templates (replaces SSP_WA_TPL_* env map)
-- ---------------------------------------------------------------------------
create table if not exists public.client_message_templates (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  purpose text not null,
  provider text not null default 'interakt'
    check (provider in ('interakt', 'meta')),
  template_name text not null,
  language text not null default 'en',
  env_key text,
  body_param_count integer,
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint client_message_templates_uniq unique (client_id, purpose, provider)
);

comment on table public.client_message_templates is
  'Per-client approved WhatsApp template names by purpose. Prefer over SSP_WA_TPL_* env.';

create index if not exists idx_client_message_templates_client
  on public.client_message_templates (client_id);

create index if not exists idx_client_message_templates_purpose
  on public.client_message_templates (client_id, purpose)
  where is_active = true;

create index if not exists idx_client_message_templates_env_key
  on public.client_message_templates (client_id, env_key)
  where env_key is not null;

drop trigger if exists trg_client_message_templates_updated_at on public.client_message_templates;
create trigger trg_client_message_templates_updated_at
  before update on public.client_message_templates
  for each row execute function public.ivv_set_updated_at();

alter table public.client_message_templates enable row level security;

revoke all on table public.client_message_templates from anon;
grant select, insert, update, delete on table public.client_message_templates to service_role;
grant select, insert, update, delete on table public.client_message_templates to authenticated;

drop policy if exists client_message_templates_select_tenant on public.client_message_templates;
drop policy if exists client_message_templates_insert_tenant on public.client_message_templates;
drop policy if exists client_message_templates_update_tenant on public.client_message_templates;
drop policy if exists client_message_templates_delete_tenant on public.client_message_templates;

create policy client_message_templates_select_tenant
  on public.client_message_templates for select to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

create policy client_message_templates_insert_tenant
  on public.client_message_templates for insert to authenticated
  with check (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

create policy client_message_templates_update_tenant
  on public.client_message_templates for update to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  )
  with check (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

create policy client_message_templates_delete_tenant
  on public.client_message_templates for delete to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

-- ---------------------------------------------------------------------------
-- 3) Routing / fetch helpers
-- ---------------------------------------------------------------------------

create or replace function public.resolve_client_id_from_meta_page(p_page_id text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  with page as (
    select nullif(btrim(p_page_id), '') as page_id
  )
  select coalesce(
    (
      select ci.client_id
      from public.client_integrations ci, page
      where page.page_id is not null
        and ci.provider = 'meta'
        and ci.is_active = true
        and ci.config ->> 'meta_page_id' = page.page_id
      limit 1
    ),
    (
      select c.id
      from public.clients c, page
      where page.page_id is not null
        and c.facebook_page_id = page.page_id
      limit 1
    )
  );
$$;

create or replace function public.resolve_client_id_from_wa_number(p_phone text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  with norm as (
    select nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '') as digits
  )
  select coalesce(
    (
      select ci.client_id
      from public.client_integrations ci, norm
      where norm.digits is not null
        and ci.provider = 'interakt'
        and ci.is_active = true
        and regexp_replace(coalesce(ci.config ->> 'whatsapp_display_number', ''), '\D', '', 'g') = norm.digits
      limit 1
    ),
    (
      select c.id
      from public.clients c, norm
      where norm.digits is not null
        and regexp_replace(coalesce(c.whatsapp_display_number, ''), '\D', '', 'g') = norm.digits
      limit 1
    )
  );
$$;

create or replace function public.resolve_client_id_from_interakt_webhook_secret(p_secret text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select ci.client_id
  from public.client_integrations ci
  where ci.provider = 'interakt'
    and ci.is_active = true
    and nullif(btrim(p_secret), '') is not null
    and ci.secrets ->> 'interakt_webhook_secret' = btrim(p_secret)
  limit 1;
$$;

create or replace function public.get_client_integration(p_client_id uuid, p_provider text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', ci.id,
    'client_id', ci.client_id,
    'provider', ci.provider,
    'is_active', ci.is_active,
    'config', ci.config,
    'secrets', ci.secrets,
    'updated_at', ci.updated_at
  )
  from public.client_integrations ci
  where ci.client_id = p_client_id
    and ci.provider = p_provider
    and ci.is_active = true
  limit 1;
$$;

create or replace function public.get_client_message_template(
  p_client_id uuid,
  p_purpose text,
  p_provider text default 'interakt'
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', t.id,
    'client_id', t.client_id,
    'purpose', t.purpose,
    'provider', t.provider,
    'template_name', t.template_name,
    'language', t.language,
    'env_key', t.env_key,
    'body_param_count', t.body_param_count,
    'metadata', t.metadata
  )
  from public.client_message_templates t
  where t.client_id = p_client_id
    and t.purpose = p_purpose
    and t.provider = coalesce(nullif(p_provider, ''), 'interakt')
    and t.is_active = true
  limit 1;
$$;

create or replace function public.get_client_message_template_map(
  p_client_id uuid,
  p_provider text default 'interakt'
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_object_agg(t.purpose, jsonb_build_object(
      'template_name', t.template_name,
      'language', t.language,
      'env_key', t.env_key
    )),
    '{}'::jsonb
  )
  from public.client_message_templates t
  where t.client_id = p_client_id
    and t.provider = coalesce(nullif(p_provider, ''), 'interakt')
    and t.is_active = true;
$$;

-- Default PUBLIC execute must be revoked or anon can call SECURITY DEFINER RPCs.
revoke all on function public.resolve_client_id_from_meta_page(text) from public, anon;
revoke all on function public.resolve_client_id_from_wa_number(text) from public, anon;
revoke all on function public.resolve_client_id_from_interakt_webhook_secret(text) from public, anon, authenticated;
revoke all on function public.get_client_integration(uuid, text) from public, anon, authenticated;
revoke all on function public.get_client_message_template(uuid, text, text) from public, anon;
revoke all on function public.get_client_message_template_map(uuid, text) from public, anon;
revoke all on function public.list_client_integrations_safe(uuid) from public, anon;

grant execute on function public.resolve_client_id_from_meta_page(text) to service_role, authenticated;
grant execute on function public.resolve_client_id_from_wa_number(text) to service_role, authenticated;
grant execute on function public.resolve_client_id_from_interakt_webhook_secret(text) to service_role;
grant execute on function public.get_client_integration(uuid, text) to service_role;
grant execute on function public.get_client_message_template(uuid, text, text) to service_role, authenticated;
grant execute on function public.get_client_message_template_map(uuid, text) to service_role, authenticated;
grant execute on function public.list_client_integrations_safe(uuid) to service_role, authenticated;

-- ---------------------------------------------------------------------------
-- 4) Seed integrations (NON-SECRET config only) — SSP + Airen
-- ---------------------------------------------------------------------------
insert into public.client_integrations (client_id, provider, is_active, config, secrets)
values
  (
    '370d4053-be24-4368-8f8b-68d8d9da4b03',
    'interakt',
    true,
    jsonb_build_object(
      'country_code', '+91',
      'whatsapp_display_number', '919644326000',
      'messaging_provider', 'interakt',
      'template_lang', 'en'
    ),
    '{}'::jsonb
  ),
  (
    '370d4053-be24-4368-8f8b-68d8d9da4b03',
    'meta',
    true,
    jsonb_build_object(
      'meta_page_id', '837177003061836',
      'meta_graph_version', 'v21.0'
    ),
    '{}'::jsonb
  ),
  (
    '370d4053-be24-4368-8f8b-68d8d9da4b03',
    'zoho',
    true,
    jsonb_build_object(
      'accounts_domain', 'https://accounts.zoho.in',
      'crm_api_domain', 'https://www.zohoapis.in'
    ),
    '{}'::jsonb
  ),
  (
    '370d4053-be24-4368-8f8b-68d8d9da4b03',
    'vaani',
    true,
    jsonb_build_object(
      'manage_all_inbound', true,
      'messaging_provider', 'interakt',
      'template_lang', 'en',
      'country_code', '+91'
    ),
    '{}'::jsonb
  ),
  (
    '1fe4e5ee-beef-493c-8b2d-4e2b64561e47',
    'interakt',
    false,
    jsonb_build_object(
      'country_code', '+91',
      'messaging_provider', 'interakt',
      'template_lang', 'en'
    ),
    '{}'::jsonb
  ),
  (
    '1fe4e5ee-beef-493c-8b2d-4e2b64561e47',
    'meta',
    false,
    jsonb_build_object(
      'meta_graph_version', 'v21.0'
    ),
    '{}'::jsonb
  ),
  (
    '1fe4e5ee-beef-493c-8b2d-4e2b64561e47',
    'vaani',
    true,
    jsonb_build_object(
      'manage_all_inbound', true,
      'messaging_provider', 'interakt',
      'template_lang', 'en',
      'country_code', '+91'
    ),
    '{}'::jsonb
  )
on conflict (client_id, provider) do update
set
  is_active = excluded.is_active,
  config = public.client_integrations.config || excluded.config,
  updated_at = now();

-- ---------------------------------------------------------------------------
-- 5) Seed SSP template map (current production defaults / env fallbacks)
-- ---------------------------------------------------------------------------
insert into public.client_message_templates (
  client_id, purpose, provider, template_name, language, env_key, is_active
)
values
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'lead_intro', 'interakt', 'ssp_lead_intro_1', 'en', 'SSP_WA_TPL_LEAD_INTRO', true),
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'lead_welcome', 'interakt', 'ssp_lead_intro_2', 'en', 'SSP_WA_TPL_LEAD_WELCOME', true),
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'followup_1', 'interakt', 'ssp_followup_properties', 'en', 'SSP_WA_TPL_FOLLOWUP_1', true),
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'followup_2', 'interakt', 'ssp_followup_urgent', 'en', 'SSP_WA_TPL_FOLLOWUP_2', true),
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'followup_3', 'interakt', 'ssp_followup_social', 'en', 'SSP_WA_TPL_FOLLOWUP_3', true),
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'followup_4', 'interakt', 'ssp_followup_comparison', 'en', 'SSP_WA_TPL_FOLLOWUP_4', true),
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'followup_5', 'interakt', 'ssp_followup_breakup', 'en', 'SSP_WA_TPL_FOLLOWUP_5', true),
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'visit_24h', 'interakt', 'ssp_visit_reminder_24h', 'en', 'SSP_WA_TPL_VISIT_24H', true),
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'visit_2h', 'interakt', 'ssp_visit_reminder_2h', 'en', 'SSP_WA_TPL_VISIT_2H', true),
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'visit_no_show', 'interakt', 'ssp_visit_no_show', 'en', 'SSP_WA_TPL_VISIT_NO_SHOW', true),
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'visit_post', 'interakt', 'ssp_visit_post', 'en', 'SSP_WA_TPL_VISIT_POST', true),
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'sales_new_lead', 'interakt', 'ssp_sales_new_lead_9a', 'en', 'SSP_WA_TPL_SALES_NEW_LEAD', true),
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'sales_lead_hot', 'interakt', 'ssp_sales_lead_hot', 'en', 'SSP_WA_TPL_SALES_LEAD_HOT', true),
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'sales_handoff', 'interakt', 'ssp_sales_lead_handoff', 'en', 'SSP_WA_TPL_SALES_HANDOFF', true),
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'sales_site_visit_booked', 'interakt', '_ssp_sales_site_visit_booked', 'en', 'SSP_WA_TPL_SALES_SITE_VISIT_BOOKED', true),
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'sales_visit_24h', 'interakt', 'ssp_sales_visit_reminder_24h', 'en', 'SSP_WA_TPL_SALES_VISIT_24H', true),
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'sales_visit_2h', 'interakt', 'ssp_sales_visit_reminder_2h', 'en', 'SSP_WA_TPL_SALES_VISIT_2H', true),
  ('370d4053-be24-4368-8f8b-68d8d9da4b03', 'sales_location', 'interakt', 'ssp_sales_location_request', 'en', 'SSP_WA_TPL_SALES_LOCATION', true)
on conflict (client_id, purpose, provider) do update
set
  template_name = excluded.template_name,
  language = excluded.language,
  env_key = excluded.env_key,
  is_active = excluded.is_active,
  updated_at = now();
