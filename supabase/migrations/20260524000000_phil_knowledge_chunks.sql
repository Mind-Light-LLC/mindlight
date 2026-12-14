-- Phil knowledge chunks: pgvector corpus for RAG over Mission Ledger,
-- program rows, and (forward) financial summaries. Sprint 1.3 PR-A
-- (Phase 1, "Phil knows us").
--
-- Spec:        docs/engineering/PHIL_V2_BUILD_PLAN.md §"Sprint 1.3"
-- Contract:    docs/engineering/MISSION_LEDGER.md §5.2
--                "Retrieved context (Sprint 1.3 onward)"
-- Audit:       PROGRESS.md §"Audit-flagged adjustments for later sprints"
--              — Sprint 1.3 splits into PR-A (this migration + indexer +
--              chunks table) and PR-B (envelope evidence enforcement).
-- Rationale:   .stoneforge/prompts/wave-2/sprint-1.3-rag-schema-rationale.md
-- Row shape:   docs/engineering/DATA_CONTRACT.md (enforced by
--              scripts/audit/verify_migrations.mjs)
--
-- What this ships:
--   1. Idempotent guard on the `extensions.vector` extension (already
--      present in the baseline; the CREATE EXTENSION IF NOT EXISTS keeps
--      this migration self-contained for any env that diverges).
--   2. One new table `public.phil_knowledge_chunks` with the warehouse
--      row contract, the per-org domain columns, and a Voyage 1024-dim
--      embedding column.
--   3. HNSW cosine index on the embedding, plus btree indexes for the
--      two hot filters (per-org per-kind, by source row).
--   4. RLS posture aligned with `mission_ledger_revisions`: any team
--      member SELECTs their org's chunks; writes are service-role-only
--      (RLS enabled, no INSERT/UPDATE/DELETE policies for authenticated).
--      The phil-knowledge-indexer Edge function (created in PR-A's code
--      half, not in this migration) holds the service-role key.
--
-- What this migration does NOT ship (out of scope per Sprint 1.3 split):
--   - The phil-knowledge-indexer Edge function. Lands alongside this
--     migration in PR-A's code half but is owned by the Edge agent (A4).
--   - The envelope evidence-required enforcement. That is Sprint 1.3
--     PR-B, behind VITE_PHIL_EVIDENCE_REQUIRED.
--   - Match RPCs (`match_knowledge_chunks(...)`). The indexer writes;
--     the retrieval path will add the SECURITY DEFINER RPC in PR-B or
--     in an integration follow-up. Postponed to keep this migration
--     narrow and reviewable.
--   - Cross-org or anonymized-cohort retrieval. Phase 4 territory; the
--     schema does not preclude it (see MISSION_LEDGER.md §8 open
--     questions #5).
--
-- Apply with: human migration-approval checkpoint (Wave 2).

BEGIN;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. pgvector extension guard
--    The baseline (00000000000000_baseline.sql) already enables
--    "extensions.vector". This guard is defense-in-depth so a future
--    rollback-then-reapply or a freshly cut staging branch cannot land
--    `extensions.vector(1024)` columns before the extension exists.
-- ────────────────────────────────────────────────────────────────────────────

CREATE EXTENSION IF NOT EXISTS "vector" WITH SCHEMA "extensions";

-- ────────────────────────────────────────────────────────────────────────────
-- 2. phil_knowledge_chunks
--
-- Per-org, per-source-row chunked embeddings. One row per (source row,
-- chunk_index). The indexer is the sole writer; readers join back to
-- the source row by (source_kind, source_id).
--
-- source_kind enumerates the Ledger sections we currently embed plus
-- the program spine (`program`) and a forward-compatible
-- `financial_summary` token. The CHECK constraint is closed because
-- adding a new corpus is a deliberate decision that should land with
-- new indexer code; relaxing the constraint is easier than tightening
-- a free-form text column later.
--
-- source_id is a soft pointer (UUID, no cross-table FK) because the
-- target table varies by source_kind. Cross-table polymorphic FKs are
-- not expressible in Postgres without a discriminator column plus
-- per-kind partial FKs, which would balloon the schema for marginal
-- safety. The indexer owns referential cleanup: when a source row is
-- soft-deleted, the indexer re-emits or removes the matching chunks
-- in the same transaction.
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.phil_knowledge_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  -- tenant_id shadows nonprofit_id as a generated column to satisfy the
  -- DATA_CONTRACT.md row contract today and to lock-step with the future
  -- TEXT -> UUID tenant migration at zero write cost. Mirrors the pattern
  -- used by the Sprint 1.1 mission_ledger tables.
  tenant_id TEXT NOT NULL GENERATED ALWAYS AS (nonprofit_id) STORED,

  -- ── Domain: source pointer ───────────────────────────────────────────────
  source_kind TEXT NOT NULL CHECK (source_kind IN (
    'mission',
    'pillar',
    'aspiration',
    'voice_profile',
    'program',
    'financial_summary'
  )),
  -- Soft pointer; nullable to allow "org-wide synthetic" chunks (e.g. a
  -- composed paragraph that has no single source row). The CHECK below
  -- requires non-null source_id for the kinds where it must exist; only
  -- the synthetic-composition kinds (none today; financial_summary will
  -- carry one once that table lands) may omit it.
  source_id UUID,
  CONSTRAINT phil_knowledge_chunks_source_id_required CHECK (
    -- For the Ledger sections + program rows, source_id must be set.
    -- This is the only kind of polymorphic guard the engine gives us
    -- without per-table FKs.
    CASE source_kind
      WHEN 'mission'            THEN source_id IS NOT NULL
      WHEN 'pillar'             THEN source_id IS NOT NULL
      WHEN 'aspiration'         THEN source_id IS NOT NULL
      WHEN 'voice_profile'      THEN source_id IS NOT NULL
      WHEN 'program'            THEN source_id IS NOT NULL
      WHEN 'financial_summary'  THEN TRUE
      ELSE TRUE
    END
  ),

  -- ── Domain: content + embedding ──────────────────────────────────────────
  -- Raw chunk text. Nullable because callers may store an embedding without
  -- the source text (e.g. when content is sensitive and retrieval should
  -- return the source row id rather than the chunk). Default behavior:
  -- store the chunk text so retrieval can render snippets.
  content_text TEXT,

  -- Voyage AI voyage-3 embedding: 1024 dims by default.
  -- See supabase/functions/_shared/voyageTextEmbedding.ts and migration
  -- 20260521150000_voyage_embedding_v3.sql for the platform-wide choice.
  -- This is NOT NULL because a chunk row with no vector is useless — the
  -- indexer rejects empty embeddings before inserting.
  embedding extensions.vector(1024) NOT NULL,

  -- Per-source chunk ordering. 0-indexed by indexer convention. The
  -- (source_kind, source_id, chunk_index) tuple is unique per org so
  -- re-running the indexer for a source row can upsert deterministically.
  chunk_index INTEGER NOT NULL DEFAULT 0,
  -- Best-effort token count from the embedding-time tokenizer. Used by
  -- retrieval-side budget logic; nullable so older rows that pre-date a
  -- tokenizer change do not have to be backfilled.
  tokens INTEGER,
  -- The embedding model identifier at write time (e.g. 'voyage-3',
  -- 'voyage-3-large'). NOT NULL so rebuilding the index after a model
  -- swap can target rows by model, and so retrieval-time mixed-model
  -- comparison is detectable rather than silent.
  embedding_model TEXT NOT NULL,

  -- Free-form metadata: tokenizer version, retrieval-time hints,
  -- citation-pill labels. Treated as additive; consumers tolerate
  -- unknown keys.
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

  -- ── Row contract (DATA_CONTRACT.md §"Row contract") ──────────────────────
  -- Origin of the row itself (which writer emitted it). Distinct from
  -- the source_kind / source_id pair above, which describes the corpus
  -- row this chunk was derived from.
  source_system TEXT NOT NULL DEFAULT 'phil_knowledge_indexer',
  source_record_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Soft-delete: indexer sets deleted_at when the source row is removed
  -- or re-chunked. Read paths filter `WHERE deleted_at IS NULL`.
  deleted_at TIMESTAMPTZ,

  -- Uniqueness guard for upsert. Two chunks with the same (kind, source,
  -- index) for the same org would be a re-index bug; the constraint
  -- surfaces it immediately rather than silently double-inserting. For
  -- financial_summary rows where source_id may be NULL, NULL values are
  -- distinct under NULLS DISTINCT (default) so the constraint does not
  -- collide on multiple null-sourced summaries.
  CONSTRAINT phil_knowledge_chunks_chunk_unique UNIQUE (
    nonprofit_id, source_kind, source_id, chunk_index
  )
);

COMMENT ON TABLE public.phil_knowledge_chunks IS
  'pgvector corpus for Phil RAG. Per-org chunked embeddings of Mission '
  'Ledger rows (mission, pillar, aspiration, voice_profile), program rows, '
  'and (forward) financial summaries. Written by phil-knowledge-indexer '
  '(service-role only); read by Phil retrieval at turn time. See '
  'docs/engineering/MISSION_LEDGER.md §5.2 for the read-path contract.';

COMMENT ON COLUMN public.phil_knowledge_chunks.source_kind IS
  'Closed enum of corpora: mission | pillar | aspiration | voice_profile | '
  'program | financial_summary. Adding a new corpus is a deliberate '
  'schema change that ships with new indexer code.';

COMMENT ON COLUMN public.phil_knowledge_chunks.source_id IS
  'Soft pointer to the source row id (UUID). Polymorphic by source_kind. '
  'No cross-table FK because Postgres lacks polymorphic FK; the indexer '
  'owns referential cleanup (soft-delete chunks when their source row '
  'is deleted). NULL is allowed only for source_kind=financial_summary '
  'so a synthetic org-wide composition can exist without a source row.';

COMMENT ON COLUMN public.phil_knowledge_chunks.embedding IS
  '1024-dim Voyage AI voyage-3 embedding. See '
  'supabase/functions/_shared/voyageTextEmbedding.ts for the writer side '
  'and migration 20260521150000_voyage_embedding_v3.sql for the platform-'
  'wide dimension decision. Cosine distance (vector_cosine_ops) is the '
  'retrieval contract; the HNSW index below matches.';

COMMENT ON COLUMN public.phil_knowledge_chunks.embedding_model IS
  'Identifier of the embedding model at write time (voyage-3, '
  'voyage-3-large, etc.). NOT NULL so rebuilds after a model swap can '
  'filter to outdated rows and so mixed-model retrieval is detectable.';

COMMENT ON COLUMN public.phil_knowledge_chunks.source_system IS
  'Row contract: which writer emitted this row. Defaults to '
  '''phil_knowledge_indexer'' because that is the only writer today; future '
  'backfill or migration scripts can override.';

-- ────────────────────────────────────────────────────────────────────────────
-- 3. Indexes
--
-- Three indexes total:
--   (a) HNSW cosine on the embedding — the retrieval hot path.
--   (b) btree (nonprofit_id, source_kind) for per-org-per-corpus scans
--       (e.g. "rebuild all mission chunks for org X").
--   (c) btree (source_id) for soft-delete cascade ("source row Y was
--       removed; null out matching chunks").
--
-- HNSW parameters (m=16, ef_construction=64) match the project-wide
-- defaults set in migration 20260521150000_voyage_embedding_v3.sql so
-- index build cost and recall behavior are uniform across the platform.
-- IVFFlat was considered and rejected: it would require post-load
-- tuning of `lists`, performs worse on fresh data, and the platform
-- has standardized on HNSW for every other 1024-dim corpus.
-- ────────────────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_phil_knowledge_chunks_embedding_hnsw
  ON public.phil_knowledge_chunks
  USING hnsw (embedding extensions.vector_cosine_ops)
  WITH (m = 16, ef_construction = 64)
  -- Partial: only index live (non-soft-deleted) chunks. Dead chunks
  -- never serve retrieval, so excluding them keeps the index lean.
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_phil_knowledge_chunks_org_kind
  ON public.phil_knowledge_chunks (nonprofit_id, source_kind)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_phil_knowledge_chunks_source
  ON public.phil_knowledge_chunks (source_id)
  WHERE source_id IS NOT NULL AND deleted_at IS NULL;

-- ────────────────────────────────────────────────────────────────────────────
-- 4. Row-Level Security
--
-- Posture mirrors mission_ledger_revisions (Sprint 1.1):
--   - SELECT: any team member of the org or platform_admin.
--   - INSERT/UPDATE/DELETE: no policy. With RLS enabled and no write
--     policy, only service-role (which has BYPASSRLS) can write. The
--     phil-knowledge-indexer Edge function holds the service-role key.
--
-- Why not the four-policy template:
--   The four-policy template (DATA_CONTRACT.md §"RLS shape") opens
--   INSERT to any team member. That is wrong here — chunks are
--   indexer-generated artifacts, not user content. A volunteer should
--   not be able to insert a hand-crafted embedding to poison retrieval.
--   Service-role-only writes (the same posture as verification_*_raw
--   tables in 20260518021358_verification_foundation_v1.sql §11) is
--   the right shape.
--
-- Why team members SELECT (and not admin-only):
--   Retrieval runs on every Phil turn. Restricting SELECT to admin
--   would either force every Phil call through the service role
--   (acceptable for Edge functions but breaks the future browser-side
--   "Inspect This Answer" UI in Sprint 3.3), or require a SECURITY
--   DEFINER retrieval RPC. The latter is the right tool but adds an
--   API hop. Letting any authenticated team member read their own
--   org's chunks is consistent with the way mission_ledger_revisions
--   is exposed today.
--
-- Voice-profile carve-out (Sprint 1.1):
--   Volunteers cannot read nonprofit_voice_profile rows. The retrieval
--   path therefore must not return voice_profile-class chunks to
--   volunteer-role callers. This RLS policy does *not* enforce that
--   carve-out at the chunk level; the retrieval RPC (PR-B or a follow-
--   up) is responsible for filtering by source_kind based on the
--   caller's role. Filtering here would require a per-row join against
--   nonprofit_team on every SELECT, which the planner is unlikely to
--   inline cleanly. See "open questions" in the rationale doc.
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.phil_knowledge_chunks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS phil_knowledge_chunks_select
  ON public.phil_knowledge_chunks;
CREATE POLICY phil_knowledge_chunks_select ON public.phil_knowledge_chunks
  FOR SELECT
  USING (
    _internal.is_member_of_tenant(nonprofit_id)
    OR _internal.is_platform_admin()
  );

-- No INSERT, UPDATE, or DELETE policy. With RLS enabled and no
-- permissive policy, authenticated callers cannot write. service_role
-- bypasses RLS and writes via the phil-knowledge-indexer Edge function.

-- ────────────────────────────────────────────────────────────────────────────
-- 5. updated_at trigger
--    Indexer updates a chunk row when re-embedding a stable source. The
--    standard project trigger keeps updated_at honest for CDC.
-- ────────────────────────────────────────────────────────────────────────────

DROP TRIGGER IF EXISTS trg_phil_knowledge_chunks_updated_at
  ON public.phil_knowledge_chunks;
CREATE TRIGGER trg_phil_knowledge_chunks_updated_at
  BEFORE UPDATE ON public.phil_knowledge_chunks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ────────────────────────────────────────────────────────────────────────────
-- 6. Service-role GRANT (defense-in-depth)
--    Service role already bypasses RLS via BYPASSRLS. The explicit GRANT
--    is documented project practice (see phil_orchestration_runs in
--    20260508123000_phil_orchestration_runs.sql) so future PgBouncer /
--    role configurations cannot accidentally strip the indexer of write
--    access without an explicit code change.
-- ────────────────────────────────────────────────────────────────────────────

GRANT ALL ON TABLE public.phil_knowledge_chunks TO service_role;

COMMIT;
