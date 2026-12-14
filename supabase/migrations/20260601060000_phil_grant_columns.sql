-- Phil v3 grant-application columns on public.nonprofit_grant_applications.
--
-- Why this exists
--   A previous attempt (20260601020000_grant_applications.sql, since dropped
--   and removed from the migrations tree) created a parallel
--   public.grant_applications table for Phil's drafting workflow. That
--   duplicated an existing production table — public.nonprofit_grant_applications —
--   which already holds team_assignments FKs, the trigger_grant_status_change
--   trigger, and a capability-based RLS policy set. Splitting the workflow
--   across two tables would have meant maintaining two RLS surfaces, two
--   status models, and two join paths for the dashboard and the Phil
--   orchestrator.
--
--   This migration consolidates the work onto the existing table by adding
--   the four columns Phil v3 needs (cited_evidence, phil_drafted_at,
--   approved_by_user, approved_at) plus two indexes for the hot read paths.
--
-- What each new column does
--   - cited_evidence       Per-question/per-section citation map. Same key
--                          shape as the existing question_answers jsonb
--                          ({question_id|section_id: <value>}) so Phil and
--                          reviewers can line citations up against draft
--                          answers without a second join. Value is an array
--                          of citation refs pointing back to
--                          mission_ledger_revisions / nonprofit_programs /
--                          phil_knowledge_chunks.
--   - phil_drafted_at      Timestamp set when Phil authored the draft. NULL
--                          means human-authored. Surfaces in the UI badge
--                          ("AI draft") and in audit queries that need to
--                          distinguish AI-generated drafts from manual ones.
--   - approved_by_user     User who approved a Phil-drafted application for
--                          submission. Pair with approved_at.
--   - approved_at          When the Phil draft was approved by approved_by_user.
--                          The existing status column transitions independently;
--                          trigger_grant_status_change continues to drive that.
--
-- Why no RLS / trigger / constraint changes
--   - The existing capability-based RLS policies (FOR SELECT/INSERT/UPDATE/DELETE
--     gated by user_has_capability(nonprofit_id, 'feature:grant_orchestrator'))
--     cover row-level access. New columns inherit those policies automatically;
--     no new policies are required.
--   - The status CHECK constraint is unchanged. Phil reuses existing status
--     values ('discovered', 'in_progress', etc.); Phil context is expressed
--     via the new columns (phil_drafted_at, approved_at) rather than a new
--     status value.
--   - trigger_grant_status_change and update_grant_applications_updated_at
--     remain untouched.
--
-- Idempotency
--   Every ALTER TABLE uses ADD COLUMN IF NOT EXISTS and every CREATE INDEX
--   uses IF NOT EXISTS, so this migration is safe to re-run.

BEGIN;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. Columns
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.nonprofit_grant_applications
  ADD COLUMN IF NOT EXISTS cited_evidence jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.nonprofit_grant_applications.cited_evidence IS
  'Per-question/per-section citation map. Keyed by question_id or section '
  'name matching question_answers structure. Value is an array of citation '
  'refs: [{kind: "mission_revision"|"program"|"knowledge_chunk", ref_id: uuid, '
  'snippet: text, confidence: number}]. Phil populates on draft; reviewers '
  'can audit evidence per answer.';

ALTER TABLE public.nonprofit_grant_applications
  ADD COLUMN IF NOT EXISTS phil_drafted_at timestamptz;

COMMENT ON COLUMN public.nonprofit_grant_applications.phil_drafted_at IS
  'Set when Phil authored the draft. NULL means human-authored. Used to '
  'distinguish AI-generated drafts in audit and UI.';

ALTER TABLE public.nonprofit_grant_applications
  ADD COLUMN IF NOT EXISTS approved_by_user uuid REFERENCES auth.users(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.nonprofit_grant_applications.approved_by_user IS
  'User who approved a Phil-drafted application for submission. NULL until '
  'approval. Pair with approved_at.';

ALTER TABLE public.nonprofit_grant_applications
  ADD COLUMN IF NOT EXISTS approved_at timestamptz;

COMMENT ON COLUMN public.nonprofit_grant_applications.approved_at IS
  'When the Phil draft was approved by approved_by_user. NULL until approval. '
  'The status column transitions independently (existing trigger handles).';

-- ────────────────────────────────────────────────────────────────────────────
-- 2. Indexes
--    Both partials. The first keeps the index small by excluding the bulk of
--    human-authored rows; the second is the hot lookup for the "Phil drafts
--    awaiting your approval" surface in the dashboard.
-- ────────────────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_grant_apps_phil_drafted
  ON public.nonprofit_grant_applications (phil_drafted_at)
  WHERE phil_drafted_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_grant_apps_pending_approval
  ON public.nonprofit_grant_applications (nonprofit_id)
  WHERE phil_drafted_at IS NOT NULL AND approved_at IS NULL;

COMMENT ON INDEX public.idx_grant_apps_pending_approval IS
  'Fast lookup of Phil drafts awaiting user approval, scoped by org.';

COMMIT;

-- end of migration: phil_grant_columns
