-- 20261127202723_prune_api_rate_limits_and_heartbeats.sql
--
-- Allocated by: npm run migrations:new -- prune_api_rate_limits_and_heartbeats
--
-- Add indexed, bounded retention pruning for two ephemeral operational tables
-- that previously grew without bound:
--
-- 1. public.api_rate_limits (93 MB, 296,896 rows live on 2026-11-27; 286,127
--    rows older than 24 hours). Every caller of public.check_and_increment_rate_limit
--    uses fixed buckets of 60s, 3600s, or 86400s (gemini-proxy:*:1d), so any
--    bucket with window_start older than 24 hours is strictly expired. Adding
--    idx_api_rate_limits_window_start avoids full-heap scans because window_start
--    is the third key of api_rate_limits_pkey (identifier, endpoint, window_start).
--
-- 2. public.prod_truth_heartbeat (26 MB, 114,597 rows live on 2026-11-27; 101,670
--    rows older than 14 days). Readers (public.prod_truth_watchdog 45m check,
--    prod-truth-probe 20h floor and newest/last-pass check, status-public UTC
--    current-day rollup into public.status_uptime_daily plus newest verdict check,
--    and workspace-tabs-smoke newest row) read at most the last 24 hours or the
--    newest row per probe, while public.prod_truth_alert_drain reads
--    public.prod_truth_alerts. Retaining 14 days preserves over 16x the longest
--    probe lookback. Adding idx_prod_truth_heartbeat_created_at supports index
--    range pruning across all probes.
--
-- 3. public.prune_ephemeral_ops_tables(interval, interval, integer) deletes
--    expired rows in bounded ctid batches (default 25,000), is locked down to
--    service_role + postgres, is scheduled every 6 hours via pg_cron
--    ('prune-ephemeral-ops-tables' at '27 */6 * * *'), and runs a bounded
--    initial 15-batch drain during migration execution to clear existing backlog.

CREATE INDEX IF NOT EXISTS idx_api_rate_limits_window_start
  ON public.api_rate_limits USING btree (window_start);

CREATE INDEX IF NOT EXISTS idx_prod_truth_heartbeat_created_at
  ON public.prod_truth_heartbeat USING btree (created_at);

CREATE OR REPLACE FUNCTION public.prune_ephemeral_ops_tables(
  p_rate_limit_keep interval DEFAULT interval '24 hours',
  p_heartbeat_keep interval DEFAULT interval '14 days',
  p_batch_limit integer DEFAULT 25000
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_limit integer := GREATEST(COALESCE(p_batch_limit, 25000), 1);
  v_rl_deleted integer := 0;
  v_hb_deleted integer := 0;
BEGIN
  DELETE FROM public.api_rate_limits
  WHERE ctid IN (
    SELECT ctid
    FROM public.api_rate_limits
    WHERE window_start < timezone('utc'::text, now()) - COALESCE(p_rate_limit_keep, interval '24 hours')
    LIMIT v_limit
  );
  GET DIAGNOSTICS v_rl_deleted = ROW_COUNT;

  DELETE FROM public.prod_truth_heartbeat
  WHERE ctid IN (
    SELECT ctid
    FROM public.prod_truth_heartbeat
    WHERE created_at < timezone('utc'::text, now()) - COALESCE(p_heartbeat_keep, interval '14 days')
    LIMIT v_limit
  );
  GET DIAGNOSTICS v_hb_deleted = ROW_COUNT;

  RETURN jsonb_build_object(
    'api_rate_limits_deleted', v_rl_deleted,
    'prod_truth_heartbeat_deleted', v_hb_deleted
  );
END;
$$;

COMMENT ON FUNCTION public.prune_ephemeral_ops_tables(interval, interval, integer) IS
  'Bounded batch pruner for expired public.api_rate_limits buckets and stale public.prod_truth_heartbeat probe rows. Callable only by service_role and postgres/pg_cron.';

REVOKE ALL ON FUNCTION public.prune_ephemeral_ops_tables(interval, interval, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_ephemeral_ops_tables(interval, interval, integer)
  TO service_role;

DO $$
DECLARE
  v_iter integer;
  v_batch jsonb;
BEGIN
  IF to_regnamespace('cron') IS NOT NULL
     AND to_regprocedure('cron.schedule(text,text,text)') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM cron.job WHERE jobname = 'prune-ephemeral-ops-tables'
    ) THEN
      PERFORM cron.unschedule('prune-ephemeral-ops-tables');
    END IF;

    PERFORM cron.schedule(
      'prune-ephemeral-ops-tables',
      '27 */6 * * *',
      $job$SELECT public.prune_ephemeral_ops_tables(interval '24 hours', interval '14 days', 25000);$job$
    );
  END IF;

  FOR v_iter IN 1..15 LOOP
    v_batch := public.prune_ephemeral_ops_tables(
      interval '24 hours',
      interval '14 days',
      25000
    );
    EXIT WHEN COALESCE((v_batch ->> 'api_rate_limits_deleted')::integer, 0) < 25000
          AND COALESCE((v_batch ->> 'prod_truth_heartbeat_deleted')::integer, 0) < 25000;
  END LOOP;
END;
$$;
