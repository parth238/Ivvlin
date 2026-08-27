-- Loan requirement on leads (Yes / No / Unknown).
-- Separate from Vaani nurture; used by admin + salesperson dashboards.
alter table public.leads
  add column if not exists loan_required text;

comment on column public.leads.loan_required is
  'Whether the lead wants a home loan: Yes, No, or Unknown/null';
