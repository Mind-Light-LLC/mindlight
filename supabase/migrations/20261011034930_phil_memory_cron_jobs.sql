-- 20261011034930_phil_memory_cron_jobs.sql
--
-- Allocated by: npm run migrations:new -- phil_memory_cron_jobs
--
-- ============================================================================
-- Phil memory hygiene jobs, recorded in the repo
-- ============================================================================
-- WHY
--   phil_memory_sweep_expired, phil_memory_decay and phil_memory_forgotten_purge
--   exist in the baseline, and no migration schedules them. Prod runs all three
--   anyway: cron.job read on 2026-10-11 holds them as jobs 11, 12 and 13, every
--   recorded run succeeded, and the last sweep ran 2026-10-11 03:17 UTC. They
--   were scheduled outside the repo, so a database built from these migrations
--   (staging, a restore drill, a new environment) would grow memory with no
--   expiry sweep, no decay and no purge. This makes the repo say what prod does.
--
-- WHAT IT DOES
--   cron.schedule(name, schedule, command) with the EXACT names, schedules and
--   commands live today. pg_cron 1.6 (the prod version) updates a job in place
--   when the name exists, so on prod this is a no-op that keeps job ids and run
--   history; elsewhere it creates the jobs. No unschedule, so there is no window
--   in which a job is missing.
--
--   phil-memory-sweep-daily   17 3 * * *  expired active/candidate -> forgotten
--   phil-memory-decay-daily   32 3 * * *  confidence decay on rows not accessed
--                                         in 14 days; forgotten at the 0.2 floor
--   phil-memory-purge-weekly  45 4 * * 0  hard-deletes rows forgotten > 180 days
--
-- SAFETY
--   No table, column, policy or function changes. The purge is a hard delete of
--   rows already forgotten for 180 days (the retention 20260903154859 cites);
--   it is not new behavior on prod, only newly written down. Pinned rows are
--   excluded by every one of the three functions.
-- ============================================================================

do $migration$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron is not installed; phil memory jobs not scheduled';
    return;
  end if;

  perform cron.schedule(
    'phil-memory-sweep-daily',
    '17 3 * * *',
    $cmd$ SELECT public.phil_memory_sweep_expired(NULL, timezone('utc'::text, now())); $cmd$
  );
  perform cron.schedule(
    'phil-memory-decay-daily',
    '32 3 * * *',
    $cmd$ SELECT public.phil_memory_decay(NULL, 0.9, 0.2, 14); $cmd$
  );
  perform cron.schedule(
    'phil-memory-purge-weekly',
    '45 4 * * 0',
    $cmd$ SELECT public.phil_memory_forgotten_purge(); $cmd$
  );
end
$migration$;
