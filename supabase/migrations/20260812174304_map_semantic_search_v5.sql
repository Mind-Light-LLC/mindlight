-- 20260812174304_map_semantic_search_v5.sql
--
-- Allocated by: npm run migrations:new -- map_semantic_search_v5
--
-- Adds public.match_nonprofits_v5: the giving map's intent search. A donor types
-- what they care about and the map answers from what organizations SAY THEY DO,
-- which is a comparison against nonprofits.embedding_v3 (Voyage, 1024 dims).
--
-- WHY A NEW FUNCTION RATHER THAN REPLACING v4. match_nonprofits_v4 is NOT dead.
-- It has exactly one caller, supabase/functions/semantic-search/index.ts, which
-- consumes its wide row shape (description, website_url, issue, solution,
-- ntee_code). Replacing it in place would silently change that contract, so v4
-- is left untouched and this is additive.
--
-- WHY THE SHAPE IS THIN. v5 returns ids and scores ONLY. The map already holds
-- every glance field from its own public_map_items projection row (T0 presence,
-- T1 card), so returning org columns from search would re-open the tiered map
-- data contract from the far side. Search decides WHICH pins, never what a pin
-- says. It therefore discloses strictly less than the map already publishes.
--
-- REACHABILITY, stated before the code per .claude/rules/security-truth.md.
--   Who may call it: service_role only, and in practice only the rate-limited
--   `semantic-search` edge function, which holds the service-role key and
--   embeds the query server-side (the browser must never hold a Voyage key).
--   The browser never calls this RPC directly, so anon EXECUTE would be a
--   capability nothing uses; it is revoked rather than granted. That keeps the
--   live SEC-02 count flat and needs no posture exemption.
--   What proves it: the REVOKE/GRANT pair below, re-read from pg_proc.proacl
--   after apply.
--   Which verbs the guard covers: the function is read-only (LANGUAGE sql
--   STABLE, no write of any kind), so there is no write verb to miss.
--
-- WHY SECURITY DEFINER rather than INVOKER. Verified live 2026-08-12: anon
-- currently holds SELECT on every column of public.nonprofits, embedding_v3
-- included. That grant is exactly what the committed but NOT YET APPLIED
-- 20260805011044_narrow_anon_read_on_nonprofits.sql exists to remove. An
-- INVOKER function would therefore work today and break on the day that
-- security fix lands, which is the composition trap security-truth.md names.
-- DEFINER does not depend on the caller's column grants at all.
--
-- Row scope: only organizations that already have a PUBLISHED public_map_items
-- row. That is the definition of "already public on the map", and it is checked
-- inside the function rather than assumed of the caller.

create or replace function public.match_nonprofits_v5(
  query_embedding extensions.vector(1024),
  match_threshold double precision default 0.28,
  match_count integer default 60,
  popularity_boost double precision default 0.1,
  geo_min_lat double precision default null,
  geo_max_lat double precision default null,
  geo_min_lng double precision default null,
  geo_max_lng double precision default null,
  category_filter text default null
)
returns table (
  nonprofit_id text,
  similarity double precision,
  popularity double precision
)
language sql
stable
security definer
set search_path to 'public', 'extensions'
as $$
  select
    n.id as nonprofit_id,
    (1 - (n.embedding_v3 <=> query_embedding))::double precision as similarity,
    coalesce(pop.trending_score, 0.0)::double precision as popularity
  from public.nonprofits n
  left join public.nonprofit_popularity pop on pop.nonprofit_id = n.id
  where n.embedding_v3 is not null
    and (1 - (n.embedding_v3 <=> query_embedding))
        > least(greatest(coalesce(match_threshold, 0.28), 0.0), 1.0)
    and (category_filter is null or n.category ilike '%' || category_filter || '%')
    -- Already public on the map, and inside the window the donor is looking at.
    -- One EXISTS does both: a NULL bbox edge means "unscoped", and coordinates
    -- are read off the published pin rather than off the org row, because the
    -- pin is what is actually on screen.
    and exists (
      select 1
      from public.public_map_items pmi
      where pmi.nonprofit_id = n.id
        and pmi.is_published = true
        and (
          geo_min_lat is null or geo_max_lat is null
          or geo_min_lng is null or geo_max_lng is null
          or (
            pmi.latitude is not null and pmi.longitude is not null
            and pmi.latitude between geo_min_lat and geo_max_lat
            and pmi.longitude between geo_min_lng and geo_max_lng
          )
        )
    )
  order by
    ((1.0 - least(greatest(coalesce(popularity_boost, 0.1), 0.0), 1.0))
       * (1 - (n.embedding_v3 <=> query_embedding))
     + least(greatest(coalesce(popularity_boost, 0.1), 0.0), 1.0)
       * coalesce(pop.trending_score, 0.0)) desc
  -- Clamped rather than trusted: match_count reaches this from a request body.
  limit least(greatest(coalesce(match_count, 60), 1), 200);
$$;

comment on function public.match_nonprofits_v5(
  extensions.vector, double precision, integer, double precision,
  double precision, double precision, double precision, double precision, text
) is
  'Giving-map intent search. Returns nonprofit ids and scores ONLY, for orgs that '
  'already have a published public_map_items row, optionally scoped to a viewport '
  'bbox and a category. Read-only. Reachable by service_role only, through the '
  'rate-limited semantic-search edge function; the browser never calls it directly.';

-- Every new function is born granted to PUBLIC. Revoking in the SAME migration is
-- not belt and braces: on 2026-08-11 a definer trigger function shipped without
-- this and raised the live SEC-02 count, which blocked a green 128-commit land.
revoke all on function public.match_nonprofits_v5(
  extensions.vector, double precision, integer, double precision,
  double precision, double precision, double precision, double precision, text
) from public;

revoke all on function public.match_nonprofits_v5(
  extensions.vector, double precision, integer, double precision,
  double precision, double precision, double precision, double precision, text
) from anon, authenticated;

grant execute on function public.match_nonprofits_v5(
  extensions.vector, double precision, integer, double precision,
  double precision, double precision, double precision, double precision, text
) to service_role;
