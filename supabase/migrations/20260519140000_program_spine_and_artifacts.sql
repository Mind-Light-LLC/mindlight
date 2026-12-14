-- Program spine artifacts: typed Phil-generated documents + collaboration

CREATE TABLE IF NOT EXISTS public.program_artifacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,
  program_id UUID NOT NULL REFERENCES public.nonprofit_programs(id) ON DELETE CASCADE,
  artifact_type TEXT NOT NULL CHECK (
    artifact_type IN (
      'program_page',
      'theory_of_change',
      'budget',
      'grant_proposal',
      'grant_report',
      'beneficiary_roster',
      'delivery_plan',
      'partner_mou',
      'outcomes_scorecard',
      'me_plan',
      'impact_report',
      'donor_update',
      'board_report',
      'campaign_copy',
      'custom_document'
    )
  ),
  lifecycle_state TEXT NOT NULL DEFAULT 'draft' CHECK (
    lifecycle_state IN ('draft', 'in_review', 'approved', 'published', 'archived')
  ),
  visibility TEXT NOT NULL DEFAULT 'internal' CHECK (
    visibility IN ('internal', 'funder', 'public')
  ),
  title TEXT NOT NULL,
  content JSONB NOT NULL DEFAULT '{"sections":[]}'::jsonb,
  spine_revision_at_create INTEGER NOT NULL DEFAULT 0,
  stale BOOLEAN NOT NULL DEFAULT false,
  version INTEGER NOT NULL DEFAULT 1,
  parent_artifact_id UUID REFERENCES public.program_artifacts(id) ON DELETE SET NULL,
  assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_role TEXT CHECK (assigned_role IN ('drafter', 'approver', 'viewer')),
  published_at TIMESTAMPTZ,
  published_snapshot JSONB,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  source_system TEXT NOT NULL DEFAULT 'mindlight',
  source_record_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_program_artifacts_program ON public.program_artifacts(program_id, lifecycle_state);
CREATE INDEX IF NOT EXISTS idx_program_artifacts_nonprofit ON public.program_artifacts(nonprofit_id, artifact_type);
CREATE INDEX IF NOT EXISTS idx_program_artifacts_stale ON public.program_artifacts(program_id) WHERE stale = true;

CREATE TABLE IF NOT EXISTS public.program_artifact_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artifact_id UUID NOT NULL REFERENCES public.program_artifacts(id) ON DELETE CASCADE,
  nonprofit_id TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,
  author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  source_system TEXT NOT NULL DEFAULT 'mindlight',
  source_record_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_program_artifact_comments_artifact ON public.program_artifact_comments(artifact_id, created_at DESC);

-- Ensure program_beneficiaries exists (may only be in archive migrations on some envs)
CREATE TABLE IF NOT EXISTS public.program_beneficiaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES public.nonprofit_programs(id) ON DELETE CASCADE,
  nonprofit_id TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,
  first_name TEXT NOT NULL,
  last_name TEXT,
  email TEXT,
  phone TEXT,
  city TEXT,
  state TEXT,
  enrollment_date DATE DEFAULT CURRENT_DATE,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'graduated', 'waitlisted')),
  notes TEXT,
  custom_fields JSONB DEFAULT '{}'::jsonb,
  source_system TEXT NOT NULL DEFAULT 'mindlight',
  source_record_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_program_beneficiaries_program ON public.program_beneficiaries(program_id);

ALTER TABLE public.program_artifacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.program_artifact_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.program_beneficiaries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Team can read program artifacts" ON public.program_artifacts;
CREATE POLICY "Team can read program artifacts" ON public.program_artifacts
  FOR SELECT USING (
    nonprofit_id IN (SELECT nonprofit_id FROM public.nonprofit_team WHERE profile_id = auth.uid())
    OR nonprofit_id IN (SELECT id FROM public.nonprofits WHERE owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "Team can manage program artifacts" ON public.program_artifacts;
CREATE POLICY "Team can manage program artifacts" ON public.program_artifacts
  FOR ALL USING (
    nonprofit_id IN (
      SELECT nonprofit_id FROM public.nonprofit_team
      WHERE profile_id = auth.uid()
        AND role IN ('founder', 'executive_director', 'admin', 'program_director', 'owner')
    )
    OR nonprofit_id IN (SELECT id FROM public.nonprofits WHERE owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "Team can read artifact comments" ON public.program_artifact_comments;
CREATE POLICY "Team can read artifact comments" ON public.program_artifact_comments
  FOR SELECT USING (
    nonprofit_id IN (SELECT nonprofit_id FROM public.nonprofit_team WHERE profile_id = auth.uid())
    OR nonprofit_id IN (SELECT id FROM public.nonprofits WHERE owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "Team can write artifact comments" ON public.program_artifact_comments;
CREATE POLICY "Team can write artifact comments" ON public.program_artifact_comments
  FOR INSERT WITH CHECK (
    nonprofit_id IN (SELECT nonprofit_id FROM public.nonprofit_team WHERE profile_id = auth.uid())
    OR nonprofit_id IN (SELECT id FROM public.nonprofits WHERE owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "Team can read beneficiaries" ON public.program_beneficiaries;
CREATE POLICY "Team can read beneficiaries" ON public.program_beneficiaries
  FOR SELECT USING (
    nonprofit_id IN (SELECT nonprofit_id FROM public.nonprofit_team WHERE profile_id = auth.uid())
    OR nonprofit_id IN (SELECT id FROM public.nonprofits WHERE owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "Team can manage beneficiaries" ON public.program_beneficiaries;
CREATE POLICY "Team can manage beneficiaries" ON public.program_beneficiaries
  FOR ALL USING (
    nonprofit_id IN (
      SELECT nonprofit_id FROM public.nonprofit_team
      WHERE profile_id = auth.uid()
        AND role IN ('founder', 'executive_director', 'admin', 'program_director', 'owner')
    )
    OR nonprofit_id IN (SELECT id FROM public.nonprofits WHERE owner_id = auth.uid())
  );

-- Mark artifacts stale when program spine revision bumps (stored in workspace_config.program_spine_v1)
CREATE OR REPLACE FUNCTION public.mark_program_artifacts_stale_on_spine_change()
RETURNS TRIGGER AS $$
DECLARE
  old_rev INTEGER;
  new_rev INTEGER;
BEGIN
  old_rev := COALESCE((OLD.workspace_config->'program_spine_v1'->>'spineRevision')::INTEGER, 0);
  new_rev := COALESCE((NEW.workspace_config->'program_spine_v1'->>'spineRevision')::INTEGER, 0);
  IF new_rev > old_rev THEN
    UPDATE public.program_artifacts
    SET stale = true, updated_at = NOW()
    WHERE program_id = NEW.id
      AND lifecycle_state NOT IN ('archived')
      AND spine_revision_at_create < new_rev;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_program_spine_stale_artifacts ON public.nonprofit_programs;
CREATE TRIGGER trg_program_spine_stale_artifacts
  AFTER UPDATE OF workspace_config, kpis, budget, beneficiaries_served ON public.nonprofit_programs
  FOR EACH ROW
  EXECUTE FUNCTION public.mark_program_artifacts_stale_on_spine_change();

COMMENT ON TABLE public.program_artifacts IS 'Typed Phil-generated program documents with approval lifecycle.';
COMMENT ON TABLE public.program_artifact_comments IS 'Team comments on program artifacts during review.';
