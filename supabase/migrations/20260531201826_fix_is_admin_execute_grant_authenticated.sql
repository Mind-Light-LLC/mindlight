-- 20260531201826_fix_is_admin_execute_grant_authenticated.sql
--
-- Restore EXECUTE on the admin RLS helper functions for the authenticated role.
--
-- Root cause:
--   20260527140000_revoke_anon_security_definer.sql (Bucket C) revoked EXECUTE on
--   public.is_admin() and public.is_platform_admin() from public, anon AND
--   authenticated, granting only service_role. Its rationale (lines 49-54) assumed
--   "RLS policies ... execute under the postgres role regardless of caller grants."
--   That is incorrect: RLS policy expressions are evaluated as the CALLING role
--   (authenticated). Both functions are referenced by RLS policies on profiles,
--   nonprofits, donations, and translation_jobs. With authenticated stripped of
--   EXECUTE, every authenticated read of those tables failed with
--   "permission denied for function is_admin" (SQLSTATE 42501). In the web app the
--   browser profile fetch 403'd, so UserProfileContext set profile=null and
--   resolveDashboardAccess routed logged-in users to /access-help
--   ("We couldn't sync your email with a nonprofit").
--
-- Fix:
--   Re-grant EXECUTE to authenticated only. anon stays revoked, preserving the
--   anon-RPC hardening that was the original migration's actual goal. Both
--   functions are SECURITY DEFINER and parameterless; they report only whether the
--   CALLER (auth.uid()) is an admin, so authenticated EXECUTE exposes no data about
--   other users.
--
-- Verify:
--   select has_function_privilege('authenticated','public.is_admin()','execute');         -- true
--   select has_function_privilege('authenticated','public.is_platform_admin()','execute');  -- true
--   select has_function_privilege('anon','public.is_admin()','execute');                   -- false

begin;

do $$
begin
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'is_admin'
      and pg_get_function_identity_arguments(p.oid) = ''
  ) then
    execute 'grant execute on function public.is_admin() to authenticated';
  end if;

  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'is_platform_admin'
      and pg_get_function_identity_arguments(p.oid) = ''
  ) then
    execute 'grant execute on function public.is_platform_admin() to authenticated';
  end if;
end $$;

commit;
