-- ============================================================================
-- Mind Light Ops 12-hour email digest queue and 7 AM / 7 PM PT flush cron
-- ============================================================================
--
-- WHY. Every internal ops notification (prod_truth_alert_drain, WENDY standup,
-- cloud loop failure, land-on-aws failure, phil-nightly-eval, workspace pulse)
-- posts through supabase/functions/ops-email-relay. Previously, each event
-- fired an immediate standalone email, flooding the inbox with separate alerts.
--
-- HOW IT WORKS:
--   1. Incoming alert and ops events arriving at ops-email-relay are buffered
--      and deduplicated in public.ops_email_digest_queue (flushed_at IS NULL).
--   2. pg_cron runs public.ops_email_digest_flush_tick() at :00, :10, and :20.
--      Only during hours 07 and 19 in America/Los_Angeles (7:00 AM PT and
--      7:00 PM PT across PST/PDT), if no flush_marker row exists yet for that
--      slot (e.g. '2026-11-11T07-PT'), it posts { action: 'flush_digest', slot }
--      to the vault webhook URL (prod_truth_alert_webhook_url).
--   3. ops-email-relay composes one summary email (including an explicit
--      all-quiet summary when 0 items queued), sends via Resend, stamps
--      included rows flushed_at = now(), and records a flush_marker row so
--      the :10 and :20 retry ticks become zero-cost no-ops.
--
-- SECURITY. Service-role and locked cron helper only: RLS enabled with zero
-- browser policies, and ALL privileges revoked from public, anon, authenticated.
-- ============================================================================

create table if not exists public.ops_email_digest_queue (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        text not null default 'platform_ops',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  source_system    text not null default 'mindlight',
  source_record_id text,
  kind             text not null,
  source           text not null default '',
  event            text not null default '',
  probe            text,
  alert_kind       text,
  dedupe_key       text not null,
  subject          text not null default '',
  body_text        text not null default '',
  occurrences      integer not null default 1,
  flushed_at       timestamptz,
  flush_slot       text,
  constraint ops_email_digest_queue_kind_check
    check (kind in ('alert', 'ops', 'flush_marker'))
);

comment on table public.ops_email_digest_queue is
  'Internal buffer and slot-idempotency ledger for Mind Light Ops 7 AM / 7 PM PT summary emails. Written and drained exclusively by ops-email-relay (service role) and inspected by ops_email_digest_flush_tick.';

alter table public.ops_email_digest_queue enable row level security;
revoke all on table public.ops_email_digest_queue from public, anon, authenticated;

create index if not exists ops_email_digest_queue_unflushed_idx
  on public.ops_email_digest_queue (created_at)
  where flushed_at is null and deleted_at is null and kind in ('alert', 'ops');

create index if not exists ops_email_digest_queue_open_dedupe_idx
  on public.ops_email_digest_queue (dedupe_key)
  where flushed_at is null and deleted_at is null and kind in ('alert', 'ops');

create unique index if not exists ops_email_digest_queue_slot_marker_idx
  on public.ops_email_digest_queue (flush_slot)
  where kind = 'flush_marker' and deleted_at is null;

-- ---------------------------------------------------------------------------
-- Scheduled flush trigger: 7:00 AM PT and 7:00 PM PT (with :10 / :20 retries)
-- ---------------------------------------------------------------------------
create or replace function public.ops_email_digest_flush_tick()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions', 'vault', 'pg_temp'
as $flush_tick$
declare
  v_secret_name text    := 'prod_truth_alert_webhook_url';
  v_local_now   timestamp := now() at time zone 'America/Los_Angeles';
  v_local_hour  integer := extract(hour from v_local_now)::integer;
  v_slot        text    := to_char(v_local_now, 'YYYY-MM-DD"T"HH24"-PT"');
  v_webhook     text;
  v_request_id  bigint;
begin
  if v_local_hour not in (7, 19) then
    return jsonb_build_object(
      'ok', true,
      'skipped', 'outside_window',
      'local_hour', v_local_hour
    );
  end if;

  if exists (
    select 1
    from public.ops_email_digest_queue
    where kind = 'flush_marker'
      and flush_slot = v_slot
      and deleted_at is null
  ) then
    return jsonb_build_object(
      'ok', true,
      'skipped', 'already_sent',
      'slot', v_slot
    );
  end if;

  select decrypted_secret into v_webhook
  from vault.decrypted_secrets
  where name = v_secret_name;

  if v_webhook is null or btrim(v_webhook) = '' then
    raise exception
      'ops_email_digest_flush_tick: vault secret "%" is unset or empty; cannot trigger digest flush for slot %.',
      v_secret_name, v_slot
      using errcode = 'object_not_in_prerequisite_state';
  end if;

  v_request_id := net.http_post(
    url     := btrim(v_webhook),
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body    := jsonb_build_object(
      'action', 'flush_digest',
      'slot',   v_slot
    )
  );

  return jsonb_build_object(
    'ok', true,
    'dispatched', true,
    'slot', v_slot,
    'request_id', v_request_id
  );
end;
$flush_tick$;

comment on function public.ops_email_digest_flush_tick() is
  'Triggers ops-email-relay to flush the 7:00 AM PT or 7:00 PM PT Mind Light Ops summary email via pg_net if the current Pacific slot has not yet recorded a flush_marker.';

revoke all on function public.ops_email_digest_flush_tick() from public, anon, authenticated;

do $schedule$
declare
  v_configured boolean := false;
  v_jobid      bigint;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron absent, skipping ops-email-digest-flush schedule.';
    return;
  end if;

  if not exists (select 1 from pg_extension where extname = 'pg_net') then
    raise notice 'pg_net absent, skipping ops-email-digest-flush schedule.';
    return;
  end if;

  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'prod_truth_alert_webhook_url'
      and btrim(coalesce(decrypted_secret, '')) <> ''
  ) into v_configured;

  perform cron.unschedule('ops-email-digest-flush')
    where exists (select 1 from cron.job where jobname = 'ops-email-digest-flush');

  perform cron.schedule(
    'ops-email-digest-flush',
    '0,10,20 * * * *',
    $job$ SELECT public.ops_email_digest_flush_tick(); $job$
  );

  if v_configured then
    raise notice 'Scheduled ops-email-digest-flush (:00, :10, :20 hourly; active for 07 and 19 PT).';
  else
    select jobid into v_jobid from cron.job where jobname = 'ops-email-digest-flush';
    perform cron.alter_job(job_id := v_jobid, active := false);
    raise warning 'ops-email-digest-flush scheduled INACTIVE because vault secret prod_truth_alert_webhook_url is absent.';
  end if;
end;
$schedule$;
