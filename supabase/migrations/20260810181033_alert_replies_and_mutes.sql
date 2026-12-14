-- ============================================================================
-- The reply half of the alert loop: email answers become rows, rows become
-- silence (mutes) or work (ledger tasks), and the drain respects both.
-- ============================================================================
--
-- WHY. 20260803030000 built delivery: prod_truth_alerts -> webhook, reconciled
-- against net._http_response. Delivery alone is a one-way pager. Dishant reads
-- and answers EMAIL, so the channel is now email (ops-email-relay), and his
-- replies land here (via ops-email-inbox) as public.alert_replies. Two commands
-- act immediately at receive time because they only touch the database:
--
--   ACK      quiet this (probe, kind) for 24h
--   MUTE Nd  quiet it for N days
--
-- Both write public.alert_mutes, which the drain consults below. TASK and
-- free-text replies need the repo-side ledger, so the nightly loop consumes
-- them (scripts/tools/factory/alert-replies.mjs); this schema only stores them.
--
-- WHY MUTES SUPPRESS DELIVERY, NOT OBSERVATION. The watchdogs keep writing
-- rows while a condition persists; that is the record of what was true and it
-- must not be silenced. A mute says "stop TELLING me", so it is applied at the
-- drain, where telling happens. Muted rows are marked dispatch_outcome =
-- 'suppressed' (a new, terminal outcome): they leave the backlog, they are
-- excluded from unresolved-failure health accounting, and the reconciler never
-- re-owes them because it only re-queues rejected / transport_error / expired.
--
-- SAFETY. Additive and idempotent: two new tables (RLS on, zero policies, all
-- verbs revoked from browser roles, service-role only), one CHECK widened by
-- one value, and create-or-replace of the two 20260803030000 functions with
-- mute awareness. No column is dropped or narrowed; no existing row can break.

-- ---------------------------------------------------------------------------
-- 1. alert_replies: every inbound email reply, verbatim plus parsed intent.
-- ---------------------------------------------------------------------------
create table if not exists public.alert_replies (
  id             bigint generated always as identity primary key,
  received_at    timestamptz not null default now(),
  from_email     text,
  subject        text,
  probe          text,
  kind           text,
  alert_ids      bigint[],
  command        text not null,
  command_params jsonb not null default '{}'::jsonb,
  body_text      text,
  raw            jsonb,
  consumed_at    timestamptz,
  consumed_by    text,
  constraint alert_replies_command_check
    check (command in ('ack', 'mute', 'task', 'note'))
);

comment on table public.alert_replies is
  'Inbound email replies to ops/alert mail, written by ops-email-inbox (service role). ack/mute are executed at receive time against alert_mutes and stamped consumed; task/note wait for the nightly repo-side reader (alert-replies.mjs), which files ledger tasks and stamps consumed_at.';

comment on column public.alert_replies.command is
  'Parsed intent of the FIRST line of the reply: ack | mute | task | note. An unrecognized or untrusted-sender reply is stored as note, never executed.';

comment on column public.alert_replies.consumed_at is
  'NULL means owed to the nightly reader. ack/mute rows are consumed at receive time by ops-email-inbox.';

alter table public.alert_replies enable row level security;
revoke all on table public.alert_replies from public, anon, authenticated;

create index if not exists alert_replies_unconsumed_idx
  on public.alert_replies (received_at)
  where consumed_at is null;

-- ---------------------------------------------------------------------------
-- 2. alert_mutes: the standing "stop telling me" set, one row per (probe, kind).
-- ---------------------------------------------------------------------------
create table if not exists public.alert_mutes (
  probe           text not null,
  kind            text not null,
  muted_until     timestamptz not null,
  reason          text,
  source_reply_id bigint references public.alert_replies (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (probe, kind)
);

comment on table public.alert_mutes is
  'Delivery suppression for prod_truth alerts, set by ACK (24h) / MUTE Nd email replies via ops-email-inbox. The drain marks matching undispatched alerts suppressed instead of sending. Observation is never muted: watchdogs keep writing rows.';

alter table public.alert_mutes enable row level security;
revoke all on table public.alert_mutes from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Widen the outcome CHECK with the one new terminal value.
-- ---------------------------------------------------------------------------
do $outcome_check$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.prod_truth_alerts'::regclass
      and conname  = 'prod_truth_alerts_dispatch_outcome_check'
  ) then
    alter table public.prod_truth_alerts
      drop constraint prod_truth_alerts_dispatch_outcome_check;
  end if;
  alter table public.prod_truth_alerts
    add constraint prod_truth_alerts_dispatch_outcome_check
    check (
      dispatch_outcome is null
      or dispatch_outcome in ('delivered', 'rejected', 'transport_error', 'expired', 'suppressed')
    );
end;
$outcome_check$;

comment on column public.prod_truth_alerts.dispatch_outcome is
  'Reconciled upstream result: delivered (2xx), rejected (non-2xx), transport_error (no status), expired (response aged out before we looked), suppressed (an active alert_mutes row quieted delivery; nothing was sent on purpose). NULL means dispatched and not yet reconciled, or never dispatched.';

-- ---------------------------------------------------------------------------
-- 4. The drain, now mute-aware. Identical to 20260803030000 except the block
--    marked MUTES below and the suppressed count in the return payload.
-- ---------------------------------------------------------------------------
create or replace function public.prod_truth_alert_drain(
  p_max_rows integer default 200
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions', 'vault', 'pg_temp'
as $drain$
declare
  v_secret_name  text        := 'prod_truth_alert_webhook_url';
  v_burst_gap    interval    := interval '24 hours';
  v_webhook      text;
  v_ids          bigint[];
  v_cap          integer     := greatest(1, least(coalesce(p_max_rows, 200), 500));
  v_pending      integer;
  v_group        record;
  v_request_id   bigint;
  v_groups       integer     := 0;
  v_rows         integer     := 0;
  v_suppressed   integer     := 0;
  v_now          timestamptz := now();
  v_sent         jsonb       := '[]'::jsonb;
  v_reconciled   jsonb;
  v_text         text;
begin
  v_reconciled := public.prod_truth_alert_dispatch_reconcile();

  if not exists (
    select 1 from public.prod_truth_alerts where dispatched_at is null
  ) then
    return jsonb_build_object(
      'ok', true, 'undispatched', 0, 'groups', 0, 'dispatched', 0, 'suppressed', 0,
      'reconciled', v_reconciled
    );
  end if;

  select count(*)::integer into v_pending
  from public.prod_truth_alerts where dispatched_at is null;

  -- Claim under a row lock so two drains cannot double-send the same alert.
  select array_agg(c.id order by c.created_at)
  into v_ids
  from (
    select a.id, a.created_at
    from public.prod_truth_alerts a
    where a.dispatched_at is null
    order by a.created_at
    limit v_cap
    for update skip locked
  ) c;

  if v_ids is null or cardinality(v_ids) = 0 then
    return jsonb_build_object(
      'ok', true, 'undispatched', v_pending, 'groups', 0, 'dispatched', 0, 'suppressed', 0,
      'reconciled', v_reconciled,
      'note', 'every undispatched row is held by a concurrent drain'
    );
  end if;

  -- MUTES. Dishant ACKed or MUTEd this (probe, kind) by email, so delivery is
  -- suppressed while the mute stands. Marked BEFORE the secret is read: a
  -- fully-muted backlog must drain to zero without needing a channel at all.
  -- 'suppressed' is terminal (the reconciler only re-owes rejected /
  -- transport_error / expired) and dispatch_attempts is untouched, because
  -- nothing was attempted.
  update public.prod_truth_alerts a
     set dispatched_at       = v_now,
         dispatch_request_id = null,
         dispatch_channel    = 'mute',
         dispatch_outcome    = 'suppressed',
         dispatch_checked_at = v_now
   where a.id = any(v_ids)
     and exists (
       select 1 from public.alert_mutes m
       where m.probe = a.probe and m.kind = a.kind and m.muted_until > v_now
     );
  get diagnostics v_suppressed = row_count;

  select array_agg(a.id order by a.created_at)
  into v_ids
  from public.prod_truth_alerts a
  where a.id = any(v_ids) and a.dispatched_at is null;

  if v_ids is null or cardinality(v_ids) = 0 then
    return jsonb_build_object(
      'ok', true, 'undispatched', v_pending, 'groups', 0, 'dispatched', 0,
      'suppressed', v_suppressed, 'reconciled', v_reconciled,
      'note', 'every claimed row was muted; nothing owed a send'
    );
  end if;

  select decrypted_secret into v_webhook
  from vault.decrypted_secrets
  where name = v_secret_name;

  if v_webhook is null or btrim(v_webhook) = '' then
    raise exception
      'prod_truth_alert_drain: % undispatched alert(s) waiting and vault secret "%" is unset or empty. The alert channel is NOT configured. Nothing was sent and no row was marked, so the backlog drains automatically once the secret exists. Query public.prod_truth_alert_drain_health() for the full state.',
      v_pending, v_secret_name
      using errcode = 'object_not_in_prerequisite_state';
  end if;

  for v_group in
    with claimed as (
      select a.id, a.probe, a.kind, a.created_at
      from public.prod_truth_alerts a
      where a.id = any(v_ids)
    ),
    marked as (
      select c.*,
             case
               when c.created_at
                    - lag(c.created_at) over (
                        partition by c.probe, c.kind order by c.created_at
                      ) > v_burst_gap
               then 1 else 0
             end as starts_burst
      from claimed c
    ),
    bursts as (
      select m.*,
             sum(m.starts_burst) over (
               partition by m.probe, m.kind order by m.created_at
               rows between unbounded preceding and current row
             ) as burst
      from marked m
    )
    select b.probe,
           b.kind,
           count(*)::integer             as n,
           min(b.created_at)             as first_seen,
           max(b.created_at)             as last_seen,
           array_agg(b.id order by b.id) as ids
    from bursts b
    group by b.probe, b.kind, b.burst
    order by min(b.created_at), b.probe, b.kind
  loop
    v_text :=
      '[prod-truth] ' || v_group.probe || ' / ' || v_group.kind || ': '
      || v_group.n || ' observation(s), '
      || to_char(v_group.first_seen at time zone 'UTC', 'YYYY-MM-DD HH24:MI')
      || 'Z to '
      || to_char(v_group.last_seen at time zone 'UTC', 'YYYY-MM-DD HH24:MI')
      || 'Z. Newest is '
      || to_char(v_now - v_group.last_seen, 'DD"d" HH24:MI') || ' (dd hh:mm) old. '
      || 'Alert ids ' || array_to_string(v_group.ids, ',') || '. '
      || 'Coalesced by prod_truth_alert_drain; cadence is set by the watchdog that wrote these rows, not by the drain.';

    v_request_id := net.http_post(
      url     := btrim(v_webhook),
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body    := jsonb_build_object(
        'text',          v_text,
        'source',        'prod_truth_alert_drain',
        'probe',         v_group.probe,
        'kind',          v_group.kind,
        'observations',  v_group.n,
        'first_seen',    to_char(v_group.first_seen at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
        'last_seen',     to_char(v_group.last_seen  at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
        'alert_ids',     to_jsonb(v_group.ids)
      )
    );

    update public.prod_truth_alerts
       set dispatched_at       = v_now,
           dispatch_request_id = v_request_id,
           dispatch_channel    = v_secret_name,
           dispatch_outcome    = null,
           dispatch_checked_at = null,
           dispatch_attempts   = dispatch_attempts + 1
     where id = any(v_group.ids);

    v_groups := v_groups + 1;
    v_rows   := v_rows + v_group.n;
    v_sent   := v_sent || jsonb_build_object(
      'probe',        v_group.probe,
      'kind',         v_group.kind,
      'observations', v_group.n,
      'request_id',   v_request_id
    );
  end loop;

  return jsonb_build_object(
    'ok',           true,
    'undispatched', v_pending,
    'groups',       v_groups,
    'dispatched',   v_rows,
    'suppressed',   v_suppressed,
    'sent',         v_sent,
    'reconciled',   v_reconciled,
    'caveat',       'dispatched means enqueued to pg_net. Delivery is only established once prod_truth_alert_dispatch_reconcile marks the row delivered, which happens on a later tick.'
  );
end;
$drain$;

comment on function public.prod_truth_alert_drain(integer) is
  'Reconciles previous dispatches, suppresses alerts muted via email reply (alert_mutes), then delivers the rest to the webhook named by vault secret prod_truth_alert_webhook_url. Coalesces by (probe, kind, 24h burst), marks each attempt, and RAISES rather than returning success when a configured channel has gone missing.';

revoke all on function public.prod_truth_alert_drain(integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Health, now aware that 'suppressed' is a decision rather than a failure,
--    and reporting the reply-loop state alongside the delivery state.
-- ---------------------------------------------------------------------------
create or replace function public.prod_truth_alert_drain_health()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions', 'vault', 'pg_temp'
as $health$
declare
  v_secret_name   text := 'prod_truth_alert_webhook_url';
  v_configured    boolean;
  v_scheduled     boolean := false;
  v_active        boolean := false;
  v_undispatched  integer;
  v_oldest        timestamptz;
  v_awaiting      integer;
  v_unresolved    integer;
  v_last_dispatch timestamptz;
  v_last_delivery timestamptz;
  v_last_fail_at  timestamptz;
  v_last_fail_st  integer;
  v_mutes         integer := 0;
  v_replies_owed  integer := 0;
  v_healthy       boolean;
  v_next          text;
begin
  select exists (
    select 1 from vault.decrypted_secrets
    where name = v_secret_name
      and btrim(coalesce(decrypted_secret, '')) <> ''
  ) into v_configured;

  if to_regclass('cron.job') is not null then
    select true, coalesce(j.active, false)
      into v_scheduled, v_active
    from cron.job j
    where j.jobname = 'prod-truth-alert-drain';
  end if;
  v_scheduled := coalesce(v_scheduled, false);
  v_active    := coalesce(v_active, false);

  select count(*)::integer, min(created_at)
    into v_undispatched, v_oldest
  from public.prod_truth_alerts
  where dispatched_at is null;

  select count(*)::integer into v_awaiting
  from public.prod_truth_alerts
  where dispatched_at is not null and dispatch_outcome is null;

  -- 'suppressed' is excluded: a mute is Dishant's decision arriving by email,
  -- and counting it as an unresolved failure would hold health false for the
  -- exact period he asked for quiet.
  select count(*)::integer into v_unresolved
  from public.prod_truth_alerts
  where dispatch_outcome is not null
    and dispatch_outcome not in ('delivered', 'suppressed');

  select max(dispatched_at) into v_last_dispatch
  from public.prod_truth_alerts;

  select max(dispatched_at) into v_last_delivery
  from public.prod_truth_alerts
  where dispatch_outcome = 'delivered';

  select a.dispatch_checked_at, a.dispatch_status_code
    into v_last_fail_at, v_last_fail_st
  from public.prod_truth_alerts a
  where a.dispatch_outcome is not null
    and a.dispatch_outcome not in ('delivered', 'suppressed')
  order by a.dispatch_checked_at desc nulls last
  limit 1;

  if to_regclass('public.alert_mutes') is not null then
    select count(*)::integer into v_mutes
    from public.alert_mutes where muted_until > now();
  end if;

  if to_regclass('public.alert_replies') is not null then
    select count(*)::integer into v_replies_owed
    from public.alert_replies where consumed_at is null;
  end if;

  v_healthy := v_configured
               and v_active
               and v_undispatched = 0
               and v_unresolved = 0;

  v_next := case
    when not v_configured then
      'Create the vault secret, then activate: select vault.create_secret(''<webhook url>'', ''' || v_secret_name || '''); then select cron.alter_job(jobid, active := true) from cron.job where jobname = ''prod-truth-alert-drain'';'
    when not v_scheduled then
      'The cron job prod-truth-alert-drain does not exist. Re-apply migration 20260803030000_prod_truth_alert_drain.sql.'
    when not v_active then
      'Secret is set but the job is inactive. Activate it: select cron.alter_job(jobid, active := true) from cron.job where jobname = ''prod-truth-alert-drain'';'
    when v_unresolved > 0 then
      'The webhook is configured but is NOT accepting messages. Inspect: select id, dispatch_outcome, dispatch_status_code, dispatch_attempts from public.prod_truth_alerts where dispatch_outcome is not null and dispatch_outcome not in (''delivered'', ''suppressed'') order by dispatch_checked_at desc; Fix the URL, then clear the counter to retry: update public.prod_truth_alerts set dispatch_attempts = 0, dispatched_at = null, dispatch_outcome = null where dispatch_outcome is not null and dispatch_outcome not in (''delivered'', ''suppressed'');'
    when v_undispatched > 0 then
      'Alerts are owed and the next tick will send them. If this persists past 5 minutes, check cron.job_run_details for prod-truth-alert-drain.'
    else null
  end;

  return jsonb_build_object(
    'channel_secret',         v_secret_name,
    'channel_configured',     v_configured,
    'drain_scheduled',        v_scheduled,
    'drain_active',           v_active,
    'undispatched',           v_undispatched,
    'oldest_undispatched_at', v_oldest,
    'oldest_undispatched_age',
      case when v_oldest is null then null else to_char(now() - v_oldest, 'DD"d" HH24:MI') end,
    'awaiting_reconcile',     v_awaiting,
    'unresolved_failures',    v_unresolved,
    'last_failure_at',        v_last_fail_at,
    'last_failure_status',    v_last_fail_st,
    'last_dispatch_at',       v_last_dispatch,
    'last_delivery_at',       v_last_delivery,
    'mutes_active',           v_mutes,
    'replies_unconsumed',     v_replies_owed,
    'healthy',                v_healthy,
    'next_step',              v_next,
    'caveat',                 'healthy means a destination is set, the job is active, nothing is owed, and no attempt has exhausted its retries. suppressed rows are muted by email reply and are neither owed nor failed. last_delivery_at is the only positive proof any message was ACCEPTED upstream; it stays null until reconciliation observes a 2xx.'
  );
end;
$health$;

comment on function public.prod_truth_alert_drain_health() is
  'Queryable state of the alert delivery channel plus the email reply loop: destination configured, job active, what is owed, what failed upstream, active mutes, unconsumed replies, and the last PROVEN delivery. Reports the vault secret NAME, never its value.';

revoke all on function public.prod_truth_alert_drain_health() from public, anon, authenticated;
