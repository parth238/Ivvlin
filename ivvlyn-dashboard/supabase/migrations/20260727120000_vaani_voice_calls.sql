-- Durable audit trail for OpenAI Realtime / SIP calls.  The audio remains with the
-- telephony provider unless a recording URL is explicitly stored.
create table if not exists public.voice_calls (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  client_id uuid not null references public.clients(id) on delete cascade,
  lead_id text,
  project_id uuid references public.projects(id) on delete set null,
  openai_call_id text unique,
  provider_call_id text,
  status text not null default 'started' check (status in ('started', 'completed', 'failed', 'transferred')),
  transcript text,
  summary jsonb,
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists voice_calls_client_created_idx on public.voice_calls(client_id, created_at desc);
create index if not exists voice_calls_lead_idx on public.voice_calls(client_id, lead_id);

-- Kept separate from consumer-facing project copy so sales can approve exactly
-- what the live voice agent is allowed to say.
alter table public.projects add column if not exists voice_context text;

alter table public.voice_calls enable row level security;
create policy "voice_calls_client_read" on public.voice_calls for select using (
  client_id in (select client_id from public.profiles where id = auth.uid())
);
