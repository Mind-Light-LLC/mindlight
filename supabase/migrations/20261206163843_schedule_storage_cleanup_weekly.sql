-- 20261206163843_schedule_storage_cleanup_weekly.sql
--
-- Allocated by: npm run migrations:new -- schedule_storage_cleanup_weekly
--
-- WHY. Supabase Storage blocks direct SQL DELETE on storage.objects
-- (storage.protect_delete). Migration 20261118220954 extended
-- public.run_scheduled_cleanup() (weekly-data-cleanup, Sundays 03:00 UTC) to
-- count overdue temporary_files objects into public.cleanup_audit_log, while
-- physical Storage API deletion lives in supabase/functions/storage-cleanup.
-- Live inspection of cron.job on 2026-12-06 confirmed no pg_cron schedule yet
-- invoked storage-cleanup.
--
-- WHAT. Idempotently schedules 'storage-cleanup-weekly' at '30 3 * * 0'
-- (Sundays at 03:30 UTC, 30 minutes after weekly-data-cleanup) to invoke
-- POST /functions/v1/storage-cleanup via net.http_post with the service-role
-- bearer read at runtime from vault.decrypted_secrets ('supabase_url' and
-- 'service_role_key', matching account-erasure-drain and phil-grader-worker,
-- and classifying as credential_source = 'vault' with embeds_literal_key = false
-- in public.cron_credential_sources).
--
-- SAFETY. Additive and idempotent. Returns cleanly with RAISE NOTICE when
-- pg_cron, pg_net, or cron.schedule(text,text,text) is absent in ephemeral
-- test clusters. When either Vault secret is absent or blank, immediately sets
-- cron.alter_job(job_id := v_jobid, active := false) with RAISE WARNING so
-- unconfigured environments never dispatch empty requests. Creates no public
-- tables, views, or SECURITY DEFINER functions, and grants nothing to public,
-- anon, or authenticated.

do $schedule$
declare
  v_configured boolean := false;
  v_jobid      bigint;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron absent, skipping storage-cleanup-weekly schedule.';
    return;
  end if;

  if not exists (select 1 from pg_extension where extname = 'pg_net') then
    raise notice 'pg_net absent, skipping storage-cleanup-weekly schedule.';
    return;
  end if;

  if to_regprocedure('cron.schedule(text,text,text)') is null then
    raise notice 'cron.schedule(text,text,text) absent, skipping storage-cleanup-weekly schedule.';
    return;
  end if;

  if to_regclass('vault.decrypted_secrets') is not null then
    select (
      exists (
        select 1
        from vault.decrypted_secrets
        where name = 'supabase_url'
          and btrim(coalesce(decrypted_secret, '')) <> ''
      )
      and exists (
        select 1
        from vault.decrypted_secrets
        where name = 'service_role_key'
          and btrim(coalesce(decrypted_secret, '')) <> ''
      )
    ) into v_configured;
  end if;

  if exists (select 1 from cron.job where jobname = 'storage-cleanup-weekly') then
    perform cron.unschedule('storage-cleanup-weekly');
  end if;

  perform cron.schedule(
    'storage-cleanup-weekly',
    '30 3 * * 0',
    $job$
    with s as (
      select
        nullif(btrim((select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url')), '') as url,
        nullif(btrim((select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')), '') as key
    )
    select net.http_post(
      url := s.url || '/functions/v1/storage-cleanup',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || s.key,
        'Content-Type', 'application/json'
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 120000
    )
    from s
    where s.url is not null
      and s.key is not null;
    $job$
  );

  if v_configured then
    raise notice 'Scheduled storage-cleanup-weekly (30 3 * * 0, Sundays at 03:30 UTC).';
  else
    select jobid into v_jobid from cron.job where jobname = 'storage-cleanup-weekly';
    if v_jobid is not null then
      perform cron.alter_job(job_id := v_jobid, active := false);
    end if;
    raise warning 'storage-cleanup-weekly scheduled INACTIVE because vault secrets supabase_url and/or service_role_key are absent.';
  end if;
end;
$schedule$;
