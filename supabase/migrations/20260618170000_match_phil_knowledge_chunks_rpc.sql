-- match_phil_knowledge_chunks: semantic top-k over phil_knowledge_chunks.
-- Cosine similarity through the existing HNSW index (vector_cosine_ops). The aware
-- agent's assist skill calls this via the service-role Edge port; the p_nonprofit_id
-- param does the tenant scoping (mirrors the recency read's explicit .eq). SECURITY
-- INVOKER (no privilege escalation; the caller is service_role). STABLE. search_path
-- pinned (the vector ops live in `extensions`). Additive: a read function, no schema
-- or RLS change to the chunks table.
create or replace function public.match_phil_knowledge_chunks(
  query_embedding vector(1024),
  p_nonprofit_id text,
  match_count integer default 8,
  exclude_source_kind text default 'voice_profile'
)
returns table (
  id uuid,
  content_text text,
  source_kind text,
  chunk_index integer,
  score double precision
)
language sql
stable
security invoker
set search_path = public, extensions, pg_temp
as $$
  select
    c.id,
    c.content_text,
    c.source_kind,
    c.chunk_index,
    (1 - (c.embedding <=> query_embedding))::double precision as score
  from public.phil_knowledge_chunks c
  where c.nonprofit_id = p_nonprofit_id
    and c.deleted_at is null
    and c.source_kind <> exclude_source_kind
    and c.embedding is not null
  order by c.embedding <=> query_embedding
  limit greatest(1, least(coalesce(match_count, 8), 50));
$$;

revoke all on function public.match_phil_knowledge_chunks(vector(1024), text, integer, text) from public;
grant execute on function public.match_phil_knowledge_chunks(vector(1024), text, integer, text) to service_role;

comment on function public.match_phil_knowledge_chunks is 'Semantic top-k cosine search over phil_knowledge_chunks for one nonprofit (Phase 4.4 assist RAG). SECURITY INVOKER, service_role only, tenant-scoped by p_nonprofit_id.';
