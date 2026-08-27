-- Durable, tenant-scoped context for LiveKit Vaani sessions. Transcripts
-- remain in public.messages so the existing Inbox stays the source of truth.

create table if not exists public.voice_sessions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz,
  client_id uuid not null references public.clients(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete restrict,
  lead_uuid uuid references public.leads(id) on delete set null,
  lead_id text,
  mode text not null check (mode in ('lead', 'demo')),
  transport text not null check (transport in ('browser', 'phone')),
  display_name text not null,
  livekit_room text not null unique,
  provider_call_id text unique,
  status text not null default 'created' check (status in ('created', 'active', 'ended', 'failed')),
  metadata jsonb not null default '{}'::jsonb,
  check (
    (mode = 'lead' and lead_uuid is not null and coalesce(lead_id, '') <> '')
    or (mode = 'demo' and lead_uuid is null)
  )
);

create index if not exists voice_sessions_client_created_idx
  on public.voice_sessions (client_id, created_at desc);
create index if not exists voice_sessions_lead_created_idx
  on public.voice_sessions (lead_uuid, created_at desc)
  where lead_uuid is not null;

create table if not exists public.voice_tool_actions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_id uuid not null references public.clients(id) on delete cascade,
  voice_session_id uuid not null references public.voice_sessions(id) on delete cascade,
  action text not null check (action in ('record_turn', 'update_lead', 'book_visit', 'end_session')),
  idempotency_key text not null,
  status text not null default 'pending' check (status in ('pending', 'completed', 'failed')),
  request jsonb not null default '{}'::jsonb,
  result jsonb not null default '{}'::jsonb,
  unique (voice_session_id, idempotency_key)
);

create index if not exists voice_tool_actions_session_created_idx
  on public.voice_tool_actions (voice_session_id, created_at desc);

alter table public.messages add column if not exists voice_session_id uuid
  references public.voice_sessions(id) on delete set null;
alter table public.messages add column if not exists client_id uuid
  references public.clients(id) on delete set null;
-- Existing WhatsApp rows acquire their tenant from the attached lead. Demo
-- rows have no lead, so their tenant is written explicitly by the voice API.
update public.messages m
set client_id = l.client_id
from public.leads l
where m.client_id is null and m.lead_id = l.id;
alter table public.messages alter column lead_id drop not null;

create index if not exists messages_voice_session_created_idx
  on public.messages (voice_session_id, created_at asc)
  where voice_session_id is not null;
create index if not exists messages_client_created_idx
  on public.messages (client_id, created_at desc)
  where client_id is not null;
create unique index if not exists messages_voice_session_provider_uidx
  on public.messages (voice_session_id, provider_message_id)
  where voice_session_id is not null
    and provider_message_id is not null
    and provider_message_id <> '';

alter table public.voice_sessions enable row level security;
alter table public.voice_tool_actions enable row level security;

drop policy if exists voice_sessions_select_tenant on public.voice_sessions;
create policy voice_sessions_select_tenant
  on public.voice_sessions for select to authenticated
  using (public.ivv_current_is_admin() or client_id = public.ivv_current_client_id());

drop policy if exists voice_tool_actions_select_tenant on public.voice_tool_actions;
create policy voice_tool_actions_select_tenant
  on public.voice_tool_actions for select to authenticated
  using (public.ivv_current_is_admin() or client_id = public.ivv_current_client_id());

drop policy if exists service_role_all_voice_sessions on public.voice_sessions;
create policy service_role_all_voice_sessions
  on public.voice_sessions for all to service_role
  using (true) with check (true);

drop policy if exists service_role_all_voice_tool_actions on public.voice_tool_actions;
create policy service_role_all_voice_tool_actions
  on public.voice_tool_actions for all to service_role
  using (true) with check (true);

drop policy if exists messages_select_tenant on public.messages;
create policy messages_select_tenant
  on public.messages for select to authenticated
  using (
    public.ivv_current_is_admin()
    or client_id = public.ivv_current_client_id()
    or exists (
      select 1
      from public.leads l
      where l.id = messages.lead_id
        and l.client_id = public.ivv_current_client_id()
    )
  );

alter publication supabase_realtime add table public.voice_sessions;
