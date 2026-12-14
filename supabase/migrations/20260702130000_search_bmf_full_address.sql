-- Widen public.search_bmf_nonprofits to return street + zip so the public
-- landing search can show full addresses (distinguishing lookalike orgs).
--
-- This is a FORWARD migration on top of 20260701231500_bmf_public_name_search,
-- which already shipped/applied on prod with a city/state-only return type.
-- Editing that applied file would not re-run on prod, so the return-type change
-- lands here instead. Postgres rejects an in-place RETURNS TABLE change, so we
-- DROP then CREATE. The nonprofits_bmf_raw table (20260518021358) already
-- carries street/city/state/zip columns, so no schema change to the table.

begin;

DROP FUNCTION IF EXISTS public.search_bmf_nonprofits(text, int);

CREATE OR REPLACE FUNCTION public.search_bmf_nonprofits(
  q text,
  max_results int DEFAULT 8
)
RETURNS TABLE (
  ein_norm text,
  legal_name text,
  street text,
  city text,
  state text,
  zip text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH cleaned AS (
    SELECT
      -- Clamp + neutralize LIKE wildcards; trigram similarity handles fuzz.
      left(regexp_replace(coalesce(q, ''), '([%_\\])', '\\\1', 'g'), 80) AS term,
      least(greatest(coalesce(max_results, 8), 1), 12) AS cap
  ),
  latest AS (
    SELECT DISTINCT ON (b.ein_norm)
      b.ein_norm, b.legal_name, b.street, b.city, b.state, b.zip
    FROM public.nonprofits_bmf_raw b, cleaned c
    WHERE length(c.term) >= 3
      AND b.legal_name ILIKE '%' || c.term || '%'
    ORDER BY b.ein_norm, b.snapshot_date DESC
  )
  SELECT l.ein_norm, l.legal_name, l.street, l.city, l.state, l.zip
  FROM latest l, cleaned c
  ORDER BY similarity(l.legal_name, c.term) DESC, l.legal_name ASC
  LIMIT (SELECT cap FROM cleaned);
$$;

-- Public directory data: callable by visitors before they have an account.
GRANT EXECUTE ON FUNCTION public.search_bmf_nonprofits(text, int) TO anon, authenticated;

commit;
