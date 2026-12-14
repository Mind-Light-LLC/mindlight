-- Nightly memory consolidation cron (memory-runtime-v2 slice C).
-- Invokes the phil-memory-consolidation Edge function once a night (4:10am UTC,
-- after the 3:17 sweep and 3:32 decay jobs) with the service-role bearer, the
-- same posture as the phil-knowledge-index-drain job. The function distills the
-- day's conversations into status 'candidate' phil_memory_entries rows.
-- Additive only: no tables, no RLS changes. Idempotent: reschedules in place.
-- NOTE deploy order: ship the phil-memory-consolidation function BEFORE (or
-- with) applying this migration; the guards below only check vault secrets.

DO $phil_memory_consolidation_cron$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron extension not installed - skipping memory-consolidation cron setup.';
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    RAISE NOTICE 'pg_net extension not installed - skipping memory-consolidation cron setup.';
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'supabase_url')
     OR NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'service_role_key') THEN
    RAISE NOTICE 'vault secret(s) missing (supabase_url / service_role_key) - skipping memory-consolidation cron setup.';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'phil-memory-consolidation-nightly') THEN
    PERFORM cron.unschedule('phil-memory-consolidation-nightly');
  END IF;

  PERFORM cron.schedule(
    'phil-memory-consolidation-nightly',
    '10 4 * * *',
    $job$
    WITH s AS (
      SELECT
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'supabase_url') AS url,
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key') AS key
    )
    SELECT net.http_post(
      url := s.url || '/functions/v1/phil-memory-consolidation',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || s.key,
        'Content-Type', 'application/json'
      ),
      body := '{}'::jsonb
    ) FROM s;
    $job$
  );

  RAISE NOTICE 'Scheduled phil-memory-consolidation-nightly (4:10am UTC daily).';
END;
$phil_memory_consolidation_cron$;
