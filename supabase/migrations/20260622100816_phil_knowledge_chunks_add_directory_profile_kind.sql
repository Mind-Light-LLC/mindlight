-- Phil knowledge chunks: allow the new `directory_profile` source kind.
--
-- Story:    .claude/plans/2026-06-22-phil-grounding-corpus-ingestion
-- Spec:     .claude/plans/2026-06-22-phil-grounding-corpus-ingestion/spec.md
-- Context:  docs/engineering/PHIL_EVIDENCE_CONTRACT.md
--
-- Why this migration exists:
--   The RAG corpus (`public.phil_knowledge_chunks`) is fed by the
--   phil-knowledge-indexer adapters. The original table (migration
--   20260524000000) closed `source_kind` to the Mission Ledger sections plus
--   program + financial_summary, because adding a corpus is a deliberate
--   decision that should land with new indexer code. This slice adds exactly
--   one new corpus, `directory_profile`, sourced from the PUBLIC `nonprofits`
--   columns scout already populates, so scouted orgs that have no Mission
--   Ledger rows still get a small, factual, cited corpus.
--
-- What this migration ships (additive only; RLS unchanged):
--   1. Extends the `source_kind` CHECK to allow `'directory_profile'`.
--   2. Extends the `source_id_required` CHECK so `'directory_profile'` permits
--      a NULL `source_id` (a scouted org id is a TEXT id that routes through
--      `source_record_id`, exactly the financial_summary path the writer
--      already uses).
--
-- What this migration does NOT touch:
--   - RLS policies (member/admin SELECT, service-role-only write) are unchanged.
--   - The unique chunk-identity index is unchanged.
--   - No data is written or migrated; the indexer fills the corpus separately.
--
-- Both CHECK swaps are drop-then-add so a re-apply is deterministic. A CHECK is
-- a single named constraint, so this is the safe way to relax it in place.

BEGIN;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. source_kind: add `directory_profile` to the closed enum.
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.phil_knowledge_chunks
  DROP CONSTRAINT IF EXISTS phil_knowledge_chunks_source_kind_check;

ALTER TABLE public.phil_knowledge_chunks
  ADD CONSTRAINT phil_knowledge_chunks_source_kind_check CHECK (source_kind IN (
    'mission',
    'pillar',
    'aspiration',
    'voice_profile',
    'program',
    'financial_summary',
    'directory_profile'
  ));

-- ────────────────────────────────────────────────────────────────────────────
-- 2. source_id_required: `directory_profile` allows a NULL source_id.
--
--    A directory profile row is keyed on the org id (a TEXT `nonprofits.id`),
--    which is not uuid-shaped for many scouted rows. The writer routes a
--    non-uuid id through `source_record_id` and leaves `source_id` NULL, so the
--    guard must permit NULL for this kind (same as financial_summary). The
--    Ledger sections + program rows still require a non-null uuid source_id.
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.phil_knowledge_chunks
  DROP CONSTRAINT IF EXISTS phil_knowledge_chunks_source_id_required;

ALTER TABLE public.phil_knowledge_chunks
  ADD CONSTRAINT phil_knowledge_chunks_source_id_required CHECK (
    CASE source_kind
      WHEN 'mission'            THEN source_id IS NOT NULL
      WHEN 'pillar'             THEN source_id IS NOT NULL
      WHEN 'aspiration'         THEN source_id IS NOT NULL
      WHEN 'voice_profile'      THEN source_id IS NOT NULL
      WHEN 'program'            THEN source_id IS NOT NULL
      WHEN 'financial_summary'  THEN TRUE
      WHEN 'directory_profile'  THEN TRUE
      ELSE TRUE
    END
  );

COMMENT ON COLUMN public.phil_knowledge_chunks.source_kind IS
  'Closed enum of corpora: mission | pillar | aspiration | voice_profile | '
  'program | financial_summary | directory_profile. Adding a new corpus is a '
  'deliberate schema change that ships with new indexer code. directory_profile '
  'is sourced from PUBLIC nonprofits columns (name, mission_statement, '
  'description, issue, solution, category, ntee_code) for orgs with no Mission '
  'Ledger; it may omit source_id (TEXT org ids route through source_record_id).';

COMMIT;
