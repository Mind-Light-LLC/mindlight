-- Weekly database-health digest: a pushed truth signal for the DB.
--
-- WHY THIS EXISTS
-- ---------------
-- The database already computes a firehose of health signal (Supabase
-- advisors: RLS gaps, security-definer exposure, unindexed FKs, unused
-- indexes) and every queue-shaped table records its own backlog. Nobody
-- reads any of it. That blind spot is exactly how phil_jobs rotted: 9 rows
-- stuck 'pending' for two months while every gate stayed green, because the
-- data was honest and no one was looking (see
-- 20260722234749_phil_jobs_reap_abandoned.sql).
--
-- The fix is the prod-truth lesson applied to the database itself: push, do
-- not pull. A dashboard you must remember to open goes stale like everything
-- else; an email every Monday cannot. This migration installs:
--
--   1. public.db_health_snapshots   - one row per run, the durable instrument.
--   2. public.db_health_queue_registry - curated list of genuine worker queues
--      to watch for abandonment (NOT lifecycle-status tables).
--   3. public.db_health_snapshot()  - measures structural lints + queue
--      backlog in pure SQL from the catalogs, writes one snapshot row.
--   4. public.db_health_digest_send() - snapshots, then emails the current vs
--      prior delta via send-email. The delta is the point: "3 new RLS gaps
--      and 1 newly-abandoned queue since last week" is signal; a standing
--      backlog of 1,100 findings is wallpaper.
--   5. cron db-health-digest-weekly - Monday 14:00 UTC.
--
-- Pure SQL on pg_cron, house pattern (see prod_truth_signal). The structural
-- metrics are computed live from pg_catalog, not scraped from the Supabase
-- advisor API, so the digest owns its own truth and needs no management token.
-- The email uses send-email's raw {to, subject, html} path, so there is no
-- new template and no ship:edge.
--
-- SAFETY: additive only. New tables, new functions, new cron job. Nothing
-- existing is altered or dropped. RLS is enabled on both new tables with no
-- policy (service-role / ops only, same posture as prod_truth_heartbeat).
-- Re-running is idempotent.

-- ============================================================================
-- 1. Snapshot ledger: the instrument. One row per run.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.db_health_snapshots (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- Structural lint counts, computed live from the catalogs.
  metrics    jsonb       NOT NULL DEFAULT '{}'::jsonb,
  -- Per-queue backlog: [{queue, stuck, threshold_hours, oldest_hours}, ...].
  queues     jsonb       NOT NULL DEFAULT '[]'::jsonb
);

COMMENT ON TABLE public.db_health_snapshots IS
  'Weekly database-health snapshots (structural lints + queue backlog). The digest emails the delta between the two most recent rows.';

CREATE INDEX IF NOT EXISTS db_health_snapshots_created_at_idx
  ON public.db_health_snapshots (created_at DESC);

-- Ops telemetry, not tenant data. RLS on, no policy: service role only.
ALTER TABLE public.db_health_snapshots ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 2. Queue registry: which tables are genuine worker queues worth watching.
--    A stuck 'draft' budget is not a dead worker; a stuck 'pending' job is.
--    Seeded from live inspection of prod status vocabularies.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.db_health_queue_registry (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  schema_name        text    NOT NULL DEFAULT 'public',
  table_name         text    NOT NULL,
  status_column      text    NOT NULL DEFAULT 'status',
  ts_column          text    NOT NULL DEFAULT 'updated_at',
  -- The states that mean "a worker still owes this row a terminal transition".
  -- Whitelisted on purpose: an unknown new state is under-watched (safe), never
  -- false-alarmed.
  non_terminal_states text[] NOT NULL,
  stale_after_hours  integer NOT NULL DEFAULT 24,
  enabled            boolean NOT NULL DEFAULT true,
  note               text,
  UNIQUE (schema_name, table_name)
);

COMMENT ON TABLE public.db_health_queue_registry IS
  'Operator-curated list of worker-queue tables the health digest watches for abandonment. Rows are trusted config seeded by migration; identifiers are quoted via format(%I) and states bound as parameters when counted.';

ALTER TABLE public.db_health_queue_registry ENABLE ROW LEVEL SECURITY;

-- Seed with the six queues whose status vocabularies were verified live on
-- prod. phil_work_items (staged approvals awaiting a human) and lifecycle
-- tables (budgets, campaigns, ...) are deliberately excluded: their
-- long-lived non-terminal rows are by design, not a stalled worker.
-- grant_sync_queue and phil_knowledge_index_queue are candidates once their
-- shape is confirmed (no status CHECK / no status column respectively).
INSERT INTO public.db_health_queue_registry
  (table_name, status_column, ts_column, non_terminal_states, stale_after_hours, note)
VALUES
  ('phil_jobs',                 'status', 'updated_at', ARRAY['pending','processing'], 24,
     'Server-orchestrated Phil jobs. Reaped by phil_jobs_reap_abandoned(); registry here catches recurrence.'),
  ('nonprofit_enrichment_jobs', 'status', 'updated_at', ARRAY['queued','processing'],  24,
     'Drained by cron nonprofit-enrichment-worker every 2 min.'),
  ('prospecting_jobs',          'status', 'updated_at', ARRAY['pending','processing'], 24, NULL),
  ('translation_jobs',          'status', 'updated_at', ARRAY['queued','processing'],  24,
     'cancelled is terminal and excluded.'),
  ('verification_ingest_jobs',  'status', 'created_at', ARRAY['queued','running'],     24,
     'No updated_at column; created_at is the age basis. Drained by cron every 1 min.'),
  ('webhook_outbox',            'status', 'created_at', ARRAY['pending'],              24,
     'Outbox delivery. No updated_at; created_at is the age basis.')
ON CONFLICT (schema_name, table_name) DO NOTHING;

-- ============================================================================
-- 3. The measurement. Pure SQL from pg_catalog; queue counts via safe dynamic
--    SQL (identifiers quoted with %I, state lists bound as parameters).
-- ============================================================================
CREATE OR REPLACE FUNCTION public.db_health_snapshot()
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_metrics  jsonb;
  v_queues   jsonb := '[]'::jsonb;
  v_reg      record;
  v_stuck    integer;
  v_oldest   integer;
  v_new_id   bigint;
BEGIN
  -- Structural lints. Each expression was validated live against prod; the FK
  -- count matches the Supabase advisor exactly, the rest are honest local
  -- computations from the catalogs.
  SELECT jsonb_build_object(
    'rls_enabled_no_policy', (
      SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r','p') AND c.relrowsecurity
        AND NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid)),
    'public_tables_rls_disabled', (
      SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r','p') AND NOT c.relrowsecurity),
    'tables_no_primary_key', (
      SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r','p')
        AND NOT EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'p')),
    'security_definer_anon_or_authed', (
      SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.prosecdef
        AND (has_function_privilege('anon', p.oid, 'EXECUTE')
             OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))),
    'security_definer_anon', (
      SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.prosecdef
        AND has_function_privilege('anon', p.oid, 'EXECUTE')),
    'functions_missing_search_path', (
      SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.prokind = 'f'
        AND NOT EXISTS (
          SELECT 1 FROM unnest(coalesce(p.proconfig, '{}'::text[])) cfg
          WHERE cfg LIKE 'search_path=%')),
    'unindexed_foreign_keys', (
      SELECT count(*) FROM pg_constraint c
      WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
        AND NOT EXISTS (
          SELECT 1 FROM pg_index i
          WHERE i.indrelid = c.conrelid AND c.conkey[1] = i.indkey[0])),
    'unused_indexes', (
      SELECT count(*) FROM pg_stat_user_indexes s JOIN pg_index i ON i.indexrelid = s.indexrelid
      WHERE s.schemaname = 'public' AND s.idx_scan = 0
        AND NOT i.indisprimary AND NOT i.indisunique)
  ) INTO v_metrics;

  -- Queue backlog. Each registry row is measured with its own status column,
  -- age column, and non-terminal vocabulary. Identifiers are quoted with %I;
  -- the state list and timestamps are bound, never interpolated. A missing
  -- table is skipped, not fatal, so one dropped queue never blinds the rest.
  FOR v_reg IN
    SELECT * FROM public.db_health_queue_registry WHERE enabled ORDER BY table_name
  LOOP
    IF to_regclass(format('%I.%I', v_reg.schema_name, v_reg.table_name)) IS NULL THEN
      CONTINUE;
    END IF;

    BEGIN
      EXECUTE format(
        'SELECT count(*) FILTER (WHERE %1$I < $2), '
        '       max(extract(epoch FROM ($3 - %1$I)) / 3600.0)::int '
        'FROM %2$I.%3$I WHERE %4$I = ANY($1)',
        v_reg.ts_column, v_reg.schema_name, v_reg.table_name, v_reg.status_column
      )
      INTO v_stuck, v_oldest
      USING v_reg.non_terminal_states,
            now() - make_interval(hours => v_reg.stale_after_hours),
            now();
    EXCEPTION WHEN others THEN
      -- A malformed registry row (renamed column, etc.) must not sink the run.
      v_stuck := NULL;
      v_oldest := NULL;
    END;

    v_queues := v_queues || jsonb_build_object(
      'queue', v_reg.table_name,
      'stuck', coalesce(v_stuck, 0),
      'threshold_hours', v_reg.stale_after_hours,
      'oldest_hours', v_oldest
    );
  END LOOP;

  INSERT INTO public.db_health_snapshots (metrics, queues)
  VALUES (v_metrics, v_queues)
  RETURNING id INTO v_new_id;

  RETURN v_new_id;
END;
$$;

COMMENT ON FUNCTION public.db_health_snapshot() IS
  'Measures structural DB lints (RLS, security-definer, indexes, FKs) and per-queue backlog, writing one public.db_health_snapshots row. Called weekly by db_health_digest_send().';

REVOKE ALL ON FUNCTION public.db_health_snapshot() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.db_health_snapshot() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.db_health_snapshot() TO service_role;

-- ============================================================================
-- 4a. Render: a PURE function from (current, prior) snapshots to email HTML.
--     No table access, no side effects, so it is safe to unit-test in a
--     rolled-back transaction and impossible for it to send anything.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.db_health_digest_render(
  v_cur jsonb, v_prior jsonb, v_cur_q jsonb, v_prior_q jsonb
)
RETURNS text
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  v_rows        text := '';
  v_qrows       text := '';
  v_cur_val     integer;
  v_prior_val   integer;
  v_delta_txt   text;
  v_m           record;
  v_q           jsonb;
  v_qstuck      integer;
  v_qoldest     integer;
  v_prior_stuck integer;
BEGIN
  -- Structural-metric rows, in a fixed, human-ordered list.
  FOR v_m IN
    SELECT * FROM (VALUES
      (1, 'rls_enabled_no_policy',            'RLS enabled, no policy'),
      (2, 'public_tables_rls_disabled',       'Public tables without RLS'),
      (3, 'tables_no_primary_key',            'Tables without a primary key'),
      (4, 'security_definer_anon_or_authed',  'SECURITY DEFINER callable by anon or authenticated'),
      (5, 'security_definer_anon',            '... of which callable by anon'),
      (6, 'functions_missing_search_path',    'Functions without a pinned search_path'),
      (7, 'unindexed_foreign_keys',           'Unindexed foreign keys'),
      (8, 'unused_indexes',                   'Unused indexes')
    ) AS m(ord, key, label) ORDER BY ord
  LOOP
    v_cur_val := coalesce((v_cur ->> v_m.key)::int, 0);
    IF v_prior IS NULL THEN
      v_delta_txt := '<span style="color:#888">baseline</span>';
    ELSE
      v_prior_val := coalesce((v_prior ->> v_m.key)::int, 0);
      IF v_cur_val > v_prior_val THEN
        v_delta_txt := format('<span style="color:#c0392b">+%s</span>', v_cur_val - v_prior_val);
      ELSIF v_cur_val < v_prior_val THEN
        v_delta_txt := format('<span style="color:#27ae60">%s</span>', v_cur_val - v_prior_val);
      ELSE
        v_delta_txt := '<span style="color:#888">no change</span>';
      END IF;
    END IF;

    v_rows := v_rows || format(
      '<tr><td style="padding:6px 12px;border-bottom:1px solid #eee">%s</td>'
      || '<td style="padding:6px 12px;border-bottom:1px solid #eee;text-align:right;font-weight:600">%s</td>'
      || '<td style="padding:6px 12px;border-bottom:1px solid #eee;text-align:right">%s</td></tr>',
      v_m.label, v_cur_val, v_delta_txt
    );
  END LOOP;

  -- Queue backlog rows.
  FOR v_q IN SELECT * FROM jsonb_array_elements(v_cur_q)
  LOOP
    v_qstuck  := coalesce((v_q ->> 'stuck')::int, 0);
    v_qoldest := (v_q ->> 'oldest_hours')::int;

    v_prior_stuck := NULL;
    IF v_prior_q IS NOT NULL THEN
      SELECT (e ->> 'stuck')::int INTO v_prior_stuck
      FROM jsonb_array_elements(v_prior_q) e
      WHERE e ->> 'queue' = v_q ->> 'queue'
      LIMIT 1;
    END IF;

    v_qrows := v_qrows || format(
      '<tr><td style="padding:6px 12px;border-bottom:1px solid #eee">%s</td>'
      || '<td style="padding:6px 12px;border-bottom:1px solid #eee;text-align:right;font-weight:600;color:%s">%s</td>'
      || '<td style="padding:6px 12px;border-bottom:1px solid #eee;text-align:right">%s</td>'
      || '<td style="padding:6px 12px;border-bottom:1px solid #eee;text-align:right">%s</td></tr>',
      v_q ->> 'queue',
      CASE WHEN v_qstuck > 0 THEN '#c0392b' ELSE '#27ae60' END,
      v_qstuck,
      CASE WHEN v_qoldest IS NULL THEN 'empty' ELSE v_qoldest || 'h' END,
      CASE
        WHEN v_prior_stuck IS NULL THEN 'baseline'
        WHEN v_qstuck > v_prior_stuck THEN '+' || (v_qstuck - v_prior_stuck)
        WHEN v_qstuck < v_prior_stuck THEN (v_qstuck - v_prior_stuck)::text
        ELSE 'no change'
      END
    );
  END LOOP;

  RETURN
    '<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:720px;margin:0 auto;color:#222">'
    || format('<h2 style="margin:0 0 4px">Database health digest</h2>'
         || '<p style="color:#666;margin:0 0 20px">Week of %s (UTC). %s. Lower is better on every row.</p>',
         to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD'),
         CASE WHEN v_prior IS NULL THEN 'First run, so this is the baseline'
              ELSE 'Delta is versus the previous digest' END)
    || '<h3 style="margin:16px 0 6px">Queue backlog</h3>'
    || '<table style="border-collapse:collapse;width:100%;font-size:14px">'
    || '<tr style="text-align:left;color:#888"><th style="padding:6px 12px">Queue</th>'
    || '<th style="padding:6px 12px;text-align:right">Stuck</th>'
    || '<th style="padding:6px 12px;text-align:right">Oldest in-flight</th>'
    || '<th style="padding:6px 12px;text-align:right">vs last</th></tr>'
    || v_qrows
    || '</table>'
    || '<p style="color:#666;font-size:13px;margin:6px 0 20px">Stuck = a non-terminal row older than its threshold. That is an abandoned worker, the phil_jobs failure.</p>'
    || '<h3 style="margin:16px 0 6px">Structural lints</h3>'
    || '<table style="border-collapse:collapse;width:100%;font-size:14px">'
    || '<tr style="text-align:left;color:#888"><th style="padding:6px 12px">Check</th>'
    || '<th style="padding:6px 12px;text-align:right">Count</th>'
    || '<th style="padding:6px 12px;text-align:right">vs last</th></tr>'
    || v_rows
    || '</table>'
    || '<p style="color:#666;font-size:13px;margin:16px 0 0">Computed live from the catalogs by public.db_health_snapshot(). '
    || 'Full advisor detail: Supabase dashboard, Advisors. History: select * from public.db_health_snapshots order by created_at desc.</p>'
    || '</div>';
END;
$$;

COMMENT ON FUNCTION public.db_health_digest_render(jsonb, jsonb, jsonb, jsonb) IS
  'Pure renderer: current + prior snapshot jsonb to digest email HTML. No side effects.';

REVOKE ALL ON FUNCTION public.db_health_digest_render(jsonb, jsonb, jsonb, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.db_health_digest_render(jsonb, jsonb, jsonb, jsonb) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.db_health_digest_render(jsonb, jsonb, jsonb, jsonb) TO service_role;

-- ============================================================================
-- 4b. The digest: snapshot, render the delta, email it. The only organ with
--     side effects (a row insert via snapshot, plus one outbound email).
-- ============================================================================
CREATE OR REPLACE FUNCTION public.db_health_digest_send()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, vault, pg_catalog
AS $$
DECLARE
  v_recipient   text := 'dpujara@mindlight.studio';
  v_new_id      bigint;
  v_cur         jsonb;
  v_prior       jsonb;
  v_cur_q       jsonb;
  v_prior_q     jsonb;
  v_total_stuck integer;
  v_html        text;
  v_subject     text;
  sb_url        text;
  sb_key        text;
BEGIN
  v_new_id := public.db_health_snapshot();

  SELECT metrics, queues INTO v_cur, v_cur_q
  FROM public.db_health_snapshots WHERE id = v_new_id;

  SELECT metrics, queues INTO v_prior, v_prior_q
  FROM public.db_health_snapshots
  WHERE id < v_new_id
  ORDER BY id DESC
  LIMIT 1;

  SELECT coalesce(sum((e ->> 'stuck')::int), 0) INTO v_total_stuck
  FROM jsonb_array_elements(v_cur_q) e;

  v_subject := format('Mind Light DB health digest: %s (%s stuck in queues)',
    to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD'), v_total_stuck);

  v_html := public.db_health_digest_render(v_cur, v_prior, v_cur_q, v_prior_q);

  -- If vault secrets are absent the snapshot still persisted; we just cannot
  -- email, so report that and return without failing the run.
  SELECT decrypted_secret INTO sb_url FROM vault.decrypted_secrets WHERE name = 'supabase_url';
  SELECT decrypted_secret INTO sb_key FROM vault.decrypted_secrets WHERE name = 'service_role_key';

  IF sb_url IS NULL OR sb_key IS NULL THEN
    RAISE NOTICE 'db_health_digest_send: snapshot % saved, but vault secrets missing so no email sent.', v_new_id;
    RETURN format('snapshot %s saved; email skipped (vault secrets missing)', v_new_id);
  END IF;

  PERFORM net.http_post(
    url := sb_url || '/functions/v1/send-email',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || sb_key,
      'Content-Type', 'application/json'
    ),
    body := jsonb_build_object(
      'to', v_recipient,
      'subject', v_subject,
      'html', v_html
    )
  );

  RETURN format('snapshot %s saved; digest emailed to %s (%s stuck)', v_new_id, v_recipient, v_total_stuck);
END;
$$;

COMMENT ON FUNCTION public.db_health_digest_send() IS
  'Takes a db_health_snapshot then emails the current-vs-prior delta to ops via send-email raw html. Scheduled weekly as cron job db-health-digest-weekly.';

REVOKE ALL ON FUNCTION public.db_health_digest_send() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.db_health_digest_send() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.db_health_digest_send() TO service_role;

-- ============================================================================
-- 5. Schedule: Monday 14:00 UTC. Guarded like every other house cron.
-- ============================================================================
DO $db_health_cron$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron not installed - skipping db-health-digest cron setup.';
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    RAISE NOTICE 'pg_net not installed - skipping db-health-digest cron setup.';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'db-health-digest-weekly') THEN
    PERFORM cron.unschedule('db-health-digest-weekly');
  END IF;

  PERFORM cron.schedule(
    'db-health-digest-weekly',
    '0 14 * * 1',
    $job$ SELECT public.db_health_digest_send(); $job$
  );

  RAISE NOTICE 'Scheduled db-health-digest-weekly (Mondays 14:00 UTC).';
END;
$db_health_cron$;
