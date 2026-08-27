-- Add sellxpert_lead_id column to leads table for Airen Group CRM 1-to-1 sync
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS sellxpert_lead_id text;

CREATE INDEX IF NOT EXISTS idx_leads_sellxpert_lead_id
  ON public.leads (sellxpert_lead_id)
  WHERE sellxpert_lead_id IS NOT NULL;

COMMENT ON COLUMN public.leads.sellxpert_lead_id IS 'SellXpert CRM internal lead ID for 1-to-1 bi-directional sync (Airen Group)';
