-- phil-knowledge-indexer drain cron (the deploy-time follow-up that
-- 20260601110000_phil_knowledge_indexer_trigger.sql explicitly deferred).
--
-- The w1 triggers enqueue (nonprofit_id, source_kind) rows into
-- public.phil_knowledge_index_queue on every mission/pillar/program write;
-- nothing drains the queue until this job exists. Every 10 minutes, POST
-- { action: 'drain' } to the phil-knowledge-indexer Edge function, which
-- re-runs adapterFor(source_kind) for the touched groups and stamps
-- processed_at. Cadence is a starting point; tune with cron.alter_job.
--
-- Auth mirrors 20260518030000_verification_cron_schedules.sql: secrets are
-- read from vault AT RUN TIME (never embedded in this migration or in
-- cron.job.command output beyond the SELECTs):
--   supabase_url                  -- already provisioned by the house pattern
--   service_role_key              -- gateway Authorization (house pattern)
--   phil_knowledge_indexer_token  -- the x-knowledge-indexer-token shared
--                                    secret; MUST equal the Edge secret
--                                    PHIL_KNOWLEDGE_INDEXER_TOKEN
--
-- Fail-safe in every direction: if pg_cron / pg_net / any vault secret is
-- missing, this migration logs a NOTICE and schedules nothing (and even if
-- scheduled, the function itself fails closed without its Edge secret).
-- Idempotent: re-running replaces the existing job.

DO $phil_knowledge_indexer_drain_cron$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron extension not installed - skipping knowledge-indexer drain cron setup.';
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    RAISE NOTICE 'pg_net extension not installed - skipping knowledge-indexer drain cron setup.';
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'supabase_url')
     OR NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'service_role_key')
     OR NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'phil_knowledge_indexer_token') THEN
    RAISE NOTICE 'vault secret(s) missing (supabase_url / service_role_key / phil_knowledge_indexer_token) - skipping knowledge-indexer drain cron setup.';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'phil-knowledge-index-drain') THEN
    PERFORM cron.unschedule('phil-knowledge-index-drain');
  END IF;

  PERFORM cron.schedule(
    'phil-knowledge-index-drain',
    '*/10 * * * *',
    $job$
    WITH s AS (
      SELECT
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'supabase_url') AS url,
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key') AS key,
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'phil_knowledge_indexer_token') AS tok
    )
    SELECT net.http_post(
      url := s.url || '/functions/v1/phil-knowledge-indexer',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || s.key,
        'Content-Type', 'application/json',
        'x-knowledge-indexer-token', s.tok
      ),
      body := '{"action":"drain"}'::jsonb
    ) FROM s;
    $job$
  );

  RAISE NOTICE 'Scheduled phil-knowledge-index-drain (every 10 minutes).';
END;
$phil_knowledge_indexer_drain_cron$;
