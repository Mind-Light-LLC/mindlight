-- Fix the p_nonprofit_id parameter type on match_grant_opportunities_for_nonprofit
--
-- Why this exists
--   Migration 20260528173801 (and the earlier 20260601080000) declared
--   p_nonprofit_id as uuid. But public.nonprofits.id is type text, so the
--   internal WHERE n.id = p_nonprofit_id raises:
--     "operator does not exist: text = uuid"
--   when the RPC is invoked. The matching system has been failing at runtime.
--
--   This migration recreates the function with p_nonprofit_id text, matching
--   the actual column type. Existing TS callers in src/api/domains/grants.ts
--   and src/features/grants/grantsApi.ts already pass strings, so this is
--   a no-op for client code.
--
-- Why a separate migration
--   20260528173801 was just applied to the live project before the type
--   mismatch was caught end-to-end. Adding a small follow-up keeps the
--   migration history honest rather than retroactively editing the prior
--   migration. The DROP IF EXISTS handles both legacy (3-arg uuid) and the
--   just-applied (4-arg uuid) signatures.
--
-- Idempotency
--   DROP FUNCTION IF EXISTS for every prior signature. Function body is
--   identical to 20260528173801 apart from the parameter type and the
--   v_country lookup (which is otherwise unchanged).

BEGIN;

DROP FUNCTION IF EXISTS public.match_grant_opportunities_for_nonprofit(uuid, integer, boolean);
DROP FUNCTION IF EXISTS public.match_grant_opportunities_for_nonprofit(uuid, integer, boolean, boolean);
DROP FUNCTION IF EXISTS public.match_grant_opportunities_for_nonprofit(text, integer, boolean, boolean);

CREATE FUNCTION public.match_grant_opportunities_for_nonprofit(
  p_nonprofit_id text,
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
      CASE
        WHEN v_embedding IS NOT NULL AND g.embedding IS NOT NULL
          THEN 1.0 - (g.embedding <=> v_embedding)
        ELSE 0.0
      END AS similarity,
      CASE
        WHEN v_country IS NULL THEN true
        WHEN g.country_code IS NULL THEN true
        WHEN g.country_code = v_country THEN true
        WHEN cardinality(g.country_codes) > 0 AND v_country = ANY(g.country_codes) THEN true
        ELSE false
      END AS country_match,
      CASE
        WHEN cardinality(g.eligible_entity_types) = 0 THEN true
        WHEN v_legal_entity_type IS NULL THEN true
        WHEN v_legal_entity_type = ANY(g.eligible_entity_types) THEN true
        WHEN 'any' = ANY(g.eligible_entity_types) THEN true
        WHEN 'nonprofit' = ANY(g.eligible_entity_types)
             AND v_legal_entity_type IN ('501c3', '501c4', 'fiscal_sponsor') THEN true
        ELSE false
      END AS entity_type_match,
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

COMMENT ON FUNCTION public.match_grant_opportunities_for_nonprofit(text, integer, boolean, boolean) IS
  'Server-side jurisdiction-aware grant discovery. Resolves nonprofit country, '
  'registered_jurisdictions, legal_entity_type, and embedding in one DB roundtrip. '
  'Applies bilateral filter (country, entity type, subdivision) with permissive '
  'fallbacks for missing data, scores by embedding similarity, and returns up to '
  'p_match_count rows ordered by relevance. '
  'p_include_all_countries=true bypasses the country gate. '
  'p_include_loose_matches=true bypasses the entity-type and subdivision gates. '
  'Param type is text to match public.nonprofits.id (text), correcting the '
  'uuid signature used by 20260601080000 and 20260528173801.';

GRANT EXECUTE ON FUNCTION public.match_grant_opportunities_for_nonprofit(text, integer, boolean, boolean)
  TO authenticated, service_role;

COMMIT;

-- end of migration: fix_grant_matching_param_type
