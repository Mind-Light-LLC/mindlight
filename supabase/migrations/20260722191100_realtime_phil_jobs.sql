-- Add phil_jobs to the supabase_realtime publication so the workspace bus
-- receives job status changes live (the Tasks/Approvals surface subscribes
-- via src/lib/realtime/workspaceTables.ts). Additive and idempotent; no
-- schema or RLS change. Follows the pattern from
-- 20260507140000_phil_job_stream_events.sql.

DO $$
DECLARE
  publication_name constant text := 'supabase_realtime';
  target text := 'public.phil_jobs';
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = publication_name
      AND schemaname = 'public'
      AND tablename = 'phil_jobs'
  ) THEN
    EXECUTE format('ALTER PUBLICATION %I ADD TABLE %s', publication_name, target);
  END IF;
END $$;
