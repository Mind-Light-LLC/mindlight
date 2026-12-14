-- Phil knowledge chunks: allow the new `document` source kind (Wave 2 onboarding).
--
-- Context: the concierge onboarding (Wave 2) generates two documents from an
--   org's public data and indexes them into the RAG corpus
--   (`public.phil_knowledge_chunks`) so Phil can cite them:
--     - Financial Summary  -> reuses the existing `financial_summary` kind.
--     - Programs Overview   -> a new `document` kind (a generated brief that is
--       not a single program row, so it needs its own corpus tag).
--   The nonprofit-onboarding-files Edge function writes these chunks with a
--   NON-UUID `source_record_id` and a NULL `source_id`, exactly the path the
--   `financial_summary` and `directory_profile` kinds already use.
--
-- What this migration ships (additive only; RLS unchanged):
--   1. Extends the `source_kind` CHECK to allow `'document'`.
--   2. Extends the `source_id_required` CHECK so `'document'` permits a NULL
--      `source_id` (its id is a TEXT record id that routes through
--      `source_record_id`).
--
-- What this migration does NOT touch:
--   - RLS policies (member / admin SELECT, service-role-only write) are unchanged.
--   - The unique chunk-identity index is unchanged.
--   - No data is written or migrated; the Edge function fills the corpus.
--
-- Both CHECK swaps are drop-then-add so a re-apply is deterministic.

BEGIN;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. source_kind: add `document` to the closed enum.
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
    'directory_profile',
    'document'
  ));

-- ────────────────────────────────────────────────────────────────────────────
-- 2. source_id_required: `document` allows a NULL source_id.
--
--    A generated onboarding document is keyed on a TEXT record id
--    (`onboarding-programs-overview-<nonprofit_id>`), not a uuid, so the writer
--    routes it through `source_record_id` and leaves `source_id` NULL. The guard
--    must permit NULL for this kind (same as financial_summary / directory_profile).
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
      WHEN 'document'           THEN TRUE
      ELSE TRUE
    END
  );

COMMENT ON COLUMN public.phil_knowledge_chunks.source_kind IS
  'Closed enum of corpora: mission | pillar | aspiration | voice_profile | '
  'program | financial_summary | directory_profile | document. Adding a new '
  'corpus is a deliberate schema change that ships with new indexer / builder '
  'code. document is a generated onboarding brief (Programs Overview) written by '
  'nonprofit-onboarding-files; it may omit source_id (TEXT record ids route '
  'through source_record_id).';

COMMIT;
