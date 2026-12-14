-- Phil per-call LLM telemetry.
--
-- Why this exists
--   Phil tactical chat broke for ~12 hours after the Gemini key rotation
--   (commit 563f75d0 fixed it). The team had no dashboard, no alert, no
--   aggregated error bucket. Server-side errors vanished into per-invocation
--   console.error lines that nobody watches. This migration adds the per-call
--   telemetry table that the new _shared/philLlmTelemetry.ts module writes to,
--   plus a security-definer 15-minute aggregate view, an RPC that the
--   admin widget calls, and a pg_cron schedule that triggers the alert Edge
--   function every 5 minutes.
--
-- PII boundary
--   This table holds NO donor PII and NO donor email. Only:
--     nonprofit_id (FK), user_id (FK uuid only, no email), function_name,
--     provider, model, profile, duration_ms, input_tokens, output_tokens,
--     total_tokens, cost_usd_estimate, error_bucket, error_message,
--     correlation_id.
--   The error_message column captures the server-side error string only.
--   No prompt content, no response content, no tool-call payloads are stored.
--
-- Timestamp rationale
--   The latest existing migration is 20260601060000_phil_grant_columns.sql.
--   Choosing a true UTC stamp 20260527... for this file would lexically sort
--   BEFORE the existing future-dated chain, breaking forward-only ordering on
--   supabase db reset. 20260601070000 keeps the chain monotonic. The
--   project-wide future-dating habit is acknowledged on the Notion roadmap
--   board (Cleanup future-dated migration timestamps) but not fixed here.

BEGIN;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. Table
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.phil_llm_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  nonprofit_id text NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  function_name text NOT NULL,
  provider text NOT NULL,
  model text NOT NULL,
  profile text,
  duration_ms integer NOT NULL DEFAULT 0,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  total_tokens integer NOT NULL DEFAULT 0,
  cost_usd_estimate numeric(10, 6) NOT NULL DEFAULT 0,
  error_bucket text,
  error_message text,
  correlation_id text,
  CONSTRAINT phil_llm_calls_provider_check CHECK (provider IN ('anthropic', 'gemini')),
  CONSTRAINT phil_llm_calls_error_bucket_check CHECK (
    error_bucket IS NULL OR error_bucket IN (
      'rate_limit', 'api_key', 'network', 'workspace_access', 'auth',
      'db_policy', 'runtime_load', 'schema_drift', 'llm_provider',
      'background_job', 'generic'
    )
  )
);

COMMENT ON TABLE public.phil_llm_calls IS
  'One row per Phil LLM call. PII-free: no prompts, no responses, no donor data. '
  'See docs/engineering/PHIL_RUNBOOK.md for the alert rule and read path.';

COMMENT ON COLUMN public.phil_llm_calls.cost_usd_estimate IS
  'Estimate, recomputed downstream when canonical pricing lands. Working '
  'figure based on tier-baseline rates in _shared/philLlmTelemetry.ts.';

CREATE INDEX IF NOT EXISTS idx_phil_llm_calls_created_at
  ON public.phil_llm_calls (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_phil_llm_calls_nonprofit_created
  ON public.phil_llm_calls (nonprofit_id, created_at DESC);

-- Partial indexes cannot use now() in predicates (not IMMUTABLE). Query-time
-- filters on created_at use idx_phil_llm_calls_created_at; this index speeds
-- health rollups that group failures by bucket.
CREATE INDEX IF NOT EXISTS idx_phil_llm_calls_health
  ON public.phil_llm_calls (created_at DESC, error_bucket)
  WHERE error_bucket IS NOT NULL;

-- ────────────────────────────────────────────────────────────────────────────
-- 2. RLS
--    Mirrors the phil_assistant_runs policy from the baseline. Default deny.
--    Service role writes (Edge functions). Org admins (owner / admin /
--    executive_director on nonprofit_team) read their own rows. No anon
--    or anon-auth insert policy; only service role inserts.
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.phil_llm_calls ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role can manage Phil LLM calls"
  ON public.phil_llm_calls
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Org admins can read Phil LLM calls"
  ON public.phil_llm_calls
  FOR SELECT
  USING (
    nonprofit_id IN (
      SELECT nonprofit_team.nonprofit_id
        FROM public.nonprofit_team
       WHERE nonprofit_team.profile_id = auth.uid()
         AND nonprofit_team.role = ANY (
           ARRAY['owner', 'admin', 'executive_director']
         )
    )
  );

-- ────────────────────────────────────────────────────────────────────────────
-- 3. Aggregate view (15-minute window)
-- ────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE VIEW public.phil_llm_health_15min
  WITH (security_invoker = false) AS
  SELECT
    nonprofit_id,
    count(*) FILTER (WHERE error_bucket IS NULL) AS success_count,
    count(*) FILTER (WHERE error_bucket IS NOT NULL) AS failure_count,
    count(*) AS total_count,
    coalesce(
      count(*) FILTER (WHERE error_bucket IS NULL)::numeric
        / NULLIF(count(*), 0),
      0
    ) AS success_rate,
    sum(cost_usd_estimate) AS total_cost_usd_estimate,
    jsonb_object_agg(
      coalesce(error_bucket, 'success'),
      bucket_count
    ) AS bucket_breakdown
  FROM (
    SELECT
      nonprofit_id,
      error_bucket,
      cost_usd_estimate,
      count(*) OVER (PARTITION BY nonprofit_id, error_bucket) AS bucket_count
    FROM public.phil_llm_calls
    WHERE created_at > (now() - interval '15 minutes')
  ) windowed
  GROUP BY nonprofit_id;

COMMENT ON VIEW public.phil_llm_health_15min IS
  'Per-org 15-minute Phil LLM call health rollup. security_invoker = false; '
  'read via the get_phil_llm_health(nonprofit_id_in) RPC wrapper.';

-- ────────────────────────────────────────────────────────────────────────────
-- 4. RPC wrappers
--    Both functions are SECURITY DEFINER so the security_invoker = false
--    view can be read by org admins. Each function enforces the same role
--    gate that the base table's RLS enforces, so the surface is consistent.
-- ────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_phil_llm_health(nonprofit_id_in text)
RETURNS TABLE (
  nonprofit_id text,
  success_count bigint,
  failure_count bigint,
  total_count bigint,
  success_rate numeric,
  total_cost_usd_estimate numeric,
  bucket_breakdown jsonb
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM public.nonprofit_team
     WHERE nonprofit_team.nonprofit_id = nonprofit_id_in
       AND nonprofit_team.profile_id = auth.uid()
       AND nonprofit_team.role = ANY (ARRAY['owner', 'admin', 'executive_director'])
  ) THEN
    RAISE EXCEPTION 'not authorized to read phil llm health for nonprofit %', nonprofit_id_in
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT
      v.nonprofit_id,
      v.success_count,
      v.failure_count,
      v.total_count,
      v.success_rate,
      v.total_cost_usd_estimate,
      v.bucket_breakdown
    FROM public.phil_llm_health_15min v
   WHERE v.nonprofit_id = nonprofit_id_in;
END;
$$;

REVOKE ALL ON FUNCTION public.get_phil_llm_health(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_phil_llm_health(text) TO authenticated;

-- is_phil_llm_health_viewer: cheap role-check RPC used by the route component
-- to decide whether to render the widget or the "not authorized" pane. Returns
-- true when the caller has owner | admin | executive_director on the given
-- nonprofit. Defense in depth with get_phil_llm_health (which also enforces).
CREATE OR REPLACE FUNCTION public.is_phil_llm_health_viewer(nonprofit_id_in text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.nonprofit_team
     WHERE nonprofit_team.nonprofit_id = nonprofit_id_in
       AND nonprofit_team.profile_id = auth.uid()
       AND nonprofit_team.role = ANY (ARRAY['owner', 'admin', 'executive_director'])
  );
$$;

REVOKE ALL ON FUNCTION public.is_phil_llm_health_viewer(text) FROM public;
GRANT EXECUTE ON FUNCTION public.is_phil_llm_health_viewer(text) TO authenticated;

-- ────────────────────────────────────────────────────────────────────────────
-- 5. Cron schedule for the alert Edge function
--    Requires pg_cron and pg_net extensions (pre-enabled on Supabase Cloud).
--    The cron token is stored via Supabase Vault as a one-time setup step
--    documented in docs/engineering/PHIL_RUNBOOK.md. The build agent does NOT
--    create the vault secret in this migration; the runbook is the source.
-- ────────────────────────────────────────────────────────────────────────────

DO $cron_setup$
DECLARE
  v_url text;
  v_token text;
BEGIN
  -- Look up vault secrets if available. Skip schedule creation if either
  -- secret is missing (the runbook walks the operator through setup).
  BEGIN
    SELECT decrypted_secret INTO v_url
      FROM vault.decrypted_secrets
     WHERE name = 'phil_llm_health_alert_url'
     LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    v_url := NULL;
  END;

  BEGIN
    SELECT decrypted_secret INTO v_token
      FROM vault.decrypted_secrets
     WHERE name = 'phil_llm_health_alert_token'
     LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    v_token := NULL;
  END;

  IF v_url IS NULL OR v_token IS NULL THEN
    RAISE NOTICE 'phil-llm-health-alert cron NOT scheduled: missing vault secret(s). See PHIL_RUNBOOK.md section "Alert cron setup".';
    RETURN;
  END IF;

  -- Drop any prior schedule with the same name (idempotent re-run).
  PERFORM cron.unschedule(jobid)
    FROM cron.job
   WHERE jobname = 'phil-llm-health-alert';

  PERFORM cron.schedule(
    'phil-llm-health-alert',
    '*/5 * * * *',
    format(
      $job$
      SELECT net.http_post(
        url := %L,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cron-token', %L
        ),
        body := '{"source":"pg_cron"}'::jsonb
      );
      $job$,
      v_url,
      v_token
    )
  );
END
$cron_setup$;

COMMIT;

-- end of migration: phil_llm_calls
