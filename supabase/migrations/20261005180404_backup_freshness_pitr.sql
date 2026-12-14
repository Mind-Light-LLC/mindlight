-- ============================================================================
-- Backup freshness, PITR edition: teach the snapshot organ the PITR response,
-- and let a person prove the alarm fires.
-- ============================================================================
--
-- WHY
-- ---
-- 20260805005144_backup_freshness_watchdog.sql was written while PITR was off.
-- Its snapshot organ (B) reads GET /v1/projects/<ref>/database/backups and
-- takes max(inserted_at) over "backups" with status COMPLETED.
--
-- PITR was confirmed ON for prod on 2026-10-05. Read live the same day through
-- `supabase backups list -o json`, the response is now:
--
--   "backups": null,
--   "physical_backup_data": { "earliest_physical_backup_date_unix": ...,
--                             "latest_physical_backup_date_unix":   ... },
--   "pitr_enabled": true, "walg_enabled": true
--
-- jsonb_typeof(null) is not 'array', so the old parser would record
-- unparseable_body on every tick and organ B would stay blind for good, the
-- moment anyone provisioned its token. This migration reads the PITR shape.
--
-- Under PITR, recovery point freshness is WAL archiving, which organ A already
-- watches with no credential. Organ B now confirms the PITR window from the
-- control plane and alarms if WAL-G is reported off.
--
-- PROVING IT FIRES
-- ----------------
-- Both thresholds are now optional arguments with the old values as defaults,
-- so the cron job's `SELECT public.backup_freshness_check();` behaves exactly as
-- before. A person can force the alarm once:
--
--   select public.backup_freshness_check(p_wal_max_age => interval '1 second');
--
-- That writes db-backup-wal/backup_stale into prod_truth_alerts, the drain
-- delivers it, and the next scheduled tick writes db-backup-wal/recovered.
--
-- LEDGER
-- ------
-- 20260805005144 has been live on prod by object since 2026-08-05 01:30 UTC
-- (first probe row) but has no row in supabase_migrations.schema_migrations.
-- That is repaired with `supabase migration repair`, not here.
--
-- SAFETY
-- ------
-- Replaces one function. The zero-argument version is dropped and recreated
-- with defaulted arguments in the same transaction, because keeping both would
-- make the cron job's zero-argument call ambiguous. No table, policy, or
-- schedule changes. Grants are revoked again exactly as before.

drop function if exists public.backup_freshness_check();

create or replace function public.backup_freshness_check(
  p_wal_max_age      interval default interval '60 minutes',
  p_snapshot_max_age interval default interval '25 hours'
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions', 'vault', 'pg_temp'
as $check$
declare
  v_secret_name      text        := 'supabase_management_api_token';
  v_snapshot_max_age interval    := coalesce(p_snapshot_max_age, interval '25 hours');
  v_wal_max_age      interval    := coalesce(p_wal_max_age, interval '60 minutes');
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

        -- PITR projects return "backups": null and carry the recovery window in
        -- physical_backup_data instead. Read live on prod 2026-10-05, the day
        -- PITR was confirmed on. Without this branch every tick would record
        -- unparseable_body and the snapshot organ would be blind forever.
        if v_body is not null
           and jsonb_typeof(v_body -> 'backups') is distinct from 'array'
           and (v_body -> 'physical_backup_data' ->> 'latest_physical_backup_date_unix') is not null then
          update public.backup_freshness_probe
             set resolved_at         = v_now,
                 http_status         = v_resp.status_code,
                 pitr_enabled        = (v_body ->> 'pitr_enabled')::boolean,
                 walg_enabled        = (v_body ->> 'walg_enabled')::boolean,
                 newest_completed_at = to_timestamp(
                   (v_body -> 'physical_backup_data' ->> 'latest_physical_backup_date_unix')::double precision),
                 completed_count     = null
           where id = v_inflight.id;
          v_last_resolution := 'ok_pitr';
        elsif v_body is null or jsonb_typeof(v_body -> 'backups') is distinct from 'array' then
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
  v_snap_stale := (not v_api_blind)
                  and (v_obs_newest < v_now - v_snapshot_max_age
                       or v_walg is false);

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
    'wal_max_age',          v_wal_max_age,
    'snapshot_max_age',     v_snapshot_max_age,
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

revoke all on function public.backup_freshness_check(interval, interval) from public, anon, authenticated;

comment on function public.backup_freshness_check(interval, interval) is
  'One backup-freshness tick. Organ A reads WAL archiving from pg_stat_archiver. Organ B reads the Supabase Management API backups endpoint, in either shape: daily snapshots (PITR off) or physical_backup_data (PITR on). Thresholds default to 60 minutes (WAL) and 25 hours (snapshot); pass smaller ones only to prove the alarm fires. Never raises.';

