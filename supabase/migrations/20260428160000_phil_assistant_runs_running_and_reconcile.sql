-- Align CHECK constraint with Edge: inserts use run_status 'running' before terminal states.
ALTER TABLE public.phil_assistant_runs
DROP CONSTRAINT IF EXISTS phil_assistant_runs_run_status_check;

ALTER TABLE public.phil_assistant_runs
ADD CONSTRAINT phil_assistant_runs_run_status_check
CHECK (
  run_status IN ('running', 'completed', 'failed')
);

COMMENT ON CONSTRAINT phil_assistant_runs_run_status_check ON public.phil_assistant_runs IS
'Tactical assistant run lifecycle (Edge): running while in-flight, then completed or failed.';

-- Optional maintenance: flip stuck running rows after a grace window (call from cron/service_role).
CREATE OR REPLACE FUNCTION public.reconcile_stale_phil_assistant_runs()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated_count integer;
BEGIN
  UPDATE public.phil_assistant_runs
  SET
    run_status = 'failed',
    error_message =
      CASE
        WHEN error_message IS NULL OR btrim(error_message) = '' THEN 'Stale running run reconciled (maintenance).'
        ELSE error_message
      END,
    metadata = COALESCE(metadata, '{}'::jsonb)
      || jsonb_build_object(
        'staleRunReconciledAt', to_jsonb(now()),
        'operatorPipelineInProgress', to_jsonb(false)
      )
  WHERE run_status = 'running'
    AND created_at < (now() - interval '2 hours');

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN COALESCE(updated_count, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.reconcile_stale_phil_assistant_runs() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reconcile_stale_phil_assistant_runs() TO service_role;

COMMENT ON FUNCTION public.reconcile_stale_phil_assistant_runs() IS
'Marks old running phil_assistant_runs as failed; intended for scheduled invoke with service_role.';
