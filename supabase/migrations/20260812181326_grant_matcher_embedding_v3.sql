-- 20260812181326_grant_matcher_embedding_v3.sql
--
-- Allocated by: npm run migrations:new -- grant-matcher-embedding-v3
--
-- Moves match_grant_opportunities_for_nonprofit off the legacy 768-dim Gemini columns
-- and onto the Voyage 1024-dim embedding_v3, on BOTH sides of the cosine comparison.
-- Companion to 20260812174424 and 20260812174429, which moved the nonprofit-to-
-- nonprofit and foundation readers. This is the last reader on the grant side.
--
-- ═══════════════════════════════════════════════════════════════════════════════
-- 🔴 ORDERING: RUN THE BACKFILL FIRST. THIS MIGRATION IS INERT WITHOUT IT.
-- ═══════════════════════════════════════════════════════════════════════════════
--
--   ./.venv/bin/python scripts/tools/embeddings/backfill_grant_embedding_v3.py --apply
--
-- grant_opportunities.embedding_v3 is non-null on 0 of 546 rows (verified live
-- 2026-08-12). Applying this migration against that state does NOT error and does NOT
-- return zero rows. The similarity CASE guards both operands for NULL and falls
-- through to 0.0, so every grant scores identically and the ORDER BY collapses onto
-- its posted_date tiebreak. Grant matching would silently become "newest first" for
-- every org, with no error, no empty result, and nothing in any log. That is why the
-- guard below is a hard refusal rather than a comment: this is a failure mode that
-- looks exactly like success.
--
-- The guard skips an empty grant_opportunities (a fresh or reset database has nothing
-- to backfill), and refuses only the specific dangerous state: rows exist and not one
-- of them carries a v3 vector.
--
-- ═══════════════════════════════════════════════════════════════════════════════
-- WHY THIS IS A FIX AND NOT A LATERAL MOVE
-- ═══════════════════════════════════════════════════════════════════════════════
--
-- Verified live 2026-08-12, by object:
--
--   grant_opportunities   546 rows    embedding vector(768)   527 non-null
--                                     embedding_v3 vector(1024)  0 non-null
--                                     370 rows pass the matcher's own row predicate,
--                                     355 of those carry the legacy 768
--
--   nonprofits             68 active  embedding vector(768)     2 active non-null
--                                     embedding_v3 vector(1024) 65 active non-null
--                                     ZERO orgs carry both
--
-- The function reads nonprofits.embedding, which 66 of 68 active orgs no longer have.
-- v_embedding is therefore NULL for 97% of callers today and the same 0.0-similarity
-- collapse described above is ALREADY HAPPENING in production. This migration does not
-- risk that behaviour, it ends it: after the backfill, 65 of 68 active orgs get a real
-- cosine ranking where 2 do today.
--
-- Moving one side alone was never an option. vector(768) <=> vector(1024) is a runtime
-- type error, which is why the grant matcher was deliberately left behind when the
-- nonprofit readers moved.
--
-- ═══════════════════════════════════════════════════════════════════════════════
-- SIGNATURE, ACL AND SECURITY POSTURE
-- ═══════════════════════════════════════════════════════════════════════════════
--
-- The argument list and the RETURNS TABLE shape are byte-identical to the live
-- definition, so this REPLACES the function rather than overloading it, and no caller
-- moves: src/api/domains/grants/grantsApi.ts (discoverForNonprofit) and
-- supabase/functions/_shared/philV3/skills/grantSearch.port.ts both keep working
-- unchanged. Only the four embedding references inside the body differ.
--
-- Live ACL before this migration, from pg_proc.proacl:
--   {postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres}
--
-- create or replace preserves that ACL, but the REVOKE/GRANT block below restates it
-- explicitly and idempotently rather than relying on it. Every function is born
-- granted to PUBLIC, and a future edit that changes the signature (or reaches for
-- drop + create) would create a NEW function carrying the default PUBLIC grant. This
-- block makes the intended reachability a property of the migration instead of a
-- property of which DDL verb someone happened to use. The revoke from anon is a no-op
-- today and is written down so it stays one.
--
-- SEC-02 is NOT engaged: this function is SECURITY INVOKER (pg_proc.prosecdef = false,
-- verified live), so it runs with the caller's own privileges and RLS on nonprofits
-- and grant_opportunities still applies to every row it reads. The detector covers
-- SECURITY DEFINER functions executable by anon or authenticated. No entry is added to
-- scripts/audit/security_posture_exemptions.json, and none exists for this identity.
--
-- Not destructive: no column is dropped. Retiring the legacy columns is ledger T150.

begin;

-- ─────────────────────────────────────────────────────────────────────────────
-- Ordering guard. See the header: applying this before the backfill degrades grant
-- matching to date ordering with no error anywhere.
-- ─────────────────────────────────────────────────────────────────────────────
do $$
declare
    v_total bigint;
    v_with_v3 bigint;
begin
    select count(*), count(*) filter (where embedding_v3 is not null)
      into v_total, v_with_v3
      from public.grant_opportunities;

    if v_total > 0 and v_with_v3 = 0 then
        raise exception using
            errcode = 'object_not_in_prerequisite_state',
            message = format(
                'Refusing: %s grant_opportunities rows and 0 carry embedding_v3.', v_total),
            hint = 'Run the backfill FIRST: ./.venv/bin/python '
                || 'scripts/tools/embeddings/backfill_grant_embedding_v3.py --apply';
    end if;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- match_grant_opportunities_for_nonprofit — jurisdiction-aware grant discovery.
-- Callers: src/api/domains/grants/grantsApi.ts (discoverForNonprofit) and
-- supabase/functions/_shared/philV3/skills/grantSearch.port.ts (Phil grant_search).
--
-- Self-contained: it takes a nonprofit id, never a caller-supplied vector, so moving
-- to a 1024-dim column needs no change at any query-embedding source. The country,
-- entity-type and jurisdiction gates are untouched; geography stays a structured
-- filter here and is deliberately absent from the embedded text on both sides.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.match_grant_opportunities_for_nonprofit(
    p_nonprofit_id text,
    p_match_count integer default 200,
    p_include_all_countries boolean default false,
    p_include_loose_matches boolean default false
)
returns table(
    id uuid, title text, funder_name text, description text, amount_min numeric,
    amount_max numeric, deadline timestamp with time zone,
    posted_date timestamp with time zone, focus_areas text[], geographic_focus text[],
    questions jsonb, source text, eligibility_criteria text, application_url text,
    startup_friendly boolean, country_code text, country_codes text[],
    jurisdiction_level text, eligible_entity_types text[], currency text,
    grant_type text, state text, cfda_number text, key_requirements jsonb,
    hidden_requirements jsonb, is_forecast boolean, nofo_sections jsonb,
    additional_info_url text, solicitation_pdf_url text, summary text,
    ai_grant_summary text, opportunity_number text, categories text[],
    cost_sharing boolean, award_notification_date timestamp with time zone,
    project_start_date timestamp with time zone,
    project_end_date timestamp with time zone, expected_awards integer,
    similarity double precision, country_match boolean
)
language plpgsql
stable
set search_path to 'public', 'extensions', 'pg_temp'
as $function$
DECLARE
  v_country text;
  v_registered_jurisdictions text[];
  v_legal_entity_type text;
  -- Voyage voyage-3. Was extensions.vector(768) reading the legacy Gemini column.
  v_embedding extensions.vector(1024);
BEGIN
  SELECT
    n.country,
    n.registered_jurisdictions,
    n.legal_entity_type,
    n.embedding_v3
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
        WHEN v_embedding IS NOT NULL AND g.embedding_v3 IS NOT NULL
          THEN 1.0 - (g.embedding_v3 <=> v_embedding)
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
$function$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Reachability, restated explicitly. See the header: this is the live ACL, not a
-- change to it. Every function is born granted to PUBLIC, so the revoke comes first
-- and the grants name exactly the two roles pg_proc.proacl held before this ran.
-- ─────────────────────────────────────────────────────────────────────────────
revoke all on function public.match_grant_opportunities_for_nonprofit(text, integer, boolean, boolean) from public;
revoke all on function public.match_grant_opportunities_for_nonprofit(text, integer, boolean, boolean) from anon;
grant execute on function public.match_grant_opportunities_for_nonprofit(text, integer, boolean, boolean) to authenticated;
grant execute on function public.match_grant_opportunities_for_nonprofit(text, integer, boolean, boolean) to service_role;

comment on function public.match_grant_opportunities_for_nonprofit(text, integer, boolean, boolean) is
    'Jurisdiction-aware grant discovery for one nonprofit. Scores grant_opportunities.embedding_v3 '
    'against nonprofits.embedding_v3 (Voyage voyage-3, 1024 dims); moved off the legacy 768-dim '
    'columns 2026-08-12. Requires scripts/tools/embeddings/backfill_grant_embedding_v3.py to have '
    'run: with an all-null embedding_v3 the similarity CASE yields 0.0 for every row and results '
    'silently degrade to posted_date ordering. SECURITY INVOKER, executable by authenticated and '
    'service_role only.';

commit;
