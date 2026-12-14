-- Harden match_grant_opportunities_for_nonprofit per Supabase advisors
--
-- Why this exists
--   After applying 20260528181131_fix_grant_matching_param_type, the Supabase
--   security advisor surfaced three findings on the recreated function:
--     1. "Function Search Path Mutable" — SECURITY DEFINER without pinned
--        search_path is a privilege-escalation vector. Pin to (public, pg_temp).
--     2. "Public Can Execute SECURITY DEFINER Function" — the recreated
--        function inherits the default PUBLIC EXECUTE grant. REVOKE it.
--     3. "Anon Can Execute SECURITY DEFINER Function" — REVOKE from anon.
--   The authenticated grant is intentional (dashboard callers). service_role
--   keeps EXECUTE for server-side jobs.
--
--   This matches the project pattern established by commit 1bdce4b2
--   (feat(security): revoke EXECUTE from anon on SECURITY DEFINER RPCs).
--
-- Idempotency
--   All statements are safe to re-run. REVOKE on a role that does not have
--   the permission is a no-op. ALTER FUNCTION SET is idempotent.

BEGIN;

ALTER FUNCTION public.match_grant_opportunities_for_nonprofit(text, integer, boolean, boolean)
  SET search_path = public, pg_temp;

REVOKE EXECUTE ON FUNCTION public.match_grant_opportunities_for_nonprofit(text, integer, boolean, boolean)
  FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.match_grant_opportunities_for_nonprofit(text, integer, boolean, boolean)
  TO authenticated, service_role;

COMMIT;

-- end of migration: harden_grant_matching_rpc
