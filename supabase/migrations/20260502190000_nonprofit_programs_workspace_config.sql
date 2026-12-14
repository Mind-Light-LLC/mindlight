-- Program builder: optional workspace layout seed (Phil)
ALTER TABLE IF EXISTS public.nonprofit_programs
  ADD COLUMN IF NOT EXISTS workspace_config jsonb DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.nonprofit_programs.workspace_config IS
  'Suggested dashboard sections, milestones glossary, Phil idempotency metadata (program builder v1).';
