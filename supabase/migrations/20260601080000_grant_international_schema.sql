-- Grant international scale schema
--
-- Why this exists
--   The grants feature is expanding beyond US federal/state grants to cover
--   government and foundation grants from the UK, Canada, Australia, and EU.
--   The existing country_code (single value, default 'US') and grant_type
--   ('federal'/'state'/'foundation'/etc.) columns lack the precision needed
--   to:
--     (a) match multi-country grants to nonprofits operating across borders
--     (b) filter grants by eligible entity type (nonprofits only vs. any org)
--     (c) express funding amounts in local currency
--     (d) track nonprofit legal structure for eligibility pre-screening
--
-- What each column does
--
--   grant_opportunities.jurisdiction_level
--     Geographic scope of the grant: federal | national | state | county |
--     city | international. Distinct from grant_type (which describes the
--     funder category). A UK government grant is type='government', level='national'.
--
--   grant_opportunities.country_codes
--     Array of ISO 3166-1 alpha-2 codes for multi-country grants. An EU-wide
--     grant would have country_codes = '{AT,BE,BG,...}'. Supplements country_code
--     (which stays as the primary country) for eligibility filtering.
--
--   grant_opportunities.eligible_entity_types
--     Who can apply: nonprofit | government | for_profit | individual |
--     university | tribal | any. Enables pre-screening before a nonprofit
--     views the grant.
--
--   grant_opportunities.currency
--     ISO 4217 currency code for amount_min/amount_max. Defaults to 'USD'.
--     Needed to display amounts in local currency and to avoid comparing
--     USD amounts with GBP/EUR amounts.
--
--   nonprofits.legal_entity_type
--     Organization's legal structure: 501c3 | 501c4 | 501c6 | LLC |
--     benefit_corp | government | unincorporated | other. Used to match
--     eligible_entity_types on grants. Nullable — not yet known for all orgs.
--
--   nonprofits.registered_jurisdictions
--     Countries and states/provinces where the org holds formal registration.
--     Array of codes like '{US,CA,GB}' or '{US-NY,US-CA}'. Used to widen
--     jurisdiction matching beyond country_code alone.
--
-- RPC: match_grant_opportunities_for_nonprofit
--     Server-side jurisdiction-aware grant discovery. Takes a nonprofit_id,
--     looks up its country_code and embedding, filters and scores grants,
--     returns up to p_match_count rows with a country_match flag. Replaces
--     the client-side jurisdiction pre-filter added in Wave B when useGrantsData
--     is updated to call this RPC directly.
--
-- Idempotency
--   ADD COLUMN IF NOT EXISTS and CREATE OR REPLACE used throughout.

BEGIN;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. grant_opportunities — new international columns
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.grant_opportunities
  ADD COLUMN IF NOT EXISTS jurisdiction_level text,
  ADD COLUMN IF NOT EXISTS country_codes text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS eligible_entity_types text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'USD';

COMMENT ON COLUMN public.grant_opportunities.jurisdiction_level IS
  'Geographic scope of the grant: federal | national | state | county | city | international. '
  'Distinct from grant_type (funder category). Nullable until enrichment populates it.';

COMMENT ON COLUMN public.grant_opportunities.country_codes IS
  'ISO 3166-1 alpha-2 codes for multi-country grants (e.g. EU-wide: many codes). '
  'Supplements country_code (primary country). Empty array = single country only.';

COMMENT ON COLUMN public.grant_opportunities.eligible_entity_types IS
  'Who can apply: nonprofit | government | for_profit | individual | university | tribal | any. '
  'Empty array = no restriction data yet. Used for pre-screening.';

COMMENT ON COLUMN public.grant_opportunities.currency IS
  'ISO 4217 currency code for amount_min/amount_max (e.g. USD, GBP, EUR, CAD). '
  'Defaults to USD. Set during ingestion for non-US grants.';

-- ────────────────────────────────────────────────────────────────────────────
-- 2. nonprofits — legal structure and multi-jurisdiction registration
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.nonprofits
  ADD COLUMN IF NOT EXISTS legal_entity_type text,
  ADD COLUMN IF NOT EXISTS registered_jurisdictions text[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN public.nonprofits.legal_entity_type IS
  'Legal structure: 501c3 | 501c4 | 501c6 | LLC | benefit_corp | government | '
  'unincorporated | other. Used to match grant eligible_entity_types. '
  'Nullable — not yet known for all organizations.';

COMMENT ON COLUMN public.nonprofits.registered_jurisdictions IS
  'ISO country codes and/or state codes where the org holds formal registration, '
  'e.g. {US, CA, GB} or {US-NY, US-CA}. Used to widen jurisdiction matching '
  'beyond country_code alone. Empty array = only registered in country_code jurisdiction.';

-- ────────────────────────────────────────────────────────────────────────────
-- 3. Indexes on new columns (partial / lightweight)
-- ────────────────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_grant_opps_jurisdiction_level
  ON public.grant_opportunities (jurisdiction_level)
  WHERE jurisdiction_level IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_grant_opps_currency
  ON public.grant_opportunities (currency)
  WHERE currency != 'USD';

CREATE INDEX IF NOT EXISTS idx_nonprofits_legal_entity_type
  ON public.nonprofits (legal_entity_type)
  WHERE legal_entity_type IS NOT NULL;

-- GIN index for array containment queries on eligible_entity_types
CREATE INDEX IF NOT EXISTS idx_grant_opps_eligible_entity_types
  ON public.grant_opportunities USING gin (eligible_entity_types);

CREATE INDEX IF NOT EXISTS idx_nonprofits_registered_jurisdictions
  ON public.nonprofits USING gin (registered_jurisdictions);

-- ────────────────────────────────────────────────────────────────────────────
-- 4. RPC: match_grant_opportunities_for_nonprofit
--    Server-side jurisdiction-aware grant discovery. Wave D will update
--    useGrantsData to call this instead of separate query + match_grant_opportunities.
-- ────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.match_grant_opportunities_for_nonprofit(
  p_nonprofit_id uuid,
  p_match_count integer DEFAULT 200,
  p_include_all_countries boolean DEFAULT false
)
RETURNS TABLE(
  id uuid,
  title text,
  funder_name text,
  description text,
  amount_min numeric,
  amount_max numeric,
  deadline timestamptz,
  posted_date timestamptz,
  focus_areas text[],
  geographic_focus text[],
  questions jsonb,
  source text,
  eligibility_criteria text,
  application_url text,
  startup_friendly boolean,
  country_code text,
  country_codes text[],
  jurisdiction_level text,
  eligible_entity_types text[],
  currency text,
  grant_type text,
  state text,
  cfda_number text,
  key_requirements jsonb,
  hidden_requirements jsonb,
  is_forecast boolean,
  nofo_sections jsonb,
  additional_info_url text,
  solicitation_pdf_url text,
  summary text,
  ai_grant_summary text,
  opportunity_number text,
  categories text[],
  cost_sharing boolean,
  award_notification_date timestamptz,
  project_start_date timestamptz,
  project_end_date timestamptz,
  expected_awards integer,
  similarity float,
  country_match boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
DECLARE
  v_country_code text;
  v_embedding extensions.vector(768);
BEGIN
  -- Resolve nonprofit jurisdiction and embedding in one lookup
  SELECT n.country_code, n.embedding
  INTO v_country_code, v_embedding
  FROM public.nonprofits n
  WHERE n.id = p_nonprofit_id;

  RETURN QUERY
  WITH base AS (
    SELECT
      g.id,
      g.title,
      g.funder_name,
      g.description,
      g.amount_min,
      g.amount_max,
      g.deadline,
      g.posted_date,
      g.focus_areas,
      g.geographic_focus,
      g.questions,
      g.source,
      g.eligibility_criteria,
      g.application_url,
      g.startup_friendly,
      g.country_code,
      g.country_codes,
      g.jurisdiction_level,
      g.eligible_entity_types,
      g.currency,
      g.grant_type,
      g.state,
      g.cfda_number,
      g.key_requirements,
      g.hidden_requirements,
      g.is_forecast,
      g.nofo_sections,
      g.additional_info_url,
      g.solicitation_pdf_url,
      g.summary,
      g.ai_grant_summary,
      g.opportunity_number,
      g.categories,
      g.cost_sharing,
      g.award_notification_date,
      g.project_start_date,
      g.project_end_date,
      g.expected_awards,
      -- Embedding similarity (0 when no embedding available)
      CASE
        WHEN v_embedding IS NOT NULL AND g.embedding IS NOT NULL
          THEN 1.0 - (g.embedding <=> v_embedding)
        ELSE 0.0
      END AS similarity,
      -- Country match flag for client-side display
      CASE
        WHEN v_country_code IS NULL THEN true
        WHEN g.country_code IS NULL THEN true
        WHEN g.country_code = v_country_code THEN true
        WHEN cardinality(g.country_codes) > 0 AND v_country_code = ANY(g.country_codes) THEN true
        ELSE false
      END AS country_match
    FROM public.grant_opportunities g
    WHERE
      g.processing_state != 'failed'
      AND g.is_discoverable = true
      AND (g.deadline IS NULL OR g.deadline >= NOW())
      AND (
        -- Jurisdiction gate: pass if expanding to all, no country known,
        -- grant is universal, or grant matches the nonprofit's country
        p_include_all_countries
        OR v_country_code IS NULL
        OR g.country_code IS NULL
        OR g.country_code = v_country_code
        OR (cardinality(g.country_codes) > 0 AND v_country_code = ANY(g.country_codes))
      )
  )
  SELECT
    base.id,
    base.title,
    base.funder_name,
    base.description,
    base.amount_min,
    base.amount_max,
    base.deadline,
    base.posted_date,
    base.focus_areas,
    base.geographic_focus,
    base.questions,
    base.source,
    base.eligibility_criteria,
    base.application_url,
    base.startup_friendly,
    base.country_code,
    base.country_codes,
    base.jurisdiction_level,
    base.eligible_entity_types,
    base.currency,
    base.grant_type,
    base.state,
    base.cfda_number,
    base.key_requirements,
    base.hidden_requirements,
    base.is_forecast,
    base.nofo_sections,
    base.additional_info_url,
    base.solicitation_pdf_url,
    base.summary,
    base.ai_grant_summary,
    base.opportunity_number,
    base.categories,
    base.cost_sharing,
    base.award_notification_date,
    base.project_start_date,
    base.project_end_date,
    base.expected_awards,
    base.similarity,
    base.country_match
  FROM base
  ORDER BY base.similarity DESC NULLS LAST, base.posted_date DESC NULLS LAST
  LIMIT p_match_count;
END;
$$;

COMMENT ON FUNCTION public.match_grant_opportunities_for_nonprofit(uuid, integer, boolean) IS
  'Server-side jurisdiction-aware grant discovery. Resolves nonprofit country_code and '
  'embedding in one DB roundtrip, applies country filtering, scores by embedding similarity, '
  'and returns up to p_match_count rows ordered by relevance. Set p_include_all_countries=true '
  'to bypass the jurisdiction gate (e.g. for "Show all" toggle). '
  'Replaces the separate query+match_grant_opportunities pair in useGrantsData (Wave D).';

GRANT EXECUTE ON FUNCTION public.match_grant_opportunities_for_nonprofit(uuid, integer, boolean)
  TO authenticated, service_role;

COMMIT;

-- end of migration: grant_international_schema
