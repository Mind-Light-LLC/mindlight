-- ═══════════════════════════════════════════════════════════════════════════
-- VERIFIED NONPROFIT GRAPH — function hardening
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Addresses two Supabase database linter findings on the v1 foundation:
--
--   1. `public.compute_trust_tier(jsonb)` had a role-mutable search_path.
--      Even though the function body never references anything beyond CASE
--      operators on the input jsonb, pinning search_path = 'pg_catalog' is
--      the supabase-recommended posture for IMMUTABLE functions.
--
--   2. `public.recompute_trust_signals_for(text[])` was EXECUTABLE by anon
--      and authenticated roles via /rest/v1/rpc. It is a SECURITY DEFINER
--      function that bulk-writes to nonprofit_trust_signals — exactly the
--      kind of operation that should only run via service_role (cron +
--      Edge functions). Revoke EXECUTE from anon/authenticated; keep it
--      for service_role and postgres.
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Pin compute_trust_tier's search_path
ALTER FUNCTION public.compute_trust_tier(jsonb) SET search_path = 'pg_catalog';

-- 2. Restrict recompute_trust_signals_for to service_role only
REVOKE EXECUTE ON FUNCTION public.recompute_trust_signals_for(text[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.recompute_trust_signals_for(text[]) FROM anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.recompute_trust_signals_for(text[]) TO service_role;
