-- nonprofit-enrichment-worker drain cron (revives the job archived in
-- migrations_archive_20260422/20260410120100_nonprofit_enrichment_cron.sql).
--
-- provisionCreateAccountWorkspace / the nonprofit-api claim + register paths call
-- queueNonprofitEnrichment(), inserting rows into public.nonprofit_enrichment_jobs.
-- Nothing drains that queue in the current migration tree (the old cron was
-- archived), so enqueued jobs can sit at status='queued'. Every 2 minutes, POST
-- { action: 'process-batch', maxJobs: 3 } to the nonprofit-enrichment-worker Edge
-- function, which locks a job, runs scout + homepage text + embeddings, writes the
-- org_research_pack memory entry, and marks it completed.
--
-- Auth mirrors 20260609230000_phil_knowledge_indexer_drain_cron.sql: secrets are
-- read from vault AT RUN TIME (never embedded here or in cron.job.command output
-- beyond the SELECTs). The worker is service-role gated, so no extra shared token
-- is needed (unlike the indexer):
--   supabase_url      -- house pattern
--   service_role_key  -- gateway Authorization (house pattern)
--
-- Fail-safe in every direction: if pg_cron / pg_net / a vault secret is missing,
-- this logs a NOTICE and schedules nothing. Idempotent: re-running replaces the
-- existing job. Cadence is a starting point; tune with cron.alter_job.

DO $nonprofit_enrichment_drain_cron$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron extension not installed - skipping nonprofit-enrichment drain cron setup.';
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    RAISE NOTICE 'pg_net extension not installed - skipping nonprofit-enrichment drain cron setup.';
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'supabase_url')
     OR NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'service_role_key') THEN
    RAISE NOTICE 'vault secret(s) missing (supabase_url / service_role_key) - skipping nonprofit-enrichment drain cron setup.';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'nonprofit-enrichment-drain') THEN
    PERFORM cron.unschedule('nonprofit-enrichment-drain');
  END IF;

  -- Clean up the legacy jobname if it survived from the pre-archival schedule.
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'nonprofit-enrichment-worker') THEN
    PERFORM cron.unschedule('nonprofit-enrichment-worker');
  END IF;

  PERFORM cron.schedule(
    'nonprofit-enrichment-drain',
    '*/2 * * * *',
    $job$
    WITH s AS (
      SELECT
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'supabase_url') AS url,
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key') AS key
    )
    SELECT net.http_post(
      url := s.url || '/functions/v1/nonprofit-enrichment-worker',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || s.key,
        'Content-Type', 'application/json'
      ),
      body := '{"action":"process-batch","maxJobs":3}'::jsonb
    ) FROM s;
    $job$
  );

  RAISE NOTICE 'Scheduled nonprofit-enrichment-drain (every 2 minutes).';
END;
$nonprofit_enrichment_drain_cron$;
