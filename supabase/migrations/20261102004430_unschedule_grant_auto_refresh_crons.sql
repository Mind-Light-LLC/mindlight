-- 20261102004430_unschedule_grant_auto_refresh_crons.sql
--
-- Allocated by: npm run migrations:new -- unschedule_grant_auto_refresh_crons
--
-- ============================================================================
-- Unschedule the two cron jobs that call the retired grant-auto-refresh
-- ============================================================================
-- WHY
--   nightly-grant-quality-refresh (daily, 11:00 UTC) and
--   weekly-grant-deep-quality (Sundays, 12:00 UTC) still net.http_post to the
--   Edge function grant-auto-refresh, which is no longer deployed and has no
--   source in this repo (confirmed 2026-11-01 from cron.job and the live
--   function list). Eight calls a week fail, and cron records every run as
--   succeeded because pg_net only queues the request: the HTTP failure lands in
--   net._http_response, which cron never reads.
--
-- HOW
--   Removes those two jobs and nothing else: no other job, no DDL. Same guard
--   as 20260803040000_phil_replay_corpus_cron.sql: return when pg_cron is
--   absent, and unschedule a job only if a row with that jobname exists,
--   because cron.unschedule raises on an absent name and a re-run must be a
--   no-op. Both jobs are owned by postgres on prod, the role migrations apply
--   as, which is the owner a by-name unschedule matches.
--
-- SAFETY
--   Reversible: the cron.schedule calls that created them (20260712000000
--   step 3, and 20260802210000) recreate them as defined there.
-- ============================================================================

do $do$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    return;
  end if;

  if exists (select 1 from cron.job where jobname = 'nightly-grant-quality-refresh') then
    perform cron.unschedule('nightly-grant-quality-refresh');
    raise notice 'Removed nightly-grant-quality-refresh: grant-auto-refresh is retired.';
  end if;

  if exists (select 1 from cron.job where jobname = 'weekly-grant-deep-quality') then
    perform cron.unschedule('weekly-grant-deep-quality');
    raise notice 'Removed weekly-grant-deep-quality: grant-auto-refresh is retired.';
  end if;
end;
$do$;
