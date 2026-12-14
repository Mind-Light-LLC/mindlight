-- 20261008222016_donations_quarterly_interval.sql
--
-- Allocated by: npm run migrations:new -- donations_quarterly_interval
--
-- ============================================================================
-- donations.recurring_interval: name 'quarterly', and make the CHECK real
-- ============================================================================
-- WHY
--   Donation checkout offers a quarterly gift (DONATION_INTERVALS in
--   supabase/functions/_shared/stripeDonationCheckout.ts) and the Stripe
--   webhook writes that word straight into donations.recurring_interval
--   (_shared/stripe/donationRecording.ts). The baseline CHECK names only
--   'monthly' and 'yearly', so on paper every quarterly gift is refused after
--   the donor has been charged.
--
-- WHAT THE LIVE DATABASE SAYS (read by object, 2026-10-08)
--   pg_constraint holds the baseline definition verbatim:
--     CHECK (recurring_interval = ANY (ARRAY['monthly','yearly', NULL]))
--   The NULL inside the array makes the CHECK vacuous: for any value not in
--   the list, `x = ANY(...)` evaluates to NULL rather than false, and a CHECK
--   only rejects false. So 'quarterly' was never refused, and neither was
--   anything else: all 43 live recurring rows carry 'month', a word the CHECK
--   does not name (written by scripts/tools/seed_demo_workspace.mjs). No
--   quarterly gift exists and none failed; stripe_webhook_events is empty.
--
-- WHAT THIS DOES
--   Replaces the vacuous CHECK with one that rejects what it does not name:
--     NULL, or one of 'monthly', 'quarterly', 'yearly' (the checkout
--     vocabulary), or 'month' (the legacy word on every live recurring row and
--     in the demo seed; src/features/donors/donor-pledges/recurringModel.ts
--     already reads it as monthly).
--   No other writer exists: code search over src, supabase/functions, scripts
--   and packages, plus pg_proc on prod, finds only those two.
--
-- TIER
--   Additive in effect for every value any writer produces today, and the
--   added constraint validates against every live row. It does tighten a
--   free-text column, so it is RED-tier by table and is applied by a person,
--   not by the cell.

alter table public.donations
  drop constraint if exists donations_recurring_interval_check;

alter table public.donations
  add constraint donations_recurring_interval_check
  check (
    recurring_interval is null
    or recurring_interval in ('monthly', 'quarterly', 'yearly', 'month')
  );

comment on constraint donations_recurring_interval_check on public.donations is
  'Checkout vocabulary (monthly, quarterly, yearly) plus legacy month. '
  'Pinned by supabase/functions/tests/donation-recurring-interval.test.ts.';
