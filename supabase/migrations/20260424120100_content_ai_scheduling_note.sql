-- Nightly AI brief refresh: schedule `nonprofit-ai-brief-builder` in Supabase Dashboard
-- (Project Settings → Edge Functions → Schedules) or via your external job runner.
COMMENT ON TABLE public.nonprofit_ai_brief IS
  'Precomputed org context. Refresh via edge function nonprofit-ai-brief-builder; schedule externally or from Dashboard.';
