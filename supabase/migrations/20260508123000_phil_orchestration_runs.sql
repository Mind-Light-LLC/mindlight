-- Durable Phil orchestration runs (URL → program drafts pilot + future graphs).

CREATE TABLE IF NOT EXISTS public.phil_orchestration_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits (id) ON DELETE CASCADE,
  requested_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  conversation_id uuid REFERENCES public.phil_conversations (id) ON DELETE SET NULL,
  source text NOT NULL,
  graph_kind text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  input jsonb NOT NULL DEFAULT '{}'::jsonb,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  error text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  started_at timestamptz,
  completed_at timestamptz,
  CONSTRAINT phil_orchestration_runs_status_check CHECK (
    status = ANY (
      ARRAY[
        'queued'::text,
        'running'::text,
        'completed'::text,
        'failed'::text,
        'cancelled'::text,
        'partial'::text
      ]
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_phil_orchestration_runs_np_created
  ON public.phil_orchestration_runs (nonprofit_id, created_at DESC);

COMMENT ON TABLE public.phil_orchestration_runs IS
  'Parent row for multi-step Phil orchestration (e.g. website → program draft work items).';

CREATE TABLE IF NOT EXISTS public.phil_orchestration_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES public.phil_orchestration_runs (id) ON DELETE CASCADE,
  step_id text NOT NULL,
  kind text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  input_artifact_keys text[] NOT NULL DEFAULT '{}'::text[],
  output_artifact_key text,
  started_at timestamptz,
  completed_at timestamptz,
  error text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT phil_orchestration_steps_status_check CHECK (
    status = ANY (
      ARRAY[
        'queued'::text,
        'running'::text,
        'completed'::text,
        'failed'::text,
        'skipped'::text
      ]
    )
  ),
  CONSTRAINT phil_orchestration_steps_run_step_unique UNIQUE (run_id, step_id)
);

CREATE INDEX IF NOT EXISTS idx_phil_orchestration_steps_run
  ON public.phil_orchestration_steps (run_id);

COMMENT ON TABLE public.phil_orchestration_steps IS
  'Per-step status for phil orchestration runs (Realtime-friendly observation).';

CREATE TABLE IF NOT EXISTS public.phil_orchestration_artifacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES public.phil_orchestration_runs (id) ON DELETE CASCADE,
  artifact_key text NOT NULL,
  schema_key text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT phil_orchestration_artifacts_run_key_unique UNIQUE (run_id, artifact_key)
);

CREATE INDEX IF NOT EXISTS idx_phil_orchestration_artifacts_run
  ON public.phil_orchestration_artifacts (run_id);

COMMENT ON TABLE public.phil_orchestration_artifacts IS
  'JSON artifacts keyed per orchestration run (crawler corpus, extraction output, etc.).';

ALTER TABLE public.phil_orchestration_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.phil_orchestration_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.phil_orchestration_artifacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Phil orchestration runs readable by nonprofit team"
  ON public.phil_orchestration_runs
  FOR SELECT
  USING (
    nonprofit_id IN (
      SELECT nt.nonprofit_id
      FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND nt.status = ANY (ARRAY['active'::text, 'invited'::text])
    )
    OR nonprofit_id IN (
      SELECT n.id
      FROM public.nonprofits n
      WHERE n.owner_id = auth.uid()
    )
  );

CREATE POLICY "Phil orchestration steps readable by nonprofit team"
  ON public.phil_orchestration_steps
  FOR SELECT
  USING (
    run_id IN (
      SELECT r.id
      FROM public.phil_orchestration_runs r
      WHERE r.nonprofit_id IN (
          SELECT nt.nonprofit_id
          FROM public.nonprofit_team nt
          WHERE nt.profile_id = auth.uid()
            AND nt.status = ANY (ARRAY['active'::text, 'invited'::text])
        )
        OR r.nonprofit_id IN (
          SELECT n.id FROM public.nonprofits n WHERE n.owner_id = auth.uid()
        )
    )
  );

CREATE POLICY "Phil orchestration artifacts readable by nonprofit team"
  ON public.phil_orchestration_artifacts
  FOR SELECT
  USING (
    run_id IN (
      SELECT r.id
      FROM public.phil_orchestration_runs r
      WHERE r.nonprofit_id IN (
          SELECT nt.nonprofit_id
          FROM public.nonprofit_team nt
          WHERE nt.profile_id = auth.uid()
            AND nt.status = ANY (ARRAY['active'::text, 'invited'::text])
        )
        OR r.nonprofit_id IN (
          SELECT n.id FROM public.nonprofits n WHERE n.owner_id = auth.uid()
        )
    )
  );

GRANT SELECT ON TABLE public.phil_orchestration_runs TO authenticated;
GRANT SELECT ON TABLE public.phil_orchestration_steps TO authenticated;
GRANT SELECT ON TABLE public.phil_orchestration_artifacts TO authenticated;

GRANT ALL ON TABLE public.phil_orchestration_runs TO service_role;
GRANT ALL ON TABLE public.phil_orchestration_steps TO service_role;
GRANT ALL ON TABLE public.phil_orchestration_artifacts TO service_role;

DO $$
DECLARE
  publication_name constant text := 'supabase_realtime';
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = publication_name
      AND schemaname = 'public'
      AND tablename = 'phil_orchestration_runs'
  ) THEN
    EXECUTE format('ALTER PUBLICATION %I ADD TABLE public.phil_orchestration_runs', publication_name);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = publication_name
      AND schemaname = 'public'
      AND tablename = 'phil_orchestration_steps'
  ) THEN
    EXECUTE format('ALTER PUBLICATION %I ADD TABLE public.phil_orchestration_steps', publication_name);
  END IF;
END $$;
