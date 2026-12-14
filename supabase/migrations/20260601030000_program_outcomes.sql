-- Program outcomes: measured outcomes per nonprofit program.
--
-- Purpose:
--   Phil's grant_draft skill cites these when claiming results.
--   Phil's grant_outcome skill writes these when a grant lands.
--   Attested rows (attestation_id IS NOT NULL) are publicly readable so the
--   "Verified by Mind Light" surface can expose them to donors.
--
-- Schema notes (deviations from the literal spec, made to match the
-- existing repo shape):
--   1. nonprofit_id is TEXT, not UUID. public.nonprofits.id is TEXT (see
--      baseline migration line ~5090), and every existing org-scoped table
--      including the Mission Ledger uses TEXT for nonprofit_id. A UUID column
--      would fail the FK type check.
--   2. The "programs" table in this repo is public.nonprofit_programs (id is
--      UUID, nonprofit_id is TEXT). We add the FK against that table with
--      ON DELETE SET NULL per spec.
--   3. RLS mirrors the org-scoped pattern from
--      20260522000000_mission_ledger_foundation.sql:
--      _internal.is_member_of_tenant(nonprofit_id) for member reads/writes
--      with an _internal.is_platform_admin() override. service_role gets a
--      dedicated FOR ALL policy (mirroring 20260601000000_funders.sql).
--   4. Public attested read uses USING (attestation_id IS NOT NULL), matching
--      the verification_attestations_public_select_active shape.

BEGIN;

-- ───────────────────────────────────────────────────────────────────────────
-- 1. Table
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nonprofit_program_outcomes (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id       TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  -- FK to nonprofit_programs (the existing program table in this repo).
  -- SET NULL so retiring a program preserves its historical outcomes.
  program_id         UUID REFERENCES public.nonprofit_programs(id) ON DELETE SET NULL,
  metric_name        TEXT NOT NULL,
  metric_target      NUMERIC,
  metric_achieved    NUMERIC,
  -- Free-form unit string. Examples: 'students', 'meals', 'hours', 'percent'.
  metric_unit        TEXT,
  -- Period the measurement covers. daterange is the right shape because
  -- outcomes are interval-based ("Jan 2026 through Jun 2026 cohort"), not
  -- single timestamps. GIST index below supports range overlap queries.
  measurement_period DATERANGE,
  -- Where this measurement came from: 'admin_entry', 'survey:youthstats',
  -- 'phil:grant_outcome:run_<id>', 'audited:<auditor>', etc. NOT NULL so
  -- every outcome row carries provenance — required for the Verified surface.
  source_attribution TEXT NOT NULL,
  -- Optional link to a signed attestation. When present, the row is publicly
  -- readable via the program_outcomes_public_attested_read policy.
  attestation_id     UUID REFERENCES public.verification_attestations(id) ON DELETE SET NULL,
  notes              TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.nonprofit_program_outcomes IS
  'Measured outcomes per nonprofit program. Cited by Phil grant_draft; '
  'written by Phil grant_outcome. Attested rows (attestation_id IS NOT NULL) '
  'are publicly readable for the Verified by Mind Light surface.';
COMMENT ON COLUMN public.nonprofit_program_outcomes.source_attribution IS
  'Free-form provenance string. Required for every row so donors and Phil '
  'can both trace the measurement back to its origin.';
COMMENT ON COLUMN public.nonprofit_program_outcomes.measurement_period IS
  'Interval the measurement covers (daterange). Query with the && operator '
  'against the GIST index for overlap-style filters.';

-- ───────────────────────────────────────────────────────────────────────────
-- 2. Indexes
-- ───────────────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_program_outcomes_nonprofit_id
  ON public.nonprofit_program_outcomes (nonprofit_id);

CREATE INDEX IF NOT EXISTS idx_program_outcomes_nonprofit_period
  ON public.nonprofit_program_outcomes USING btree (nonprofit_id);

CREATE INDEX IF NOT EXISTS idx_program_outcomes_measurement_period
  ON public.nonprofit_program_outcomes USING gist (measurement_period);

-- ───────────────────────────────────────────────────────────────────────────
-- 3. updated_at trigger (uses the existing helper from baseline)
-- ───────────────────────────────────────────────────────────────────────────

DROP TRIGGER IF EXISTS trg_program_outcomes_updated_at
  ON public.nonprofit_program_outcomes;
CREATE TRIGGER trg_program_outcomes_updated_at
  BEFORE UPDATE ON public.nonprofit_program_outcomes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ───────────────────────────────────────────────────────────────────────────
-- 4. Row Level Security
--
-- Mirrors the mission_ledger pattern:
--   - Member reads/writes via _internal.is_member_of_tenant(nonprofit_id)
--   - Platform admin override via _internal.is_platform_admin()
--   - Public read narrowed to attested rows
--   - service_role gets explicit FOR ALL (matches funders pattern)
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.nonprofit_program_outcomes ENABLE ROW LEVEL SECURITY;

-- Org members read their org's outcomes.
DROP POLICY IF EXISTS program_outcomes_org_read
  ON public.nonprofit_program_outcomes;
CREATE POLICY program_outcomes_org_read
  ON public.nonprofit_program_outcomes
  FOR SELECT
  USING (
    _internal.is_member_of_tenant(nonprofit_id)
    OR _internal.is_platform_admin()
  );

-- Public reads attested outcomes only. This enables the Verified by Mind
-- Light surface to expose verified results without leaking unverified drafts.
DROP POLICY IF EXISTS program_outcomes_public_attested_read
  ON public.nonprofit_program_outcomes;
CREATE POLICY program_outcomes_public_attested_read
  ON public.nonprofit_program_outcomes
  FOR SELECT
  USING (attestation_id IS NOT NULL);

-- Org members write (INSERT / UPDATE / DELETE) within their org.
DROP POLICY IF EXISTS program_outcomes_org_write
  ON public.nonprofit_program_outcomes;
CREATE POLICY program_outcomes_org_write
  ON public.nonprofit_program_outcomes
  FOR ALL
  USING (
    _internal.is_member_of_tenant(nonprofit_id)
    OR _internal.is_platform_admin()
  )
  WITH CHECK (
    _internal.is_member_of_tenant(nonprofit_id)
    OR _internal.is_platform_admin()
  );

-- service_role full access (Edge functions, Phil grant_outcome writer, etc.).
DROP POLICY IF EXISTS program_outcomes_service_all
  ON public.nonprofit_program_outcomes;
CREATE POLICY program_outcomes_service_all
  ON public.nonprofit_program_outcomes
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

COMMIT;

-- end of migration: program_outcomes
