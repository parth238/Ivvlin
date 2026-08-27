-- Add callback scheduling columns to leads table for site visit fallback callbacks
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS callback_time text,
  ADD COLUMN IF NOT EXISTS callback_scheduled_at timestamptz;

COMMENT ON COLUMN public.leads.callback_time IS 'Lead requested callback timing text e.g. Kal 4 baje or Tomorrow 11 AM';
COMMENT ON COLUMN public.leads.callback_scheduled_at IS 'Parsed ISO timestamp for the scheduled callback';
