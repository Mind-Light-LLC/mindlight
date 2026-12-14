-- 20261127203252_revoke_unused_secdef_grants.sql
--
-- Allocated by: npm run migrations:new -- revoke_unused_secdef_grants
--
-- Tighten function execution privileges in public schema on two fronts:
--
-- 1. Born-Open default ACL fix:
--    Live pg_default_acl for role postgres in schema public on functions ('f')
--    currently holds {postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres},
--    so every new function created by postgres in public automatically grants
--    EXECUTE to authenticated unless explicitly revoked in the same migration.
--    Revoke default EXECUTE privileges on future functions created by postgres
--    in schema public from PUBLIC, anon, and authenticated.
--
-- 2. Revoke unused authenticated EXECUTE grants on 10 existing public
--    SECURITY DEFINER functions that have zero browser, authenticated Edge,
--    RLS policy, view, cron, or SQL test callers:
--      - public.claim_nonprofit(text)
--      - public.close_out_event(uuid, numeric)
--      - public.enforce_nonprofit_owner_column()
--      - public.enforce_profile_authority_columns()
--      - public.guard_fiscal_period_transition()
--      - public.promote_event_waitlist(uuid, integer)
--      - public.provision_demo_workspace(uuid)
--      - public.refresh_foundation_matches_for_nonprofit(text, integer)
--      - public.remove_nonprofit_team_member(text, uuid, text)
--      - public.schedule_event_reminders(uuid)
--    Each function retains EXECUTE for owner postgres and service_role. Trigger
--    functions fire under table privileges and function owner postgres, never
--    requiring caller EXECUTE on the trigger function itself.

BEGIN;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF to_regprocedure('public.claim_nonprofit(text)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.claim_nonprofit(text) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.claim_nonprofit(text) TO service_role;
  END IF;

  IF to_regprocedure('public.close_out_event(uuid, numeric)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.close_out_event(uuid, numeric) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.close_out_event(uuid, numeric) TO service_role;
  END IF;

  IF to_regprocedure('public.enforce_nonprofit_owner_column()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.enforce_nonprofit_owner_column() FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.enforce_nonprofit_owner_column() TO service_role;
  END IF;

  IF to_regprocedure('public.enforce_profile_authority_columns()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.enforce_profile_authority_columns() FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.enforce_profile_authority_columns() TO service_role;
  END IF;

  IF to_regprocedure('public.guard_fiscal_period_transition()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.guard_fiscal_period_transition() FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.guard_fiscal_period_transition() TO service_role;
  END IF;

  IF to_regprocedure('public.promote_event_waitlist(uuid, integer)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.promote_event_waitlist(uuid, integer) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.promote_event_waitlist(uuid, integer) TO service_role;
  END IF;

  IF to_regprocedure('public.provision_demo_workspace(uuid)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.provision_demo_workspace(uuid) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.provision_demo_workspace(uuid) TO service_role;
  END IF;

  IF to_regprocedure('public.refresh_foundation_matches_for_nonprofit(text, integer)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.refresh_foundation_matches_for_nonprofit(text, integer) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.refresh_foundation_matches_for_nonprofit(text, integer) TO service_role;
  END IF;

  IF to_regprocedure('public.remove_nonprofit_team_member(text, uuid, text)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.remove_nonprofit_team_member(text, uuid, text) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.remove_nonprofit_team_member(text, uuid, text) TO service_role;
  END IF;

  IF to_regprocedure('public.schedule_event_reminders(uuid)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.schedule_event_reminders(uuid) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.schedule_event_reminders(uuid) TO service_role;
  END IF;
END;
$$;

COMMIT;
