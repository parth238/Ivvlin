-- Multi-tenant hardening for onboarding many clients on one Supabase project.
-- SAFE: no deletes, no drops of data, no changes to SSP lead/visit/project rows.
-- Service role (n8n / Vaani / workers) continues to bypass RLS unchanged.
--
-- Key fixes:
-- 1) Phone uniqueness becomes per-client (was global — blocked 2nd client same phone)
-- 2) Tenant RLS policies for site_visits, projects, sync_logs, outbound jobs
-- 3) Remove overly-permissive "ALL to public" policies that defeated tenant RLS
-- 4) sync_logs.client_id + backfill from leads (Zoho optional; column stays nullable)
-- 5) Composite indexes for tenant-scoped queries

-- ---------------------------------------------------------------------------
-- 0) Ensure RLS helper functions exist (SECURITY DEFINER — no recursion)
-- ---------------------------------------------------------------------------
create or replace function public.ivv_current_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
  );
$$;

create or replace function public.ivv_current_client_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.client_id
  from public.profiles p
  where p.id = auth.uid();
$$;

grant execute on function public.ivv_current_is_admin() to authenticated;
grant execute on function public.ivv_current_client_id() to authenticated;

-- ---------------------------------------------------------------------------
-- 1) Phone uniqueness: global → per client
--    Allows Client A and Client B to both have phone 9198… without collision.
--    SSP data unchanged; no duplicate (client_id, phone) pairs exist today.
-- ---------------------------------------------------------------------------
drop index if exists public.idx_leads_phone;

create unique index if not exists idx_leads_client_phone
  on public.leads (client_id, phone)
  where phone is not null and btrim(phone) <> '';

create index if not exists idx_leads_client_created_at
  on public.leads (client_id, created_at desc);

create index if not exists idx_leads_client_lead_id
  on public.leads (client_id, lead_id);

-- ---------------------------------------------------------------------------
-- 2) sync_logs: add client_id for tenant scoping (nullable; Zoho not required)
-- ---------------------------------------------------------------------------
alter table public.sync_logs
  add column if not exists client_id uuid references public.clients(id) on delete set null;

-- Backfill from leads (text business key). Does not delete any sync rows.
update public.sync_logs s
set client_id = l.client_id
from public.leads l
where s.client_id is null
  and s.lead_id is not null
  and s.lead_id = l.lead_id;

create index if not exists idx_sync_logs_client_created
  on public.sync_logs (client_id, created_at desc);

create index if not exists idx_sync_logs_client_lead
  on public.sync_logs (client_id, lead_id);

-- ---------------------------------------------------------------------------
-- 3) Composite indexes for site visits / conversations / activities
-- ---------------------------------------------------------------------------
create index if not exists idx_site_visits_client_created
  on public.site_visits (client_id, created_at desc);

create index if not exists idx_site_visits_client_lead
  on public.site_visits (client_id, lead_id);

create index if not exists idx_conversations_client_timestamp
  on public.conversations (client_id, "timestamp" desc);

create index if not exists idx_activities_client_timestamp
  on public.activities (client_id, "timestamp" desc);

create index if not exists idx_projects_client_active
  on public.projects (client_id, is_active);

-- ---------------------------------------------------------------------------
-- 4) Drop permissive ALL-to-public policies (name was misleading).
--    service_role key still bypasses RLS — n8n / Vaani unchanged.
--    authenticated tenants keep / gain explicit tenant policies below.
-- ---------------------------------------------------------------------------
drop policy if exists "Service role full access" on public.leads;
drop policy if exists "Service role full access" on public.conversations;
drop policy if exists "Service role full access" on public.activities;
drop policy if exists "Service role full access" on public.site_visits;
drop policy if exists "Service role full access" on public.properties;
drop policy if exists "Service role full access" on public.team_members;

-- ---------------------------------------------------------------------------
-- 5) Tenant RLS — site_visits
-- ---------------------------------------------------------------------------
alter table public.site_visits enable row level security;

drop policy if exists site_visits_select_tenant on public.site_visits;
drop policy if exists site_visits_insert_tenant on public.site_visits;
drop policy if exists site_visits_update_tenant on public.site_visits;
drop policy if exists site_visits_delete_tenant on public.site_visits;

create policy site_visits_select_tenant
  on public.site_visits for select to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

create policy site_visits_insert_tenant
  on public.site_visits for insert to authenticated
  with check (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

create policy site_visits_update_tenant
  on public.site_visits for update to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  )
  with check (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

create policy site_visits_delete_tenant
  on public.site_visits for delete to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

-- Keep explicit service_role policy (redundant with bypass, harmless)
drop policy if exists service_role_all_site_visits on public.site_visits;
create policy service_role_all_site_visits
  on public.site_visits for all to service_role
  using (true)
  with check (true);

-- ---------------------------------------------------------------------------
-- 6) Tenant RLS — projects
-- ---------------------------------------------------------------------------
alter table public.projects enable row level security;

drop policy if exists projects_select_tenant on public.projects;
drop policy if exists projects_insert_tenant on public.projects;
drop policy if exists projects_update_tenant on public.projects;
drop policy if exists projects_delete_tenant on public.projects;

create policy projects_select_tenant
  on public.projects for select to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

create policy projects_insert_tenant
  on public.projects for insert to authenticated
  with check (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

create policy projects_update_tenant
  on public.projects for update to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  )
  with check (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

create policy projects_delete_tenant
  on public.projects for delete to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

drop policy if exists service_role_all_projects on public.projects;
create policy service_role_all_projects
  on public.projects for all to service_role
  using (true)
  with check (true);

-- ---------------------------------------------------------------------------
-- 7) Tenant RLS — sync_logs (via client_id, fallback join for legacy nulls)
-- ---------------------------------------------------------------------------
alter table public.sync_logs enable row level security;

drop policy if exists sync_logs_select_tenant on public.sync_logs;
drop policy if exists sync_logs_insert_tenant on public.sync_logs;
drop policy if exists sync_logs_update_tenant on public.sync_logs;
drop policy if exists sync_logs_delete_tenant on public.sync_logs;

create policy sync_logs_select_tenant
  on public.sync_logs for select to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
    or exists (
      select 1
      from public.leads l
      where l.lead_id = sync_logs.lead_id
        and l.client_id = public.ivv_current_client_id()
    )
  );

create policy sync_logs_insert_tenant
  on public.sync_logs for insert to authenticated
  with check (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
    or client_id is null
  );

create policy sync_logs_update_tenant
  on public.sync_logs for update to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  )
  with check (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

create policy sync_logs_delete_tenant
  on public.sync_logs for delete to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

drop policy if exists service_role_all_sync_logs on public.sync_logs;
create policy service_role_all_sync_logs
  on public.sync_logs for all to service_role
  using (true)
  with check (true);

-- ---------------------------------------------------------------------------
-- 8) Tenant RLS — outbound_message_jobs (dashboard dead-letter views)
-- ---------------------------------------------------------------------------
alter table public.outbound_message_jobs enable row level security;

drop policy if exists outbound_jobs_select_tenant on public.outbound_message_jobs;
drop policy if exists outbound_jobs_insert_tenant on public.outbound_message_jobs;
drop policy if exists outbound_jobs_update_tenant on public.outbound_message_jobs;
drop policy if exists outbound_jobs_delete_tenant on public.outbound_message_jobs;

create policy outbound_jobs_select_tenant
  on public.outbound_message_jobs for select to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

create policy outbound_jobs_insert_tenant
  on public.outbound_message_jobs for insert to authenticated
  with check (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

create policy outbound_jobs_update_tenant
  on public.outbound_message_jobs for update to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  )
  with check (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

create policy outbound_jobs_delete_tenant
  on public.outbound_message_jobs for delete to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

drop policy if exists service_role_all_outbound_jobs on public.outbound_message_jobs;
create policy service_role_all_outbound_jobs
  on public.outbound_message_jobs for all to service_role
  using (true)
  with check (true);

-- ---------------------------------------------------------------------------
-- 9) messages: keep select-tenant; ensure service_role write policy present
-- ---------------------------------------------------------------------------
alter table public.messages enable row level security;

drop policy if exists service_role_all_messages on public.messages;
create policy service_role_all_messages
  on public.messages for all to service_role
  using (true)
  with check (true);

-- ---------------------------------------------------------------------------
-- 10) clients: ensure authenticated can only see own tenant (already present);
--     service_role full access for admin create + n8n lookups by phone_id
-- ---------------------------------------------------------------------------
drop policy if exists service_role_all_clients on public.clients;
create policy service_role_all_clients
  on public.clients for all to service_role
  using (true)
  with check (true);
