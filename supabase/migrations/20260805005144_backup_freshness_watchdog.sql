-- ============================================================================
-- Backup freshness: notice when a daily snapshot does not land.
-- ============================================================================
--
-- WHY THIS EXISTS
-- ---------------
-- On 2026-08-01 the daily physical snapshot of production did not land. Nothing
-- alerted. It was found on 2026-08-04 by a human reading `supabase backups list`
-- by hand while writing docs/engineering/DB_BACKUP_RESTORE_RUNBOOK.md, three
-- days after the fact. For those three days the real recovery point was up to 48
-- hours old instead of 24, the number published in the security policy was
-- wrong, and no instrument in this system could have said so.
--
-- PITR is off and is staying off for now: it is a paid add-on and Dishant
-- decided on 2026-08-04 that the cost is not justified yet. That decision makes
-- the daily snapshot the ENTIRE recovery story. A recovery story with one moving
-- part and no alarm on that part is not a recovery story.
--
-- This migration is the alarm. It costs nothing.
--
-- THERE IS NO SQL SOURCE FOR SNAPSHOT FRESHNESS, AND THAT IS THE IMPORTANT PART
-- ----------------------------------------------------------------------------
-- Supabase daily physical backups are taken by WAL-G in the control plane. They
-- are NOT recorded anywhere inside the tenant database. Introspected 2026-08-04:
--
--   select ... from pg_class where relname ilike '%backup%'  -> 2 unrelated indexes
--   select ... from pg_proc  where proname ilike '%backup%'  -> 0 rows
--
-- So a check that reads only SQL cannot answer "did yesterday's snapshot
-- complete". The only programmatic source is the Management API:
--
--   GET https://api.supabase.com/v1/projects/<ref>/database/backups
--
-- which is what `supabase backups list` wraps. That is an external HTTP call
-- carrying an account-scoped bearer token, and everything awkward about this
-- file follows from that one fact. Inventing a SQL source that does not exist
-- would have produced a check that is cheap, local, always green, and meaningless.
--
-- WHAT pg_stat_archiver DOES AND DOES NOT PROVE
-- ---------------------------------------------
-- There IS one genuine backup-adjacent signal readable in pure SQL, and it is
-- worth having as long as nobody mistakes it for the other one. Read live
-- 2026-08-04:
--
--   pg_stat_archiver.last_archived_time = 2026-08-05 00:47:49Z, 80459 archived
--   archive_mode = on, archive_command = /usr/bin/admin-mgr wal-push (WAL-G)
--   archive_timeout = 120s
--
-- That proves WAL segments are still being shipped, which is the substrate every
-- physical backup is built on. If archiving stops, every snapshot taken after it
-- is suspect, and nothing else in this system would notice.
--
-- It does NOT prove a daily snapshot completed. On 2026-08-01 archiving was
-- almost certainly healthy and the snapshot still did not land. Two different
-- failures, two different causes, so this file checks both and names them
-- separately. Conflating them is the error this section exists to prevent.
--
-- Organ A (WAL) needs no credential and no network. It works from the first tick
-- even if nobody ever provisions the Management API token. That is deliberate:
-- the credential-free half of this alarm must not be held hostage by the half
-- that needs a credential.
--
-- WHY SQL AND pg_net, NOT AN EDGE FUNCTION
-- ----------------------------------------
-- The same three reasons as 20260803030000_prod_truth_alert_drain.sql, and they
-- apply with more force here:
--   1. Edge deploys in this repo are manual and currently owed. A backup alarm
--      that needs ship:edge before it can run is inert on arrival.
--   2. A watchdog that ships with the thing it watches dies with it.
--   3. api.supabase.com is a DIFFERENT host reached with a DIFFERENT credential
--      than anything else here. An alarm whose failure modes are disjoint from
--      the platform it watches is the entire point of an alarm.
--
-- THE CREDENTIAL, AND ITS BLAST RADIUS. READ THIS BEFORE PROVISIONING.
-- --------------------------------------------------------------------
-- Organ B needs a Supabase Personal Access Token in vault under the name
-- supabase_management_api_token. Stated plainly because it is worse than the
-- keys already here: a PAT is ACCOUNT-scoped, not project-scoped. It can read
-- and modify every project on the account, including deleting them. Supabase
-- offers no read-only or project-scoped management token, so there is no lesser
-- credential to reach for.
--
-- The bearer transits net.http_request_queue between enqueue and send, exactly
-- as service_role_key already does for prod_truth_watchdog and every other
-- pg_net caller in this repo. Not a new class of exposure, but a larger one, and
-- a founder decision rather than an agent's. No agent creates this secret. This
-- migration only names it.
--
-- If that trade is refused, Organ A still ships and snapshot freshness stays a
-- manual check. See DB_BACKUP_RESTORE_RUNBOOK.md, "Backup freshness alerting".
--
-- WHY THE ALERTS GO INTO prod_truth_alerts AND NOT A NEW CHANNEL
-- --------------------------------------------------------------
-- This repo already has a delivery organ: prod_truth_alert_drain reads
-- public.prod_truth_alerts, coalesces by (probe, kind, 24h burst), posts to the
-- webhook named by vault secret prod_truth_alert_webhook_url, and reconciles the
-- real outcome against net._http_response. A second delivery path would be a
-- second thing to keep alive. So this file writes rows and delivers nothing.
--
-- COMPOSITION FINDING, per .claude/rules/security-truth.md. The safety argument
-- "these alerts reach a human because the drain delivers them" depends on a
-- layer that DOES NOT HOLD TODAY. Introspected on prod 2026-08-04:
--
--   cron.job  jobname = 'prod-truth-alert-drain'   active = FALSE
--   vault.secrets: no row named 'prod_truth_alert_webhook_url'
--   public.prod_truth_alerts: 12 rows, ALL 12 with dispatched_at IS NULL
--
-- The drain has never delivered a single message. It was installed INACTIVE on
-- purpose, waiting for a webhook secret nobody created. So the honest claim as
-- of this migration is: these conditions are DETECTED and RECORDED, and they are
-- delivered to nobody. Still strictly better than 2026-08-01, when the condition
-- was neither detected nor recorded. But it is not an alarm until the drain is
-- activated, and backup_freshness_health() reports those two facts separately
-- rather than letting a reader assume the second from the first.
--
-- WHY NOTHING HERE RAISES
-- -----------------------
-- prod_truth_alert_drain raises when its channel is misconfigured, which is
-- correct for it: it is scheduled INACTIVE until configured, so the raise is
-- only reachable as a post-install regression.
--
-- This job is ACTIVE from the first tick, because Organ A works with no
-- configuration at all. A function that raised on every tick while the token is
-- unprovisioned would write 96 failures a day into cron.job_run_details. That is
-- landfill, not signal: on 2026-08-03 that table held 307 FAILED runs of
-- prod-truth-probe going back three days and nobody acted on any of them.
--
-- So every abnormal state here becomes a debounced ledger row instead. Bounded,
-- readable, and deliverable the moment the drain is on.
--
-- Recorded because it looks like a contradiction: the drain's header REJECTED
-- "write a row into prod_truth_alerts when the channel is unconfigured". That
-- rejection was about a broken DELIVERY channel, which by definition cannot
-- deliver a row complaining about itself. Here it is the DETECTION channel that
-- is unconfigured, and a row about it is perfectly deliverable. Different
-- problem, different answer.
--
-- DETECTION LATENCY, AGAINST THE 26 HOUR TARGET IN SERVICE_LEVEL_TARGETS.md
-- -------------------------------------------------------------------------
-- pg_net is asynchronous: net.http_get returns a request_id and the response
-- lands in net._http_response later. One tick cannot both ask and read. So each
-- tick resolves the PREVIOUS tick's response and then issues a new request, and
-- worst-case detection spans two ticks.
--
--   snapshot staleness threshold                       25h 00m
--   + up to one tick to issue the observing request    +  15m
--   + up to one tick to read the response              +  15m
--   + up to one drain tick to send it (*/5)            +   5m
--   -----------------------------------------------------------
--   worst case, condition to message                   25h 35m   <  26h
--
-- 25 hours rather than 26 for the threshold: it has to leave room for the poll
-- and delivery granularity above, and it is still generous against the real
-- cadence. The six snapshots live on 2026-08-04 landed between 07:15:59Z and
-- 07:19:54Z, a spread of 3m55s, so 25h allows a full hour of lateness, roughly
-- fifteen times the widest jitter ever observed.
--
-- Organ A's threshold is 60 minutes. archive_timeout is 120s and the cron fleet
-- alone writes every 2 minutes (outbox-dispatcher-drain), so a healthy system
-- archives at least 30 times inside that window. Sixty minutes is thirty
-- consecutive misses: tight enough to catch a real archiving stop within the
-- hour, loose enough that one slow push does not page.
--
-- SAFETY
-- ------
-- Additive and idempotent. One CHECK widening that can only ADMIT rows the
-- narrower one rejected, one new table, three new functions, one cron job. No
-- existing column, constraint, function, policy or schedule is altered or
-- dropped. Re-running changes nothing. When everything is healthy a tick reads
-- two small indexes and one stats view, issues one small HTTPS GET, writes one
-- row, and sends no alert.

-- ---------------------------------------------------------------------------
-- 1. Let the ledger hold the value this file writes.
--
--    This MUST come before anything that inserts 'backup_stale'. Two migrations
--    on 2026-08-02 inserted a literal their CHECK forbade; both aborted every
--    run, and one rolled back the alert email in the same transaction, so a
--    dead-man never fired through the multi-day stall it existed to catch. See
--    20260803010000_widen_prod_truth_enums.sql and
--    scripts/audit/check_constraint_literals.mjs, which now gates this class.
--
--    'probe_silent' and 'recovered' are reused as-is rather than re-invented.
--    'probe_silent' already means "the thing that watches has stopped
--    reporting", which is exactly the state when the Management API is
--    unreadable, so no new value is needed for it.
-- ---------------------------------------------------------------------------
alter table public.prod_truth_alerts
  drop constraint if exists prod_truth_alerts_kind_check;
alter table public.prod_truth_alerts
  add constraint prod_truth_alerts_kind_check
  check (kind in ('probe_failed', 'probe_silent', 'recovered', 'grader_stalled', 'backup_stale'));

comment on column public.prod_truth_alerts.kind is
  'backup_stale = a recovery guarantee has lapsed (no fresh snapshot, or WAL archiving stopped). probe_silent = the watcher itself cannot see. recovered = the condition cleared.';

-- ---------------------------------------------------------------------------
-- 2. The instrument. One row per tick, which is also what makes a missed
--    snapshot visible in HINDSIGHT and not only while it is happening.
--
--    Had this table existed on 2026-08-01 the gap would have been readable in a
--    single query the next morning instead of found by hand three days later.
-- ---------------------------------------------------------------------------
create table if not exists public.backup_freshness_probe (
  id                   bigint generated always as identity primary key,

  -- Organ A: pure SQL, no credential, always populated.
  wal_last_archived_at timestamptz,
  wal_archived_count   bigint,
  wal_failed_count     bigint,

  -- Organ B: the Management API round trip. request_id is null when no request
  -- was issued (no token), and resolved_at stays null until a later tick reads
  -- the response.
  requested_at         timestamptz,
  request_id           bigint,
  resolved_at          timestamptz,
  http_status          integer,

  -- Parsed from the response body. Null on any tick that did not resolve a
  -- successful call; the evaluator carries the newest non-null forward.
  newest_completed_at  timestamptz,
  completed_count      integer,
  pitr_enabled         boolean,
  walg_enabled         boolean,

  -- Why this tick learned nothing, when it learned nothing. Never a secret
  -- value: token_absent names the secret, it does not carry it.
  error                text,

  created_at           timestamptz not null default now()
);

comment on table public.backup_freshness_probe is
  'One row per backup-freshness tick. Organ A (WAL archiving) is read from pg_stat_archiver in pure SQL. Organ B (daily snapshot completion) is read from the Supabase Management API, which is the ONLY source for it: snapshot state exists nowhere inside this database. Pruned at 90 days.';

comment on column public.backup_freshness_probe.newest_completed_at is
  'inserted_at of the newest snapshot the Management API reported with status COMPLETED. This is the number the whole alarm turns on.';

comment on column public.backup_freshness_probe.error is
  'token_absent, project_ref_underivable, http_<code>, transport_error, expired, or unparseable_body. Names causes, never credentials.';

-- The evaluator asks "newest tick that actually learned something" and "the one
-- in-flight request", so both get a partial index and both stay tiny.
create index if not exists backup_freshness_probe_observed_idx
  on public.backup_freshness_probe (created_at desc)
  where newest_completed_at is not null;

create index if not exists backup_freshness_probe_inflight_idx
  on public.backup_freshness_probe (requested_at)
  where request_id is not null and resolved_at is null;

-- RLS on with NO policies: service role only, the same posture as
-- prod_truth_heartbeat. Platform ops telemetry, not tenant data, and nothing in
-- the browser reads it. A future admin surface goes through an Edge function,
-- not a policy.
alter table public.backup_freshness_probe enable row level security;

-- ---------------------------------------------------------------------------
-- 3. Debounced alert insert.
--
--    The writers own cadence in this system and the drain only decides that
--    what was written gets said, so the debounce lives here.
--
--    'recovered' is special: it fires only when the newest alert for that probe
--    is an unresolved condition. Without that guard a permanently healthy probe
--    emits a recovery every gap forever, which is how an alert channel trains
--    its reader to ignore it.
-- ---------------------------------------------------------------------------
create or replace function public.backup_freshness_raise(
  p_probe text,
  p_kind  text,
  p_gap   interval
)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'extensions', 'pg_temp'
as $raise$
declare
  v_last_kind text;
  v_last_at   timestamptz;
begin
  select a.kind, a.created_at
    into v_last_kind, v_last_at
  from public.prod_truth_alerts a
  where a.probe = p_probe
  order by a.created_at desc
  limit 1;

  if p_kind = 'recovered' then
    -- Nothing to recover from, or already recovered.
    if v_last_kind is null or v_last_kind = 'recovered' then
      return false;
    end if;
  else
    -- Same condition, already stated recently enough.
    if v_last_kind = p_kind and v_last_at > now() - p_gap then
      return false;
    end if;
  end if;

  insert into public.prod_truth_alerts (probe, kind) values (p_probe, p_kind);
  return true;
end;
$raise$;

comment on function public.backup_freshness_raise(text, text, interval) is
  'Writes one public.prod_truth_alerts row for a backup condition unless the same condition was stated within p_gap. A recovered row only lands when an unresolved condition precedes it. Delivery is prod_truth_alert_drain''s job, not this function''s.';

revoke all on function public.backup_freshness_raise(text, text, interval) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. The tick.
--
--    Order matters and is not arbitrary:
--      a. read WAL state           (free, cannot fail)
--      b. resolve the in-flight Management API request from the previous tick
--      c. evaluate BOTH conditions against the freshest knowledge held
--      d. issue the next request
--      e. record the tick, prune old ticks
--
--    (b) before (d) is what makes the two-tick latency in the header true rather
--    than three-tick. (c) before (d) means an evaluation never waits on a call
--    it has just made.
-- ---------------------------------------------------------------------------
create or replace function public.backup_freshness_check()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions', 'vault', 'pg_temp'
as $check$
declare
  v_secret_name      text        := 'supabase_management_api_token';
  v_snapshot_max_age interval    := interval '25 hours';
  v_wal_max_age      interval    := interval '60 minutes';
  -- A live regression should nag. An unprovisioned secret is a config state,
  -- not an incident, and restating it four times a day adds nothing.
  v_gap_incident     interval    := interval '6 hours';
  v_gap_config       interval    := interval '24 hours';
  -- net._http_response retention measured at 5h58m on this project 2026-08-03.
  -- Held short of it so 'expired' means genuinely unrecoverable.
  v_net_retention    interval    := interval '5 hours';
  v_prune_after      interval    := interval '90 days';

  v_now              timestamptz := now();
  v_token            text;
  v_url              text;
  v_ref              text;

  v_wal_last         timestamptz;
  v_wal_count        bigint;
  v_wal_failed       bigint;
  v_wal_stale        boolean;

  v_inflight         record;
  v_resp             record;
  v_body             jsonb;
  v_resolved         integer     := 0;
  v_still_pending    integer     := 0;
  v_last_resolution  text        := 'none';

  v_obs_newest       timestamptz;
  v_obs_at           timestamptz;
  v_obs_count        integer;
  v_pitr             boolean;
  v_walg             boolean;
  v_snap_stale       boolean;
  v_api_blind        boolean;

  v_request_id       bigint;
  v_error            text;
  v_raised           jsonb       := '[]'::jsonb;
  v_pruned           integer     := 0;
begin
  -- (a) Organ A. No credential, no network, cannot fail.
  select s.last_archived_time, s.archived_count, s.failed_count
    into v_wal_last, v_wal_count, v_wal_failed
  from pg_stat_archiver s;

  v_wal_stale := v_wal_last is null or v_wal_last < v_now - v_wal_max_age;

  -- (b) Resolve EVERY in-flight request, not just the oldest.
  --
  --     This loop was a single "oldest in-flight" lookup until a scenario test
  --     caught it head-of-line blocking: one request pg_net never answers keeps
  --     its row unresolved for the full 5h retention, and while it sits there no
  --     LATER response is ever read either. The evaluator would then run on
  --     knowledge frozen at the moment of the stuck call while every tick kept
  --     reporting success. That is a stale-green failure of exactly the kind
  --     this file exists to catch, hiding inside the thing that catches it.
  --
  --     Normally this loop runs zero or one times: prod pg_net answers in
  --     seconds and a tick is 15 minutes.
  for v_inflight in
    select p.id, p.request_id, p.requested_at
    from public.backup_freshness_probe p
    where p.request_id is not null and p.resolved_at is null
    order by p.requested_at
  loop
    select r.status_code, r.content, r.error_msg
      into v_resp
    from net._http_response r
    where r.id = v_inflight.request_id;

    if v_resp.status_code is not null then
      if v_resp.status_code between 200 and 299 then
        begin
          v_body := v_resp.content::jsonb;
        exception when others then
          v_body := null;
        end;

        if v_body is null or jsonb_typeof(v_body -> 'backups') <> 'array' then
          update public.backup_freshness_probe
             set resolved_at = v_now,
                 http_status = v_resp.status_code,
                 error       = 'unparseable_body'
           where id = v_inflight.id;
          v_last_resolution := 'unparseable_body';
        else
          update public.backup_freshness_probe
             set resolved_at         = v_now,
                 http_status         = v_resp.status_code,
                 pitr_enabled        = (v_body ->> 'pitr_enabled')::boolean,
                 walg_enabled        = (v_body ->> 'walg_enabled')::boolean,
                 newest_completed_at = (
                   select max((b ->> 'inserted_at')::timestamptz)
                   from jsonb_array_elements(v_body -> 'backups') b
                   where b ->> 'status' = 'COMPLETED'
                 ),
                 completed_count     = (
                   select count(*)::integer
                   from jsonb_array_elements(v_body -> 'backups') b
                   where b ->> 'status' = 'COMPLETED'
                 )
           where id = v_inflight.id;
          v_last_resolution := 'ok';
        end if;
      else
        update public.backup_freshness_probe
           set resolved_at = v_now,
               http_status = v_resp.status_code,
               error       = 'http_' || v_resp.status_code
         where id = v_inflight.id;
        v_last_resolution := 'http_' || v_resp.status_code;
      end if;
      v_resolved := v_resolved + 1;

    elsif v_resp.error_msg is not null then
      update public.backup_freshness_probe
         set resolved_at = v_now, error = 'transport_error'
       where id = v_inflight.id;
      v_last_resolution := 'transport_error';
      v_resolved := v_resolved + 1;

    elsif v_inflight.requested_at < v_now - v_net_retention then
      -- pg_net will never answer now. Say we do not know rather than guessing.
      update public.backup_freshness_probe
         set resolved_at = v_now, error = 'expired'
       where id = v_inflight.id;
      v_last_resolution := 'expired';
      v_resolved := v_resolved + 1;
    else
      v_still_pending := v_still_pending + 1;
    end if;
  end loop;

  -- (c) Evaluate against the freshest knowledge held, whenever it was learned.
  select p.newest_completed_at, p.created_at, p.completed_count, p.pitr_enabled, p.walg_enabled
    into v_obs_newest, v_obs_at, v_obs_count, v_pitr, v_walg
  from public.backup_freshness_probe p
  where p.newest_completed_at is not null
  order by p.created_at desc
  limit 1;

  -- Blind means: no snapshot observation at all, or the newest one is itself
  -- older than the staleness window, so it can no longer prove freshness.
  v_api_blind  := v_obs_at is null or v_obs_at < v_now - v_snapshot_max_age;
  v_snap_stale := (not v_api_blind) and v_obs_newest < v_now - v_snapshot_max_age;

  if v_wal_stale then
    if public.backup_freshness_raise('db-backup-wal', 'backup_stale', v_gap_incident) then
      v_raised := v_raised || to_jsonb('db-backup-wal/backup_stale'::text);
    end if;
  else
    if public.backup_freshness_raise('db-backup-wal', 'recovered', v_gap_incident) then
      v_raised := v_raised || to_jsonb('db-backup-wal/recovered'::text);
    end if;
  end if;

  if v_snap_stale then
    if public.backup_freshness_raise('db-backup-snapshot', 'backup_stale', v_gap_incident) then
      v_raised := v_raised || to_jsonb('db-backup-snapshot/backup_stale'::text);
    end if;
  elsif not v_api_blind then
    if public.backup_freshness_raise('db-backup-snapshot', 'recovered', v_gap_incident) then
      v_raised := v_raised || to_jsonb('db-backup-snapshot/recovered'::text);
    end if;
  end if;

  -- (d) Issue the next request. The project ref is derived from the supabase_url
  --     vault secret rather than hard-coded, so a Procedure C cutover to a new
  --     project ref keeps working once that secret is recreated. The ref is not
  --     a secret; it is the public subdomain of the API URL.
  select decrypted_secret into v_token
  from vault.decrypted_secrets where name = v_secret_name;

  select substring(decrypted_secret from 'https://([a-z0-9]+)\.supabase\.')
    into v_ref
  from vault.decrypted_secrets where name = 'supabase_url';

  if v_token is null or btrim(v_token) = '' then
    v_error := 'token_absent';
  elsif v_ref is null or v_ref = '' then
    v_error := 'project_ref_underivable';
  else
    v_url := 'https://api.supabase.com/v1/projects/' || v_ref || '/database/backups';
    v_request_id := net.http_get(
      url     := v_url,
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || btrim(v_token),
        'Accept',        'application/json'
      ),
      timeout_milliseconds := 15000
    );
  end if;

  -- Raised AFTER the issue attempt, so a tick that has just discovered a missing
  -- token says so on that same tick instead of one tick later.
  if v_api_blind or v_error is not null then
    if public.backup_freshness_raise(
         'db-backup-api', 'probe_silent',
         case when v_error = 'token_absent' then v_gap_config else v_gap_incident end
       ) then
      v_raised := v_raised || to_jsonb('db-backup-api/probe_silent'::text);
    end if;
  else
    if public.backup_freshness_raise('db-backup-api', 'recovered', v_gap_incident) then
      v_raised := v_raised || to_jsonb('db-backup-api/recovered'::text);
    end if;
  end if;

  -- (e) Record this tick, then prune. Both cheap.
  insert into public.backup_freshness_probe (
    wal_last_archived_at, wal_archived_count, wal_failed_count,
    requested_at, request_id, error
  ) values (
    v_wal_last, v_wal_count, v_wal_failed,
    case when v_request_id is not null then v_now else null end,
    v_request_id,
    v_error
  );

  delete from public.backup_freshness_probe where created_at < v_now - v_prune_after;
  get diagnostics v_pruned = row_count;

  return jsonb_build_object(
    'ok',                   true,
    'checked_at',           v_now,
    'wal_last_archived_at', v_wal_last,
    'wal_stale',            v_wal_stale,
    'snapshot_newest_at',   v_obs_newest,
    'snapshot_observed_at', v_obs_at,
    'snapshot_completed',   v_obs_count,
    'snapshot_stale',       v_snap_stale,
    'api_blind',            v_api_blind,
    'pitr_enabled',         v_pitr,
    'walg_enabled',         v_walg,
    'resolved_previous',    v_last_resolution,
    'resolved_count',       v_resolved,
    'still_pending',        v_still_pending,
    'issued_request',       v_request_id is not null,
    'issue_error',          v_error,
    'alerts_raised',        v_raised,
    'ticks_pruned',         v_pruned,
    'caveat',               'Raising an alert is not delivering one. prod_truth_alert_drain delivers; query public.backup_freshness_health() for whether it is actually on.'
  );
end;
$check$;

comment on function public.backup_freshness_check() is
  'One backup-freshness tick. Reads WAL archiving from pg_stat_archiver (free, no credential), resolves the previous tick''s Supabase Management API response for daily-snapshot state, raises debounced rows into public.prod_truth_alerts, then issues the next API request. Never raises: every abnormal state becomes a ledger row, because 96 cron failures a day is landfill.';

revoke all on function public.backup_freshness_check() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Health, queryable at any time.
--
--    One query has to answer "would I actually find out if a backup stopped
--    landing?" honestly, INCLUDING the part this migration does not control:
--    the delivery channel. Per the composition rule in security-truth.md, a
--    claim that depends on another layer names and checks that layer.
-- ---------------------------------------------------------------------------
create or replace function public.backup_freshness_health()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions', 'vault', 'pg_temp'
as $health$
declare
  v_secret_name  text := 'supabase_management_api_token';
  v_token_set    boolean;
  v_scheduled    boolean := false;
  v_active       boolean := false;
  v_drain_active boolean := false;
  v_drain_ready  boolean := false;
  v_wal_last     timestamptz;
  v_obs_newest   timestamptz;
  v_obs_at       timestamptz;
  v_obs_count    integer;
  v_pitr         boolean;
  v_last_tick    timestamptz;
  v_last_error   text;
  v_undelivered  integer;
  v_wal_ok       boolean;
  v_snap_ok      boolean;
  v_next         text;
begin
  select exists (
    select 1 from vault.decrypted_secrets
    where name = v_secret_name and btrim(coalesce(decrypted_secret, '')) <> ''
  ) into v_token_set;

  if to_regclass('cron.job') is not null then
    select true, coalesce(j.active, false) into v_scheduled, v_active
    from cron.job j where j.jobname = 'backup-freshness-check';

    select coalesce(j.active, false) into v_drain_active
    from cron.job j where j.jobname = 'prod-truth-alert-drain';
  end if;
  v_scheduled    := coalesce(v_scheduled, false);
  v_active       := coalesce(v_active, false);
  v_drain_active := coalesce(v_drain_active, false);

  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'prod_truth_alert_webhook_url'
      and btrim(coalesce(decrypted_secret, '')) <> ''
  ) into v_drain_ready;
  v_drain_ready := v_drain_ready and v_drain_active;

  select max(created_at) into v_last_tick from public.backup_freshness_probe;

  select p.wal_last_archived_at into v_wal_last
  from public.backup_freshness_probe p
  where p.wal_last_archived_at is not null
  order by p.created_at desc limit 1;

  select p.newest_completed_at, p.created_at, p.completed_count, p.pitr_enabled
    into v_obs_newest, v_obs_at, v_obs_count, v_pitr
  from public.backup_freshness_probe p
  where p.newest_completed_at is not null
  order by p.created_at desc limit 1;

  select p.error into v_last_error
  from public.backup_freshness_probe p
  where p.error is not null
  order by p.created_at desc limit 1;

  select count(*)::integer into v_undelivered
  from public.prod_truth_alerts
  where probe like 'db-backup%' and dispatched_at is null;

  v_wal_ok  := v_wal_last is not null and v_wal_last > now() - interval '60 minutes';
  v_snap_ok := v_obs_newest is not null
               and v_obs_at    > now() - interval '25 hours'
               and v_obs_newest > now() - interval '25 hours';

  v_next := case
    when not v_scheduled then
      'The cron job backup-freshness-check does not exist. Re-apply migration 20260805005144_backup_freshness_watchdog.sql.'
    when not v_active then
      'Job exists but is inactive: select cron.alter_job(jobid, active := true) from cron.job where jobname = ''backup-freshness-check'';'
    when not v_token_set then
      'Snapshot freshness is UNMONITORED; WAL archiving IS monitored. To finish, a human creates a Supabase Personal Access Token (ACCOUNT-scoped: read the migration header before you do) and runs: select vault.create_secret(''<token>'', ''supabase_management_api_token''); No agent may do this.'
    when v_last_error is not null and not v_snap_ok then
      'The Management API call is failing (' || v_last_error || '). Inspect: select created_at, http_status, error from public.backup_freshness_probe order by created_at desc limit 20;'
    when not v_drain_ready then
      'Detection works but DELIVERY DOES NOT. prod-truth-alert-drain is inactive or has no webhook secret, so these alerts are recorded and nobody is told. Finish that install: select public.prod_truth_alert_drain_health();'
    when not v_wal_ok then
      'WAL archiving has stopped. Every physical backup taken from here is suspect. This is an escalation, not a ticket.'
    when not v_snap_ok then
      'No COMPLETED snapshot within 25 hours. Confirm by hand: env -u SUPABASE_ACCESS_TOKEN npx supabase backups list --project-ref <ref>'
    else null
  end;

  return jsonb_build_object(
    'checked_at',               now(),
    'job_scheduled',            v_scheduled,
    'job_active',               v_active,
    'last_tick_at',             v_last_tick,
    'management_token_secret',  v_secret_name,
    'management_token_set',     v_token_set,
    'wal_last_archived_at',     v_wal_last,
    'wal_archiving_ok',         v_wal_ok,
    'snapshot_newest_at',       v_obs_newest,
    'snapshot_observed_at',     v_obs_at,
    'snapshot_completed_count', v_obs_count,
    'snapshot_fresh',           v_snap_ok,
    'pitr_enabled',             v_pitr,
    'last_probe_error',         v_last_error,
    'undelivered_backup_alerts', v_undelivered,
    'delivery_channel_ready',   v_drain_ready,
    'monitored',                v_active and v_wal_ok and v_token_set and v_snap_ok,
    'alarmed',                  v_active and v_drain_ready,
    'next_step',                v_next,
    'caveat',                   'monitored means the conditions are being observed. alarmed means a human would actually be told. They are different, and on 2026-08-04 the second was false while the first could be made true, because prod-truth-alert-drain has never delivered a message.'
  );
end;
$health$;

comment on function public.backup_freshness_health() is
  'Queryable state of backup monitoring: is WAL archiving live, is the daily snapshot fresh, is the Management API readable, and separately, would a human actually be told. Reports secret NAMES, never values.';

revoke all on function public.backup_freshness_health() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Schedule. Every 15 minutes, ACTIVE.
--
--    Active unconditionally, unlike prod-truth-alert-drain, because Organ A
--    needs no configuration and there is no reason to leave WAL archiving
--    unwatched while a token is pending. The unconfigured half reports itself
--    through the ledger at one row per 24h rather than through cron failures.
-- ---------------------------------------------------------------------------
do $schedule$
declare
  v_token_set boolean := false;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron absent, skipping backup-freshness-check schedule.';
    return;
  end if;

  if not exists (select 1 from pg_extension where extname = 'pg_net') then
    raise notice 'pg_net absent, skipping backup-freshness-check schedule.';
    return;
  end if;

  perform cron.unschedule('backup-freshness-check')
    where exists (select 1 from cron.job where jobname = 'backup-freshness-check');

  perform cron.schedule(
    'backup-freshness-check',
    '*/15 * * * *',
    $job$ SELECT public.backup_freshness_check(); $job$
  );

  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'supabase_management_api_token'
      and btrim(coalesce(decrypted_secret, '')) <> ''
  ) into v_token_set;

  if v_token_set then
    raise notice 'Scheduled backup-freshness-check (every 15 min, ACTIVE, both organs).';
  else
    raise warning 'Scheduled backup-freshness-check (every 15 min, ACTIVE) with WAL archiving MONITORED and DAILY SNAPSHOT FRESHNESS UNMONITORED: vault secret "supabase_management_api_token" does not exist. Snapshot state is not readable from SQL; only the Supabase Management API holds it. TO FINISH THE INSTALL a human creates a Supabase Personal Access Token (ACCOUNT-scoped, read the migration header first) and runs: select vault.create_secret(''<token>'', ''supabase_management_api_token''); Verify with: select public.backup_freshness_health();';
  end if;
end;
$schedule$;
