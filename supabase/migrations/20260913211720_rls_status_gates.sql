-- 20260913211720_rls_status_gates.sql
--
-- Allocated by: npm run migrations:new -- rls_status_gates
--
-- THE FINDING (introspected against prod 2026-09-13, verbatim from pg_policy and
-- pg_get_functiondef, not inferred from the repo). Three places still grant on
-- bare membership and ignore the row's status. Same class as 20260827193831
-- ("revoked is a no-op"), one verb and two helpers that migration did not reach.
--
--   1. expense_requests_insert. 20260827193831 rewrote the SELECT and UPDATE
--      policies on expense_requests and never touched INSERT. Its WITH CHECK
--      still reads
--        nonprofit_id IN (SELECT nonprofit_id FROM nonprofit_admins
--                          WHERE user_id = auth.uid())           -- no status
--        UNION
--        SELECT nonprofit_id FROM nonprofit_volunteers
--         WHERE user_id = auth.uid() AND status = 'active'       -- has status
--      The volunteers branch filters status and the admins branch beside it does
--      not, so a pending or revoked admin can submit an expense request.
--
--   2. can_access_nonprofit_id(text). Reads nonprofit_team by profile_id only.
--      nonprofit_team_status_check permits ('pending','active','inactive'), so a
--      pending or inactive (removed) team member passes. Four policies depend on
--      it: nonprofit_team, nonprofit_board, event_rsvps, ai_nonprofit_feedback.
--
--   3. is_teammate(uuid). Backs profiles_select_authenticated_norm, which is how
--      a user reads a teammate's profile row (email, phone, date_of_birth). It
--      joins nonprofit_team to itself with no status test on either side, so an
--      inactive member keeps reading every former teammate's profile.
--
-- NOT exploitable when written: all 4 nonprofit_admins rows are active,
-- expense_requests has 0 rows, and all 35 pending nonprofit_team rows carry no
-- profile_id. Tier 0 onboarding is what makes each of these reachable.
--
-- WHAT THIS DOES. Adds the status test and nothing else.
--   1. expense_requests_insert is dropped and recreated with the admins branch
--      carrying `AND nonprofit_admins.status = 'active'`. Command, permissive,
--      role list (PUBLIC) and the submitted_by test are preserved verbatim.
--      expense_requests carries no _norm policy (checked), so recreating by
--      name is effective here.
--   2. can_access_nonprofit_id gains `AND nt.status = 'active'`.
--   3. is_teammate gains `nt1.status = 'active'` on the CALLER only. The target
--      row may be any status, because an active member reviewing a pending
--      teammate needs to read that profile. Both functions keep SECURITY
--      DEFINER, their search_path and their ACL (anon revoked, authenticated
--      granted); the revokes are re-asserted so a fresh environment matches prod.
--
-- Additive tightening, no data touched. Red-tier by policy (financial RLS and a
-- profiles read helper), so it lands on his word. Proven in a rolled-back
-- transaction against prod before landing: see the cell's schema-attestation.md.

drop policy if exists expense_requests_insert on public.expense_requests;
create policy expense_requests_insert on public.expense_requests as permissive for insert to public
  with check (((submitted_by = ( SELECT auth.uid() AS uid)) AND (nonprofit_id IN ( SELECT nonprofit_admins.nonprofit_id
   FROM nonprofit_admins
  WHERE ((nonprofit_admins.user_id = ( SELECT auth.uid() AS uid)) AND (nonprofit_admins.status = 'active'::text))
UNION
 SELECT nonprofit_volunteers.nonprofit_id
   FROM nonprofit_volunteers
  WHERE ((nonprofit_volunteers.user_id = ( SELECT auth.uid() AS uid)) AND (nonprofit_volunteers.status = 'active'::text))))));

create or replace function public.can_access_nonprofit_id(_nonprofit_id text)
 returns boolean
 language sql
 security definer
 set search_path to 'public'
as $function$
  SELECT public.is_admin() OR EXISTS (
    SELECT 1 FROM public.nonprofit_team nt
    WHERE nt.nonprofit_id::text = _nonprofit_id
      AND nt.profile_id = auth.uid()
      AND nt.status = 'active'
  );
$function$;

create or replace function public.is_teammate(target_profile_id uuid)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
BEGIN
    RETURN EXISTS (
        SELECT 1
        FROM public.nonprofit_team nt1
        JOIN public.nonprofit_team nt2 ON nt1.nonprofit_id = nt2.nonprofit_id
        WHERE nt1.profile_id = auth.uid()
          AND nt1.status = 'active'
          AND nt2.profile_id = target_profile_id
    );
END;
$function$;

-- create or replace keeps the existing ACL; re-assert it so a rebuilt environment
-- does not inherit the born-PUBLIC default (see .claude/rules/security-truth.md).
revoke all on function public.can_access_nonprofit_id(text) from public;
revoke all on function public.can_access_nonprofit_id(text) from anon;
revoke all on function public.is_teammate(uuid) from public;
revoke all on function public.is_teammate(uuid) from anon;
grant execute on function public.can_access_nonprofit_id(text) to authenticated, service_role;
grant execute on function public.is_teammate(uuid) to authenticated, service_role;
