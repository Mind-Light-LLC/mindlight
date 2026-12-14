-- Answer Library supersede / abandon.
--
-- A captured grant answer can be marked not-current so Phil stops treating it
-- as the organisation's present voice. The row stays in nonprofit_knowledge_base,
-- so history remains queryable. Additive only. No RLS change: existing
-- team/capability policies already gate SELECT/UPDATE, and a new nullable
-- column inherits them.
--
-- Retrieval skip lives in the match_knowledge* SECURITY DEFINER RPCs
-- (service_role only). RLS does not apply inside those functions, so without
-- this filter a superseded row that is a better cosine match would steal
-- top-k slots from current answers.

alter table public.nonprofit_knowledge_base
  add column if not exists superseded_at timestamptz;

alter table public.nonprofit_knowledge_base
  add column if not exists supersede_kind text;

comment on column public.nonprofit_knowledge_base.superseded_at is
  'When set, this row is not current. Semantic match RPCs skip it. History listing still returns it.';
comment on column public.nonprofit_knowledge_base.supersede_kind is
  'Why the row is not current: superseded (replaced) or abandoned (practice no longer used). NULL iff superseded_at is NULL.';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'nonprofit_knowledge_base_supersede_chk'
  ) then
    alter table public.nonprofit_knowledge_base
      add constraint nonprofit_knowledge_base_supersede_chk
      check (
        (superseded_at is null and supersede_kind is null)
        or (
          superseded_at is not null
          and supersede_kind in ('superseded', 'abandoned')
        )
      );
  end if;
end $$;

create index if not exists nonprofit_knowledge_base_current_answers_idx
  on public.nonprofit_knowledge_base (nonprofit_id, source_type, created_at desc)
  where superseded_at is null;

-- ── match RPCs skip non-current rows ──────────────────────────────────────
-- Identity, language, and search_path are preserved. The filter is the only
-- change. EXECUTE ACL is re-asserted below so CREATE OR REPLACE cannot widen
-- who can run these SECURITY DEFINER functions.

create or replace function public.match_knowledge(
  query_embedding vector,
  match_threshold double precision,
  match_count integer,
  filter_nonprofit_id text
)
returns table(
  id uuid,
  label text,
  type text,
  category text,
  content text,
  metadata jsonb,
  similarity double precision
)
language sql
stable
security definer
set search_path to 'public', 'extensions'
as $function$
  select kb.id, kb.label, kb.type, kb.category, kb.content, kb.metadata,
    (1 - (kb.embedding <=> query_embedding))::double precision as similarity
  from public.nonprofit_knowledge_base kb
  where kb.embedding is not null
    and kb.nonprofit_id = filter_nonprofit_id
    and kb.superseded_at is null
    and 1 - (kb.embedding <=> query_embedding) > match_threshold
  order by kb.embedding <=> query_embedding
  limit match_count;
$function$;

create or replace function public.match_knowledge_v2(
  query_embedding extensions.vector(1024),
  match_threshold double precision,
  match_count integer,
  filter_nonprofit_id text
)
returns table(
  id uuid,
  label text,
  type text,
  category text,
  content text,
  metadata jsonb,
  similarity double precision
)
language sql
stable
security definer
set search_path to 'public', 'extensions'
as $function$
  select kb.id, kb.label, kb.type, kb.category, kb.content, kb.metadata,
    (1 - (kb.embedding_v3 <=> query_embedding))::double precision as similarity
  from public.nonprofit_knowledge_base kb
  where kb.embedding_v3 is not null
    and kb.nonprofit_id = filter_nonprofit_id
    and kb.superseded_at is null
    and 1 - (kb.embedding_v3 <=> query_embedding) > match_threshold
  order by kb.embedding_v3 <=> query_embedding
  limit match_count;
$function$;

create or replace function public.match_knowledge_base(
  query_embedding vector,
  match_threshold double precision,
  match_count integer,
  filter_nonprofit_id text
)
returns table(id uuid, content text, metadata jsonb, similarity double precision)
language plpgsql
security definer
set search_path to 'public, extensions'
as $function$
begin
  return query
  select
    public.nonprofit_knowledge_base.id,
    public.nonprofit_knowledge_base.content,
    public.nonprofit_knowledge_base.metadata,
    1 - (public.nonprofit_knowledge_base.embedding <=> query_embedding) as similarity
  from public.nonprofit_knowledge_base
  where public.nonprofit_knowledge_base.superseded_at is null
    and 1 - (public.nonprofit_knowledge_base.embedding <=> query_embedding) > match_threshold
    and public.nonprofit_knowledge_base.nonprofit_id = filter_nonprofit_id
  order by public.nonprofit_knowledge_base.embedding <=> query_embedding
  limit match_count;
end;
$function$;

create or replace function public.match_knowledge_base_v2(
  query_embedding extensions.vector(1024),
  match_threshold double precision,
  match_count integer,
  filter_nonprofit_id text
)
returns table(id uuid, content text, metadata jsonb, similarity double precision)
language plpgsql
security definer
set search_path to 'public, extensions'
as $function$
begin
  return query
  select
    public.nonprofit_knowledge_base.id,
    public.nonprofit_knowledge_base.content,
    public.nonprofit_knowledge_base.metadata,
    1 - (public.nonprofit_knowledge_base.embedding_v3 <=> query_embedding) as similarity
  from public.nonprofit_knowledge_base
  where public.nonprofit_knowledge_base.embedding_v3 is not null
    and public.nonprofit_knowledge_base.superseded_at is null
    and 1 - (public.nonprofit_knowledge_base.embedding_v3 <=> query_embedding) > match_threshold
    and public.nonprofit_knowledge_base.nonprofit_id = filter_nonprofit_id
  order by public.nonprofit_knowledge_base.embedding_v3 <=> query_embedding
  limit match_count;
end;
$function$;

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'match_knowledge',
        'match_knowledge_v2',
        'match_knowledge_base',
        'match_knowledge_base_v2'
      )
  loop
    execute format('revoke all on function %s from public', r.sig);
    execute format('revoke execute on function %s from anon, authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;
end $$;
