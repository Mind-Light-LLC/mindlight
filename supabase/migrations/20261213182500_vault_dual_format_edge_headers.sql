-- ============================================================================
-- Dual-format Edge service headers for DB-to-Edge Vault callers (Phase 1)
-- ============================================================================
-- WHAT
--   1. Creates _internal.build_edge_service_headers(v_key text) returns jsonb:
--      - When btrim(v_key) starts with 'sb_secret_': returns Content-Type +
--        apikey ONLY (omitting Authorization: Bearer so modern Supabase secret
--        keys never trip gateway JWT verification).
--      - Otherwise (legacy JWT): returns Content-Type + apikey +
--        Authorization: Bearer <key>.
--      Explicitly revokes EXECUTE from PUBLIC, anon, authenticated, and
--      service_role; grants EXECUTE only to postgres (the role that owns the
--      SECURITY DEFINER functions and executes pg_cron jobs).
--   2. Updates all 5 live SECURITY DEFINER Vault-to-Edge public.* functions
--      (3 cron watchdogs/digests + 2 user-traffic triggers) via CREATE OR
--      REPLACE FUNCTION to call _internal.build_edge_service_headers(...),
--      explicitly re-asserting REVOKE ALL FROM PUBLIC, anon, authenticated.
--   3. Updates all 20 live direct pg_cron Vault-to-Edge jobs via
--      cron.alter_job(jobid, command := ...) to call
--      _internal.build_edge_service_headers(s.key) (preserving schedules,
--      payloads, timeouts, idle gates, and extra worker-token headers).
--   4. Updates public.cron_credential_sources so the fleet credential-source
--      detector recognizes _internal.build_edge_service_headers(...) as well
--      as legacy Authorization headers and literal sb_secret_ keys.
--
-- SAFETY
--   Additive and zero-downtime. Zero DROP statements, zero destructive ALTERs,
--   zero secret values read or written. Works with both legacy JWTs and modern
--   sb_secret_ keys in vault.decrypted_secrets('service_role_key').
-- ============================================================================

create schema if not exists _internal;
revoke all on schema _internal from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1. Hardened internal header builder
-- ----------------------------------------------------------------------------
create or replace function _internal.build_edge_service_headers(v_key text)
returns jsonb
language sql
immutable
strict
set search_path = pg_catalog, pg_temp
as $$
  select case
    when btrim(v_key) like 'sb_secret_%' then
      jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', btrim(v_key)
      )
    else
      jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', btrim(v_key),
        'Authorization', 'Bearer ' || btrim(v_key)
      )
  end;
$$;

comment on function _internal.build_edge_service_headers(text) is
  'Builds HTTP headers for pg_net calls from Postgres to Supabase Edge Functions. Sends apikey-only for modern sb_secret_* keys (avoiding gateway JWT checks on Authorization: Bearer) and both apikey and Authorization: Bearer for legacy JWTs. Restricted to postgres.';

revoke all on function _internal.build_edge_service_headers(text)
  from public, anon, authenticated, service_role;
grant execute on function _internal.build_edge_service_headers(text)
  to postgres;

-- ----------------------------------------------------------------------------
-- 2. Update the 5 live SECURITY DEFINER public.* Vault-to-Edge functions
-- ----------------------------------------------------------------------------

-- 2a. public.db_health_digest_send() (called by cron: db-health-digest-weekly)
create or replace function public.db_health_digest_send()
returns text
language plpgsql
security definer
set search_path to 'public', 'extensions', 'vault', 'pg_catalog', 'pg_temp'
as $function$
declare
  v_recipient   text := 'dpujara@mindlight.studio';
  v_new_id      bigint;
  v_cur         jsonb;
  v_prior       jsonb;
  v_cur_q       jsonb;
  v_prior_q     jsonb;
  v_total_stuck integer;
  v_html        text;
  v_subject     text;
  sb_url        text;
  sb_key        text;
begin
  v_new_id := public.db_health_snapshot();

  select metrics, queues into v_cur, v_cur_q
  from public.db_health_snapshots where id = v_new_id;

  select metrics, queues into v_prior, v_prior_q
  from public.db_health_snapshots
  where id < v_new_id
  order by id desc
  limit 1;

  select coalesce(sum((e ->> 'stuck')::int), 0) into v_total_stuck
  from jsonb_array_elements(v_cur_q) e;

  v_subject := format('Mind Light DB health digest: %s (%s stuck in queues)',
    to_char(now() at time zone 'UTC', 'YYYY-MM-DD'), v_total_stuck);

  v_html := public.db_health_digest_render(v_cur, v_prior, v_cur_q, v_prior_q);

  select decrypted_secret into sb_url from vault.decrypted_secrets where name = 'supabase_url';
  select decrypted_secret into sb_key from vault.decrypted_secrets where name = 'service_role_key';

  if sb_url is null or sb_key is null then
    raise notice 'db_health_digest_send: snapshot % saved, but vault secrets missing so no email sent.', v_new_id;
    return format('snapshot %s saved; email skipped (vault secrets missing)', v_new_id);
  end if;

  perform net.http_post(
    url := sb_url || '/functions/v1/send-email',
    headers := _internal.build_edge_service_headers(sb_key),
    body := jsonb_build_object(
      'to', v_recipient,
      'subject', v_subject,
      'html', v_html
    )
  );

  return format('snapshot %s saved; digest emailed to %s (%s stuck)', v_new_id, v_recipient, v_total_stuck);
end;
$function$;

revoke all on function public.db_health_digest_send() from public, anon, authenticated;
grant execute on function public.db_health_digest_send() to service_role;

-- 2b. public.phil_grader_watchdog() (called by cron: phil-grader-watchdog)
create or replace function public.phil_grader_watchdog()
returns void
language plpgsql
security definer
set search_path to 'public', 'extensions', 'vault', 'pg_temp'
as $function$
declare
  alert_probe  text := 'phil-grader';
  realert_gap  interval := interval '12 hours';
  backlog      integer;
  last_alert   timestamptz;
  sb_url       text;
  sb_key       text;
begin
  backlog := public.phil_grader_backlog();

  if backlog = 0 then
    return;
  end if;

  select max(created_at) into last_alert
  from public.prod_truth_alerts
  where probe = alert_probe and kind = 'grader_stalled';

  if last_alert is not null and last_alert > now() - realert_gap then
    return;
  end if;

  select decrypted_secret into sb_url from vault.decrypted_secrets where name = 'supabase_url';
  select decrypted_secret into sb_key from vault.decrypted_secrets where name = 'service_role_key';

  if sb_url is null or sb_key is null then
    raise notice 'phil_grader_watchdog: vault secrets missing, cannot send alert.';
    return;
  end if;

  perform net.http_post(
    url := sb_url || '/functions/v1/send-email',
    headers := _internal.build_edge_service_headers(sb_key),
    body := jsonb_build_object(
      'to', 'dpujara@mindlight.studio',
      'template', 'prod-truth-alert',
      'props', jsonb_build_object(
        'kind', 'grader_stalled',
        'probe', alert_probe,
        'headline', 'The online grader has stalled',
        'detail', backlog || ' turn(s) older than 48h have never been graded.'
      )
    )
  );

  insert into public.prod_truth_alerts (probe, kind) values (alert_probe, 'grader_stalled');
end;
$function$;

revoke all on function public.phil_grader_watchdog() from public, anon, authenticated;
grant execute on function public.phil_grader_watchdog() to service_role;

-- 2c. public.prod_truth_watchdog() (called by cron: prod-truth-watchdog)
create or replace function public.prod_truth_watchdog()
returns void
language plpgsql
security definer
set search_path to 'public', 'extensions', 'vault', 'pg_temp'
as $function$
declare
  stale_after  interval := interval '45 minutes';
  realert_gap  interval := interval '6 hours';
  probe_name   text     := 'phil-v3';
  last_seen    timestamptz;
  last_alert   timestamptz;
  quiet_for    text;
  sb_url       text;
  sb_key       text;
begin
  select max(created_at) into last_seen
  from public.prod_truth_heartbeat
  where probe = probe_name;

  if last_seen is not null and last_seen > now() - stale_after then
    return;
  end if;

  select max(created_at) into last_alert
  from public.prod_truth_alerts
  where probe = probe_name and kind = 'probe_silent';

  if last_alert is not null and last_alert > now() - realert_gap then
    return;
  end if;

  select decrypted_secret into sb_url from vault.decrypted_secrets where name = 'supabase_url';
  select decrypted_secret into sb_key from vault.decrypted_secrets where name = 'service_role_key';

  if sb_url is null or sb_key is null then
    raise notice 'prod_truth_watchdog: vault secrets missing, cannot send alert.';
    return;
  end if;

  quiet_for := case
    when last_seen is null then 'never reported'
    else 'quiet for ' || to_char(now() - last_seen, 'HH24:MI') || ' (hh:mm)'
  end;

  perform net.http_post(
    url := sb_url || '/functions/v1/send-email',
    headers := _internal.build_edge_service_headers(sb_key),
    body := jsonb_build_object(
      'to', 'dpujara@mindlight.studio',
      'template', 'prod-truth-alert',
      'props', jsonb_build_object(
        'kind', 'probe_silent',
        'probe', probe_name,
        'headline', 'The prod probe has gone silent',
        'detail', 'No heartbeat in the last 45 minutes (' || quiet_for || '). This does NOT mean Phil is down. It means the thing that watches Phil stopped reporting, so prod is currently unobserved and an outage would not be caught.',
        'lastGoodAt', coalesce(to_char(last_seen at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), null),
        'checkedAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
        'nextSteps', jsonb_build_array(
          'Confirm the prod-truth-probe function is still deployed: npx supabase functions list',
          'Check the cron job is scheduled and succeeding: select * from cron.job where jobname = ''prod-truth-probe''; then select * from cron.job_run_details order by start_time desc limit 10;',
          'Re-ship the function if it is missing: npm run ship:edge (from .worktrees/integration, never the root)'
        )
      )
    )
  );

  insert into public.prod_truth_alerts (probe, kind) values (probe_name, 'probe_silent');

  raise notice 'prod_truth_watchdog: silence alert sent (%).', quiet_for;
end;
$function$;

revoke all on function public.prod_truth_watchdog() from public, anon, authenticated;
grant execute on function public.prod_truth_watchdog() to service_role;

-- 2d. public.notify_donation_received() (trigger trg_donation_sms_alert on public.donations)
create or replace function public.notify_donation_received()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  np_plan text;
  v_url text;
  v_key text;
  v_live boolean := false;
begin
  -- Live arrivals only; the rule is public.donation_is_live_arrival. Asked
  -- first, so an import reads no secret. A failed check sends nothing and
  -- never blocks the gift being recorded.
  begin
    v_live := public.donation_is_live_arrival(NEW);
  exception when others then
    raise warning 'donation alert skipped for donation %: live-arrival check failed (%)', NEW.id, sqlerrm;
  end;
  if v_live is not true then
    return NEW;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'supabase_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'service_role_key';
  if v_url is null or v_key is null then
    return NEW;
  end if;
  select plan_type into np_plan from public.nonprofits where id = NEW.nonprofit_id;
  if np_plan in ('pro', 'verified') then
    begin
      perform net.http_post(
        url := v_url || '/functions/v1/alert-dispatcher',
        headers := _internal.build_edge_service_headers(v_key),
        body := jsonb_build_object(
          'action', 'donation-alert',
          'nonprofitId', NEW.nonprofit_id,
          'donorName', coalesce(NEW.donor_name, 'A supporter'),
          'amount', NEW.amount
        )
      );
    exception when others then
      raise notice 'donation alert dispatch failed: %', sqlerrm;
    end;
  end if;
  return NEW;
end;
$function$;

revoke all on function public.notify_donation_received() from public, anon, authenticated;
grant execute on function public.notify_donation_received() to service_role;

-- 2e. public.trigger_grant_worker() (trigger on_grant_sync_queue_insert on public.grant_sync_queue)
create or replace function public.trigger_grant_worker()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_url text;
  v_key text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'supabase_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'service_role_key';

  if v_url is null or v_key is null then
    return NEW;
  end if;

  begin
    perform net.http_post(
      url := v_url || '/functions/v1/grant-worker',
      headers := _internal.build_edge_service_headers(v_key),
      body := '{"action": "process-next"}'::jsonb
    );
  exception when others then
    raise notice 'grant worker dispatch failed: %', sqlerrm;
  end;

  return NEW;
end;
$function$;

revoke all on function public.trigger_grant_worker() from public, anon, authenticated;
grant execute on function public.trigger_grant_worker() to service_role;

-- ----------------------------------------------------------------------------
-- 3. Update all 20 live direct pg_cron Vault-to-Edge jobs via cron.alter_job
-- ----------------------------------------------------------------------------
do $$
declare
  v_job record;
begin
  if to_regclass('cron.job') is null then
    return;
  end if;

  for v_job in
    select jobid, jobname
    from cron.job
    where jobname in (
      'account-erasure-drain',
      'claw-grant-deadline-check',
      'claw-weekly-digest',
      'connector-sync',
      'grant-worker-drain',
      'nightly-grant-discovery',
      'nonprofit-enrichment-worker',
      'outbox-dispatcher-drain',
      'phil-grader-worker',
      'phil-job-worker',
      'phil-knowledge-index-drain',
      'phil-memory-consolidation-nightly',
      'prod-truth-probe',
      'status-sampler',
      'storage-cleanup-weekly',
      'verification-auto-rev-fetch',
      'verification-bmf-fetch',
      'verification-ingest-worker',
      'verification-pub78-fetch',
      'verification-stale-recompute'
    )
  loop
    case v_job.jobname
      when 'account-erasure-drain' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
          )
          select net.http_post(
            url := s.url || '/functions/v1/account-erasure',
            headers := _internal.build_edge_service_headers(s.key),
            body := '{"action": "execute", "limit": 5}'::jsonb
          ) from s where s.url is not null and s.key is not null;
        $cmd$);

      when 'claw-grant-deadline-check' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
          )
          select net.http_post(
            url := s.url || '/functions/v1/alert-dispatcher',
            headers := _internal.build_edge_service_headers(s.key),
            body := '{"action": "grant-deadline"}'::jsonb
          ) from s where s.url is not null and s.key is not null;
        $cmd$);

      when 'claw-weekly-digest' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
          )
          select net.http_post(
            url := s.url || '/functions/v1/alert-dispatcher',
            headers := _internal.build_edge_service_headers(s.key),
            body := '{"action": "weekly-digest"}'::jsonb
          ) from s where s.url is not null and s.key is not null;
        $cmd$);

      when 'connector-sync' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
          )
          select net.http_post(
            url := s.url || '/functions/v1/integration-api',
            headers := _internal.build_edge_service_headers(s.key),
            body := '{"action": "scheduled-sync", "limit": 25}'::jsonb,
            timeout_milliseconds := 120000
          ) from s where s.url is not null and s.key is not null;
        $cmd$);

      when 'grant-worker-drain' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
          )
          select net.http_post(
            url := s.url || '/functions/v1/grant-worker',
            headers := _internal.build_edge_service_headers(s.key),
            body := '{"action": "process-next"}'::jsonb
          ) from s where s.url is not null and s.key is not null;
        $cmd$);

      when 'nightly-grant-discovery' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
          )
          select net.http_post(
            url := s.url || '/functions/v1/grant-ingestor',
            headers := _internal.build_edge_service_headers(s.key),
            body := '{"action": "run-sync"}'::jsonb
          ) from s where s.url is not null and s.key is not null;
        $cmd$);

      when 'nonprofit-enrichment-worker' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
          )
          select net.http_post(
            url := s.url || '/functions/v1/nonprofit-enrichment-worker',
            headers := _internal.build_edge_service_headers(s.key),
            body := jsonb_build_object('action', 'process-batch', 'maxJobs', 2)
          ) from s where s.url is not null and s.key is not null;
        $cmd$);

      when 'outbox-dispatcher-drain' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
          )
          select net.http_post(
            url := s.url || '/functions/v1/outbox-dispatcher',
            headers := _internal.build_edge_service_headers(s.key),
            body := '{"action":"drain"}'::jsonb
          ) from s where s.url is not null and s.key is not null;
        $cmd$);

      when 'phil-grader-worker' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key,
              (select decrypted_secret from vault.decrypted_secrets where name = 'phil_grader_worker_token') as token
          )
          select net.http_post(
            url := s.url || '/functions/v1/phil-grader-worker',
            headers := _internal.build_edge_service_headers(s.key)
              || jsonb_build_object('x-grader-worker-token', s.token),
            body := '{"limit":25}'::jsonb,
            timeout_milliseconds := 120000
          ) from s where s.url is not null and s.key is not null and s.token is not null;
        $cmd$);

      when 'phil-job-worker' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
          )
          select net.http_post(
            url := s.url || '/functions/v1/phil-job-worker',
            headers := _internal.build_edge_service_headers(s.key),
            body := '{"limit": 5}'::jsonb,
            timeout_milliseconds := 60000
          ) from s
          where s.url is not null and s.key is not null
            and exists (
              select 1 from public.phil_jobs j
              where j.lane = 'worker'
                and ((j.status = 'pending' and j.run_after <= now())
                  or (j.status = 'processing' and j.locked_until < now()))
            );
        $cmd$);

      when 'phil-knowledge-index-drain' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key,
              (select decrypted_secret from vault.decrypted_secrets where name = 'phil_knowledge_indexer_token') as tok
          )
          select net.http_post(
            url := s.url || '/functions/v1/phil-knowledge-indexer',
            headers := _internal.build_edge_service_headers(s.key)
              || jsonb_build_object('x-knowledge-indexer-token', s.tok),
            body := '{"action":"drain"}'::jsonb
          ) from s where s.url is not null and s.key is not null and s.tok is not null;
        $cmd$);

      when 'phil-memory-consolidation-nightly' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
          )
          select net.http_post(
            url := s.url || '/functions/v1/phil-memory-consolidation',
            headers := _internal.build_edge_service_headers(s.key),
            body := '{}'::jsonb
          ) from s where s.url is not null and s.key is not null;
        $cmd$);

      when 'prod-truth-probe' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with gate as (
            select
              public.phil_has_real_traffic(interval '1 hour') as active,
              coalesce(
                (select max(created_at) from public.prod_truth_heartbeat
                  where probe = 'phil-v3' and status <> 'idle'),
                'epoch'::timestamptz
              ) < now() - interval '20 hours' as floor_due
          ),
          s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
          ),
          paid as (
            select net.http_post(
              url := s.url || '/functions/v1/prod-truth-probe',
              headers := _internal.build_edge_service_headers(s.key),
              body := '{"probe":"phil-v3"}'::jsonb
            ) as request_id
            from s, gate
            where s.url is not null and s.key is not null
              and (gate.active or gate.floor_due)
          ),
          free as (
            insert into public.prod_truth_heartbeat (probe, status, detail)
            select 'phil-v3', 'idle', jsonb_build_object(
              'reason', 'no real traffic in the last hour; paid probe skipped',
              'daily_floor_due', gate.floor_due
            )
            from gate
            where not (gate.active or gate.floor_due)
            returning id
          )
          select (select count(*) from paid) + (select count(*) from free);
        $cmd$);

      when 'status-sampler' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
          )
          select net.http_post(
            url := s.url || '/functions/v1/status-public',
            headers := _internal.build_edge_service_headers(s.key),
            body := '{"action":"record"}'::jsonb
          ) from s where s.url is not null and s.key is not null;
        $cmd$);

      when 'storage-cleanup-weekly' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              nullif(btrim((select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url')), '') as url,
              nullif(btrim((select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')), '') as key
          )
          select net.http_post(
            url := s.url || '/functions/v1/storage-cleanup',
            headers := _internal.build_edge_service_headers(s.key),
            body := '{}'::jsonb,
            timeout_milliseconds := 120000
          )
          from s
          where s.url is not null
            and s.key is not null;
        $cmd$);

      when 'verification-auto-rev-fetch' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
          )
          select net.http_post(
            url := s.url || '/functions/v1/verification-feed-fetch',
            headers := _internal.build_edge_service_headers(s.key),
            body := '{"action": "fetch-auto-rev"}'::jsonb
          ) from s where s.url is not null and s.key is not null;
        $cmd$);

      when 'verification-bmf-fetch' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
          )
          select net.http_post(
            url := s.url || '/functions/v1/verification-feed-fetch',
            headers := _internal.build_edge_service_headers(s.key),
            body := '{"action": "fetch-bmf"}'::jsonb
          ) from s where s.url is not null and s.key is not null;
        $cmd$);

      when 'verification-ingest-worker' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
          )
          select net.http_post(
            url := s.url || '/functions/v1/verification-ingest-worker',
            headers := _internal.build_edge_service_headers(s.key),
            body := '{"action": "process-one"}'::jsonb
          ) from s where s.url is not null and s.key is not null;
        $cmd$);

      when 'verification-pub78-fetch' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
          )
          select net.http_post(
            url := s.url || '/functions/v1/verification-feed-fetch',
            headers := _internal.build_edge_service_headers(s.key),
            body := '{"action": "fetch-pub78"}'::jsonb
          ) from s where s.url is not null and s.key is not null;
        $cmd$);

      when 'verification-stale-recompute' then
        perform cron.alter_job(v_job.jobid, command := $cmd$
          with s as (
            select
              (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
              (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
          )
          select net.http_post(
            url := s.url || '/functions/v1/verification-trust-recompute',
            headers := _internal.build_edge_service_headers(s.key),
            body := '{"action": "recompute-stale"}'::jsonb
          ) from s where s.url is not null and s.key is not null;
        $cmd$);
    end case;
  end loop;
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. Keep public.cron_credential_sources accurate for dual-format callers
-- ----------------------------------------------------------------------------
create or replace view public.cron_credential_sources as
select
  j.jobid,
  j.jobname,
  j.schedule,
  j.active,
  case
    when j.command !~* '(Authorization|build_edge_service_headers|apikey)' then 'none'
    when j.command ~* 'vault\.decrypted_secrets' then 'vault'
    when j.command ~* 'current_setting\s*\(\s*''app\.settings' then 'guc'
    else 'other'
  end as credential_source,
  (j.command ~* '(Bearer\s+(eyJ|sb_secret_)|sb_secret_[A-Za-z0-9_-]{8,})') as embeds_literal_key
from cron.job j;

comment on view public.cron_credential_sources is
  'Credential-source classification for every pg_cron job (supports both legacy Authorization and _internal.build_edge_service_headers callers). Expected steady state: credential_source is only ever ''vault'' or ''none'', and embeds_literal_key is false for every row.';

revoke all on public.cron_credential_sources from public, anon, authenticated;
