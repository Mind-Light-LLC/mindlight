-- ingestion_v1: registry columns for tiering / workers + cross-mirror ids on opportunities

ALTER TABLE public.grant_sources
  ADD COLUMN IF NOT EXISTS ingest_tier text,
  ADD COLUMN IF NOT EXISTS ingest_version text DEFAULT 'ingestion_v1',
  ADD COLUMN IF NOT EXISTS dedupe_strategy text,
  ADD COLUMN IF NOT EXISTS rfp_discovery_order jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS priority smallint DEFAULT 100,
  ADD COLUMN IF NOT EXISTS harvest_max_concurrency smallint,
  ADD COLUMN IF NOT EXISTS rate_limit_rps numeric;

ALTER TABLE public.grant_sources
  DROP CONSTRAINT IF EXISTS grant_sources_ingest_tier_check;

ALTER TABLE public.grant_sources
  ADD CONSTRAINT grant_sources_ingest_tier_check
  CHECK (
    ingest_tier IS NULL
    OR ingest_tier = ANY (
      ARRAY['cached'::text, 'federated'::text, 'metadata_only'::text]
    )
  );

COMMENT ON COLUMN public.grant_sources.ingest_tier IS 'cached | federated | metadata_only — routing for harvest / Phil (ingestion_v1)';
COMMENT ON COLUMN public.grant_sources.dedupe_strategy IS 'Human-readable dedupe key convention, e.g. legacy_opportunity_id';
COMMENT ON COLUMN public.grant_sources.rfp_discovery_order IS 'Ordered discovery stages (JSON array of strings) for NOFO/RFP resolution';
COMMENT ON COLUMN public.grant_sources.priority IS 'Lower runs first when ordering sources (ingestion_v1)';
COMMENT ON COLUMN public.grant_sources.harvest_max_concurrency IS 'Max parallel opportunity workers per harvest (null = sequential)';
COMMENT ON COLUMN public.grant_sources.rate_limit_rps IS 'Suggested client-side requests per second cap for this source';

UPDATE public.grant_sources
SET
  ingest_tier = COALESCE(ingest_tier, 'cached'),
  ingest_version = COALESCE(ingest_version, 'ingestion_v1'),
  priority = COALESCE(priority, 100)
WHERE ingest_tier IS NULL OR ingest_version IS NULL OR priority IS NULL;

ALTER TABLE public.grant_opportunities
  ADD COLUMN IF NOT EXISTS upstream_identifiers jsonb DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.grant_opportunities.upstream_identifiers IS 'Cross-mirror IDs (legacy_opportunity_id, opportunity_number, etc.) for dedupe and tracing';

CREATE INDEX IF NOT EXISTS idx_grant_sources_priority
ON public.grant_sources (priority, key);
