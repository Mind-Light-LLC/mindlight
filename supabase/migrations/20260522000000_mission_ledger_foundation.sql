-- Mission Ledger foundation: schema for the structured organizational truth
-- Phil reads from and writes to. Sprint 1.1 (Phase 1, "Phil knows us").
--
-- Spec:        .build/sprints/1.1.yaml
-- Acceptance:  .build/acceptance/sprint-1.1.test.ts
-- Plan:        docs/engineering/PHIL_V2_BUILD_PLAN.md §"Phase 1 / Sprint 1.1"
-- Audit:       docs/engineering/PHIL_CURRENT_STATE.md (post-Sprint 0.0)
-- Contract:    docs/engineering/MISSION_LEDGER.md (authored before this migration)
-- Row shape:   docs/engineering/DATA_CONTRACT.md (row contract enforced by
--              scripts/audit/verify_migrations.mjs)
--
-- What this ships:
--   1. Six new tables (nonprofit_mission, nonprofit_pillars,
--      nonprofit_aspirations, nonprofit_voice_profile,
--      mission_ledger_revisions, phil_suggested_edits)
--   2. ALTER public.nonprofit_programs: add pillar_id FK (spine extension)
--   3. RLS enabled on every new table with four-policy posture per
--      DATA_CONTRACT.md §"RLS shape (target state)", layered to express
--      the Sprint 1.1 admin / volunteer / donor matrix:
--        - admin       (nonprofit_team_role_tier <= 1): RW on all sections
--        - team        (nonprofit_team membership):     read mission +
--                                                       pillars + aspirations
--        - volunteer   (team but role_tier >= 5):       NO access to
--                                                       voice_profile
--        - donor       (no team membership):            no access (denied
--                                                       implicitly by the
--                                                       membership predicate)
--   4. Append-only revision trigger on mission / pillars / aspirations /
--      voice_profile that writes mission_ledger_revisions rows. No domain
--      code path is allowed to INSERT into mission_ledger_revisions directly
--      (enforced by the policy below).
--   5. Updated_at trigger on every editable table, using the existing
--      public.update_updated_at_column() function.
--
-- What this does NOT ship (deferred):
--   - phil_runs table. Per audit (PROGRESS.md, PHIL_CURRENT_STATE.md §Risks
--     #6), the existing public.phil_assistant_runs table already records
--     data_sources / workflow_trace / metadata. Sprint 2.1 extends the
--     existing table rather than create a parallel one.
--   - Confidence scores / Health surface / divergence detection columns.
--     Those are Phase 2 territory and stay out of the Phase 1 schema.
--
-- Apply with: human migration-approval checkpoint (Wave 1).

BEGIN;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. nonprofit_mission
--    Single-row-per-org mission statement, vision, theory of change, primary
--    population, problem statement. Edited by admins; read by team members.
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nonprofit_mission (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id TEXT NOT NULL UNIQUE REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  -- tenant_id is the row-contract column the warehouse and verifier expect.
  -- Today it shadows nonprofit_id and stays TEXT; after the planned UUID
  -- migration it becomes the authoritative tenant key. Generated-always keeps
  -- the two in lock-step at zero write cost.
  tenant_id TEXT NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,
  mission_statement TEXT,
  vision_statement TEXT,
  theory_of_change TEXT,
  primary_population TEXT,
  problem_statement TEXT,
  geographic_scope TEXT,
  -- Source attribution: where did this content come from? Single column over
  -- a normalized table is intentional in Phase 1; see MISSION_LEDGER.md §
  -- "Source attribution" for the schema.
  source_attribution JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Identity of the last human or automated process that touched the row.
  -- Distinct from the row-contract source_system (which records origin of
  -- the row itself; bootstrap-from-public-data vs mindlight).
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  source_system TEXT NOT NULL DEFAULT 'mindlight',
  source_record_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

COMMENT ON TABLE public.nonprofit_mission IS
  'Mission Ledger: per-org mission statement, vision, theory of change. '
  'One row per nonprofit (enforced by UNIQUE on nonprofit_id). Edits flow '
  'through the missionLedger domain module and emit mission_ledger_revisions '
  'rows via trigger.';
COMMENT ON COLUMN public.nonprofit_mission.source_attribution IS
  'Per-field provenance: {field: {source: "irs_990" | "candid" | "website" | '
  '"admin_edit" | "phil_suggested", confidence: 0..1, captured_at: timestamptz}}. '
  'See MISSION_LEDGER.md §"Source attribution" for the exact shape.';

CREATE INDEX IF NOT EXISTS idx_nonprofit_mission_nonprofit
  ON public.nonprofit_mission(nonprofit_id)
  WHERE deleted_at IS NULL;

-- ────────────────────────────────────────────────────────────────────────────
-- 2. nonprofit_pillars
--    3-9 strategic pillars per org. Each pillar groups programs +
--    aspirations. Soft-archive via archived_at to preserve history (rather
--    than hard-delete) so revisions, RAG embeddings, and any artifact that
--    referenced the pillar can still resolve it.
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nonprofit_pillars (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,
  -- Short stable slug used in the spine v2 pillarId cache and in URLs.
  -- NOT NULL because every pillar must have a slug; UNIQUE within the org so
  -- the spine cache stays consistent across renames.
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  -- Order pillars in the UI. Defaults high so newly inserted pillars land
  -- at the end until an admin reorders.
  display_order INTEGER NOT NULL DEFAULT 100,
  archived_at TIMESTAMPTZ,
  source_attribution JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  source_system TEXT NOT NULL DEFAULT 'mindlight',
  source_record_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT nonprofit_pillars_slug_per_org UNIQUE (nonprofit_id, slug)
);

COMMENT ON TABLE public.nonprofit_pillars IS
  'Mission Ledger: strategic pillars (3-9 per org). Pillars group programs '
  'and aspirations. Soft-archive via archived_at; never hard-delete because '
  'revisions and program rows reference pillar_id.';
COMMENT ON COLUMN public.nonprofit_pillars.slug IS
  'Stable per-org slug. Used by spine v2 pillarId cache and external URLs. '
  'Unique within the org.';

CREATE INDEX IF NOT EXISTS idx_nonprofit_pillars_active
  ON public.nonprofit_pillars(nonprofit_id, display_order)
  WHERE archived_at IS NULL AND deleted_at IS NULL;

-- ────────────────────────────────────────────────────────────────────────────
-- 3. nonprofit_aspirations
--    North-star goals, optionally bound to a pillar. retired_at supports
--    the "we used to chase this, no longer" case without losing history.
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nonprofit_aspirations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,
  -- ON DELETE SET NULL so retiring a pillar doesn't cascade-orphan-delete
  -- the aspirations that referenced it. Aspirations can outlive pillars.
  pillar_id UUID REFERENCES public.nonprofit_pillars(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  -- Free-form target horizon string such as 2030, Q4 2027, or 5 years. A
  -- structured horizon column lands in Phase 2 once Health surface needs it.
  target_horizon TEXT,
  -- Optional measurable metric the aspiration is tracked against.
  metric TEXT,
  retired_at TIMESTAMPTZ,
  source_attribution JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  source_system TEXT NOT NULL DEFAULT 'mindlight',
  source_record_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

COMMENT ON TABLE public.nonprofit_aspirations IS
  'Mission Ledger: north-star goals. Optionally bound to a pillar. '
  'retired_at marks the aspiration as historical without losing the row.';

CREATE INDEX IF NOT EXISTS idx_nonprofit_aspirations_org
  ON public.nonprofit_aspirations(nonprofit_id)
  WHERE retired_at IS NULL AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_nonprofit_aspirations_pillar
  ON public.nonprofit_aspirations(pillar_id)
  WHERE pillar_id IS NOT NULL AND retired_at IS NULL AND deleted_at IS NULL;

-- ────────────────────────────────────────────────────────────────────────────
-- 4. nonprofit_voice_profile
--    Single-row-per-org voice fingerprint. Includes do/don't examples that
--    are intentionally *sensitive* — RLS denies volunteer reads.
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nonprofit_voice_profile (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id TEXT NOT NULL UNIQUE REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,
  tone TEXT,
  -- Free-form style notes (length defaults, pronoun choices, etc.).
  style_notes TEXT,
  -- do_examples / dont_examples are jsonb arrays of {label, text, captured_at}.
  -- These can include internal critique of past content; *do not* expose to
  -- the volunteer tier (see policy `voice_profile_select_admin`).
  do_examples JSONB NOT NULL DEFAULT '[]'::jsonb,
  dont_examples JSONB NOT NULL DEFAULT '[]'::jsonb,
  vocabulary_preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_attribution JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  source_system TEXT NOT NULL DEFAULT 'mindlight',
  source_record_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

COMMENT ON TABLE public.nonprofit_voice_profile IS
  'Mission Ledger: per-org voice fingerprint. One row per nonprofit. '
  'do/dont examples can include internal critique of past content; volunteer '
  'access is explicitly denied at the RLS layer (see voice_profile policies).';
COMMENT ON COLUMN public.nonprofit_voice_profile.dont_examples IS
  'Sensitive: may quote past internal/external content the team rejected. '
  'Visible only to admin tier (nonprofit_team_role_tier <= 1).';

-- ────────────────────────────────────────────────────────────────────────────
-- 5. mission_ledger_revisions
--    Append-only revision history across all Ledger tables. Populated by
--    the trigger below; the API treats it as read-only. The policy enforces
--    that even tenant admins cannot INSERT directly — writes must go through
--    the trigger, which runs as SECURITY DEFINER and bypasses RLS.
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.mission_ledger_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,
  -- Which Ledger section the revision belongs to. CHECK constraint so a
  -- typo in the trigger immediately surfaces during migration verify rather
  -- than silently writing junk rows.
  section TEXT NOT NULL CHECK (section IN (
    'mission',
    'pillar',
    'aspiration',
    'voice_profile'
  )),
  entity_id UUID NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('insert', 'update', 'delete')),
  -- Full row snapshots at the moment of write. before_state is NULL for
  -- inserts; after_state is NULL for hard-deletes (rare; soft-delete is the
  -- norm and produces operation='update' with deleted_at set).
  before_state JSONB,
  after_state JSONB,
  -- Free-form reason / changelog message. Optional; filled in by the API on
  -- substantive edits, empty on bootstrap-from-public-data writes.
  reason TEXT,
  actor_id UUID,
  actor_kind TEXT NOT NULL DEFAULT 'user'
    CHECK (actor_kind IN ('user', 'phil', 'bootstrap', 'system')),
  -- Row contract: revisions are append-only, so updated_at/deleted_at are
  -- present for the contract but never mutated by domain code.
  source_system TEXT NOT NULL DEFAULT 'mindlight',
  source_record_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

COMMENT ON TABLE public.mission_ledger_revisions IS
  'Append-only revision history for the Mission Ledger. Populated by the '
  'log_mission_ledger_revision trigger; the API treats this table as read-only '
  '(no INSERT policy exists for app roles). updated_at/deleted_at are present '
  'for row-contract compliance but never mutated by domain code.';

CREATE INDEX IF NOT EXISTS idx_mission_ledger_revisions_recent
  ON public.mission_ledger_revisions(nonprofit_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mission_ledger_revisions_entity
  ON public.mission_ledger_revisions(section, entity_id, created_at DESC);

-- ────────────────────────────────────────────────────────────────────────────
-- 6. phil_suggested_edits
--    Admin queue for Phil-proposed Ledger edits. Boundary clarification:
--    this table is for *Ledger content* suggestions only (mission text,
--    pillar wording, voice example). General Phil write-actions (create a
--    program, send an email) flow through the existing assistantActions
--    approval pattern. See MISSION_LEDGER.md §"Boundary: phil_suggested_edits
--    vs assistantActions" for the full split.
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.phil_suggested_edits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,
  -- Ledger section the suggestion targets. Matches mission_ledger_revisions.section
  -- so consumers can join one against the other if needed.
  section TEXT NOT NULL CHECK (section IN (
    'mission',
    'pillar',
    'aspiration',
    'voice_profile'
  )),
  -- The target row the suggestion would modify. NULL for "create new"
  -- suggestions (e.g., propose adding a fourth pillar).
  entity_id UUID,
  -- Proposed payload. Shape mirrors the target table; the API validates on
  -- apply, not on insert (so Phil can propose drafts even if invalid).
  proposed_payload JSONB NOT NULL,
  rationale TEXT,
  -- Source run that produced the suggestion; used by Phase 2's reinforcement
  -- loop to learn from accept/reject signal.
  source_run_id UUID REFERENCES public.phil_assistant_runs(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected', 'superseded')),
  decided_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  decided_at TIMESTAMPTZ,
  -- When the admin rejects, the reason taxonomy feeds reinforcement learning
  -- (Sprint 2.1). For now it's free-form text.
  decision_reason TEXT,
  source_system TEXT NOT NULL DEFAULT 'mindlight',
  source_record_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

COMMENT ON TABLE public.phil_suggested_edits IS
  'Admin queue for Phil-proposed Ledger edits. Scope is *Ledger content* '
  'only (mission, pillar, aspiration, voice_profile). General Phil write '
  'actions use assistantActions. See MISSION_LEDGER.md §"Boundary: '
  'phil_suggested_edits vs assistantActions".';

CREATE INDEX IF NOT EXISTS idx_phil_suggested_edits_pending
  ON public.phil_suggested_edits(nonprofit_id, created_at DESC)
  WHERE status = 'pending' AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_phil_suggested_edits_section
  ON public.phil_suggested_edits(nonprofit_id, section, status);

-- ────────────────────────────────────────────────────────────────────────────
-- 7. Spine extension: nonprofit_programs.pillar_id
--    Pillar identity belongs on the row, not in the spine JSONB. Spine v2
--    (programSpineV1.ts bump to PROGRAM_SPINE_VERSION=2) carries pillarId as
--    a denormalized read-only cache that source-of-truth-syncs from this FK
--    on every spine rebuild. See MISSION_LEDGER.md §"Program spine ↔ pillar
--    identity contract".
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.nonprofit_programs
  ADD COLUMN IF NOT EXISTS pillar_id UUID
  REFERENCES public.nonprofit_pillars(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.nonprofit_programs.pillar_id IS
  'Strategic pillar this program advances. Source of truth for the pillarId '
  'field on programSpineV1 v2; spine cache is one-way derived from this FK.';

CREATE INDEX IF NOT EXISTS idx_nonprofit_programs_pillar
  ON public.nonprofit_programs(nonprofit_id, pillar_id)
  WHERE pillar_id IS NOT NULL;

-- ────────────────────────────────────────────────────────────────────────────
-- 8. Row Level Security
--
-- Posture follows DATA_CONTRACT.md §"RLS shape (target state)" with two
-- adjustments specific to Sprint 1.1:
--   (a) admin-only writes — _internal.is_member_of_tenant() is true for
--       every team member including volunteers. The Sprint 1.1 spec
--       requires writes to be restricted to admin tier (role_tier <= 1).
--       That predicate is expressed inline; we do not yet have an
--       _internal.is_tenant_admin() helper (tech-debt note for a future
--       sweep).
--   (b) voice_profile reads — volunteer team members are excluded by an
--       explicit role_tier <= 1 check, because do/dont examples are
--       sensitive.
--
-- Donor exclusion is implicit: donors have no nonprofit_team row, so
-- _internal.is_member_of_tenant() returns false. No explicit deny policy
-- is needed (and would over-fire on platform_admin).
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.nonprofit_mission         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nonprofit_pillars         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nonprofit_aspirations     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nonprofit_voice_profile   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mission_ledger_revisions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.phil_suggested_edits      ENABLE ROW LEVEL SECURITY;

-- ── nonprofit_mission ──────────────────────────────────────────────────────

DROP POLICY IF EXISTS nonprofit_mission_select ON public.nonprofit_mission;
CREATE POLICY nonprofit_mission_select ON public.nonprofit_mission
  FOR SELECT
  USING (
    _internal.is_member_of_tenant(nonprofit_id)
    OR _internal.is_platform_admin()
  );

DROP POLICY IF EXISTS nonprofit_mission_insert ON public.nonprofit_mission;
CREATE POLICY nonprofit_mission_insert ON public.nonprofit_mission
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND nt.nonprofit_id = public.nonprofit_mission.nonprofit_id
        AND public.nonprofit_team_role_tier(nt.role) <= 1
    )
    OR _internal.is_platform_admin()
  );

DROP POLICY IF EXISTS nonprofit_mission_update ON public.nonprofit_mission;
CREATE POLICY nonprofit_mission_update ON public.nonprofit_mission
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND nt.nonprofit_id = public.nonprofit_mission.nonprofit_id
        AND public.nonprofit_team_role_tier(nt.role) <= 1
    )
    OR _internal.is_platform_admin()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND nt.nonprofit_id = public.nonprofit_mission.nonprofit_id
        AND public.nonprofit_team_role_tier(nt.role) <= 1
    )
    OR _internal.is_platform_admin()
  );

-- Note: no DELETE policy. Hard delete is prohibited per DATA_CONTRACT.md
-- §"Soft delete contract" — domain code sets deleted_at via the update
-- policy above.

-- ── nonprofit_pillars ──────────────────────────────────────────────────────

DROP POLICY IF EXISTS nonprofit_pillars_select ON public.nonprofit_pillars;
CREATE POLICY nonprofit_pillars_select ON public.nonprofit_pillars
  FOR SELECT
  USING (
    _internal.is_member_of_tenant(nonprofit_id)
    OR _internal.is_platform_admin()
  );

DROP POLICY IF EXISTS nonprofit_pillars_insert ON public.nonprofit_pillars;
CREATE POLICY nonprofit_pillars_insert ON public.nonprofit_pillars
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND nt.nonprofit_id = public.nonprofit_pillars.nonprofit_id
        AND public.nonprofit_team_role_tier(nt.role) <= 1
    )
    OR _internal.is_platform_admin()
  );

DROP POLICY IF EXISTS nonprofit_pillars_update ON public.nonprofit_pillars;
CREATE POLICY nonprofit_pillars_update ON public.nonprofit_pillars
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND nt.nonprofit_id = public.nonprofit_pillars.nonprofit_id
        AND public.nonprofit_team_role_tier(nt.role) <= 1
    )
    OR _internal.is_platform_admin()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND nt.nonprofit_id = public.nonprofit_pillars.nonprofit_id
        AND public.nonprofit_team_role_tier(nt.role) <= 1
    )
    OR _internal.is_platform_admin()
  );

-- ── nonprofit_aspirations ──────────────────────────────────────────────────

DROP POLICY IF EXISTS nonprofit_aspirations_select ON public.nonprofit_aspirations;
CREATE POLICY nonprofit_aspirations_select ON public.nonprofit_aspirations
  FOR SELECT
  USING (
    _internal.is_member_of_tenant(nonprofit_id)
    OR _internal.is_platform_admin()
  );

DROP POLICY IF EXISTS nonprofit_aspirations_insert ON public.nonprofit_aspirations;
CREATE POLICY nonprofit_aspirations_insert ON public.nonprofit_aspirations
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND nt.nonprofit_id = public.nonprofit_aspirations.nonprofit_id
        AND public.nonprofit_team_role_tier(nt.role) <= 1
    )
    OR _internal.is_platform_admin()
  );

DROP POLICY IF EXISTS nonprofit_aspirations_update ON public.nonprofit_aspirations;
CREATE POLICY nonprofit_aspirations_update ON public.nonprofit_aspirations
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND nt.nonprofit_id = public.nonprofit_aspirations.nonprofit_id
        AND public.nonprofit_team_role_tier(nt.role) <= 1
    )
    OR _internal.is_platform_admin()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND nt.nonprofit_id = public.nonprofit_aspirations.nonprofit_id
        AND public.nonprofit_team_role_tier(nt.role) <= 1
    )
    OR _internal.is_platform_admin()
  );

-- ── nonprofit_voice_profile ────────────────────────────────────────────────
-- The voice_profile select policy is *narrower* than the rest: volunteer
-- team members (role_tier 5+) are explicitly excluded because do/dont
-- examples can quote sensitive internal critique. Admin and platform_admin
-- only.

DROP POLICY IF EXISTS voice_profile_select_admin ON public.nonprofit_voice_profile;
CREATE POLICY voice_profile_select_admin ON public.nonprofit_voice_profile
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND nt.nonprofit_id = public.nonprofit_voice_profile.nonprofit_id
        AND public.nonprofit_team_role_tier(nt.role) <= 1
    )
    OR _internal.is_platform_admin()
  );

DROP POLICY IF EXISTS voice_profile_insert_admin ON public.nonprofit_voice_profile;
CREATE POLICY voice_profile_insert_admin ON public.nonprofit_voice_profile
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND nt.nonprofit_id = public.nonprofit_voice_profile.nonprofit_id
        AND public.nonprofit_team_role_tier(nt.role) <= 1
    )
    OR _internal.is_platform_admin()
  );

DROP POLICY IF EXISTS voice_profile_update_admin ON public.nonprofit_voice_profile;
CREATE POLICY voice_profile_update_admin ON public.nonprofit_voice_profile
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND nt.nonprofit_id = public.nonprofit_voice_profile.nonprofit_id
        AND public.nonprofit_team_role_tier(nt.role) <= 1
    )
    OR _internal.is_platform_admin()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND nt.nonprofit_id = public.nonprofit_voice_profile.nonprofit_id
        AND public.nonprofit_team_role_tier(nt.role) <= 1
    )
    OR _internal.is_platform_admin()
  );

-- ── mission_ledger_revisions ───────────────────────────────────────────────
-- Read by team members; never written by app code. The trigger
-- log_mission_ledger_revision() is SECURITY DEFINER and bypasses RLS, so
-- there is no INSERT/UPDATE/DELETE policy — those operations always fail
-- for both anon and authenticated, which is the contract we want.

DROP POLICY IF EXISTS mission_ledger_revisions_select ON public.mission_ledger_revisions;
CREATE POLICY mission_ledger_revisions_select ON public.mission_ledger_revisions
  FOR SELECT
  USING (
    _internal.is_member_of_tenant(nonprofit_id)
    OR _internal.is_platform_admin()
  );

-- ── phil_suggested_edits ───────────────────────────────────────────────────
-- Admins RW. Team (incl. volunteer) reads. Donors implicitly excluded.

DROP POLICY IF EXISTS phil_suggested_edits_select ON public.phil_suggested_edits;
CREATE POLICY phil_suggested_edits_select ON public.phil_suggested_edits
  FOR SELECT
  USING (
    _internal.is_member_of_tenant(nonprofit_id)
    OR _internal.is_platform_admin()
  );

DROP POLICY IF EXISTS phil_suggested_edits_insert ON public.phil_suggested_edits;
CREATE POLICY phil_suggested_edits_insert ON public.phil_suggested_edits
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND nt.nonprofit_id = public.phil_suggested_edits.nonprofit_id
        AND public.nonprofit_team_role_tier(nt.role) <= 1
    )
    OR _internal.is_platform_admin()
  );

DROP POLICY IF EXISTS phil_suggested_edits_update ON public.phil_suggested_edits;
CREATE POLICY phil_suggested_edits_update ON public.phil_suggested_edits
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND nt.nonprofit_id = public.phil_suggested_edits.nonprofit_id
        AND public.nonprofit_team_role_tier(nt.role) <= 1
    )
    OR _internal.is_platform_admin()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid()
        AND nt.nonprofit_id = public.phil_suggested_edits.nonprofit_id
        AND public.nonprofit_team_role_tier(nt.role) <= 1
    )
    OR _internal.is_platform_admin()
  );

-- ────────────────────────────────────────────────────────────────────────────
-- 9. updated_at triggers
--    Using the existing public.update_updated_at_column() function (defined
--    in the baseline). One trigger per editable table.
-- ────────────────────────────────────────────────────────────────────────────

DROP TRIGGER IF EXISTS trg_nonprofit_mission_updated_at ON public.nonprofit_mission;
CREATE TRIGGER trg_nonprofit_mission_updated_at
  BEFORE UPDATE ON public.nonprofit_mission
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_nonprofit_pillars_updated_at ON public.nonprofit_pillars;
CREATE TRIGGER trg_nonprofit_pillars_updated_at
  BEFORE UPDATE ON public.nonprofit_pillars
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_nonprofit_aspirations_updated_at ON public.nonprofit_aspirations;
CREATE TRIGGER trg_nonprofit_aspirations_updated_at
  BEFORE UPDATE ON public.nonprofit_aspirations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_nonprofit_voice_profile_updated_at ON public.nonprofit_voice_profile;
CREATE TRIGGER trg_nonprofit_voice_profile_updated_at
  BEFORE UPDATE ON public.nonprofit_voice_profile
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_phil_suggested_edits_updated_at ON public.phil_suggested_edits;
CREATE TRIGGER trg_phil_suggested_edits_updated_at
  BEFORE UPDATE ON public.phil_suggested_edits
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ────────────────────────────────────────────────────────────────────────────
-- 10. Revision-logging trigger
--     Writes one mission_ledger_revisions row per insert / update / delete
--     on the four content tables. SECURITY DEFINER so it can write the
--     revisions row even when the calling user has no INSERT policy on
--     mission_ledger_revisions (that's the point — only this trigger writes).
--
--     Soft-deletes (UPDATE setting deleted_at) are logged as operation
--     'update', because the row still exists. Hard-delete logs operation
--     'delete'; rare in practice but possible via cascade (parent nonprofit
--     deletion) — capturing it preserves provenance even then.
-- ────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.log_mission_ledger_revision()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_section TEXT;
  v_nonprofit_id TEXT;
  v_entity_id UUID;
  v_actor UUID;
BEGIN
  -- Map table → section label. Kept inline (rather than a lookup table)
  -- because the set is closed and short; the CHECK constraint on
  -- mission_ledger_revisions.section catches typos at write time.
  v_section := CASE TG_TABLE_NAME
    WHEN 'nonprofit_mission' THEN 'mission'
    WHEN 'nonprofit_pillars' THEN 'pillar'
    WHEN 'nonprofit_aspirations' THEN 'aspiration'
    WHEN 'nonprofit_voice_profile' THEN 'voice_profile'
    ELSE NULL
  END;

  -- Should never happen given the explicit triggers below, but if a future
  -- trigger is attached to the wrong table this catches it before writing
  -- a malformed revision row.
  IF v_section IS NULL THEN
    RAISE EXCEPTION 'log_mission_ledger_revision: unknown table %', TG_TABLE_NAME;
  END IF;

  v_nonprofit_id := COALESCE(NEW.nonprofit_id, OLD.nonprofit_id);
  v_entity_id    := COALESCE(NEW.id, OLD.id);
  v_actor        := auth.uid();

  INSERT INTO public.mission_ledger_revisions (
    nonprofit_id,
    section,
    entity_id,
    operation,
    before_state,
    after_state,
    actor_id,
    actor_kind
  ) VALUES (
    v_nonprofit_id,
    v_section,
    v_entity_id,
    lower(TG_OP),
    CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END,
    CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END,
    v_actor,
    CASE WHEN v_actor IS NULL THEN 'system' ELSE 'user' END
  );

  RETURN COALESCE(NEW, OLD);
END;
$$;

COMMENT ON FUNCTION public.log_mission_ledger_revision() IS
  'Writes a mission_ledger_revisions row on every change to the four Ledger '
  'content tables. SECURITY DEFINER so it bypasses RLS — this is the only '
  'write path for mission_ledger_revisions; the table has no INSERT policy.';

DROP TRIGGER IF EXISTS trg_mission_revisions ON public.nonprofit_mission;
CREATE TRIGGER trg_mission_revisions
  AFTER INSERT OR UPDATE OR DELETE ON public.nonprofit_mission
  FOR EACH ROW EXECUTE FUNCTION public.log_mission_ledger_revision();

DROP TRIGGER IF EXISTS trg_pillars_revisions ON public.nonprofit_pillars;
CREATE TRIGGER trg_pillars_revisions
  AFTER INSERT OR UPDATE OR DELETE ON public.nonprofit_pillars
  FOR EACH ROW EXECUTE FUNCTION public.log_mission_ledger_revision();

DROP TRIGGER IF EXISTS trg_aspirations_revisions ON public.nonprofit_aspirations;
CREATE TRIGGER trg_aspirations_revisions
  AFTER INSERT OR UPDATE OR DELETE ON public.nonprofit_aspirations
  FOR EACH ROW EXECUTE FUNCTION public.log_mission_ledger_revision();

DROP TRIGGER IF EXISTS trg_voice_profile_revisions ON public.nonprofit_voice_profile;
CREATE TRIGGER trg_voice_profile_revisions
  AFTER INSERT OR UPDATE OR DELETE ON public.nonprofit_voice_profile
  FOR EACH ROW EXECUTE FUNCTION public.log_mission_ledger_revision();

COMMIT;
