-- Auditable eligibility trail for grant applications.
--
-- Why this exists
--   NOFO/RFP intake already runs an eligibility LLM (nofo-parser) against the
--   NOFO text plus the org profile, but today the verdict is disposable: the
--   intake hook writes only a flat match_reasons string[]. The per-criterion
--   reasoning (which criteria pass, which are blockers, which are unknown) and
--   the exact NOFO passage each criterion came from are never persisted, so a
--   human cannot audit WHY the tool said eligible or ineligible. This column
--   makes that reasoning durable and auditable.
--
-- What this column holds
--   eligibility_trail  A single jsonb blob per application:
--                        { version, verdict, analyzed_at, source,
--                          criteria: [{ label, status, reason, citation }] }
--                      where status is 'pass' | 'blocker' | 'unknown' and
--                      citation reuses the existing cited_evidence ref shape
--                      { kind, ref_id, snippet } (nullable per criterion so an
--                      un-citable criterion never gets a fabricated snippet).
--                      Shape is owned by the client/edge normalizer
--                      (src/features/grants/types/eligibilityTrail.ts and the
--                      nofo-parser assembly), not by a DB constraint, matching
--                      the existing loosely-typed jsonb columns on this table
--                      (cited_evidence, question_answers, writing_progress).
--
-- RLS
--   Additive nullable column on an existing table. It inherits the row's
--   existing RLS policies; no new policy is required. Writes run under the user
--   JWT via grantsApi.updateApplication, exactly as match_reasons already does.
--   No backfill: pre-existing rows stay NULL and surface an honest empty state
--   until intake is re-run.

ALTER TABLE public.nonprofit_grant_applications
  ADD COLUMN IF NOT EXISTS eligibility_trail jsonb;

COMMENT ON COLUMN public.nonprofit_grant_applications.eligibility_trail IS
  'Auditable eligibility trail: { version, verdict, analyzed_at, source, criteria:[{label,status,reason,citation}] }. Written by nofo-parser at intake; NULL until analyzed. Shape validated in app/edge, not by constraint.';
