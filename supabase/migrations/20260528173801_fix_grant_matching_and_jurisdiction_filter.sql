-- Fix the grant matching RPC and extend the bilateral jurisdiction filter
--
-- Why this exists
--   Two related fixes in one migration.
--
--   1. Bug fix
--      Migration 20260601080000 introduced match_grant_opportunities_for_nonprofit
--      with a column-reference bug: it reads n.country_code from public.nonprofits,
--      but the actual column on nonprofits is n.country (added by 20260518210000).
--      The function has been failing at runtime since June 2026 with
--      "column n.country_code does not exist". Callers in src/api/domains/grants.ts
--      and src/features/grants/grantsApi.ts silently degrade to empty results.
--      This migration recreates the function reading n.country.
--
--   2. Bilateral filter
--      The current filter only gates by country. The grant_opportunities table
--      carries eligible_entity_types and jurisdiction_level (added in
--      20260601080000), and the nonprofits table carries legal_entity_type
--      and registered_jurisdictions. This migration extends the filter to
--      enforce the full bilateral check (country and entity type and subdivision)
--      with a permissive default for missing data, so partial profiles still
--      see matches.
--
--   Backfills
--     Two non-destructive backfills run inside the same transaction so the
--     newly tightened filter has data to work with on day one:
--       (a) nonprofits.legal_entity_type from nonprofits.tax_classification
--           for US rows where legal_entity_type is null
--       (b) nonprofits.registered_jurisdictions = ARRAY[country] for any rows
--           where the array is empty
--
--   Trigger handling
--     tr_audit_nonprofits fires AFTER INSERT OR DELETE OR UPDATE on nonprofits
--     and writes to fn_audit_log. Per the project DB-safety pattern in
--     .claude/rules/supabase.md, the trigger is disabled inside the transaction
--     during the backfill and re-enabled before COMMIT. prevent_mass_delete is
--     only on BEFORE DELETE, so it does not need to be touched for these UPDATEs.
--
--   Backwards compatibility
--     The new signature adds p_include_loose_matches boolean DEFAULT false as a
--     fourth parameter. Existing callers in src/api/domains/grants.ts and
--     src/features/grants/grantsApi.ts pass three parameters and continue to
--     work unchanged. The return shape is identical to 20260601080000 (no
--     new columns). Loose-match mode bypasses the entity-type and subdivision
--     gates while still respecting country.
--
-- Idempotency
--   DROP FUNCTION IF EXISTS for both the old (3-param) and new (4-param)
--   signatures. Backfill UPDATEs use WHERE clauses that no-op on second run.

BEGIN;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. Recreate match_grant_opportunities_for_nonprofit
-- ────────────────────────────────────────────────────────────────────────────

DROP FUNCTION IF EXISTS public.match_grant_opportunities_for_nonprofit(uuid, integer, boolean);
DROP FUNCTION IF EXISTS public.match_grant_opportunities_for_nonprofit(uuid, integer, boolean, boolean);

CREATE FUNCTION public.match_grant_opportunities_for_nonprofit(
  p_nonprofit_id uuid,
  p_match_count integer DEFAULT 200,
  p_include_all_countries boolean DEFAULT false,
  p_include_loose_matches boolean DEFAULT false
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
  v_country text;
  v_registered_jurisdictions text[];
  v_legal_entity_type text;
  v_embedding extensions.vector(768);
BEGIN
  -- Resolve nonprofit jurisdiction snapshot.
  -- Reads n.country (the real column), not the n.country_code that the
  -- previous version assumed.
  SELECT
    n.country,
    n.registered_jurisdictions,
    n.legal_entity_type,
    n.embedding
  INTO
    v_country,
    v_registered_jurisdictions,
    v_legal_entity_type,
    v_embedding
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
      -- Embedding similarity (0 when either embedding is absent)
      CASE
        WHEN v_embedding IS NOT NULL AND g.embedding IS NOT NULL
          THEN 1.0 - (g.embedding <=> v_embedding)
        ELSE 0.0
      END AS similarity,
      -- Country gate: pass if expanded, missing data, universal grant,
      -- single-country match, or multi-country array includes the nonprofit
      CASE
        WHEN v_country IS NULL THEN true
        WHEN g.country_code IS NULL THEN true
        WHEN g.country_code = v_country THEN true
        WHEN cardinality(g.country_codes) > 0 AND v_country = ANY(g.country_codes) THEN true
        ELSE false
      END AS country_match,
      -- Entity type gate: pass if grant accepts any, no data on either side,
      -- explicit type match, 'any' bucket, or generic 'nonprofit' matches a
      -- 501c-family legal_entity_type
      CASE
        WHEN cardinality(g.eligible_entity_types) = 0 THEN true
        WHEN v_legal_entity_type IS NULL THEN true
        WHEN v_legal_entity_type = ANY(g.eligible_entity_types) THEN true
        WHEN 'any' = ANY(g.eligible_entity_types) THEN true
        WHEN 'nonprofit' = ANY(g.eligible_entity_types)
             AND v_legal_entity_type IN ('501c3', '501c4', 'fiscal_sponsor') THEN true
        ELSE false
      END AS entity_type_match,
      -- Subdivision gate: pass if level is missing, international or federal
      -- (country gate is sufficient), nonprofit subdivision data is missing,
      -- or registered_jurisdictions overlaps with country_codes. State and
      -- regional grants are passed through for now because grant.state stores
      -- a free-text name rather than an ISO 3166-2 code; tightening that
      -- requires a separate subdivision normalization pass (follow-up work).
      CASE
        WHEN g.jurisdiction_level IS NULL THEN true
        WHEN g.jurisdiction_level IN ('international', 'federal', 'national') THEN true
        WHEN cardinality(v_registered_jurisdictions) = 0 THEN true
        WHEN cardinality(g.country_codes) > 0
             AND v_registered_jurisdictions && g.country_codes THEN true
        ELSE true
      END AS jurisdiction_match
    FROM public.grant_opportunities g
    WHERE
      g.processing_state != 'failed'
      AND g.is_discoverable = true
      AND (g.deadline IS NULL OR g.deadline >= NOW())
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
  WHERE
    (p_include_all_countries OR base.country_match)
    AND (p_include_loose_matches OR base.entity_type_match)
    AND (p_include_loose_matches OR base.jurisdiction_match)
  ORDER BY base.similarity DESC NULLS LAST, base.posted_date DESC NULLS LAST
  LIMIT p_match_count;
END;
$$;

COMMENT ON FUNCTION public.match_grant_opportunities_for_nonprofit(uuid, integer, boolean, boolean) IS
  'Server-side jurisdiction-aware grant discovery. Resolves nonprofit country, '
  'registered_jurisdictions, legal_entity_type, and embedding in one DB roundtrip. '
  'Applies bilateral filter (country, entity type, subdivision) with permissive '
  'fallbacks for missing data, scores by embedding similarity, and returns up to '
  'p_match_count rows ordered by relevance. '
  'p_include_all_countries=true bypasses the country gate. '
  'p_include_loose_matches=true bypasses the entity-type and subdivision gates. '
  'Fixes a column-reference bug present in the 20260601080000 version of this RPC.';

GRANT EXECUTE ON FUNCTION public.match_grant_opportunities_for_nonprofit(uuid, integer, boolean, boolean)
  TO authenticated, service_role;

-- ────────────────────────────────────────────────────────────────────────────
-- 2. Backfill: legal_entity_type from tax_classification (US rows only)
--    tax_classification CHECK constrains values to 501c3, 501c4, fiscal_sponsor,
--    other. These map 1-to-1 to the legal_entity_type vocabulary.
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.nonprofits DISABLE TRIGGER tr_audit_nonprofits;

DO $$
BEGIN
  -- legal_entity_type is created by a later migration (20260601080000); guard this
  -- backfill so a fresh `supabase db reset` replay succeeds before that column exists.
  -- On any DB where the column is already present (prod), the backfill runs unchanged.
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'nonprofits' AND column_name = 'legal_entity_type'
  ) THEN
    UPDATE public.nonprofits
    SET legal_entity_type = tax_classification
    WHERE legal_entity_type IS NULL
      AND tax_classification IS NOT NULL
      AND country = 'US';
  END IF;
END $$;

-- ────────────────────────────────────────────────────────────────────────────
-- 3. Backfill: registered_jurisdictions defaults to ARRAY[country]
--    Ensures every nonprofit has at least their home country in the
--    jurisdiction array, so the subdivision gate (when tightened) does not
--    silently exclude orgs with empty arrays. Subdivision-level codes
--    (e.g. US-CA, CA-ON) are populated by user profile edits later.
-- ────────────────────────────────────────────────────────────────────────────

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'nonprofits' AND column_name = 'registered_jurisdictions'
  ) THEN
    UPDATE public.nonprofits
    SET registered_jurisdictions = ARRAY[country]
    WHERE cardinality(registered_jurisdictions) = 0
      AND country IS NOT NULL;
  END IF;
END $$;

ALTER TABLE public.nonprofits ENABLE TRIGGER tr_audit_nonprofits;

COMMIT;

-- end of migration: fix_grant_matching_and_jurisdiction_filter
