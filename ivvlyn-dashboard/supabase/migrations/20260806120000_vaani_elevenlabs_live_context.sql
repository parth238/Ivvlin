-- Live data for Vaani's ElevenLabs calls.  Project context is intentionally
-- stored per project so a call can only be hydrated with its locked project.
alter table public.projects add column if not exists voice_context text;
alter table public.projects
  alter column voice_context type jsonb
  using case
    when voice_context is null then null
    when left(ltrim(voice_context), 1) in ('{', '[') then voice_context::jsonb
    else jsonb_build_object('approved_facts', jsonb_build_array(voice_context))
  end;

alter table public.leads
  add column if not exists ai_summary text,
  add column if not exists ai_summary_updated_at timestamptz,
  add column if not exists size_preference text,
  add column if not exists purchase_timeline text,
  add column if not exists primary_project_id uuid references public.projects(id) on delete set null;

create index if not exists leads_client_primary_project_idx
  on public.leads (client_id, primary_project_id);

create table if not exists public.voice_calls (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  client_id uuid not null references public.clients(id) on delete cascade,
  lead_id text,
  project_id uuid references public.projects(id) on delete set null,
  openai_call_id text unique,
  provider_call_id text,
  status text not null default 'started',
  transcript text,
  summary jsonb,
  metadata jsonb not null default '{}'::jsonb
);

alter table public.voice_calls
  add column if not exists elevenlabs_conversation_id text,
  add column if not exists provider_call_recording_url text,
  add column if not exists transcript_url text,
  add column if not exists call_duration_seconds integer;

create unique index if not exists voice_calls_elevenlabs_conversation_uidx
  on public.voice_calls (elevenlabs_conversation_id)
  where elevenlabs_conversation_id is not null;

create table if not exists public.voice_call_outcomes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  voice_call_id uuid not null references public.voice_calls(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  lead_id text not null,
  structured jsonb not null default '{}'::jsonb,
  ai_summary text,
  intent text,
  disposition text,
  no_show_reason text,
  visit_id uuid references public.site_visits(id) on delete set null
);

create index if not exists voice_call_outcomes_client_lead_idx
  on public.voice_call_outcomes (client_id, lead_id, created_at desc);

alter table public.voice_call_outcomes enable row level security;
create policy "voice_call_outcomes_client_read" on public.voice_call_outcomes for select using (
  client_id in (select client_id from public.profiles where id = auth.uid())
);
