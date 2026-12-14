-- Lifecycle and discovery helpers for intensive grant corpus (plan Phase 1)
-- Safe to apply if columns already exist (handled with IF NOT EXISTS).

ALTER TABLE public.grant_opportunities
ADD COLUMN IF NOT EXISTS source_opportunity_status text;

COMMENT ON COLUMN public.grant_opportunities.source_opportunity_status IS 'Posted/forecasted/closed/archived etc. from upstream API when known';

ALTER TABLE public.grant_opportunities
ADD COLUMN IF NOT EXISTS first_seen_at timestamp with time zone DEFAULT now();

ALTER TABLE public.grant_opportunities
ADD COLUMN IF NOT EXISTS last_seen_at timestamp with time zone DEFAULT now();

ALTER TABLE public.grant_opportunities
ADD COLUMN IF NOT EXISTS archived_at timestamp with time zone;

ALTER TABLE public.grant_opportunities
ADD COLUMN IF NOT EXISTS is_discoverable boolean DEFAULT true;

COMMENT ON COLUMN public.grant_opportunities.is_discoverable IS 'When false, hide from default discovery lists (still may show in pipeline/admin)';

UPDATE public.grant_opportunities SET is_discoverable = true WHERE is_discoverable IS NULL;

CREATE INDEX IF NOT EXISTS idx_grant_opportunities_discoverable
ON public.grant_opportunities (is_discoverable, deadline)
WHERE is_discoverable = true;

