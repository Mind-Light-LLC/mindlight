-- Widen donations_status_check: add partially_refunded and disputed.
--
-- WS1-a of plan 2026-06-09-wire-outbox-event-spine-first (escalate-class
-- payment-table change, founder sign-off recorded in the plan's spec.md,
-- open question 5, 2026-06-10).
--
-- WHY THIS IS ALSO A BUG FIX (latent in prod today): the baseline constraint
-- allows only pending | completed | refunded | failed, but the deployed
-- stripe-api webhook already writes status = 'partially_refunded' on partial
-- refunds (charge.refunded handler). That UPDATE currently violates this
-- constraint and fails, so partial refunds are never recorded on the donation
-- row. Widening the set fixes that write and unblocks the dispute marking
-- added by the same plan's WS3 (charge.dispute.created -> status 'disputed').
--
-- Additive in effect: every existing row satisfies the new set, so the ADD
-- CONSTRAINT validation passes without any data change. status is nullable;
-- NULL continues to pass the CHECK as before. No rows are modified.

alter table public.donations
  drop constraint if exists donations_status_check;

alter table public.donations
  add constraint donations_status_check
  check (status = any (array[
    'pending'::text,
    'completed'::text,
    'refunded'::text,
    'partially_refunded'::text,
    'disputed'::text,
    'failed'::text
  ]));

comment on constraint donations_status_check on public.donations is
  'Donation lifecycle statuses. partially_refunded and disputed added by '
  '20260610120000 (the stripe webhook already wrote partially_refunded; '
  'disputed is written by the charge.dispute.created handler).';
