-- Public status page: components, published incidents, and daily uptime.
--
-- WHY THIS EXISTS
-- ---------------
-- A security-posture review found no status page, no SLA, no stated RPO/RTO
-- and no DR runbook. The runbook half landed in
-- docs/engineering/DB_BACKUP_RESTORE_RUNBOOK.md. This is the public half: the
-- page a customer checks during an outage instead of emailing us, and the
-- surface a funder or enterprise reviewer looks for before signing.
--
-- WHY NOT A SECURITY DEFINER VIEW OVER prod_truth_heartbeat
-- --------------------------------------------------------
-- prod_truth_heartbeat (20260721143500) already records synthetic probe
-- verdicts every 10 minutes, and it is exactly the right raw material for
-- uptime. But it is deliberately RLS-on-with-no-policies (service role only)
-- because its `detail` column carries ids, codes and failure text that are ops
-- data, not public data.
--
-- The obvious move is a SECURITY DEFINER function that aggregates it and is
-- granted to anon. That is the surface SEC-02 in .claude/rules/security-truth.md
-- exists to count, and the posture ratchet (SEC-02: 26) may fall or hold, never
-- rise. Buying a status page with a ratchet regression is a bad trade, and
-- "it only returns aggregates" is exactly the argument every SEC-02 finding
-- made before it was a finding.
--
-- So the aggregate is MATERIALIZED into its own table instead. The sampler
-- (status-public, action=record) runs as service role, reads the private
-- heartbeat, and writes only (component, day, counts, percentage) here. Raw ops
-- rows never leave the service-role boundary, anon reads a table that contains
-- nothing sensitive by construction, and no definer function is created.
--
-- VERBS GRANTED TO anon / authenticated: SELECT only, on all three tables.
-- No INSERT, UPDATE or DELETE policy exists, so those verbs are denied to every
-- browser role. Writes happen only through the service-role key, which bypasses
-- RLS. This is stated explicitly because a guard is a claim until someone names
-- the verbs it does not cover.
--
-- SAFETY: additive only. Three new tables, one seed, one cron job. Nothing
-- existing is altered or dropped. Re-running is idempotent.

-- ============================================================================
-- 1. Components. The things we publish a status for.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.status_components (
  slug         text PRIMARY KEY,
  name         text        NOT NULL,
  description  text        NOT NULL,
  sort_order   integer     NOT NULL DEFAULT 100,
  is_published boolean     NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.status_components IS
  'Publicly listed platform components on /status. Public SELECT; writes are service-role only.';

-- ============================================================================
-- 2. Daily uptime, pre-aggregated. Safe to publish by construction.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.status_uptime_daily (
  component_slug text        NOT NULL REFERENCES public.status_components(slug) ON DELETE CASCADE,
  day            date        NOT NULL,
  sample_count   integer     NOT NULL DEFAULT 0,
  pass_count     integer     NOT NULL DEFAULT 0,
  -- NULL when sample_count = 0. A day with no samples is "not measured", which
  -- is a different claim from "100% up", and the page renders it differently.
  uptime_pct     numeric(5,2),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (component_slug, day)
);

COMMENT ON TABLE public.status_uptime_daily IS
  'Per-component daily uptime rolled up from the private prod_truth_heartbeat by the status-public sampler. Contains counts and a percentage only, never probe detail.';

COMMENT ON COLUMN public.status_uptime_daily.uptime_pct IS
  'NULL means the day was never sampled. Do not render NULL as 100.';

-- ============================================================================
-- 3. Incidents. Human-written, explicitly published.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.status_incidents (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title           text        NOT NULL,
  summary         text        NOT NULL,
  severity        text        NOT NULL CHECK (severity IN ('maintenance', 'degraded', 'partial_outage', 'major_outage')),
  status          text        NOT NULL CHECK (status IN ('investigating', 'identified', 'monitoring', 'resolved')),
  component_slugs text[]      NOT NULL DEFAULT '{}',
  started_at      timestamptz NOT NULL DEFAULT now(),
  resolved_at     timestamptz,
  -- Default false so a half-written incident is never public by accident.
  is_published    boolean     NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.status_incidents IS
  'Incident log shown on /status. Public SELECT is gated on is_published, which defaults to false.';

CREATE INDEX IF NOT EXISTS status_incidents_published_started_idx
  ON public.status_incidents (is_published, started_at DESC);

-- ============================================================================
-- 4. RLS. SELECT only for browser roles; no write policy exists at all.
-- ============================================================================
ALTER TABLE public.status_components   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.status_uptime_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.status_incidents    ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read published status components" ON public.status_components;
CREATE POLICY "Anyone can read published status components"
  ON public.status_components
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true);

DROP POLICY IF EXISTS "Anyone can read status uptime" ON public.status_uptime_daily;
CREATE POLICY "Anyone can read status uptime"
  ON public.status_uptime_daily
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Anyone can read published incidents" ON public.status_incidents;
CREATE POLICY "Anyone can read published incidents"
  ON public.status_incidents
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true);

COMMENT ON POLICY "Anyone can read published incidents" ON public.status_incidents IS
  'Intentionally public: an outage notice nobody can read is not a status page. Unpublished drafts stay invisible. SELECT only; no write policy exists for anon or authenticated.';

-- ============================================================================
-- 5. Seed the components we can actually speak to.
-- ============================================================================
INSERT INTO public.status_components (slug, name, description, sort_order) VALUES
  ('web',       'Web application', 'The mindlight.studio site and workspace UI.',                    10),
  ('api',       'API',             'Edge functions serving the workspace, giving, and forms.',       20),
  ('database',  'Database',        'The Postgres instance holding all workspace data.',              30),
  ('auth',      'Authentication',  'Sign-in, sessions, and password reset.',                         40),
  ('assistant', 'Phil assistant',  'The AI assistant, measured by a synthetic probe every 10 min.',  50)
ON CONFLICT (slug) DO NOTHING;

-- ============================================================================
-- 6. Sampler cron. House pattern: vault secrets read at run time.
--    Mirrors 20260721143500_prod_truth_signal.sql.
-- ============================================================================
DO $status_cron$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron not installed; skipping status sampler schedule.';
    RETURN;
  END IF;

  PERFORM cron.unschedule('status-sampler')
  WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'status-sampler');

  PERFORM cron.schedule(
    'status-sampler',
    '*/5 * * * *',
    $job$
    WITH s AS (
      SELECT
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'supabase_url') AS url,
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key') AS key
    )
    SELECT net.http_post(
      url := s.url || '/functions/v1/status-public',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || s.key,
        'Content-Type', 'application/json'
      ),
      body := '{"action":"record"}'::jsonb
    ) FROM s;
    $job$
  );

  RAISE NOTICE 'Scheduled status-sampler (every 5 min).';
END;
$status_cron$;
