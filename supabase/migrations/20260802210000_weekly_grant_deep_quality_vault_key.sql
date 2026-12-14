-- ============================================================================
-- Move weekly-grant-deep-quality onto the Vault credential
-- ============================================================================
-- WHAT
--   Reschedule cron job 'weekly-grant-deep-quality' (jobid 7) so it reads both
--   its target URL and its service-role bearer from vault.decrypted_secrets,
--   exactly as the other 17 authenticated cron jobs already do. The schedule
--   ('0 12 * * 0'), the target function (grant-auto-refresh) and the body
--   ({"mode": "low_quality", "max_grants": 100}) are preserved unchanged. The
--   only thing this migration changes is where the credential comes from.
--
-- WHY
--   This job is the last survivor of the archived March migration
--   migrations_archive_20260422/20260303120001_grant_nightly_refresh_cron.sql,
--   which created four jobs whose commands read
--   current_setting('app.settings.supabase_url') and
--   current_setting('app.settings.service_role_key'). Neither GUC has ever
--   existed in this project: both are absent from pg_settings and from
--   pg_db_role_setting, so they are not merely NULL, they are undefined.
--
--   On 2026-07-12, 20260712000000_fix_grant_harvest_crons.sql converted
--   nightly-grant-discovery (jobid 5) and nightly-grant-quality-refresh
--   (jobid 6) to the Vault pattern for this precise reason, and quoted this
--   precise error. It missed the third job. This is that third job.
--
--   Consequence, introspected from cron.job_run_details on 2026-08-02: 22 runs
--   between 2026-03-08 and 2026-08-02, and all 22 recorded status 'failed'.
--   Every one carried the same message:
--     ERROR:  unrecognized configuration parameter "app.settings.supabase_url"
--   The low_quality sweep has never once executed since the day it was created.
--
--   Two details are worth stating precisely, because the loose version of this
--   story would be wrong in a way that matters:
--
--   1. The error names the URL, not the key. The single-argument form of
--      current_setting() raises on an undefined GUC rather than returning NULL,
--      and the url := argument is evaluated first, so the statement aborts
--      before net.http_post is reached. This job therefore never sent a request
--      carrying an empty or wrong bearer token. It sent no request at all.
--      There is no window in which it called grant-auto-refresh unauthenticated.
--
--   2. "Silently failing" describes the operator, not the database. Postgres
--      recorded all 22 failures honestly and durably. Nobody was reading
--      cron.job_run_details. The defect being repaired here is the split
--      credential store; the reason it survived five months is observability.
--
-- HOW
--   cron.schedule(jobname, schedule, command) upserts by job name, so this is
--   idempotent and does not depend on environment-specific jobids. That is the
--   house idiom established by 20260712000000_fix_grant_harvest_crons.sql for
--   this exact repair. No cron.unschedule is used, so there is no interval in
--   which the job fails to exist and no dependence on the current jobid.
--
--   The command body is copied from jobid 6, nightly-grant-quality-refresh,
--   which posts to this same grant-auto-refresh function and has run on the
--   Vault pattern since July. Only the JSON body differs, and it is carried
--   over from the existing jobid 7 command verbatim.
--
-- SAFETY
--   Additive and reversible. No DDL, no schema change, no row is touched. The
--   inherited guard "where s.url is not null and s.key is not null" means a
--   missing Vault secret degrades the job to a no-op rather than firing a
--   request with a null bearer. The worst case of this migration is that the
--   job continues not to run, which is the state it has been in since March.
--
--   Applying this does NOT by itself make the sweep succeed, and it should not
--   be reported as if it did. The Vault secret named 'service_role_key' was
--   rewritten on 2026-08-02 20:08:13Z with a key whose role claim is 'anon', so
--   every Vault-reading cron job is currently taking 401s. That is a live
--   incident with a human owner and is out of scope here. The value of this
--   change is that it puts job 7 behind the same single credential store as its
--   17 siblings, so that the one human fix repairs all 18 at once instead of 17.
-- ============================================================================

select cron.schedule(
  'weekly-grant-deep-quality',
  '0 12 * * 0',
  $job$
  with s as (
    select
      (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') as url,
      (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key') as key
  )
  select net.http_post(
    url := s.url || '/functions/v1/grant-auto-refresh',
    headers := jsonb_build_object('Authorization', 'Bearer ' || s.key, 'Content-Type', 'application/json'),
    body := '{"mode": "low_quality", "max_grants": 100}'::jsonb
  ) from s where s.url is not null and s.key is not null;
  $job$
);
