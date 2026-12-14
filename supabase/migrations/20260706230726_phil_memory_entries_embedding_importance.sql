-- phil_memory_entries: embedding + importance columns for scored recall
-- (activate-phil-org-memory-runtime story 1).
--
-- Adds the two ranking signals scored retrieval needs on the memory substrate:
--   - embedding vector(1024): voyage-3 vector of `content`, matching the
--     phil_knowledge_chunks corpus dimension; NULL until the capture path or the
--     phil-memory-embedding-backfill function populates it. A NULL embedding row
--     still recalls via the recency tail (it is never dropped for lacking a vector).
--   - embedding_model text: the true model id that produced the vector (stamped
--     from resolveVoyageModel, mirroring phil_knowledge_chunks.embedding_model).
--   - importance smallint 1..10 (higher = more durable). NULL means not-yet-scored
--     (a visible gap, matching provided_or_inferred's honesty posture); existing
--     rows are backfilled to the neutral midpoint 5 so old memories never rank
--     last purely for predating the scorer.
--
-- Additive columns on an existing RLS-enabled table: RLS and policies unchanged.
-- Idempotent. One logical change.

alter table public.phil_memory_entries
  add column if not exists embedding extensions.vector(1024);

alter table public.phil_memory_entries
  add column if not exists embedding_model text;

alter table public.phil_memory_entries
  add column if not exists importance smallint;

-- importance is 1..10; NULL allowed (not-yet-scored).
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'phil_memory_entries_importance_check'
      and conrelid = 'public.phil_memory_entries'::regclass
  ) then
    alter table public.phil_memory_entries
      add constraint phil_memory_entries_importance_check
      check (importance is null or (importance >= 1 and importance <= 10));
  end if;
end $$;

-- Neutral-midpoint backfill so legacy rows carry a comparable importance signal.
update public.phil_memory_entries
set importance = 5
where importance is null;

-- HNSW cosine index over live, embedded rows only (keeps the index lean; mirrors
-- idx_phil_knowledge_chunks HNSW posture: m = 16, ef_construction = 64).
create index if not exists idx_phil_memory_entries_embedding_hnsw
  on public.phil_memory_entries
  using hnsw (embedding extensions.vector_cosine_ops)
  with (m = 16, ef_construction = 64)
  where embedding is not null and valid_to is null;

-- Recall-path btree: the flat candidate read filters nonprofit_id + current +
-- usable status and orders pinned-then-recency.
create index if not exists idx_phil_memory_entries_recall
  on public.phil_memory_entries (nonprofit_id, pinned desc, observed_at desc)
  where valid_to is null and status in ('active', 'approved');

comment on column public.phil_memory_entries.embedding is
  'voyage-3 (1024-dim) vector of content for scored recall relevance. NULL = not yet embedded; the row still recalls via the recency tail.';
comment on column public.phil_memory_entries.embedding_model is
  'The embedding model id that produced `embedding` (resolveVoyageModel), mirroring phil_knowledge_chunks.embedding_model.';
comment on column public.phil_memory_entries.importance is
  'Durability/importance score 1..10 assigned at write time by the capture extractor; NULL = not yet scored; legacy rows backfilled to 5.';
