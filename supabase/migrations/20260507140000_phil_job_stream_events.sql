-- Phil v2 async job stream: ordered events for Realtime INSERT subscriptions (tool_start / tool_end / final / error).

CREATE TABLE IF NOT EXISTS public.phil_job_stream_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  job_id uuid NOT NULL REFERENCES public.phil_jobs (id) ON DELETE CASCADE,
  nonprofit_id text NOT NULL REFERENCES public.nonprofits (id) ON DELETE CASCADE,
  event_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_phil_job_stream_events_job_id_id
  ON public.phil_job_stream_events (job_id, id);

COMMENT ON TABLE public.phil_job_stream_events IS
  'Ordered stream events for Phil v2 async jobs (tool_start/tool_end/final/error); clients subscribe via Realtime INSERT.';

ALTER TABLE public.phil_job_stream_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Phil job stream events readable by nonprofit team"
  ON public.phil_job_stream_events
  FOR SELECT
  USING (
    (nonprofit_id IN (
      SELECT nt.nonprofit_id
      FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
    ))
    OR (nonprofit_id IN (
      SELECT n.id
      FROM public.nonprofits n
      WHERE n.owner_id = auth.uid()
    ))
  );

GRANT SELECT ON TABLE public.phil_job_stream_events TO authenticated;
GRANT SELECT ON TABLE public.phil_job_stream_events TO anon;
GRANT ALL ON TABLE public.phil_job_stream_events TO service_role;

DO $$
DECLARE
  publication_name constant text := 'supabase_realtime';
  target text := 'public.phil_job_stream_events';
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = publication_name
      AND schemaname = 'public'
      AND tablename = 'phil_job_stream_events'
  ) THEN
    EXECUTE format('ALTER PUBLICATION %I ADD TABLE %s', publication_name, target);
  END IF;
END $$;
