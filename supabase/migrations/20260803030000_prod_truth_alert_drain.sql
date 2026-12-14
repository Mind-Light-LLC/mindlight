-- ============================================================================
-- The alert drain: the organ that actually delivers, and can tell when it did not.
-- ============================================================================
--
-- WHY THIS EXISTS
-- ---------------
-- The detection spine works. Between 2026-07-31 17:45Z and 2026-08-02 19:15Z it
-- wrote 9 probe_silent rows into public.prod_truth_alerts, on its own 6-hourly
-- cadence, and stopped when the condition cleared. It detected perfectly and it
-- reached nobody. A ~56/hour auth failure storm ran for hours before a person
-- noticed, because the only thing standing between "the database knows" and "a
-- human knows" was a single fire-and-forget HTTP call.
--
-- WHAT IS KNOWN ABOUT WHY IT FAILED, AND WHAT IS ONLY INFERRED
-- ------------------------------------------------------------
-- This section was rewritten after review. The first version asserted that the
-- 9 probe_silent rows correspond to POSTs that returned 401. That assertion was
-- not supported by the evidence cited under it, and could not have been.
--
-- KNOWN, by introspection:
--
--   1. prod_truth_watchdog does two things in one transaction: PERFORM
--      net.http_post to /functions/v1/send-email with the Vault service_role_key
--      as bearer, then INSERT the ledger row. phil_grader_watchdog has the same
--      shape. Both bodies were read with pg_get_functiondef on 2026-08-03.
--   2. The rows exist, so each transaction committed, so each POST was genuinely
--      enqueued. pg_net enqueues inside the caller's transaction, so the enqueue
--      and the row commit together or not at all.
--   3. Every cron job on the cron -> Edge -> service-role-bearer hop was
--      returning 401 UNAUTHORIZED_INVALID_JWT_FORMAT at ~56/hour for every hour
--      pg_net still retained at measurement time, ending 2026-08-03 02:20Z. That
--      is the credential incident 20260802210500 describes.
--
-- NOT KNOWN, and not knowable:
--
--   Whether any specific one of those 9 POSTs returned 401. net._http_response
--   retention on this project measures under 6 hours. The newest probe_silent
--   alert is 2026-08-02 19:15Z, and the OLDEST response pg_net still held at
--   every point of measurement is later than that. So all 9 alert rows predate
--   the earliest observable response, and no evidence about their individual
--   outcomes exists or can ever be recovered. The claim is an inference about
--   the CLASS of call, not an observation of these calls.
--
--   Recorded rather than quietly edited, because the original wording is exactly
--   the failure mode .claude/rules/schema-truth.md exists to prevent: a header
--   titled "verified rather than assumed" over an assumption. The forensic gap
--   is real, it is why dispatch_request_id is stored, and it is why this
--   migration now reconciles outcomes inside the retention window instead of
--   hoping someone looks in time.
--
-- Also corrected: the first version said the fleet was clean by 02:52Z. It was
-- not. The 401s stopped at 02:20Z and a separate 400 class started at 02:25Z and
-- was still running at ~12/hour six hours later (the GEMINI_API_KEY failure). The
-- 401 storm ended. The fleet did not become healthy.
--
-- Two things follow, and both shape this file:
--
--   The storm ended because a person fixed the credential, NOT because anything
--   reported it. The ledger recorded 9 observations across those hours and not
--   one of them produced a human-visible signal.
--
--   The failure was credential-shaped and intermittent. An alert path sharing
--   that credential is dark exactly when it is needed and healthy again by the
--   time anyone checks, which is the worst possible shape for an alarm.
--
-- WHY SQL AND NOT AN EDGE FUNCTION
-- --------------------------------
-- Three independent reasons, the third being decisive:
--   1. Edge deploys in this repo are manual and currently owed. A drain that
--      needs ship:edge before it can run is inert on arrival, which is exactly
--      the failure it exists to cure.
--   2. Same lesson as organ 2 of 20260721143500: a watchdog that ships with the
--      thing it watches dies with it.
--   3. The live failure IS the cron -> Edge -> service-role-bearer hop. A drain
--      built on that hop would inherit, today, the precise fault it reports on.
--
-- So the drain depends on Postgres, pg_cron, pg_net, and a webhook URL whose
-- authorization lives in the URL itself. It sends no Supabase bearer token, calls
-- no Edge function, and is unaffected by the state of service_role_key.
--
-- THIS IS A SECOND CHANNEL, DELIBERATELY, AND HERE IS THE DECISION
-- ----------------------------------------------------------------
-- Both writers already POST inline before inserting the ledger row (see KNOWN 1
-- above). The ledger is therefore a receipt for a send that was already
-- attempted, not a queue. This drain is a SECOND, independent channel, and while
-- both exist every alert notifies twice.
--
-- DECIDED: own the second channel as the reliable one, and do not suppress the
-- first in this migration. Reasons, in order:
--
--   1. The inline send rides the exact Edge + Vault hop that was returning 401
--      at ~56/hour. Deleting it in the same change that introduces its
--      replacement would leave a window with ONE channel whose webhook secret
--      may not be provisioned yet. That is strictly worse than a duplicate.
--   2. Two channels with disjoint failure modes is the correct end state for an
--      alarm. The bug being fixed is single-path, not double-notify.
--   3. prod_truth_watchdog and phil_grader_watchdog belong to other cells. This
--      cell delivers what was written; it does not rewrite the writers.
--
-- The duplicate is bounded: one extra message per watchdog OBSERVATION, so at
-- most one per 6 hours (prod_truth_watchdog) and one per 12 hours
-- (phil_grader_watchdog). It is not per drain tick.
--
-- OWED, and named so it is not forgotten: once prod_truth_alert_drain_health()
-- reports last_delivery_at non-null with zero unresolved failures, the inline
-- PERFORM net.http_post can be removed from both watchdogs in a follow-up cell.
-- That is the moment the duplicate stops paying for itself, and not before.
--
-- WHAT "DISPATCH" MEANS HERE, AND HOW THE REAL OUTCOME IS RECOVERED
-- -----------------------------------------------------------------
-- net.http_post returns a request_id. It is not a delivery confirmation. The
-- column is therefore dispatched_at, never delivered_at.
--
-- What IS provable at dispatch time: pg_net enqueues inside the calling
-- transaction, so the enqueue and the dispatch marker commit together or not at
-- all. A row can never be marked dispatched for a request that was never queued,
-- and a request can never be queued for a row left unmarked.
--
-- What dispatch alone does NOT prove: that the webhook returned 2xx. A typo'd,
-- revoked, or rotated Slack URL is far likelier than an unset secret, and it
-- looks IDENTICAL to success at dispatch time. So marking dispatched and walking
-- away would move the silent-no-op disease one step down the pipe.
--
-- prod_truth_alert_dispatch_reconcile() closes that. It runs at the top of every
-- drain tick, joins dispatch_request_id to net._http_response while the answer
-- still exists (~6h), and records the real status:
--
--   2xx           -> dispatch_outcome = 'delivered'. Positive proof.
--   non-2xx       -> 'rejected'
--   no status     -> 'transport_error' (timeout, DNS, TLS)
--   aged out      -> 'expired', meaning we do not know
--
-- Everything that is not 'delivered' is RE-OWED: dispatched_at is cleared and
-- the row rejoins the backlog, up to dispatch_attempts = 3. 'expired' is retried
-- too, because an unknown outcome is safer to re-send than to assume. After 3
-- attempts the row stops retrying and stands as an unresolved failure, which
-- forces healthy = false until a person deals with it.
--
-- WHY EACH ALERT IS SENT ONCE, COALESCED BY BURST
-- -----------------------------------------------
-- The writers already own cadence. prod_truth_watchdog re-alerts every 6 hours
-- while silence persists; phil_grader_watchdog every 12. If the drain added a
-- second, independent cadence on top, the two would multiply and one outage
-- would page repeatedly.
--
-- So the drain's contract is narrow and total: deliver every observation exactly
-- once, and when several belong to the same burst, say them in ONE message
-- instead of N. The drain decides nothing about when to alert. It only decides
-- that what was written gets said.
--
-- Coalescing is by (probe, kind) AND by burst, not by (probe, kind) alone.
-- Corrected after review: without a time window, alert id=1 from 2026-07-21
-- merges into the 2026-07-31 incident and one message reads "10 observation(s),
-- 2026-07-21 to 2026-08-02", which is two unrelated incidents wearing one
-- sentence. Rows more than 24h apart start a new burst. 24h is chosen because
-- the widest writer re-alert gap is 12h, so any real continuation is closer
-- together than that by construction.
--
-- Concretely, against the 12 rows standing on prod on 2026-08-03, the first run
-- sends FOUR messages, not one:
--   probe_silent  n=1  2026-07-21 22:30Z            (the stale singleton)
--   probe_silent  n=9  2026-07-31 17:45Z to 2026-08-02 19:15Z   (the burst)
--   probe_failed  n=1  2026-07-27 15:02Z
--   recovered     n=1  2026-07-27 15:10Z
--
-- Deliberately NOT done: back-filling dispatched_at on those rows to suppress
-- them. The incidents are resolved, so the messages are stale news. But the first
-- real message is also the only proof that the channel works, and an alerting
-- system whose installation is unobservable is the disease, not the cure. Each
-- message carries its own timestamps so a reader can see it is history.
--
-- WHY AN UNCONFIGURED CHANNEL DOES NOT SIMPLY RAISE FOREVER
-- ---------------------------------------------------------
-- phil-llm-health-alert returns ok:true and "skipped" when its webhook env var
-- is unset. That shape manufactures false confidence. So the drain still RAISES
-- rather than returning success when a backlog exists and the channel is gone.
--
-- But loud into a channel nobody reads is not loud. Corrected after review: the
-- first version scheduled the job unconditionally and nominated
-- cron.job_run_details as the escalation path. Live proof that path is unread:
-- on 2026-08-03 cron.job_run_details held 307 FAILED runs of prod-truth-probe,
-- starting 2026-07-31 21:40Z, and nobody acted on any of them. Scheduling an
-- always-raising job would have added 288 more failed runs per day and improved
-- observability by zero.
--
-- So the two states are separated, because they are not the same problem:
--
--   NEVER INSTALLED. The secret is absent when this migration is applied. The
--   job is created INACTIVE. It burns nothing, and the half-installed state is
--   visible in one query: prod_truth_alert_drain_health() reports
--   drain_active:false with the exact command to finish the install.
--
--   BROKE AFTER INSTALL. The secret existed, the job is active, and the secret
--   is later emptied or dropped while alerts are waiting. That is a genuine
--   regression, it should scream, and it raises on every tick until fixed.
--
-- Rejected alternative, worth recording: writing a 'dispatch_unconfigured' row
-- into prod_truth_alerts. An alert about a broken alert channel cannot be
-- delivered by that channel, so it would sit undispatched forever and grow a new
-- row every tick. No new kind value is introduced by this migration and
-- prod_truth_alerts_kind_check is untouched.
--
-- SAFETY
-- ------
-- Additive and idempotent. Seven nullable-or-defaulted columns, one CHECK on a
-- column this migration creates, two partial indexes, three functions, one cron
-- job. No existing column, constraint, function, or schedule is altered or
-- dropped, so no existing row can break and no backfill is required. When zero
-- alerts are undispatched and nothing awaits reconciliation, the drain reads two
-- indexes, makes no HTTP request, reads no secret, and writes nothing.

-- ---------------------------------------------------------------------------
-- 1. Dispatch markers. Nullable or defaulted and additive: every existing row
--    reads as "not yet dispatched", which is the truth.
-- ---------------------------------------------------------------------------
alter table public.prod_truth_alerts
  add column if not exists dispatched_at timestamptz;

alter table public.prod_truth_alerts
  add column if not exists dispatch_request_id bigint;

alter table public.prod_truth_alerts
  add column if not exists dispatch_channel text;

alter table public.prod_truth_alerts
  add column if not exists dispatch_outcome text;

alter table public.prod_truth_alerts
  add column if not exists dispatch_status_code integer;

alter table public.prod_truth_alerts
  add column if not exists dispatch_checked_at timestamptz;

alter table public.prod_truth_alerts
  add column if not exists dispatch_attempts integer not null default 0;

do $outcome_check$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.prod_truth_alerts'::regclass
      and conname  = 'prod_truth_alerts_dispatch_outcome_check'
  ) then
    alter table public.prod_truth_alerts
      add constraint prod_truth_alerts_dispatch_outcome_check
      check (
        dispatch_outcome is null
        or dispatch_outcome in ('delivered', 'rejected', 'transport_error', 'expired')
      );
  end if;
end;
$outcome_check$;

comment on column public.prod_truth_alerts.dispatched_at is
  'When this alert was HANDED TO pg_net, not when it was delivered. NULL means it is owed: never sent, or sent and reconciled as not delivered.';

comment on column public.prod_truth_alerts.dispatch_request_id is
  'net.http_post request id for the most recent attempt. prod_truth_alert_dispatch_reconcile joins this to net._http_response within its ~6h retention.';

comment on column public.prod_truth_alerts.dispatch_channel is
  'NAME of the vault secret used as the destination. Never the value.';

comment on column public.prod_truth_alerts.dispatch_outcome is
  'Reconciled upstream result: delivered (2xx), rejected (non-2xx), transport_error (no status), expired (response aged out before we looked). NULL means dispatched and not yet reconciled, or never dispatched.';

comment on column public.prod_truth_alerts.dispatch_status_code is
  'Last observed HTTP status. Survives a re-queue on purpose, so the reason for the retry is still readable.';

comment on column public.prod_truth_alerts.dispatch_checked_at is
  'When reconciliation last resolved this row against net._http_response.';

comment on column public.prod_truth_alerts.dispatch_attempts is
  'How many times this row has been handed to pg_net. Retries stop at 3 so a permanently broken webhook cannot loop.';

-- The healthy state is two empty indexes, so both every-5-minutes existence
-- probes cost an index-only scan of nothing.
create index if not exists prod_truth_alerts_undispatched_idx
  on public.prod_truth_alerts (created_at)
  where dispatched_at is null;

create index if not exists prod_truth_alerts_awaiting_outcome_idx
  on public.prod_truth_alerts (dispatched_at)
  where dispatched_at is not null and dispatch_outcome is null;

-- ---------------------------------------------------------------------------
-- 2. Reconciliation: what actually happened upstream.
--
--    This is the half that makes a configured-but-WRONG webhook distinguishable
--    from success. dispatch alone cannot tell a working Slack URL from a revoked
--    one; net._http_response can, for about six hours.
-- ---------------------------------------------------------------------------
create or replace function public.prod_truth_alert_dispatch_reconcile(
  p_max_attempts integer default 3
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions', 'vault', 'pg_temp'
as $reconcile$
declare
  -- Measured at 5h58m on this project on 2026-08-03. Held short of that so a
  -- row is called 'expired' only after the answer is genuinely unrecoverable.
  v_retention  interval := interval '5 hours';
  v_cap        integer  := greatest(1, least(coalesce(p_max_attempts, 3), 10));
  v_delivered  integer  := 0;
  v_rejected   integer  := 0;
  v_transport  integer  := 0;
  v_expired    integer  := 0;
  v_requeued   integer  := 0;
begin
  -- Cheapest possible no-op: nothing dispatched is awaiting an answer.
  if not exists (
    select 1 from public.prod_truth_alerts
    where dispatched_at is not null and dispatch_outcome is null
  ) then
    return jsonb_build_object('ok', true, 'resolved', 0, 'requeued', 0);
  end if;

  -- 2a. Record every outcome pg_net can still tell us about.
  with resolved as (
    update public.prod_truth_alerts a
       set dispatch_status_code = r.status_code,
           dispatch_checked_at  = now(),
           dispatch_outcome     =
             case
               when r.status_code between 200 and 299 then 'delivered'
               when r.status_code is null              then 'transport_error'
               else 'rejected'
             end
      from net._http_response r
     where r.id = a.dispatch_request_id
       and a.dispatched_at is not null
       and a.dispatch_outcome is null
    returning a.dispatch_outcome as outcome
  )
  select count(*) filter (where outcome = 'delivered')::integer,
         count(*) filter (where outcome = 'rejected')::integer,
         count(*) filter (where outcome = 'transport_error')::integer
    into v_delivered, v_rejected, v_transport
  from resolved;

  -- 2b. Anything still unanswered past retention will never be answered. Saying
  --     'expired' is the honest word: it does not claim failure, it claims that
  --     the outcome is unknown, which is a different and equally reportable fact.
  update public.prod_truth_alerts
     set dispatch_outcome    = 'expired',
         dispatch_checked_at = now()
   where dispatched_at is not null
     and dispatch_outcome is null
     and dispatched_at < now() - v_retention;
  get diagnostics v_expired = row_count;

  -- 2c. Re-owe everything that is not proven delivered, while attempts remain.
  --     Clearing dispatched_at puts the row back in the drain's backlog, which
  --     is also what makes an undelivered alert visible in the health function.
  --     dispatch_status_code is deliberately NOT cleared: the reason for the
  --     retry has to survive the retry.
  update public.prod_truth_alerts
     set dispatched_at       = null,
         dispatch_request_id = null,
         dispatch_outcome    = null
   where dispatch_outcome in ('rejected', 'transport_error', 'expired')
     and dispatch_attempts < v_cap;
  get diagnostics v_requeued = row_count;

  return jsonb_build_object(
    'ok',              true,
    'delivered',       v_delivered,
    'rejected',        v_rejected,
    'transport_error', v_transport,
    'expired',         v_expired,
    'requeued',        v_requeued,
    'max_attempts',    v_cap
  );
end;
$reconcile$;

comment on function public.prod_truth_alert_dispatch_reconcile(integer) is
  'Resolves dispatched prod_truth_alerts against net._http_response within its ~6h retention, records the real upstream status, and re-owes anything not proven delivered up to 3 attempts. This is what makes a broken webhook distinguishable from a working one.';

revoke all on function public.prod_truth_alert_dispatch_reconcile(integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. The drain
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
  -- Two observations of one condition are never further apart than the widest
  -- writer re-alert gap (12h). More than 24h apart is a different incident.
  v_burst_gap    interval    := interval '24 hours';
  v_webhook      text;
  v_ids          bigint[];
  v_cap          integer     := greatest(1, least(coalesce(p_max_rows, 200), 500));
  v_pending      integer;
  v_group        record;
  v_request_id   bigint;
  v_groups       integer     := 0;
  v_rows         integer     := 0;
  v_now          timestamptz := now();
  v_sent         jsonb       := '[]'::jsonb;
  v_reconciled   jsonb;
  v_text         text;
begin
  -- Reconcile FIRST, always. The answer to "did the last message arrive?" lands
  -- after the row was marked dispatched, which is usually a tick when the
  -- backlog is empty. Reconciling after the early return would mean never.
  v_reconciled := public.prod_truth_alert_dispatch_reconcile();

  -- Happy path, and cheapest. Nothing waiting means no secret read, no HTTP
  -- request, no write, no cost.
  if not exists (
    select 1 from public.prod_truth_alerts where dispatched_at is null
  ) then
    return jsonb_build_object(
      'ok', true, 'undispatched', 0, 'groups', 0, 'dispatched', 0,
      'reconciled', v_reconciled
    );
  end if;

  select count(*)::integer into v_pending
  from public.prod_truth_alerts where dispatched_at is null;

  select decrypted_secret into v_webhook
  from vault.decrypted_secrets
  where name = v_secret_name;

  -- Loud, not silent. See the header: a "skipped" success here is worse than no
  -- alerting at all, because it reports health for doing nothing. This path is
  -- only reachable once the job is ACTIVE, which the schedule block below only
  -- does when the secret already exists. So reaching it means the channel broke
  -- AFTER install, which is a regression and should scream every tick.
  if v_webhook is null or btrim(v_webhook) = '' then
    raise exception
      'prod_truth_alert_drain: % undispatched alert(s) waiting and vault secret "%" is unset or empty. The alert channel is NOT configured. Nothing was sent and no row was marked, so the backlog drains automatically once the secret exists. Query public.prod_truth_alert_drain_health() for the full state.',
      v_pending, v_secret_name
      using errcode = 'object_not_in_prerequisite_state';
  end if;

  -- Claim under a row lock so two drains cannot double-send the same alert.
  -- SKIP LOCKED makes a concurrent run a no-op rather than a wait.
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
      'ok', true, 'undispatched', v_pending, 'groups', 0, 'dispatched', 0,
      'reconciled', v_reconciled,
      'note', 'every undispatched row is held by a concurrent drain'
    );
  end if;

  -- One message per (probe, kind, burst). Rows more than v_burst_gap apart are
  -- separate incidents and get separate messages, so a months-old singleton
  -- cannot be folded into today's outage and misreport its span.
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
      -- DD is mandatory here. to_char(interval, 'HH24:MI') silently DROPS the
      -- days field, so a 12-day-old alert reads as "08:13" and looks fresh.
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

    -- Marker and enqueue share this transaction, so they commit together or
    -- roll back together. dispatch_outcome resets to NULL because this attempt
    -- has not been answered yet; reconciliation will fill it in.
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
    'sent',         v_sent,
    'reconciled',   v_reconciled,
    'caveat',       'dispatched means enqueued to pg_net. Delivery is only established once prod_truth_alert_dispatch_reconcile marks the row delivered, which happens on a later tick.'
  );
end;
$drain$;

comment on function public.prod_truth_alert_drain(integer) is
  'Reconciles previous dispatches, then delivers undispatched prod_truth_alerts to the webhook named by vault secret prod_truth_alert_webhook_url. Coalesces by (probe, kind, 24h burst), marks each attempt, and RAISES rather than returning success when a configured channel has gone missing.';

revoke all on function public.prod_truth_alert_drain(integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Channel health, queryable at any time.
--
--    One query has to answer "is my alert channel working?" honestly in EVERY
--    state, including the two the first version could not see: the job was never
--    activated, and the webhook is configured but wrong.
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

  -- Reconciliation re-owes anything retryable, so a row still CARRYING a
  -- non-delivered outcome has exhausted its attempts. That is the definition of
  -- unresolved, and it is the signal a broken webhook produces.
  select count(*)::integer into v_unresolved
  from public.prod_truth_alerts
  where dispatch_outcome is not null and dispatch_outcome <> 'delivered';

  select max(dispatched_at) into v_last_dispatch
  from public.prod_truth_alerts;

  select max(dispatched_at) into v_last_delivery
  from public.prod_truth_alerts
  where dispatch_outcome = 'delivered';

  select a.dispatch_checked_at, a.dispatch_status_code
    into v_last_fail_at, v_last_fail_st
  from public.prod_truth_alerts a
  where a.dispatch_outcome is not null and a.dispatch_outcome <> 'delivered'
  order by a.dispatch_checked_at desc nulls last
  limit 1;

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
      'The webhook is configured but is NOT accepting messages. Inspect: select id, dispatch_outcome, dispatch_status_code, dispatch_attempts from public.prod_truth_alerts where dispatch_outcome is not null and dispatch_outcome <> ''delivered'' order by dispatch_checked_at desc; Fix the URL, then clear the counter to retry: update public.prod_truth_alerts set dispatch_attempts = 0, dispatched_at = null, dispatch_outcome = null where dispatch_outcome is not null and dispatch_outcome <> ''delivered'';'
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
    'healthy',                v_healthy,
    'next_step',              v_next,
    'caveat',                 'healthy means a destination is set, the job is active, nothing is owed, and no attempt has exhausted its retries. last_delivery_at is the only positive proof any message was ACCEPTED upstream; it stays null until reconciliation observes a 2xx.'
  );
end;
$health$;

comment on function public.prod_truth_alert_drain_health() is
  'Queryable state of the alert delivery channel: is a destination configured, is the job active, what is owed, what failed upstream, and when was the last PROVEN delivery. Reports the vault secret NAME, never its value.';

revoke all on function public.prod_truth_alert_drain_health() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Schedule
--
--    Every 5 minutes. The watchdogs decide when an alert exists; this only
--    decides how long a written alert waits before it is spoken. Five minutes is
--    short against a 45-minute detection window and free when idle.
--
--    ACTIVE only if the destination already exists. See the header: a job that
--    raises 288 times a day into cron.job_run_details is not an alarm, it is
--    landfill, and prod-truth-probe's 307 unread failures are the proof.
-- ---------------------------------------------------------------------------
do $schedule$
declare
  v_configured boolean := false;
  v_jobid      bigint;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron absent, skipping prod-truth-alert-drain schedule.';
    return;
  end if;

  if not exists (select 1 from pg_extension where extname = 'pg_net') then
    raise notice 'pg_net absent, skipping prod-truth-alert-drain schedule.';
    return;
  end if;

  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'prod_truth_alert_webhook_url'
      and btrim(coalesce(decrypted_secret, '')) <> ''
  ) into v_configured;

  perform cron.unschedule('prod-truth-alert-drain')
    where exists (select 1 from cron.job where jobname = 'prod-truth-alert-drain');

  perform cron.schedule(
    'prod-truth-alert-drain',
    '*/5 * * * *',
    $job$ SELECT public.prod_truth_alert_drain(); $job$
  );

  if v_configured then
    raise notice 'Scheduled prod-truth-alert-drain (every 5 min, ACTIVE).';
  else
    select jobid into v_jobid from cron.job where jobname = 'prod-truth-alert-drain';
    perform cron.alter_job(job_id := v_jobid, active := false);
    raise warning 'prod-truth-alert-drain scheduled INACTIVE: vault secret "prod_truth_alert_webhook_url" does not exist, so the alert channel has no destination. Nothing is lost and nothing is burned; the ledger keeps accumulating and the first active tick drains it. TO FINISH THE INSTALL: select vault.create_secret(''<webhook url>'', ''prod_truth_alert_webhook_url''); then select cron.alter_job(jobid, active := true) from cron.job where jobname = ''prod-truth-alert-drain''; Verify with: select public.prod_truth_alert_drain_health();';
  end if;
end;
$schedule$;
