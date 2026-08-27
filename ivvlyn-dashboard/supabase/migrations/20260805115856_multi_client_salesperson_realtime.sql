-- Multi-client salesperson directory + project assignment + Realtime for admin↔ sync.
-- SAFE for live SSP: additive tables/policies; existing tenant RLS kept for client/admin;
-- salesperson access stays company-wide when can_view_all_leads=true (Priyanka seeded that way).

-- ---------------------------------------------------------------------------
-- 1) Role helpers
-- ---------------------------------------------------------------------------
create or replace function public.ivv_current_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid();
$$;

create or replace function public.ivv_current_is_client_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'client'
  );
$$;

create or replace function public.ivv_current_is_salesperson()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'salesperson'
  );
$$;

revoke all on function public.ivv_current_role() from public, anon;
revoke all on function public.ivv_current_is_client_owner() from public, anon;
revoke all on function public.ivv_current_is_salesperson() from public, anon;
grant execute on function public.ivv_current_role() to authenticated, service_role;
grant execute on function public.ivv_current_is_client_owner() to authenticated, service_role;
grant execute on function public.ivv_current_is_salesperson() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2) salespeople (multi per company; optional link to auth profile)
-- ---------------------------------------------------------------------------
create table if not exists public.salespeople (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  profile_id uuid unique references public.profiles (id) on delete set null,
  full_name text not null,
  phone text,
  email text,
  is_active boolean not null default true,
  -- When true, salesperson sees all company leads (owner-style). Default false = assigned only.
  can_view_all_leads boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.salespeople is
  'Per-company salespeople. profile_id links login; project_salesperson_assignments routes leads by project.';

create index if not exists idx_salespeople_client_active
  on public.salespeople (client_id, is_active)
  where is_active = true;

create index if not exists idx_salespeople_phone
  on public.salespeople (client_id, phone)
  where phone is not null;

create unique index if not exists uq_salespeople_client_email
  on public.salespeople (client_id, lower(email))
  where email is not null and btrim(email) <> '';

drop trigger if exists trg_salespeople_updated_at on public.salespeople;
create trigger trg_salespeople_updated_at
  before update on public.salespeople
  for each row execute function public.ivv_set_updated_at();

alter table public.salespeople enable row level security;

revoke all on table public.salespeople from anon;
grant select, insert, update, delete on table public.salespeople to authenticated, service_role;

drop policy if exists salespeople_select_tenant on public.salespeople;
drop policy if exists salespeople_write_tenant on public.salespeople;

create policy salespeople_select_tenant
  on public.salespeople for select to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

create policy salespeople_write_tenant
  on public.salespeople for all to authenticated
  using (
    public.ivv_current_is_admin()
    or (
      client_id = public.ivv_current_client_id()
      and public.ivv_current_is_client_owner()
    )
  )
  with check (
    public.ivv_current_is_admin()
    or (
      client_id = public.ivv_current_client_id()
      and public.ivv_current_is_client_owner()
    )
  );

-- ---------------------------------------------------------------------------
-- 3) project → salesperson assignment (many salespeople per project)
-- ---------------------------------------------------------------------------
create table if not exists public.project_salesperson_assignments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  salesperson_id uuid not null references public.salespeople (id) on delete cascade,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  constraint project_salesperson_assignments_uniq unique (project_id, salesperson_id)
);

comment on table public.project_salesperson_assignments is
  'Routes leads for a project to one or more salespeople within the same client.';

create index if not exists idx_psa_client_project
  on public.project_salesperson_assignments (client_id, project_id);

create index if not exists idx_psa_salesperson
  on public.project_salesperson_assignments (salesperson_id);

-- Only one primary salesperson per project
create unique index if not exists uq_psa_primary_per_project
  on public.project_salesperson_assignments (project_id)
  where is_primary = true;

alter table public.project_salesperson_assignments enable row level security;

revoke all on table public.project_salesperson_assignments from anon;
grant select, insert, update, delete on table public.project_salesperson_assignments to authenticated, service_role;

drop policy if exists psa_select_tenant on public.project_salesperson_assignments;
drop policy if exists psa_write_tenant on public.project_salesperson_assignments;

create policy psa_select_tenant
  on public.project_salesperson_assignments for select to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
  );

create policy psa_write_tenant
  on public.project_salesperson_assignments for all to authenticated
  using (
    public.ivv_current_is_admin()
    or (
      client_id = public.ivv_current_client_id()
      and public.ivv_current_is_client_owner()
    )
  )
  with check (
    public.ivv_current_is_admin()
    or (
      client_id = public.ivv_current_client_id()
      and public.ivv_current_is_client_owner()
    )
  );

-- ---------------------------------------------------------------------------
-- 4) Access helper for leads (used by RLS + optional app checks)
-- ---------------------------------------------------------------------------
create or replace function public.ivv_can_access_lead(p_client_id uuid, p_assigned_to_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.ivv_current_is_admin()
    or (
      p_client_id is not null
      and p_client_id = public.ivv_current_client_id()
      and (
        -- Company owner / client dashboard: all leads
        public.ivv_current_is_client_owner()
        -- Salesperson with company-wide flag
        or exists (
          select 1 from public.salespeople s
          where s.profile_id = auth.uid()
            and s.client_id = p_client_id
            and s.is_active = true
            and s.can_view_all_leads = true
        )
        -- Salesperson assigned to this lead
        or (
          public.ivv_current_is_salesperson()
          and p_assigned_to_user_id is not null
          and p_assigned_to_user_id = auth.uid()
        )
        -- Salesperson with no salesperson row yet: fall back to tenant (legacy)
        or (
          public.ivv_current_is_salesperson()
          and not exists (
            select 1 from public.salespeople s
            where s.profile_id = auth.uid() and s.is_active = true
          )
        )
      )
    );
$$;

revoke all on function public.ivv_can_access_lead(uuid, uuid) from public, anon;
grant execute on function public.ivv_can_access_lead(uuid, uuid) to authenticated, service_role;

-- Primary salesperson for a project (for auto-assign)
create or replace function public.resolve_primary_salesperson_for_project(p_project_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select s.profile_id
  from public.project_salesperson_assignments a
  join public.salespeople s on s.id = a.salesperson_id
  where a.project_id = p_project_id
    and a.is_primary = true
    and s.is_active = true
    and s.profile_id is not null
  limit 1;
$$;

revoke all on function public.resolve_primary_salesperson_for_project(uuid) from public, anon;
grant execute on function public.resolve_primary_salesperson_for_project(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5) Tighten leads RLS for salesperson assignment (client/admin unchanged)
-- ---------------------------------------------------------------------------
drop policy if exists leads_select_tenant on public.leads;
drop policy if exists leads_update_tenant on public.leads;
drop policy if exists leads_insert_tenant on public.leads;
drop policy if exists leads_delete_tenant on public.leads;

create policy leads_select_tenant
  on public.leads for select to authenticated
  using (public.ivv_can_access_lead(client_id, assigned_to_user_id));

create policy leads_insert_tenant
  on public.leads for insert to authenticated
  with check (
    public.ivv_current_is_admin()
    or (
      client_id = public.ivv_current_client_id()
      and (
        public.ivv_current_is_client_owner()
        or public.ivv_current_is_salesperson()
      )
    )
  );

create policy leads_update_tenant
  on public.leads for update to authenticated
  using (public.ivv_can_access_lead(client_id, assigned_to_user_id))
  with check (public.ivv_can_access_lead(client_id, assigned_to_user_id));

create policy leads_delete_tenant
  on public.leads for delete to authenticated
  using (
    public.ivv_current_is_admin()
    or (
      client_id = public.ivv_current_client_id()
      and public.ivv_current_is_client_owner()
    )
  );

-- site_visits: salesperson can touch visits for accessible leads
drop policy if exists site_visits_select_tenant on public.site_visits;
drop policy if exists site_visits_insert_tenant on public.site_visits;
drop policy if exists site_visits_update_tenant on public.site_visits;
drop policy if exists site_visits_delete_tenant on public.site_visits;

create policy site_visits_select_tenant
  on public.site_visits for select to authenticated
  using (
    public.ivv_current_is_admin()
    or (
      client_id = public.ivv_current_client_id()
      and (
        public.ivv_current_is_client_owner()
        or exists (
          select 1 from public.salespeople s
          where s.profile_id = auth.uid() and s.client_id = site_visits.client_id
            and s.is_active and s.can_view_all_leads
        )
        or exists (
          select 1 from public.leads l
          where l.lead_id = site_visits.lead_id
            and l.client_id = site_visits.client_id
            and public.ivv_can_access_lead(l.client_id, l.assigned_to_user_id)
        )
      )
    )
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
    or (
      client_id = public.ivv_current_client_id()
      and public.ivv_current_is_client_owner()
    )
  );

-- ---------------------------------------------------------------------------
-- 6) Realtime: admin dashboard + salesperson app two-way updates
-- ---------------------------------------------------------------------------
alter table public.leads replica identity full;
alter table public.site_visits replica identity full;

do $$
begin
  begin
    alter publication supabase_realtime add table public.leads;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.site_visits;
  exception when duplicate_object then null;
  end;
end $$;

-- ---------------------------------------------------------------------------
-- 7) Harden legacy team_members with client_id (optional link; non-breaking)
-- ---------------------------------------------------------------------------
alter table public.team_members
  add column if not exists client_id uuid references public.clients (id) on delete cascade;

alter table public.team_members
  add column if not exists profile_id uuid references public.profiles (id) on delete set null;

create index if not exists idx_team_members_client
  on public.team_members (client_id);

-- ---------------------------------------------------------------------------
-- 8) Seed SSP: Priyanka salesperson + all active projects (primary)
-- ---------------------------------------------------------------------------
insert into public.salespeople (
  client_id, profile_id, full_name, phone, email, is_active, can_view_all_leads
)
select
  '370d4053-be24-4368-8f8b-68d8d9da4b03',
  '8d91b679-840b-4003-9a05-3834db4cdb71',
  coalesce(p.full_name, 'Priyanka'),
  c.salesperson_phone,
  p.email,
  true,
  true
from public.profiles p
cross join public.clients c
where p.id = '8d91b679-840b-4003-9a05-3834db4cdb71'
  and c.id = '370d4053-be24-4368-8f8b-68d8d9da4b03'
on conflict (profile_id) do update
set
  full_name = excluded.full_name,
  phone = coalesce(excluded.phone, public.salespeople.phone),
  email = coalesce(excluded.email, public.salespeople.email),
  is_active = true,
  can_view_all_leads = true,
  updated_at = now();

-- Also seed a generic "Sales Team" contact from clients.salesperson_* if distinct phone
insert into public.salespeople (client_id, profile_id, full_name, phone, email, is_active, can_view_all_leads)
select
  c.id,
  null,
  coalesce(nullif(trim(c.salesperson_name), ''), 'Sales Team'),
  nullif(trim(c.salesperson_phone), ''),
  null,
  true,
  false
from public.clients c
where c.id = '370d4053-be24-4368-8f8b-68d8d9da4b03'
  and nullif(trim(c.salesperson_phone), '') is not null
  and not exists (
    select 1 from public.salespeople s
    where s.client_id = c.id
      and s.phone = c.salesperson_phone
  );

-- Assign Priyanka as primary on all active SSP projects
insert into public.project_salesperson_assignments (client_id, project_id, salesperson_id, is_primary)
select
  p.client_id,
  p.id,
  s.id,
  true
from public.projects p
join public.salespeople s
  on s.client_id = p.client_id
 and s.profile_id = '8d91b679-840b-4003-9a05-3834db4cdb71'
where p.client_id = '370d4053-be24-4368-8f8b-68d8d9da4b03'
  and coalesce(p.is_active, true) = true
on conflict (project_id, salesperson_id) do update
set is_primary = true;

-- Note: do NOT mass-backfill leads.assigned_to_user_id — Priyanka has can_view_all_leads=true.
-- New leads should set assigned_to_user_id via resolve_primary_salesperson_for_project() in app/n8n.
