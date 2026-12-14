-- Money-path observability: webhook processing status on stripe_webhook_events.
--
-- The stripe-api webhook handler now returns HTTP 500 on processing failures
-- so Stripe retries (previously it returned 200 and the event was dropped).
-- These columns let the handler:
--   * keep dedup-skipping events that were PROCESSED,
--   * reprocess events recorded as FAILED when Stripe retries them,
--   * alert ops only on the FIRST failure of a given event (failure_count).
--
-- Additive only. Existing rows were written exclusively after successful
-- processing, so the 'processed' default backfills them correctly.
-- No donor PII: last_error stores our own error messages (ids and codes).
-- RLS is already enabled on this table with a service-role-only policy
-- ("Service role manages webhook events"); new columns inherit it.
-- Deploy order: apply this migration BEFORE deploying the updated stripe-api.

alter table public.stripe_webhook_events
  add column if not exists status text not null default 'processed',
  add column if not exists failure_count integer not null default 0,
  add column if not exists last_error text,
  add column if not exists last_failed_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'stripe_webhook_events_status_check'
  ) then
    alter table public.stripe_webhook_events
      add constraint stripe_webhook_events_status_check
      check (status in ('processed', 'failed'));
  end if;
end$$;

comment on column public.stripe_webhook_events.status is
  'Webhook processing outcome: processed (dedup-skip retries) or failed (handler returned 500, Stripe retries, reprocess allowed).';

comment on column public.stripe_webhook_events.failure_count is
  'Number of failed processing attempts for this event. Ops alert fires only on the first failure.';

comment on column public.stripe_webhook_events.last_error is
  'Truncated error message from the most recent failed processing attempt. Ids and codes only, never donor PII.';

comment on column public.stripe_webhook_events.last_failed_at is
  'Timestamp of the most recent failed processing attempt.';
