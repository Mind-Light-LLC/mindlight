-- Phase 1 world-model: add registration fields to nonprofits table.
-- Supports multi-country nonprofit modeling (US = full Phil workspace; non-US = read-only, coming soon).

ALTER TABLE public.nonprofits
  ADD COLUMN IF NOT EXISTS country text NOT NULL DEFAULT 'US',
  ADD COLUMN IF NOT EXISTS registration_number text,
  ADD COLUMN IF NOT EXISTS registration_type text;

CREATE INDEX IF NOT EXISTS idx_nonprofits_country ON public.nonprofits (country);

COMMENT ON COLUMN public.nonprofits.country IS 'ISO 3166-1 alpha-2. US = full Phil workspace; non-US = read-only, coming soon.';
COMMENT ON COLUMN public.nonprofits.registration_number IS 'Primary registration/charity number (non-US equivalents of EIN).';
COMMENT ON COLUMN public.nonprofits.registration_type IS 'Registration type (501c3, CIO, etc). Country-specific.';
