-- ═══════════════════════════════════════════════════════════════════════════
-- Revoke EXECUTE on the two volunteer_signups trigger functions.
--
-- WHY. 20260812001927 created volunteer_signups_set_nonprofit() and
-- volunteer_signups_sync_filled(), both SECURITY DEFINER. Applying that
-- migration to production moved the live SEC-02 count from 1 to 3 and blocked
-- the batch at the gate:
--
--   SEC-02  SECURITY DEFINER function reachable by anon or authenticated with
--           no authorization helper       baseline 1 -> now 3   REGRESSED
--
-- Neither function was granted EXECUTE by that migration. PostgreSQL grants
-- EXECUTE on every new function to PUBLIC by default, and anon and
-- authenticated inherit it. Introspected on the live database before writing
-- this file:
--
--   volunteer_signups_set_nonprofit()  returns=trigger definer=true
--                                      anon_exec=true auth_exec=true
--   volunteer_signups_sync_filled()    returns=trigger definer=true
--                                      anon_exec=true auth_exec=true
--
-- This is the function-level sibling of the table-level default that
-- 20260812001927 already defends against in its own REVOKE block. That
-- migration knew new TABLES are born granted to anon and revoked them. New
-- FUNCTIONS are born granted too, and that half was missed.
--
-- WHY REVOKING IS SAFE, AND NOT A WORKAROUND FOR THE GATE. Both functions
-- return `trigger`. A trigger function is invoked by the trigger mechanism,
-- which does not test the calling user's EXECUTE privilege, so the triggers
-- keep working with no grant at all. Direct invocation is not a capability
-- anybody loses: calling a trigger function from SQL raises
-- "trigger functions can only be called as triggers" before it does anything.
--
-- So the grant conferred no working capability and only widened the surface.
-- SECURITY DEFINER on these two is still correct and is deliberately kept:
-- volunteer_signups_sync_filled writes volunteer_opportunities.volunteers_filled,
-- and a volunteer committing to a shift must not need UPDATE on the
-- opportunities table for the count to move.
--
-- The alternative was an entry in security_posture_exemptions.json. That would
-- have been wrong. Exemptions record surfaces that are public ON PURPOSE, and
-- these two are not: nothing intends them to be callable. Per
-- .claude/rules/security-truth.md, taking a pass by subtracting a real finding
-- is falsification, and the honest move on a live regression is to close it.
--
-- Idempotent. REVOKE of a privilege that is already absent is a no-op.
-- ═══════════════════════════════════════════════════════════════════════════

REVOKE ALL ON FUNCTION "public"."volunteer_signups_set_nonprofit"() FROM PUBLIC;
REVOKE ALL ON FUNCTION "public"."volunteer_signups_set_nonprofit"() FROM "anon";
REVOKE ALL ON FUNCTION "public"."volunteer_signups_set_nonprofit"() FROM "authenticated";

REVOKE ALL ON FUNCTION "public"."volunteer_signups_sync_filled"() FROM PUBLIC;
REVOKE ALL ON FUNCTION "public"."volunteer_signups_sync_filled"() FROM "anon";
REVOKE ALL ON FUNCTION "public"."volunteer_signups_sync_filled"() FROM "authenticated";

COMMENT ON FUNCTION "public"."volunteer_signups_set_nonprofit"() IS
  'BEFORE INSERT/UPDATE trigger on volunteer_signups. Copies nonprofit_id from '
  'the parent opportunity so the tenant column is never trusted from the client. '
  'SECURITY DEFINER, EXECUTE revoked from PUBLIC/anon/authenticated 2026-08-12: '
  'a trigger function needs no grant to fire, and the default PUBLIC grant '
  'counted as a SEC-02 surface.';

COMMENT ON FUNCTION "public"."volunteer_signups_sync_filled"() IS
  'AFTER INSERT/UPDATE/DELETE trigger on volunteer_signups. Recomputes '
  'volunteer_opportunities.volunteers_filled by counting committed and attended '
  'rows. SECURITY DEFINER on purpose so a volunteer does not need UPDATE on '
  'volunteer_opportunities. EXECUTE revoked from PUBLIC/anon/authenticated '
  '2026-08-12 for the same reason as its sibling above.';
