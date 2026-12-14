-- ═══════════════════════════════════════════════════════════════════════════
-- VERIFIED NONPROFIT GRAPH — CRON SCHEDULES
-- ═══════════════════════════════════════════════════════════════════════════
--
-- ⚠️ DO NOT APPLY THIS MIGRATION UNTIL ALL FOUR EDGE FUNCTIONS ARE DEPLOYED:
--     supabase functions deploy verification-feed-fetch
--     supabase functions deploy verification-ingest-worker
--     supabase functions deploy verification-trust-recompute
--
-- Scheduling a job whose target function does not exist will queue silent
-- HTTP 404s every minute until someone notices. Smoke-test by invoking each
-- function manually first.
--
-- Schedules (chosen to match IRS publication cadence + Supabase pg_cron
-- convention used elsewhere in this repo, e.g. nonprofit-enrichment-worker):
--
--   verification-bmf-fetch          : 5th of month @ 04:00 UTC  (IRS publishes mid-month)
--   verification-pub78-fetch        : every Monday @ 04:30 UTC
--   verification-auto-rev-fetch     : every Monday @ 05:00 UTC
--   verification-ingest-worker      : every minute              (drains queue)
--   verification-stale-recompute    : every 30 minutes          (catches out-of-band attestations)
--
-- All POST bodies include `action`. All requests use the same vault-stored
-- service_role_key the rest of the cron jobs use. Same template — only the
-- function name + action differ.
--
-- CI / fresh-DB safety: pg_cron and pg_net are managed extensions that are
-- enabled on hosted Supabase projects but NOT on the local stack used in CI.
-- The whole body is wrapped in a DO block that no-ops with a NOTICE when
-- either extension is missing, so `supabase db reset` and the schema-apply
-- CI job pass cleanly. In prod, both extensions are present and the cron
-- jobs are scheduled exactly as before.
-- ═══════════════════════════════════════════════════════════════════════════

DO $verification_cron_schedules$
BEGIN
  -- Skip silently on environments without pg_cron (local CI fresh DB).
  IF NOT EXISTS (
    SELECT 1 FROM pg_extension WHERE extname = 'pg_cron'
  ) THEN
    RAISE NOTICE 'pg_cron extension not installed — skipping verification cron schedule setup.';
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_extension WHERE extname = 'pg_net'
  ) THEN
    RAISE NOTICE 'pg_net extension not installed — skipping verification cron schedule setup.';
    RETURN;
  END IF;

  -- Idempotent unschedule: if any of these jobnames already exist, drop them
  -- first so re-running this migration is safe.
  PERFORM cron.unschedule(jobname)
  FROM cron.job
  WHERE jobname IN (
    'verification-bmf-fetch',
    'verification-pub78-fetch',
    'verification-auto-rev-fetch',
    'verification-ingest-worker',
    'verification-stale-recompute'
  );

  -- ─────────────────────────────────────────────────────────────────────────
  -- 1. BMF fetch — monthly, 5th of the month at 04:00 UTC
  -- ─────────────────────────────────────────────────────────────────────────
  PERFORM cron.schedule(
    'verification-bmf-fetch',
    '0 4 5 * *',
    $cron$
    WITH s AS (
      SELECT
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'supabase_url') AS url,
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key') AS key
    )
    SELECT net.http_post(
      url := s.url || '/functions/v1/verification-feed-fetch',
      headers := jsonb_build_object('Authorization', 'Bearer ' || s.key, 'Content-Type', 'application/json'),
      body := '{"action": "fetch-bmf"}'::jsonb
    ) FROM s WHERE s.url IS NOT NULL AND s.key IS NOT NULL;
    $cron$
  );

  -- ─────────────────────────────────────────────────────────────────────────
  -- 2. Pub 78 fetch — weekly, Mondays at 04:30 UTC
  -- ─────────────────────────────────────────────────────────────────────────
  PERFORM cron.schedule(
    'verification-pub78-fetch',
    '30 4 * * 1',
    $cron$
    WITH s AS (
      SELECT
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'supabase_url') AS url,
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key') AS key
    )
    SELECT net.http_post(
      url := s.url || '/functions/v1/verification-feed-fetch',
      headers := jsonb_build_object('Authorization', 'Bearer ' || s.key, 'Content-Type', 'application/json'),
      body := '{"action": "fetch-pub78"}'::jsonb
    ) FROM s WHERE s.url IS NOT NULL AND s.key IS NOT NULL;
    $cron$
  );

  -- ─────────────────────────────────────────────────────────────────────────
  -- 3. Auto-Revocation fetch — weekly, Mondays at 05:00 UTC
  -- ─────────────────────────────────────────────────────────────────────────
  PERFORM cron.schedule(
    'verification-auto-rev-fetch',
    '0 5 * * 1',
    $cron$
    WITH s AS (
      SELECT
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'supabase_url') AS url,
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key') AS key
    )
    SELECT net.http_post(
      url := s.url || '/functions/v1/verification-feed-fetch',
      headers := jsonb_build_object('Authorization', 'Bearer ' || s.key, 'Content-Type', 'application/json'),
      body := '{"action": "fetch-auto-rev"}'::jsonb
    ) FROM s WHERE s.url IS NOT NULL AND s.key IS NOT NULL;
    $cron$
  );

  -- ─────────────────────────────────────────────────────────────────────────
  -- 4. Ingest worker — every minute, drains queue one chunk at a time
  -- ─────────────────────────────────────────────────────────────────────────
  PERFORM cron.schedule(
    'verification-ingest-worker',
    '* * * * *',
    $cron$
    WITH s AS (
      SELECT
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'supabase_url') AS url,
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key') AS key
    )
    SELECT net.http_post(
      url := s.url || '/functions/v1/verification-ingest-worker',
      headers := jsonb_build_object('Authorization', 'Bearer ' || s.key, 'Content-Type', 'application/json'),
      body := '{"action": "process-one"}'::jsonb
    ) FROM s WHERE s.url IS NOT NULL AND s.key IS NOT NULL;
    $cron$
  );

  -- ─────────────────────────────────────────────────────────────────────────
  -- 5. Stale recompute — every 30 minutes, catches out-of-band attestations
  --    (e.g. identity.officer_verified inserted by the workspace verification
  --    wizard outside the ingest pipeline)
  -- ─────────────────────────────────────────────────────────────────────────
  PERFORM cron.schedule(
    'verification-stale-recompute',
    '*/30 * * * *',
    $cron$
    WITH s AS (
      SELECT
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'supabase_url') AS url,
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key') AS key
    )
    SELECT net.http_post(
      url := s.url || '/functions/v1/verification-trust-recompute',
      headers := jsonb_build_object('Authorization', 'Bearer ' || s.key, 'Content-Type', 'application/json'),
      body := '{"action": "recompute-stale"}'::jsonb
    ) FROM s WHERE s.url IS NOT NULL AND s.key IS NOT NULL;
    $cron$
  );
END
$verification_cron_schedules$;
