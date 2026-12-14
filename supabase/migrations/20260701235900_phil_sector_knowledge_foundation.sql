-- Phil sector knowledge foundation: the GLOBAL (platform-curated, cross-org)
-- counterpart to the per-org phil_knowledge_chunks corpus. Holds ingested
-- public-domain and owned-original sector knowledge (grant craft, NOFO patterns,
-- restricted funds, governance, compliance, donor relations, community-center
-- operating realities) so Phil can retrieve and CITE sector facts.
--
-- Design notes:
--   * Sibling tables, not a relaxation of phil_knowledge_chunks: that table is
--     tenant-scoped with a closed source_kind CHECK and org RLS; global content
--     has a different provenance shape (source registry + license class) and a
--     different read posture. Keeping them separate keeps both contracts simple.
--   * Provenance is FIRST-CLASS: every chunk references a phil_sector_sources
--     row carrying publisher, URL, and license class. The cite-or-strip
--     validator resolves a sector citation to (source, document_ref, chunk).
--   * License classes mirror the source catalog
--     (05_DOCUMENTS/Phil_Sector_Corpus_Sources.xlsx): only verbatim-safe classes
--     (public domain, owned original, permitted partner artifacts) may carry
--     ingested text; distill-only sources enter ONLY as owned-original rewrites.
--   * Embeddings: Voyage voyage-3, 1024 dims, matching phil_knowledge_chunks and
--     _shared/voyageTextEmbedding.ts (input_type document at index time).
--   * RLS: enabled, NO policies. Fails closed for anon + authenticated; the Edge
--     retrieval port reads over the service-role client, matching the posture of
--     the playbook in-turn read. Curated platform content, no PII.
--
-- Writer: scripts/tools/sector-corpus/ingest.py (service-role, batch).
-- Reader: match_phil_sector_chunks RPC below (service_role only).

begin;

create table if not exists public.phil_sector_sources (
  id uuid primary key default gen_random_uuid(),
  -- Stable source slug from the catalog, e.g. 'irs-pub-1771'.
  slug text not null unique,
  name text not null,
  publisher text not null,
  url text,
  license_class text not null check (license_class in (
    'public_domain_us_federal',
    'state_publication',
    'creative_commons',
    'owned_original',
    'partner_permitted'
  )),
  ingestion_approach text not null check (ingestion_approach in (
    'verbatim',
    'exemplar',
    'authored'
  )),
  -- Corpus category from the catalog; chunk rows inherit it for filtered search.
  category text not null check (category in (
    'grant_craft',
    'nofo_patterns',
    'restricted_funds',
    'governance',
    'compliance',
    'donor_relations',
    'community_center_realities'
  )),
  -- When the raw document was fetched (null for authored content).
  retrieved_at timestamptz,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.phil_sector_knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.phil_sector_sources(id) on delete cascade,
  -- Denormalized from the source for cheap filtered retrieval.
  category text not null,
  -- Human-readable locator inside the source for citation rendering,
  -- e.g. 'p. 3' or 'Subpart E, 200.403'. Nullable for single-page sources.
  document_ref text,
  content_text text not null,
  embedding extensions.vector(1024) not null,
  chunk_index integer not null default 0,
  tokens integer,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  unique (source_id, chunk_index)
);

-- Semantic search path (mirrors idx on phil_knowledge_chunks).
create index if not exists idx_phil_sector_chunks_embedding
  on public.phil_sector_knowledge_chunks
  using hnsw (embedding extensions.vector_cosine_ops);

create index if not exists idx_phil_sector_chunks_category
  on public.phil_sector_knowledge_chunks (category)
  where deleted_at is null;

create index if not exists idx_phil_sector_chunks_source
  on public.phil_sector_knowledge_chunks (source_id, chunk_index);

alter table public.phil_sector_sources enable row level security;
alter table public.phil_sector_knowledge_chunks enable row level security;
-- No policies on purpose: fails closed for anon and authenticated roles.
-- The Edge retrieval port uses the service-role client (bypasses RLS), the
-- same posture as the grant-playbook in-turn read.

-- match_phil_sector_chunks: semantic top-k over the GLOBAL sector corpus with
-- provenance joined in, so the caller can build a citation without a second
-- read. SECURITY INVOKER, service_role only, STABLE, search_path pinned
-- (mirrors match_phil_knowledge_chunks).
create or replace function public.match_phil_sector_chunks(
  query_embedding vector(1024),
  match_count integer default 6,
  p_category text default null
)
returns table (
  id uuid,
  content_text text,
  category text,
  document_ref text,
  chunk_index integer,
  source_slug text,
  source_name text,
  source_publisher text,
  source_url text,
  license_class text,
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
    c.category,
    c.document_ref,
    c.chunk_index,
    s.slug as source_slug,
    s.name as source_name,
    s.publisher as source_publisher,
    s.url as source_url,
    s.license_class,
    (1 - (c.embedding <=> query_embedding))::double precision as score
  from public.phil_sector_knowledge_chunks c
  join public.phil_sector_sources s on s.id = c.source_id
  where c.deleted_at is null
    and (p_category is null or c.category = p_category)
  order by c.embedding <=> query_embedding
  limit greatest(1, least(coalesce(match_count, 6), 30));
$$;

revoke all on function public.match_phil_sector_chunks(vector(1024), integer, text) from public;
grant execute on function public.match_phil_sector_chunks(vector(1024), integer, text) to service_role;

comment on table public.phil_sector_sources is
  'Registry of curated sector-knowledge sources (publisher, URL, license class). Every sector chunk references one row here so retrieval carries provenance. Platform-curated, no PII, service-role access only.';
comment on table public.phil_sector_knowledge_chunks is
  'Global (cross-org) sector-knowledge chunks with Voyage 1024-dim embeddings. Only verbatim-safe license classes carry ingested text; distill-only sources enter as owned-original rewrites. Service-role access only.';
comment on function public.match_phil_sector_chunks is
  'Semantic top-k cosine search over the global sector corpus with source provenance joined in. SECURITY INVOKER, service_role only, optional category filter.';

commit;
