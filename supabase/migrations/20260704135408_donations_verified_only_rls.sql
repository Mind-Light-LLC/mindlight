-- 20260704135408_donations_verified_only_rls.sql
-- SECURITY (LAUNCH-BLOCKER B2): backstop the donations INSERT RLS policy.
--
-- Root cause: the {authenticated, anon} INSERT policy "Anyone can create
-- donations" only checked (nonprofit_id IS NOT NULL AND amount IS NOT NULL AND
-- amount > 0). It placed no restriction on status or on the target nonprofit.
-- donations.status DEFAULTS to 'completed', "Public can view donations" exposes
-- the table to anon, and two AFTER-INSERT triggers roll a completed row straight
-- into public totals:
--   * update_nonprofit_donation_stats() -> nonprofits.total_donations_received
--     and donation_count (SUM / COUNT over status = 'completed'),
--   * on_donation_update_fund() -> nonprofit_funds.balance (status = 'completed'
--     with a fund_id).
-- So an unauthenticated client could POST a fabricated status = 'completed' row
-- and inflate a nonprofit's public "raised" total and fund balances with no real
-- payment.
--
-- Fix: replace the permissive policy with one that lets a client (anon /
-- authenticated) INSERT only a PENDING donation, and only for a nonprofit that
-- has reached the claimed-and-identity-verified state
-- (nonprofits.verification_status = 'fully_verified'). Because the stats and
-- fund triggers act only on status = 'completed', a client insert can no longer
-- move any public total; promotion to 'completed' stays server-side. This is the
-- RLS backstop behind the donate-public verification gate (spec WS2): it rejects
-- an insert targeting an unverified nonprofit even if the Edge gate is bypassed.
--
-- Why this breaks no legitimate path (verified before writing):
--   * every real write path (stripe-api, donate-public, finance-orchestrator)
--     uses the service-role client, which bypasses RLS entirely,
--   * no browser (src/) or api/ client INSERTs into donations; every such call
--     site is a read,
--   * staff manual / offline entry keeps working through the separate capability
--     policy "Donations are manageable by users with capability" (RLS policies
--     are OR-ed), which this migration does not touch.
--
-- RED-TIER (RLS / money) under .stoneforge/policy.yaml: minimal, auditable diff,
-- regression test added (src/api/domains/donationsVerifiedInsertRls.test.ts),
-- opened as a PR for @d-pujara / CODEOWNERS. Not self-merged.

drop policy if exists "Anyone can create donations" on public.donations;

create policy "Client donations require verified nonprofit and pending status"
  on public.donations
  for insert
  to authenticated, anon
  with check (
    nonprofit_id is not null
    and amount is not null
    and amount > 0
    and status = 'pending'
    and exists (
      select 1
      from public.nonprofits n
      where n.id = donations.nonprofit_id
        and n.verification_status = 'fully_verified'
    )
  );
