-- PROVENANCE NOTE (2026-07-13): restored to main under the PRODUCTION history
-- version. This migration was authored on branch codex/grants-ia-shell as
-- 20260704120000_grant_allocations_coverage_backbone.sql (PR #414, closed
-- unmerged, branch since deleted) and applied to production on 2026-07-05,
-- recorded as history version 20260705010036. Re-added verbatim from commit
-- a57fbcae (one em dash in a comment replaced with a hyphen) so the local
-- migration set matches the remote ledger. The schema below is already live
-- in prod; do not re-apply by hand.

-- Grant to Program Coverage backbone (Programs Wave A, View 2).
--
-- Ships the allocations schema that Coverage was deferred behind (see project
-- memory project_programs_wave_a). Coverage's core relationship (which grant
-- dollars fund which program, for what period, under what cost restrictions,
-- and which expenditures actually land inside that envelope) had no backing
-- table, so the view could only render honest "no approved allocation found"
-- empty states. This migration adds the missing schema, RLS, and validation
-- helpers. NO UI here; the Coverage view is a follow-on.
--
-- Scope (migration-first, additive only):
--   1. public.grant_allocations           -- the grant -> program bridge.
--   2. financial_transactions              -- +allocation_id, +allowability_status.
--   3. nonprofit_grants                    -- structured restriction fields
--                                             (project period, allowed cost
--                                             categories, reporting requirements).
--   4. Validation helpers                  -- window-overlap + category-allowed
--                                             checks, an approval-gate trigger,
--                                             per-transaction allowability, and a
--                                             coverage rollup view.
--
-- Conventions (match the finance backbone, 20260629194636):
--   - nonprofit_id is TEXT (public.nonprofits.id is TEXT); program/grant/site FKs
--     target uuid PKs.
--   - RLS mirrors program_outcomes / finance backbone exactly: member read/write
--     via _internal.is_member_of_tenant(nonprofit_id) with an
--     _internal.is_platform_admin() override, plus a dedicated service_role
--     FOR ALL policy. Org-internal funding data; fails closed, no anon read.
--   - NUMERIC(14,2) for money. update_updated_at_column() trigger for updated_at.
--   - Helper functions run SECURITY INVOKER with SET search_path = '' so the
--     caller's RLS on the base tables applies (no cross-tenant leak).
--
-- Idempotent + forward-only. Additive only (one new table, new nullable columns,
-- new functions/trigger/view). No destructive alter. Does NOT touch
-- public.nonprofits, so the prevent_mass_delete / tr_audit_nonprofits triggers
-- are not on this path.

BEGIN;

-- ───────────────────────────────────────────────────────────────────────────
-- 1. nonprofit_grants: structured restriction fields
--    Free-text extracted_data already exists; these are the structured columns
--    the allocation validators read. Additive, all nullable (existing grants
--    predate structured restrictions and stay valid).
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.nonprofit_grants
  ADD COLUMN IF NOT EXISTS project_period_start   DATE,
  ADD COLUMN IF NOT EXISTS project_period_end     DATE,
  -- The award's allowable cost categories. NULL / empty array = unrestricted
  -- (no category restriction on the award), which the category validator treats
  -- as "everything allowed".
  ADD COLUMN IF NOT EXISTS allowed_cost_categories TEXT[],
  -- Structured reporting obligations, e.g.
  -- [{"kind":"financial","due":"2026-12-31","cadence":"quarterly"}].
  ADD COLUMN IF NOT EXISTS reporting_requirements  JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.nonprofit_grants.project_period_start IS
  'Award project/budget period start. Allocation windows must overlap this range.';
COMMENT ON COLUMN public.nonprofit_grants.allowed_cost_categories IS
  'Allowable cost categories for this award. NULL or empty = unrestricted.';
COMMENT ON COLUMN public.nonprofit_grants.reporting_requirements IS
  'Structured reporting obligations (array of objects). Consumed by the Coverage view.';

-- ───────────────────────────────────────────────────────────────────────────
-- 2. grant_allocations: the grant -> program bridge
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.grant_allocations (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id      TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  -- The funding source and the funded program. Both required: an allocation with
  -- no grant or no program is not a coverage link. CASCADE because the row is
  -- meaningless once either side is gone.
  grant_id          UUID NOT NULL REFERENCES public.nonprofit_grants(id) ON DELETE CASCADE,
  program_id        UUID NOT NULL REFERENCES public.nonprofit_programs(id) ON DELETE CASCADE,

  -- Optional narrowing of the allocation to a specific site or service.
  -- site_id is a real FK (nonprofit_locations = a nonprofit's sites/branches).
  -- service_ref is free-form: there is no program_services table yet (a known
  -- Wave A gap), so this holds a service identifier/label until one exists.
  site_id           UUID REFERENCES public.nonprofit_locations(id) ON DELETE SET NULL,
  service_ref       TEXT,

  allocated_amount  NUMERIC(14,2) NOT NULL DEFAULT 0
                      CHECK (allocated_amount >= 0),

  -- The allocation's effective window. Nullable = open-ended on that side.
  time_window_start DATE,
  time_window_end   DATE,

  -- Primary cost category plus an optional multi-category set. cost_category is
  -- the headline; cost_categories carries the full set when an allocation spans
  -- several. The category validator checks the union of both against the grant.
  cost_category     TEXT,
  cost_categories   TEXT[],

  -- Why this allocation is restricted the way it is (e.g. "NOFO Section IV.2",
  -- "board-designated"). Free-text; provenance detail lives in evidence/provenance.
  restriction_basis TEXT,

  status            TEXT NOT NULL DEFAULT 'proposed'
                      CHECK (status IN ('proposed', 'approved', 'active', 'closed', 'rejected')),

  approved_by       UUID,
  approved_at       TIMESTAMPTZ,

  -- evidence: supporting citations/attachments backing the allocation decision
  --           (mirrors the eligibilityTrail citation shape).
  -- provenance: how the row was produced (source, model, importer, actor).
  evidence          JSONB NOT NULL DEFAULT '{}'::jsonb,
  provenance        JSONB NOT NULL DEFAULT '{}'::jsonb,

  created_by        UUID,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- When both bounds are set the window must be well-formed.
  CONSTRAINT grant_allocations_window_order_check
    CHECK (
      time_window_start IS NULL
      OR time_window_end IS NULL
      OR time_window_end >= time_window_start
    )
);

COMMENT ON TABLE public.grant_allocations IS
  'Grant -> program funding bridge for Programs Wave A Coverage. One row = a slice '
  'of a grant assigned to a program (optionally a site/service) for a time window '
  'and cost category set. Proposed vs approved is carried by status.';

CREATE INDEX IF NOT EXISTS idx_grant_allocations_nonprofit_id
  ON public.grant_allocations (nonprofit_id);
CREATE INDEX IF NOT EXISTS idx_grant_allocations_grant_id
  ON public.grant_allocations (grant_id);
CREATE INDEX IF NOT EXISTS idx_grant_allocations_program_id
  ON public.grant_allocations (program_id);
CREATE INDEX IF NOT EXISTS idx_grant_allocations_status
  ON public.grant_allocations (nonprofit_id, status);

DROP TRIGGER IF EXISTS trg_grant_allocations_updated_at ON public.grant_allocations;
CREATE TRIGGER trg_grant_allocations_updated_at
  BEFORE UPDATE ON public.grant_allocations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ───────────────────────────────────────────────────────────────────────────
-- 3. financial_transactions: allocation link + allowability verdict
--    grant_id/program_id already exist on this table; this adds the allocation
--    join and a stored allowability verdict (computed by the helper below,
--    written by the follow-on API - left NULL = not yet evaluated).
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.financial_transactions
  ADD COLUMN IF NOT EXISTS allocation_id UUID
    REFERENCES public.grant_allocations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS allowability_status TEXT
    CHECK (allowability_status IN ('allowed', 'not_allowed', 'needs_review'));

CREATE INDEX IF NOT EXISTS idx_financial_transactions_allocation_id
  ON public.financial_transactions (allocation_id);

COMMENT ON COLUMN public.financial_transactions.allowability_status IS
  'Whether this expenditure is allowable against its linked allocation '
  '(allowed / not_allowed / needs_review). NULL = not yet evaluated. '
  'Compute with public.grant_expenditure_allowability(id).';

-- ───────────────────────────────────────────────────────────────────────────
-- 4a. Validation helper: does an allocation window overlap the grant project
--     period AND the program activity period?
--     NULL bounds are open (a null start = "since forever", null end = "until
--     forever"). Returns FALSE only when there is a provable non-overlap.
-- ───────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.grant_allocation_window_valid(p_allocation_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    -- Overlap with the grant project period.
    (
      a.time_window_start IS NULL OR g.project_period_end IS NULL
      OR a.time_window_start <= g.project_period_end
    )
    AND (
      a.time_window_end IS NULL OR g.project_period_start IS NULL
      OR a.time_window_end >= g.project_period_start
    )
    -- Overlap with the program activity period. nonprofit_programs has a
    -- start_date but no end (programs are open-ended), so the only provable
    -- non-overlap is an allocation that ends before the program begins.
    AND (
      a.time_window_end IS NULL OR p.start_date IS NULL
      OR a.time_window_end >= p.start_date
    )
  FROM public.grant_allocations a
  JOIN public.nonprofit_grants   g ON g.id = a.grant_id
  JOIN public.nonprofit_programs p ON p.id = a.program_id
  WHERE a.id = p_allocation_id;
$$;

COMMENT ON FUNCTION public.grant_allocation_window_valid(UUID) IS
  'TRUE if the allocation time window overlaps both the grant project period and '
  'the program activity period. NULL bounds are treated as open. NULL result = '
  'allocation not found / not visible under caller RLS.';

-- ───────────────────────────────────────────────────────────────────────────
-- 4b. Validation helper: are the allocation''s cost categories permitted by the
--     grant''s allowed_cost_categories? NULL/empty allowlist = unrestricted.
-- ───────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.grant_allocation_category_allowed(p_allocation_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    CASE
      -- No restriction on the award: anything is allowed.
      WHEN g.allowed_cost_categories IS NULL
        OR cardinality(g.allowed_cost_categories) = 0 THEN TRUE
      ELSE
        -- The union of the allocation''s primary + multi categories must be a
        -- subset of the grant''s allowlist. An allocation with no category set
        -- (empty union) is trivially a subset -> allowed.
        (
          ARRAY(
            SELECT DISTINCT c
            FROM unnest(
              COALESCE(a.cost_categories, ARRAY[]::text[])
              || CASE WHEN a.cost_category IS NULL THEN ARRAY[]::text[]
                      ELSE ARRAY[a.cost_category] END
            ) AS c
            WHERE c IS NOT NULL AND btrim(c) <> ''
          ) <@ g.allowed_cost_categories
        )
    END
  FROM public.grant_allocations a
  JOIN public.nonprofit_grants  g ON g.id = a.grant_id
  WHERE a.id = p_allocation_id;
$$;

COMMENT ON FUNCTION public.grant_allocation_category_allowed(UUID) IS
  'TRUE if the allocation cost categories are a subset of the grant allowed_cost_categories. '
  'NULL/empty allowlist = unrestricted (TRUE).';

-- ───────────────────────────────────────────────────────────────────────────
-- 4c. Structured validation report (both checks + reasons) for the follow-on UI.
-- ───────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.validate_grant_allocation(p_allocation_id UUID)
RETURNS TABLE (
  is_valid        BOOLEAN,
  window_valid    BOOLEAN,
  category_valid  BOOLEAN,
  reasons         TEXT[]
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH checks AS (
    SELECT
      public.grant_allocation_window_valid(p_allocation_id)   AS w,
      public.grant_allocation_category_allowed(p_allocation_id) AS c
  )
  SELECT
    COALESCE(w, FALSE) AND COALESCE(c, FALSE) AS is_valid,
    w AS window_valid,
    c AS category_valid,
    ARRAY(
      SELECT r FROM (
        SELECT CASE WHEN w IS DISTINCT FROM TRUE
                    THEN 'allocation window does not overlap the grant project period and/or program activity period'
               END AS r
        UNION ALL
        SELECT CASE WHEN c IS DISTINCT FROM TRUE
                    THEN 'allocation cost category is not permitted by the grant restrictions'
               END
      ) reasons WHERE r IS NOT NULL
    ) AS reasons
  FROM checks;
$$;

COMMENT ON FUNCTION public.validate_grant_allocation(UUID) IS
  'Structured validation report for a grant allocation: window overlap, category '
  'allowability, combined verdict, and human-readable failure reasons.';

-- ───────────────────────────────────────────────────────────────────────────
-- 4d. Approval gate. Anyone may PROPOSE any allocation (draft/exploratory), but
--     an allocation cannot be APPROVED or made ACTIVE unless it is valid. This
--     enforces the rules at the governance boundary that matters without
--     blocking work-in-progress drafts. rejected/closed/proposed are unguarded.
-- ───────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.enforce_grant_allocation_approval()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_window   BOOLEAN;
  v_category BOOLEAN;
BEGIN
  IF NEW.status IN ('approved', 'active') THEN
    v_window   := public.grant_allocation_window_valid(NEW.id);
    v_category := public.grant_allocation_category_allowed(NEW.id);

    IF v_window IS DISTINCT FROM TRUE THEN
      RAISE EXCEPTION
        'grant_allocations: cannot set status=% for allocation % - time window does not overlap grant project period and/or program activity period',
        NEW.status, NEW.id
        USING ERRCODE = 'check_violation';
    END IF;

    IF v_category IS DISTINCT FROM TRUE THEN
      RAISE EXCEPTION
        'grant_allocations: cannot set status=% for allocation % - cost category not permitted by grant restrictions',
        NEW.status, NEW.id
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- AFTER trigger: NEW.id is populated on INSERT and the row is visible to the
-- helper SELECTs (which the BEFORE variant would not be for a fresh INSERT).
-- Constraint triggers do not accept the UPDATE OF column list, so this fires on
-- every insert/update; the function itself no-ops unless status is approved/active.
DROP TRIGGER IF EXISTS trg_grant_allocations_approval_gate ON public.grant_allocations;
CREATE CONSTRAINT TRIGGER trg_grant_allocations_approval_gate
  AFTER INSERT OR UPDATE ON public.grant_allocations
  DEFERRABLE INITIALLY IMMEDIATE
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_grant_allocation_approval();

-- ───────────────────────────────────────────────────────────────────────────
-- 4e. Per-expenditure allowability. An expense "counts as covered" only when it
--     falls inside its allocation''s window AND its category is one the
--     allocation carries (and, transitively, one the grant allows). Returns the
--     verdict for financial_transactions.allowability_status.
-- ───────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.grant_expenditure_allowability(p_txn_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT CASE
    -- No allocation link: nothing to judge against.
    WHEN a.id IS NULL THEN 'needs_review'
    -- Inside the window and category permitted by the allocation.
    WHEN (
      (a.time_window_start IS NULL OR ft.transaction_date >= a.time_window_start)
      AND (a.time_window_end IS NULL OR ft.transaction_date <= a.time_window_end)
    )
    AND (
      -- Allocation with no category set does not constrain by category.
      (a.cost_category IS NULL AND (a.cost_categories IS NULL OR cardinality(a.cost_categories) = 0))
      OR ft.category IS NULL
      OR ft.category = a.cost_category
      OR (a.cost_categories IS NOT NULL AND ft.category = ANY (a.cost_categories))
    )
    -- ...and the allocation itself is a permitted category under the grant.
    AND public.grant_allocation_category_allowed(a.id) IS TRUE
      THEN 'allowed'
    ELSE 'not_allowed'
  END
  FROM public.financial_transactions ft
  LEFT JOIN public.grant_allocations a ON a.id = ft.allocation_id
  WHERE ft.id = p_txn_id;
$$;

COMMENT ON FUNCTION public.grant_expenditure_allowability(UUID) IS
  'Allowability verdict (allowed / not_allowed / needs_review) for a transaction '
  'against its linked allocation: inside window + permitted category. '
  'needs_review when no allocation is linked.';

-- ───────────────────────────────────────────────────────────────────────────
-- 4f. Coverage rollup view for the follow-on UI. Per allocation: allocated
--     amount vs covered spend (expenses inside window+category), plus validity
--     flags so the UI can render proposed vs approved and valid vs invalid
--     distinctly. security_invoker so the caller''s RLS on every base table
--     applies.
-- ───────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE VIEW public.v_grant_allocation_coverage
  WITH (security_invoker = on) AS
SELECT
  a.id                AS allocation_id,
  a.nonprofit_id,
  a.grant_id,
  g.grant_name,
  a.program_id,
  p.name              AS program_name,
  a.status,
  a.allocated_amount,
  a.time_window_start,
  a.time_window_end,
  a.cost_category,
  a.cost_categories,
  public.grant_allocation_window_valid(a.id)   AS window_valid,
  public.grant_allocation_category_allowed(a.id) AS category_valid,
  COALESCE((
    SELECT SUM(ft.amount)
    FROM public.financial_transactions ft
    WHERE ft.allocation_id = a.id
      AND ft.transaction_type = 'expense'
      AND public.grant_expenditure_allowability(ft.id) = 'allowed'
  ), 0)               AS covered_spend
FROM public.grant_allocations a
JOIN public.nonprofit_grants   g ON g.id = a.grant_id
JOIN public.nonprofit_programs p ON p.id = a.program_id;

COMMENT ON VIEW public.v_grant_allocation_coverage IS
  'Per-allocation coverage rollup for Programs Wave A View 2: allocated vs '
  'covered spend, plus window/category validity flags. Read-only; RLS-scoped '
  'via security_invoker on the base tables.';

-- ───────────────────────────────────────────────────────────────────────────
-- 5. Row Level Security (mirrors finance backbone; fails closed, no anon read)
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.grant_allocations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS grant_allocations_org_read ON public.grant_allocations;
CREATE POLICY grant_allocations_org_read ON public.grant_allocations
  FOR SELECT USING (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin());

DROP POLICY IF EXISTS grant_allocations_org_write ON public.grant_allocations;
CREATE POLICY grant_allocations_org_write ON public.grant_allocations
  FOR ALL USING (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin())
  WITH CHECK (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin());

DROP POLICY IF EXISTS grant_allocations_service_all ON public.grant_allocations;
CREATE POLICY grant_allocations_service_all ON public.grant_allocations
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ───────────────────────────────────────────────────────────────────────────
-- 6. Function grants. security_invoker helpers: authenticated + service_role,
--    never anon (org-internal funding data).
-- ───────────────────────────────────────────────────────────────────────────

REVOKE ALL ON FUNCTION public.grant_allocation_window_valid(UUID)     FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.grant_allocation_category_allowed(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.validate_grant_allocation(UUID)         FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.grant_expenditure_allowability(UUID)    FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.grant_allocation_window_valid(UUID)     TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.grant_allocation_category_allowed(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.validate_grant_allocation(UUID)         TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.grant_expenditure_allowability(UUID)    TO authenticated, service_role;

COMMIT;

-- end of migration: grant_allocations_coverage_backbone
