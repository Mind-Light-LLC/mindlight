-- outbox-dispatcher drain cron (WS2 of plan
-- 2026-06-09-wire-outbox-event-spine-first).
--
-- Every minute, POST { action: 'drain' } to the outbox-dispatcher Edge
-- function, which claims a batch of due undelivered audit.outbox_events rows
-- via public.claim_outbox_events and fans each event out through its
-- reaction registry (recorder call, donor confirmation email, founder alert,
-- analytics mirror). Cadence mirrors the verification-ingest-worker
-- precedent; tune with cron.alter_job.
--
-- DEPLOY ORDER (same warning as the verification and knowledge-indexer
-- crons): deploy the outbox-dispatcher Edge function BEFORE applying this
-- migration, or the scheduled POSTs 404 until it exists. Harmless but noisy.
--
-- Auth mirrors 20260609230000_phil_knowledge_indexer_drain_cron.sql: secrets
-- are read from vault AT RUN TIME (never embedded in this migration or in
-- cron.job.command output beyond the SELECTs):
--   supabase_url       -- already provisioned by the house pattern
--   service_role_key   -- gateway Authorization (house pattern); the
--                         dispatcher accepts ONLY this bearer (in-function
--                         string equality, fail closed). No extra shared
--                         secret is needed for this function.
--
-- Fail-safe in every direction: if pg_cron / pg_net / any vault secret is
-- missing, this migration logs a NOTICE and schedules nothing (and even if
-- scheduled, the function itself rejects every caller without the
-- service-role bearer). Idempotent: re-running replaces the existing job.

DO $outbox_dispatcher_drain_cron$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron extension not installed - skipping outbox-dispatcher drain cron setup.';
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    RAISE NOTICE 'pg_net extension not installed - skipping outbox-dispatcher drain cron setup.';
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'supabase_url')
     OR NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'service_role_key') THEN
    RAISE NOTICE 'vault secret(s) missing (supabase_url / service_role_key) - skipping outbox-dispatcher drain cron setup.';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'outbox-dispatcher-drain') THEN
    PERFORM cron.unschedule('outbox-dispatcher-drain');
  END IF;

  PERFORM cron.schedule(
    'outbox-dispatcher-drain',
    '* * * * *',
    $job$
    WITH s AS (
      SELECT
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'supabase_url') AS url,
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key') AS key
    )
    SELECT net.http_post(
      url := s.url || '/functions/v1/outbox-dispatcher',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || s.key,
        'Content-Type', 'application/json'
      ),
      body := '{"action":"drain"}'::jsonb
    ) FROM s;
    $job$
  );

  RAISE NOTICE 'Scheduled outbox-dispatcher-drain (every minute).';
END;
$outbox_dispatcher_drain_cron$;
