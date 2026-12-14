-- ANN candidate read for scored memory recall (memory-scale slice).
-- The scored recall pool was the newest 48 rows only, so an old-but-relevant
-- memory outside that window could never be recalled regardless of its
-- relevance score. This RPC serves the vector half of the hybrid pool
-- (recency UNION ann) over the existing HNSW index
-- (idx_phil_memory_entries_embedding_hnsw, cosine), with the SAME
-- recall-usable predicate as the recency read: current (valid_to null),
-- active/approved, unexpired, embedded. Mirrors match_phil_knowledge_chunks.
-- Additive only: no tables, no RLS changes; security invoker (the caller is
-- the membership-gated service client, scope enforced by p_nonprofit_id).

create or replace function public.match_phil_memory_entries(
  query_embedding extensions.vector(1024),
  p_nonprofit_id text,
  match_count integer default 48,
  min_similarity double precision default 0.0
)
returns table (
  id uuid,
  content text,
  pinned boolean,
  observed_at timestamptz,
  created_at timestamptz,
  importance integer,
  embedding extensions.vector(1024),
  similarity double precision
)
language sql
stable
security invoker
set search_path = public, extensions, pg_temp
as $$
  select
    m.id,
    m.content,
    m.pinned,
    m.observed_at,
    m.created_at,
    m.importance::integer,
    m.embedding,
    (1 - (m.embedding <=> query_embedding))::double precision as similarity
  from public.phil_memory_entries m
  where m.nonprofit_id = p_nonprofit_id
    and m.valid_to is null
    and m.status in ('active', 'approved')
    and (m.expires_at is null or m.expires_at > now())
    and m.embedding is not null
    and (1 - (m.embedding <=> query_embedding)) >= min_similarity
  order by m.embedding <=> query_embedding
  limit least(greatest(match_count, 1), 128);
$$;
