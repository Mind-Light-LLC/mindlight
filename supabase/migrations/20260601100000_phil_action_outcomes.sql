-- Phil action outcomes: the Wave 0 keystone of the continual learning loop.
--
-- Purpose
--   Until a Phil-drafted action's realized outcome is recorded, every
--   downstream loop (Bayesian update, drift, governance corpus,
--   self-improvement) infers from history it already had and never validates
--   whether Phil was right. This migration adds the first-class, append-only,
--   provenance-carrying outcome event plus the verification-weighted feedback
--   row so the loop can validate predictions against reality.
--
--   phil_action_outcomes  is the GENERAL Phil-action outcome event. It does NOT
--                         replace public.nonprofit_program_outcomes (the
--                         per-program measurement table from
--                         20260601030000_program_outcomes.sql); the two are
--                         complementary.
--   phil_prediction_feedback  stores the predicted-vs-actual divergence and a
--                         verification-weighted learning_weight produced by the
--                         predicted-vs-actual grader.
--
-- PII boundary (asserted)
--   Neither table holds donor PII. No donor emails, no payment intents, no
--   names. Only metrics, aggregates, JSON snapshots of a prediction/actual,
--   provenance attribution, and references (run_id, work_item_id). The
--   recorded_by column is an actor label ('system', a service name), never an
--   email or a person.
--
-- Schema notes (deviations from the literal story, made to match the live
-- repo shape; the same calls 20260601030000_program_outcomes.sql made)
--   1. nonprofit_id is TEXT, not UUID. public.nonprofits.id is TEXT and every
--      org-scoped table uses TEXT for nonprofit_id. A UUID column would fail the
--      FK type check.
--   2. run_id and work_item_id are UUID (the referenced PKs are UUID), with
--      ON DELETE SET NULL so an outcome event survives run / work-item cleanup.
--      Outcome rows are append-only history; they must not vanish when a run is
--      pruned.
--   3. RLS mirrors the org-scoped pattern from
--      20260601030000_program_outcomes.sql:
--      _internal.is_member_of_tenant(nonprofit_id) for member SELECT with an
--      _internal.is_platform_admin() override, plus a dedicated service_role
--      FOR ALL policy. There is NO authenticated write policy: these are system
--      writes from the phil-outcome-recorder Edge function only. Browser writes
--      are forbidden and fail closed under default-deny.
--   4. Row contract (scripts/audit/verify_migrations.mjs) wants
--      tenant_id / updated_at / deleted_at on new public tables. Both tables are
--      append-only event / feedback streams scoped by nonprofit_id text,
--      identical in shape to the already-allowlisted nonprofit_program_outcomes
--      and phil_llm_calls. They are allowlisted in
--      scripts/audit/row_contract_allowlist.json with append-only
--      justifications.
--
-- Timestamp rationale
--   The latest existing migration is 20260601090000_grants_program_fk.sql.
--   20260601100000 keeps the future-dated chain monotonic and sorts after it.
--
-- ESCALATE-CLASS: new RLS tables on nonprofit-scoped data plus a system write
-- path. Build and verify on a branch only. The human signs off the deploy at
-- the wave gate. Do NOT apply to any remote here.

BEGIN;

-- ───────────────────────────────────────────────────────────────────────────
-- 1. phil_action_outcomes (append-only outcome event; a row is an event)
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.phil_action_outcomes (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id       TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  -- The Phil run that drafted the action. SET NULL so the outcome event
  -- survives run cleanup (append-only history).
  run_id             UUID REFERENCES public.phil_assistant_runs(id) ON DELETE SET NULL,
  -- The governance work item that gated the write. SET NULL on cleanup; the
  -- recorder REQUIRES an executed work item at write time (no model-loop write
  -- without a work item), but the historical event survives later pruning.
  work_item_id       UUID REFERENCES public.phil_work_items(id) ON DELETE SET NULL,
  -- The kind of action whose outcome this is (e.g. 'grant_outcome',
  -- 'program_update'). Free-form to stay forward-compatible with new skills.
  action_kind        TEXT NOT NULL,
  -- The stored prediction snapshot at draft time (what Phil expected).
  predicted          JSONB,
  -- The realized actual (what happened). Never raw donor PII; aggregates only.
  actual             JSONB,
  -- Verification ladder level (provenance contract L0..L4). L0 is the floor.
  verification_level TEXT NOT NULL
    CHECK (verification_level IN ('L0', 'L1', 'L2', 'L3', 'L4')),
  -- The full SourceAttribution record (provenance four-tuple plus evidence and
  -- the derived level). Required: every outcome event carries provenance.
  source_attribution JSONB NOT NULL,
  -- Period the outcome covers (e.g. '2026-Q1'). Free-form text per the story.
  measurement_period TEXT,
  recorded_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Actor label only. 'system' by default, or a service name. NEVER an email
  -- or a person (PII boundary above).
  recorded_by        TEXT NOT NULL DEFAULT 'system'
);

COMMENT ON TABLE public.phil_action_outcomes IS
  'Append-only first-class outcome event for an executed Phil-drafted action. '
  'A row is an event; never updated in place. Written ONLY by the '
  'phil-outcome-recorder Edge function (service role) after the governance '
  'work item has executed. Holds NO donor PII: metrics, JSON snapshots, '
  'provenance, and references only.';
COMMENT ON COLUMN public.phil_action_outcomes.source_attribution IS
  'SourceAttribution record (provenance contract). Required so the loop can '
  'trace and weight every outcome by its verification level.';
COMMENT ON COLUMN public.phil_action_outcomes.recorded_by IS
  'Actor label only (system / service name). Never an email or person. PII-free.';

-- Idempotency key: a repeat record for the same (run_id, action_kind,
-- measurement_period) must not double-insert. Partial unique index because
-- run_id can be NULL for runless outcomes (those are not deduplicated here).
-- coalesce on measurement_period so NULL and '' collapse to one logical key.
CREATE UNIQUE INDEX IF NOT EXISTS uq_phil_action_outcomes_idem
  ON public.phil_action_outcomes (run_id, action_kind, COALESCE(measurement_period, ''))
  WHERE run_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_phil_action_outcomes_nonprofit_recorded
  ON public.phil_action_outcomes (nonprofit_id, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_phil_action_outcomes_run
  ON public.phil_action_outcomes (run_id);

-- ───────────────────────────────────────────────────────────────────────────
-- 2. phil_prediction_feedback (verification-weighted divergence row)
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.phil_prediction_feedback (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- The outcome event this feedback grades. CASCADE: feedback is meaningless
  -- without its outcome.
  outcome_id         UUID NOT NULL REFERENCES public.phil_action_outcomes(id) ON DELETE CASCADE,
  nonprofit_id       TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  run_id             UUID REFERENCES public.phil_assistant_runs(id) ON DELETE SET NULL,
  predicted_value    JSONB,
  actual_value       JSONB,
  -- Typed divergence: { kind, magnitude, signed_error, normalized_error?, note? }.
  -- The grader never invents a number the prediction / actual did not supply.
  divergence         JSONB NOT NULL,
  verification_level TEXT NOT NULL
    CHECK (verification_level IN ('L0', 'L1', 'L2', 'L3', 'L4')),
  -- Verification-weighted learning signal. Monotonic in verification_level.
  -- L0 (self-attested) is near-zero so the loop does not compound noise from
  -- self-attestation; L2 (cross-source) is the trusted floor. Encoded and unit
  -- tested in _shared/philOutcome/grader.ts.
  learning_weight    NUMERIC NOT NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.phil_prediction_feedback IS
  'Predicted-vs-actual divergence for one outcome event, with a '
  'verification-weighted learning_weight. Written ONLY by the '
  'phil-outcome-recorder Edge function (service role). Holds NO donor PII.';
COMMENT ON COLUMN public.phil_prediction_feedback.learning_weight IS
  'Monotonic in verification_level. L0 near-zero (no compounding of '
  'self-attested noise); L2 the trusted floor. See _shared/philOutcome/grader.ts.';

CREATE INDEX IF NOT EXISTS idx_phil_prediction_feedback_outcome
  ON public.phil_prediction_feedback (outcome_id);

CREATE INDEX IF NOT EXISTS idx_phil_prediction_feedback_nonprofit_created
  ON public.phil_prediction_feedback (nonprofit_id, created_at DESC);

-- ───────────────────────────────────────────────────────────────────────────
-- 3. Row Level Security
--
-- Mirrors 20260601030000_program_outcomes.sql:
--   - Member SELECT via _internal.is_member_of_tenant(nonprofit_id)
--   - Platform admin override via _internal.is_platform_admin()
--   - service_role gets a dedicated FOR ALL (the recorder's write path)
--   - NO authenticated write policy: browser / model-loop writes are forbidden
--     and fail closed under default-deny. System writes go through the
--     phil-outcome-recorder Edge function with the service role only.
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.phil_action_outcomes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS phil_action_outcomes_org_read
  ON public.phil_action_outcomes;
CREATE POLICY phil_action_outcomes_org_read
  ON public.phil_action_outcomes
  FOR SELECT
  USING (
    _internal.is_member_of_tenant(nonprofit_id)
    OR _internal.is_platform_admin()
  );

DROP POLICY IF EXISTS phil_action_outcomes_service_all
  ON public.phil_action_outcomes;
CREATE POLICY phil_action_outcomes_service_all
  ON public.phil_action_outcomes
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

ALTER TABLE public.phil_prediction_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS phil_prediction_feedback_org_read
  ON public.phil_prediction_feedback;
CREATE POLICY phil_prediction_feedback_org_read
  ON public.phil_prediction_feedback
  FOR SELECT
  USING (
    _internal.is_member_of_tenant(nonprofit_id)
    OR _internal.is_platform_admin()
  );

DROP POLICY IF EXISTS phil_prediction_feedback_service_all
  ON public.phil_prediction_feedback;
CREATE POLICY phil_prediction_feedback_service_all
  ON public.phil_prediction_feedback
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

COMMIT;

-- end of migration: phil_action_outcomes
