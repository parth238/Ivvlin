-- Keep a lead's project and inventory requirement separate for safe follow-ups.
alter table public.leads
  add column if not exists property_category text;

alter table public.leads
  drop constraint if exists leads_property_category_check;

alter table public.leads
  add constraint leads_property_category_check
  check (property_category is null or property_category in ('residential', 'commercial', 'plot'));

create index if not exists leads_client_project_category_idx
  on public.leads (client_id, primary_project_name, property_category)
  where property_category is not null;
