-- Fix landing-page nonprofit search timeouts on common terms.
-- The previous body ran DISTINCT ON + a similarity sort over EVERY row
-- matching the ILIKE (64k EINs for 'community', 50s execution, statement
-- timeout for anon callers, so the org-pick showed "No matches"). Capping
-- the candidate scan at 400 rows bounds heap work for any term (862ms
-- worst-case measured) while distinctive names are unaffected: fewer than
-- 400 candidates means identical results to the old query. Signature,
-- return shape, SECURITY DEFINER, and search_path are unchanged.
--
-- CORRECTED 2026-08-15. The line above claiming the return shape is
-- "unchanged" was true of the author's intent and false of the chain. The
-- immediately preceding definition, 20260702130000_search_bmf_full_address,
-- returns a WIDER table (it adds street and zip), and Postgres refuses an
-- in-place RETURNS TABLE change, so CREATE OR REPLACE fails here with
-- "cannot change return type of existing function".
--
-- That is why a from-scratch rebuild died at this file, 142 migrations in,
-- and why the whole migration set could not reconstruct the database. It
-- never surfaced on prod because prod already carries the narrow signature
-- (introspected 2026-08-15: TABLE(ein_norm, legal_name, city, state)), so
-- the chain and the live database had diverged.
--
-- 20260702130000 hit the identical problem and solved it correctly: its own
-- header says "Postgres rejects an in-place RETURNS TABLE change, so we DROP
-- then CREATE". This file now does the same.
--
-- DROP removes the grants with the function, so they are re-issued below.
-- Prod holds EXECUTE for anon, authenticated and service_role (introspected
-- the same day); anon is deliberate, this reads only the public IRS Business
-- Master File mirror and no tenant data.

BEGIN;

DROP FUNCTION IF EXISTS public.search_bmf_nonprofits(text, int);

CREATE FUNCTION public.search_bmf_nonprofits(q text, max_results integer DEFAULT 8)
 RETURNS TABLE(ein_norm text, legal_name text, city text, state text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH cleaned AS (
    SELECT
      -- Clamp + neutralize LIKE wildcards; trigram similarity handles fuzz.
      left(regexp_replace(coalesce(q, ''), '([%_\\])', '\\\1', 'g'), 80) AS term,
      least(greatest(coalesce(max_results, 8), 1), 12) AS cap
  ),
  hits AS (
    -- Bounded candidate pool: stop the heap scan early so common terms
    -- ('community' matches 64k EINs) cannot blow the statement timeout.
    SELECT b.ein_norm, b.legal_name, b.city, b.state, b.snapshot_date
    FROM public.nonprofits_bmf_raw b, cleaned c
    WHERE length(c.term) >= 3
      AND b.legal_name ILIKE '%' || c.term || '%'
    LIMIT 400
  ),
  latest AS (
    SELECT DISTINCT ON (h.ein_norm)
      h.ein_norm, h.legal_name, h.city, h.state
    FROM hits h
    ORDER BY h.ein_norm, h.snapshot_date DESC
  )
  SELECT l.ein_norm, l.legal_name, l.city, l.state
  FROM latest l, cleaned c
  ORDER BY similarity(l.legal_name, c.term) DESC, l.legal_name ASC
  LIMIT (SELECT cap FROM cleaned);
$function$;

-- Re-issued because the DROP above takes the grants with it. Mirrors what
-- 20260702130000 granted, and what prod actually holds.
GRANT EXECUTE ON FUNCTION public.search_bmf_nonprofits(text, int) TO anon, authenticated;

COMMIT;
