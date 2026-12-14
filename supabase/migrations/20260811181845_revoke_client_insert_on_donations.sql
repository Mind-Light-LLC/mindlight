-- 20260811181845_revoke_client_insert_on_donations.sql
--
-- SECURITY: remove the browser-reachable INSERT path on public.donations entirely.
--
-- WHAT IS LIVE RIGHT NOW (introspected 2026-08-11, not remembered):
--   policy  donations_insert_norm  FOR INSERT  TO {anon, authenticated}
--   WITH CHECK  user_has_capability(nonprofit_id, 'feature:financial_command_center')
--   table grants: anon INSERT = true, authenticated INSERT = true, service_role INSERT = true
--
-- It carries NO status predicate. update_nonprofit_donation_stats() and
-- on_donation_update_fund() are AFTER INSERT triggers that act on status = 'completed', so an
-- active nonprofit_team member holding that capability can insert a fabricated completed row
-- and move nonprofits.total_donations_received and nonprofit_funds.balance with no payment.
-- The exposure is that org's own staff on that org's own public totals. It is NOT reachable by
-- anon, because user_has_capability filters on auth.uid(), which is NULL for an unauthenticated
-- caller, so both of its subqueries are empty and it returns false.
--
-- HOW IT GOT HERE. 20260704135408_donations_verified_only_rls.sql installed a policy requiring
-- status = 'pending' and a fully_verified target org. On 2026-08-03,
-- 20260803044000_normalize_permissive_policies.sql replaced it while taking
-- multiple_permissive_policies from 460 to 0. That normalization was TIGHTER for anon (the old
-- policy let anon insert pending rows; the new one lets anon insert nothing) and LOOSER on
-- status for capability holders. Nobody noticed for 8 days, because the regression test guarding
-- it read the 2026-07-04 migration FILE off disk rather than the live policy, so it stayed green
-- the whole time. That test is now replaced by npm run money:posture, a live fingerprint.
--
-- WHY REVOKE RATHER THAN RE-ADD A STATUS PREDICATE. Verified 2026-08-11: NO client path inserts
-- into donations. Zero hits for an insert on from('donations') anywhere in src/ or api/. Every
-- real write path is an Edge function on a service-role client (donate-public, stripe-api,
-- sms-gateway), and service_role holds BYPASSRLS, so none of them consults a policy at all.
-- Phil's governance handlers use serviceSupabase likewise. The client INSERT policy is dead
-- surface. Constraining dead surface leaves a capability holder able to insert pending rows that
-- nothing reads; removing it leaves nothing. Least privilege, and no feature depends on it.
--
-- Authorized by Dishant, 2026-08-11, explicitly choosing revoke over constrain.
--
-- REVERSAL, for whoever adds a legitimate client-side gift entry later: you need BOTH halves
-- back, a GRANT and a policy. Dropping the policy alone already denies the write, because RLS
-- default-denies with no policy; the grant is revoked here for least privilege, not because it
-- is the control. Prefer routing such a feature through an Edge function on service-role, which
-- is what every existing write path does and what keeps authorization server-side.

begin;

-- 1. The control. With RLS enabled and no INSERT policy for these roles, the write is denied
--    by default. service_role is untouched and bypasses RLS regardless.
drop policy if exists "donations_insert_norm" on public.donations;

-- Also drop the pre-normalization name, in case a database somewhere still carries it (prod has
-- been observed both ahead of and behind main, so this file must be safe on either).
drop policy if exists "Client donations require verified nonprofit and pending status" on public.donations;
drop policy if exists "Anyone can create donations" on public.donations;

-- 2. Least privilege. Not the control, and deliberately separate from it.
revoke insert on table public.donations from anon;
revoke insert on table public.donations from authenticated;

comment on table public.donations is
  'Gift records. INSERT is service-role only, by design: every write path is an Edge function '
  'and authorization is server-side. anon and authenticated hold no INSERT policy and no INSERT '
  'grant (20260811181845). Restoring a client write path needs BOTH a grant and a policy, and '
  'should carry a status predicate, because the AFTER INSERT stats and fund triggers act on '
  'status = completed.';

commit;
