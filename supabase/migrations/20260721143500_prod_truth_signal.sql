-- Prod truth signal: synthetic probe heartbeat + the dead-man watchdog.
--
-- WHY THIS EXISTS
-- ---------------
-- phil-llm-health-alert watches phil_llm_calls and alerts when the success
-- rate drops below a threshold AND volume clears a noise floor of 5 calls.
-- That design cannot see a TOTAL outage: a dead Phil emits zero rows, zero
-- rows never clear the noise floor, and silence is indistinguishable from a
-- quiet, healthy hour. Prod Phil was dead for two days behind a bad API key
-- while every gate stayed green and every dashboard stayed calm.
--
-- The fix is a synthetic probe. It MANUFACTURES traffic on a schedule, so
-- "no signal" becomes a reportable event instead of an absence nobody can
-- observe. Two independent organs:
--
--   1. prod-truth-probe (Edge fn, scheduled below every 10 min)
--      Authenticates as the smoke user, asks the DEPLOYED phil-v3 a real
--      question, asserts a real answer, writes a row here, and emails on a
--      pass -> fail transition. Detects: Phil is broken.
--
--   2. public.prod_truth_watchdog() (SQL, scheduled below every 15 min)
--      Emails when the newest heartbeat goes STALE. Detects: the probe
--      itself stopped.
--
-- Organ 2 is deliberately NOT inside the Edge function. A watchdog that ships
-- with the thing it watches dies with it -- exactly how com.mindlight.janitor
-- silently unloaded from launchd and went unnoticed for three days. This one
-- depends only on Postgres, pg_cron, pg_net, and send-email, so a probe that
-- is broken, crashed, or never deployed still gets reported.
--
-- AUTH: house pattern (see 20260610120200_outbox_dispatcher_cron.sql).
-- Secrets are read from vault AT RUN TIME; the probe accepts ONLY the
-- service-role bearer via in-function string equality, fail closed. No new
-- shared secret is provisioned.
--
-- SAFETY: additive only. New tables, new function, new cron jobs. Nothing
-- existing is altered or dropped. Re-running is idempotent.

-- ============================================================================
-- 1. Heartbeat: one row per probe run. The instrument itself.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.prod_truth_heartbeat (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  probe        text        NOT NULL,
  status       text        NOT NULL CHECK (status IN ('pass', 'fail')),
  latency_ms   integer,
  -- Failure reason / assertion detail. Ids, codes, and timings ONLY.
  -- Never Phil's answer text: that can carry tenant data into an alert path.
  detail       jsonb       NOT NULL DEFAULT '{}'::jsonb,
  created_at   timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.prod_truth_heartbeat IS
  'Synthetic prod probe results. Absence of recent rows is itself the alarm (see public.prod_truth_watchdog).';

-- The watchdog and the transition check both ask "newest row for this probe".
CREATE INDEX IF NOT EXISTS prod_truth_heartbeat_probe_created_at_idx
  ON public.prod_truth_heartbeat (probe, created_at DESC);

-- RLS on with NO policies: service role only. These rows are platform ops
-- telemetry, not tenant data, and nothing in the browser reads them today.
-- A future admin surface should go through an Edge function, not a policy.
ALTER TABLE public.prod_truth_heartbeat ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 2. Alert ledger: debounce state. An outage must not page every 10 minutes.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.prod_truth_alerts (
  id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  probe    text        NOT NULL,
  kind     text        NOT NULL CHECK (kind IN ('probe_failed', 'probe_silent', 'recovered')),
  created_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.prod_truth_alerts IS
  'Log of prod-truth alert emails actually sent. Read as debounce state so one outage does not page on every cron tick.';

CREATE INDEX IF NOT EXISTS prod_truth_alerts_probe_kind_created_at_idx
  ON public.prod_truth_alerts (probe, kind, created_at DESC);

ALTER TABLE public.prod_truth_alerts ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 3. The dead-man. Fires when the heartbeat goes quiet.
-- ============================================================================
--
-- Threshold reasoning: the probe runs every 10 minutes, so 45 minutes is four
-- consecutive misses. Tight enough that a real outage is caught within the
-- hour; loose enough that one slow run or a redeploy does not page.
--
-- Re-alert every 6 hours while silence persists, so a genuine outage keeps
-- nagging without becoming inbox noise.
CREATE OR REPLACE FUNCTION public.prod_truth_watchdog()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, vault
AS $$
DECLARE
  stale_after  interval := interval '45 minutes';
  realert_gap  interval := interval '6 hours';
  probe_name   text     := 'phil-v3';
  last_seen    timestamptz;
  last_alert   timestamptz;
  quiet_for    text;
  sb_url       text;
  sb_key       text;
BEGIN
  SELECT max(created_at) INTO last_seen
  FROM public.prod_truth_heartbeat
  WHERE probe = probe_name;

  -- Still reporting recently: nothing to do. This is the happy path.
  IF last_seen IS NOT NULL AND last_seen > now() - stale_after THEN
    RETURN;
  END IF;

  SELECT max(created_at) INTO last_alert
  FROM public.prod_truth_alerts
  WHERE probe = probe_name AND kind = 'probe_silent';

  -- Already paged recently for this same silence: stay quiet.
  IF last_alert IS NOT NULL AND last_alert > now() - realert_gap THEN
    RETURN;
  END IF;

  SELECT decrypted_secret INTO sb_url FROM vault.decrypted_secrets WHERE name = 'supabase_url';
  SELECT decrypted_secret INTO sb_key FROM vault.decrypted_secrets WHERE name = 'service_role_key';

  IF sb_url IS NULL OR sb_key IS NULL THEN
    RAISE NOTICE 'prod_truth_watchdog: vault secrets missing, cannot send alert.';
    RETURN;
  END IF;

  quiet_for := CASE
    WHEN last_seen IS NULL THEN 'never reported'
    ELSE 'quiet for ' || to_char(now() - last_seen, 'HH24:MI') || ' (hh:mm)'
  END;

  PERFORM net.http_post(
    url := sb_url || '/functions/v1/send-email',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || sb_key,
      'Content-Type', 'application/json'
    ),
    body := jsonb_build_object(
      'to', 'dpujara@mindlight.studio',
      'template', 'prod-truth-alert',
      'props', jsonb_build_object(
        'kind', 'probe_silent',
        'probe', probe_name,
        'headline', 'The prod probe has gone silent',
        'detail', 'No heartbeat in the last 45 minutes (' || quiet_for || '). This does NOT mean Phil is down. It means the thing that watches Phil stopped reporting, so prod is currently unobserved and an outage would not be caught.',
        'lastGoodAt', COALESCE(to_char(last_seen AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), null),
        'checkedAt', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
        'nextSteps', jsonb_build_array(
          'Confirm the prod-truth-probe function is still deployed: npx supabase functions list',
          'Check the cron job is scheduled and succeeding: select * from cron.job where jobname = ''prod-truth-probe''; then select * from cron.job_run_details order by start_time desc limit 10;',
          'Re-ship the function if it is missing: npm run ship:edge (from .worktrees/integration, never the root)'
        )
      )
    )
  );

  INSERT INTO public.prod_truth_alerts (probe, kind) VALUES (probe_name, 'probe_silent');

  RAISE NOTICE 'prod_truth_watchdog: silence alert sent (%).', quiet_for;
END;
$$;

COMMENT ON FUNCTION public.prod_truth_watchdog() IS
  'Dead-man switch. Emails when prod_truth_heartbeat goes stale, i.e. when the probe itself stops. Lives in SQL so it survives a broken or undeployed probe function.';

REVOKE ALL ON FUNCTION public.prod_truth_watchdog() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prod_truth_watchdog() FROM anon, authenticated;

-- ============================================================================
-- 4. Schedules
-- ============================================================================
DO $prod_truth_cron$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron not installed - skipping prod-truth cron setup.';
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    RAISE NOTICE 'pg_net not installed - skipping prod-truth cron setup.';
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'supabase_url')
     OR NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'service_role_key') THEN
    RAISE NOTICE 'vault secret(s) missing (supabase_url / service_role_key) - skipping prod-truth cron setup.';
    RETURN;
  END IF;

  -- Organ 1: the probe. Every 10 minutes.
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'prod-truth-probe') THEN
    PERFORM cron.unschedule('prod-truth-probe');
  END IF;

  PERFORM cron.schedule(
    'prod-truth-probe',
    '*/10 * * * *',
    $job$
    WITH s AS (
      SELECT
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'supabase_url') AS url,
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key') AS key
    )
    SELECT net.http_post(
      url := s.url || '/functions/v1/prod-truth-probe',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || s.key,
        'Content-Type', 'application/json'
      ),
      body := '{"probe":"phil-v3"}'::jsonb
    ) FROM s;
    $job$
  );

  -- Organ 2: the dead-man. Every 15 minutes. Pure SQL, no Edge dependency.
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'prod-truth-watchdog') THEN
    PERFORM cron.unschedule('prod-truth-watchdog');
  END IF;

  PERFORM cron.schedule(
    'prod-truth-watchdog',
    '*/15 * * * *',
    $job$ SELECT public.prod_truth_watchdog(); $job$
  );

  RAISE NOTICE 'Scheduled prod-truth-probe (every 10 min) and prod-truth-watchdog (every 15 min).';
END;
$prod_truth_cron$;
