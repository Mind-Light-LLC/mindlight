-- Reaper for abandoned public.phil_jobs rows.
--
-- WHY THIS EXISTS
-- ---------------
-- Clients INSERT a phil_jobs row and invoke the phil-job-runner Edge function
-- to process it. That function no longer exists: it is not in the tree and not
-- deployed on prod. Every invoke fails, so rows created since June 2026 sit in
-- status 'pending' forever (RLS gives clients no UPDATE path, and no worker
-- ever picks the row up). Anything that reads phil_jobs, including the
-- agent-tasks Tasks surface, renders those rows as "Running" with no end. The
-- client only mitigates display-side with a 24 hour orb freshness window; the
-- data itself stays wrong.
--
-- The fix is a server-side reaper: mark pending/processing rows 'failed' once
-- updated_at is older than a threshold. 24 hours matches the client's orb
-- freshness window, so the server reaches the same verdict the UI already
-- implies. trigger_phil_jobs_updated_at maintains updated_at on every UPDATE,
-- so if a real runner ever exists again, periodic row touches (heartbeats)
-- will keep live jobs out of the reaper's reach, and the threshold can then
-- be tightened by rescheduling with a smaller argument.
--
-- Deliberately pure SQL on pg_cron, not a step in a scheduled Edge function:
-- a reaper that ships inside the runtime it watches dies with it (see
-- 20260721143500_prod_truth_signal.sql for the same argument). This depends
-- only on Postgres and pg_cron. No vault secrets, no pg_net, no ship:edge.
--
-- SAFETY: additive only. New function, new cron job, one stale COMMENT
-- refreshed. No schema changes, no RLS changes, nothing dropped. Re-running
-- is idempotent. 'failed' is already allowed by the status CHECK constraint,
-- and phil_jobs is in the supabase_realtime publication, so subscribed
-- clients see the terminal transition like any other.

-- ============================================================================
-- 1. The reaper function. SECURITY DEFINER because RLS exposes no UPDATE path
--    on phil_jobs; execution is for pg_cron (job owner) and service role only.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.phil_jobs_reap_abandoned(threshold_hours integer DEFAULT 24)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  reaped integer;
BEGIN
  UPDATE public.phil_jobs
  SET
    status = 'failed',
    -- Merge, never clobber: keep whatever partial result the row carries.
    result = CASE WHEN jsonb_typeof(result) = 'object' THEN result ELSE '{}'::jsonb END
      || jsonb_build_object(
           'error', format('abandoned: no worker heartbeat within %s hours', threshold_hours),
           'reaped_at', timezone('utc', now()),
           'reaped_from_status', status
         )
  WHERE status IN ('pending', 'processing')
    AND updated_at < timezone('utc', now()) - make_interval(hours => threshold_hours);

  GET DIAGNOSTICS reaped = ROW_COUNT;
  RETURN reaped;
END;
$$;

COMMENT ON FUNCTION public.phil_jobs_reap_abandoned(integer) IS
  'Marks phil_jobs rows failed (result.error = abandoned) when pending/processing with no updated_at touch within threshold_hours. Scheduled hourly as cron job phil-jobs-reap-abandoned.';

REVOKE ALL ON FUNCTION public.phil_jobs_reap_abandoned(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.phil_jobs_reap_abandoned(integer) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.phil_jobs_reap_abandoned(integer) TO service_role;

-- ============================================================================
-- 2. Refresh the stale table comment: it still promises a phil-job-runner
--    that no longer exists, which sends readers hunting for a ghost.
-- ============================================================================
COMMENT ON TABLE public.phil_jobs IS
  'Server-orchestrated Phil jobs (LLM / imports); clients INSERT and listen on Realtime. No runner is currently deployed (legacy phil-job-runner is gone); phil_jobs_reap_abandoned() fails rows with no worker touch within 24h.';

-- ============================================================================
-- 3. Schedule hourly. Reschedules in place; skips (with a NOTICE) when pg_cron
--    is absent, e.g. on local shadow databases.
-- ============================================================================
DO $phil_jobs_reap_cron$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron extension not installed - skipping phil-jobs-reap-abandoned cron setup.';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'phil-jobs-reap-abandoned') THEN
    PERFORM cron.unschedule('phil-jobs-reap-abandoned');
  END IF;

  PERFORM cron.schedule(
    'phil-jobs-reap-abandoned',
    '23 * * * *',
    $job$ SELECT public.phil_jobs_reap_abandoned(24); $job$
  );

  RAISE NOTICE 'Scheduled phil-jobs-reap-abandoned (hourly at :23, 24h threshold).';
END;
$phil_jobs_reap_cron$;
