-- ═══════════════════════════════════════════════════════════════════════════
-- BMF PUBLIC NAME SEARCH — the landing's "every US nonprofit" typeahead
-- ═══════════════════════════════════════════════════════════════════════════
-- The IRS Business Master File is public record (name + address + EIN for
-- every exempt org). This adds a trigram index over the ingested mirror and a
-- hardened, anon-callable search function so the logged-out landing can find
-- any US nonprofit and route it into workspace creation with name + EIN.
--
-- Safety posture:
--   - SECURITY DEFINER with a pinned search_path; reads only the public BMF
--     mirror (no tenant data anywhere near this function).
--   - Result cap clamped server-side; query length clamped; % and _ escaped
--     so callers cannot wildcard-scan.
--   - Only the latest snapshot per EIN is returned.

-- pg_trgm MUST end up in `public`, because every function below and in later
-- migrations pins `search_path = public` and calls similarity() / gin_trgm_ops
-- unqualified.
--
-- A bare `CREATE EXTENSION IF NOT EXISTS pg_trgm` does NOT guarantee that. The
-- Supabase local image ships pg_trgm already installed in the `extensions`
-- schema, so IF NOT EXISTS is a silent no-op and the operators never reach
-- public. Production was built before that image behaviour and genuinely has
-- pg_trgm in public (introspected 2026-08-15 via pg_extension), which is why
-- prod works and a from-scratch rebuild did not: it died here, 141 migrations
-- in, on the first CREATE FUNCTION that calls similarity().
--
-- This block is idempotent and a no-op on production.
DO $$
DECLARE
  ext_schema text;
BEGIN
  SELECT n.nspname INTO ext_schema
  FROM pg_extension e
  JOIN pg_namespace n ON n.oid = e.extnamespace
  WHERE e.extname = 'pg_trgm';

  IF ext_schema IS NULL THEN
    CREATE EXTENSION pg_trgm WITH SCHEMA public;
  ELSIF ext_schema <> 'public' THEN
    ALTER EXTENSION pg_trgm SET SCHEMA public;
  END IF;
END
$$;

-- Trigram index for fast ILIKE/similarity over ~1.8M legal names.
CREATE INDEX IF NOT EXISTS idx_bmf_raw_legal_name_trgm
  ON public.nonprofits_bmf_raw USING gin (legal_name gin_trgm_ops);

-- Composite for the latest-snapshot lookup path.
CREATE INDEX IF NOT EXISTS idx_bmf_raw_ein_snapshot
  ON public.nonprofits_bmf_raw (ein_norm, snapshot_date DESC);

CREATE OR REPLACE FUNCTION public.search_bmf_nonprofits(
  q text,
  max_results int DEFAULT 8
)
RETURNS TABLE (
  ein_norm text,
  legal_name text,
  city text,
  state text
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
      b.ein_norm, b.legal_name, b.city, b.state
    FROM public.nonprofits_bmf_raw b, cleaned c
    WHERE length(c.term) >= 3
      AND b.legal_name ILIKE '%' || c.term || '%'
    ORDER BY b.ein_norm, b.snapshot_date DESC
  )
  SELECT l.ein_norm, l.legal_name, l.city, l.state
  FROM latest l, cleaned c
  ORDER BY similarity(l.legal_name, c.term) DESC, l.legal_name ASC
  LIMIT (SELECT cap FROM cleaned);
$$;

-- Public directory data: callable by visitors before they have an account.
GRANT EXECUTE ON FUNCTION public.search_bmf_nonprofits(text, int) TO anon, authenticated;
