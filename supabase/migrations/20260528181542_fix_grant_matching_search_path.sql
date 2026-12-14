-- Add extensions schema to match_grant_opportunities_for_nonprofit search_path
--
-- Why this exists
--   Migration 20260528181455 pinned search_path = (public, pg_temp) per
--   Supabase advisor guidance. That dropped the extensions schema from
--   resolution, which broke pgvector's cosine-distance operator (<=>) used
--   in the embedding-similarity branch:
--     "operator does not exist: extensions.vector <=> extensions.vector"
--
--   Correct search_path for a SECURITY DEFINER function that uses pgvector
--   is (public, extensions, pg_temp). The advisor's mutable-search_path
--   finding is still resolved because the path is explicitly pinned.
--
-- Idempotency
--   ALTER FUNCTION SET is idempotent.

BEGIN;

ALTER FUNCTION public.match_grant_opportunities_for_nonprofit(text, integer, boolean, boolean)
  SET search_path = public, extensions, pg_temp;

COMMIT;

-- end of migration: fix_grant_matching_search_path
