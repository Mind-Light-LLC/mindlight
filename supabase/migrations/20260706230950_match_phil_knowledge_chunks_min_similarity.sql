-- match_phil_knowledge_chunks: add a min_similarity floor
-- (activate-phil-org-memory-runtime story 3).
--
-- The in-turn search_org_knowledge read tool needs low-relevance chunks dropped at
-- retrieval time (not merely downstream by cite-or-strip), so the RPC gains a
-- `min_similarity` param. The default 0.0 preserves the existing behavior for the
-- assist retrieval port, which keeps calling with four args.
--
-- Postgres treats a changed argument list as a NEW overload rather than a
-- replacement, and keeping both would make every existing 4-arg call ambiguous,
-- so the old signature is dropped explicitly before the 5-arg create.
-- One logical change. SECURITY INVOKER, service_role execute only, tenant-scoped
-- by p_nonprofit_id, exactly as before.

drop function if exists public.match_phil_knowledge_chunks(
  extensions.vector(1024), text, integer, text
);

create or replace function public.match_phil_knowledge_chunks(
  query_embedding vector(1024),
  p_nonprofit_id text,
  match_count integer default 8,
  exclude_source_kind text default 'voice_profile',
  min_similarity double precision default 0.0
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
    and (1 - (c.embedding <=> query_embedding)) >= coalesce(min_similarity, 0.0)
  order by c.embedding <=> query_embedding
  limit greatest(1, least(coalesce(match_count, 8), 50));
$$;

revoke all on function public.match_phil_knowledge_chunks(
  vector(1024), text, integer, text, double precision
) from public;
grant execute on function public.match_phil_knowledge_chunks(
  vector(1024), text, integer, text, double precision
) to service_role;

comment on function public.match_phil_knowledge_chunks is
  'Semantic top-k cosine search over phil_knowledge_chunks for one nonprofit (assist RAG + search_org_knowledge tool). SECURITY INVOKER, service_role only, tenant-scoped by p_nonprofit_id; min_similarity drops low-relevance hits at retrieval.';
