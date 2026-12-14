-- 20261201023423_phil_memory_lexical_and_graph_indexes.sql
--
-- Allocated by: npm run migrations:new -- phil_memory_lexical_and_graph_indexes
-- (33 migration directories scanned, 481 versions on disk, version 20261201023423
-- verified FREE in live supabase_migrations.schema_migrations).
--
-- Preflight attestations:
--   .claude/plans/2026-11-30-realm-memory-lexical-index/schema-attestation.md
--   .claude/plans/2026-11-30-realm-memory-lexical-index/security-attestation.md
--
-- WHAT THIS ADDS (additive only, zero destructive statements, no transaction wrapper):
--   1. public.idx_phil_memory_entries_content_fts
--      Partial GIN full-text index on public.phil_memory_entries over
--      pg_catalog.to_tsvector('simple'::regconfig, coalesce(content, ''))
--      for live recall-eligible rows (valid_to is null and status in ('active', 'approved')).
--   2. public.idx_phil_memory_graph_edges_origin
--      Partial btree expression index on public.phil_memory_graph_edges over
--      (nonprofit_id, (coalesce(metadata->>'origin', 'structural'))) where deleted_at is null,
--      supporting governed REALM reconsolidation lookups by edge origin.
--   3. public.match_phil_memory_entries_lexical(text, text, integer, uuid, boolean)
--      Tenant-scoped, visibility-enforcing lexical candidate recall RPC for hybrid
--      memory retrieval (recency + ANN + lexical FTS). Runs SECURITY INVOKER with
--      search_path = '', revoked from PUBLIC, anon, and authenticated, and granted
--      EXECUTE exclusively to service_role, verified in a fail-closed DO block.
--
-- SAFETY POSTURE:
--   * Purely additive: create index if not exists, create or replace function,
--     revoke/grant on the new function, and a read-only catalog assertion DO block.
--   * No tables, columns, triggers, or RLS policies are altered or removed.
--   * No explicit BEGIN or COMMIT so the land applier wraps DDL and ledger insert
--     inside one --single-transaction boundary.
--   * Live phil_memory_entries.importance is smallint; cast explicitly to integer
--     in the SELECT projection to match RETURNS TABLE (mirrors match_phil_memory_entries).
--   * No em dashes. Do not apply from a cell.

-- ---------------------------------------------------------------------------
-- 1. Lexical GIN full-text index on public.phil_memory_entries
-- ---------------------------------------------------------------------------

create index if not exists idx_phil_memory_entries_content_fts
  on public.phil_memory_entries
  using gin (pg_catalog.to_tsvector('simple'::regconfig, coalesce(content, '')))
  where valid_to is null and status in ('active', 'approved');

-- ---------------------------------------------------------------------------
-- 2. Origin lookup index on public.phil_memory_graph_edges
-- ---------------------------------------------------------------------------

create index if not exists idx_phil_memory_graph_edges_origin
  on public.phil_memory_graph_edges (nonprofit_id, (coalesce(metadata->>'origin', 'structural')))
  where deleted_at is null;

-- ---------------------------------------------------------------------------
-- 3. Scoped service-role lexical recall RPC
-- ---------------------------------------------------------------------------

create or replace function public.match_phil_memory_entries_lexical(
  p_nonprofit_id text,
  p_query text,
  p_match_count integer default 24,
  p_profile_id uuid default null,
  p_is_admin boolean default false
)
returns table (
  id uuid,
  content text,
  pinned boolean,
  observed_at timestamptz,
  created_at timestamptz,
  importance integer,
  structured_payload jsonb,
  lexical_rank double precision
)
language sql
stable
security invoker
set search_path = ''
as $fn$
  select
    m.id,
    m.content,
    m.pinned,
    m.observed_at,
    m.created_at,
    m.importance::integer,
    m.structured_payload,
    pg_catalog.ts_rank_cd(
      pg_catalog.to_tsvector('simple'::regconfig, coalesce(m.content, '')),
      pg_catalog.websearch_to_tsquery('simple'::regconfig, p_query)
    )::double precision as lexical_rank
  from public.phil_memory_entries m
  where btrim(coalesce(p_nonprofit_id, '')) <> ''
    and btrim(coalesce(p_query, '')) <> ''
    and m.nonprofit_id = p_nonprofit_id
    and m.valid_to is null
    and m.status in ('active', 'approved')
    and (m.expires_at is null or m.expires_at > now())
    and pg_catalog.to_tsvector('simple'::regconfig, coalesce(m.content, ''))
      @@ pg_catalog.websearch_to_tsquery('simple'::regconfig, p_query)
    and (
      m.visibility = 'team'
      or (m.visibility = 'admins' and coalesce(p_is_admin, false))
      or (
        m.visibility = 'private'
        and (
          (p_profile_id is not null and m.profile_id = p_profile_id)
          or (m.profile_id is null and coalesce(p_is_admin, false))
        )
      )
    )
  order by lexical_rank desc, m.pinned desc, m.observed_at desc nulls last
  limit least(greatest(coalesce(p_match_count, 24), 1), 128);
$fn$;

comment on function public.match_phil_memory_entries_lexical(text, text, integer, uuid, boolean) is
  'Scoped lexical full-text candidate recall over public.phil_memory_entries for one nonprofit, enforcing active/approved lifecycle, expiry, and team/admins/private visibility tiers. SECURITY INVOKER, service_role only.';

-- ---------------------------------------------------------------------------
-- 4. Born-open revokes and fail-closed ACL assertion
-- ---------------------------------------------------------------------------

revoke all on function public.match_phil_memory_entries_lexical(text, text, integer, uuid, boolean)
  from public, anon, authenticated, service_role;

grant execute on function public.match_phil_memory_entries_lexical(text, text, integer, uuid, boolean)
  to service_role;

do $$
declare
  v_fn oid := to_regprocedure('public.match_phil_memory_entries_lexical(text, text, integer, uuid, boolean)');
begin
  if v_fn is null then
    raise exception 'match_phil_memory_entries_lexical: function signature missing after create';
  end if;

  if to_regclass('public.idx_phil_memory_entries_content_fts') is null then
    raise exception 'idx_phil_memory_entries_content_fts: index missing after create';
  end if;

  if to_regclass('public.idx_phil_memory_graph_edges_origin') is null then
    raise exception 'idx_phil_memory_graph_edges_origin: index missing after create';
  end if;

  if (select p.prosecdef from pg_proc p where p.oid = v_fn) then
    raise exception 'match_phil_memory_entries_lexical: expected SECURITY INVOKER (prosecdef = false)';
  end if;

  if exists (
    select 1
      from pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     where p.oid = v_fn
       and a.privilege_type = 'EXECUTE'
       and (
         a.grantee = 0
         or a.grantee in ('anon'::regrole::oid, 'authenticated'::regrole::oid)
       )
  ) then
    raise exception 'match_phil_memory_entries_lexical: proacl grants EXECUTE to PUBLIC, anon, or authenticated';
  end if;

  if has_function_privilege('anon', v_fn, 'EXECUTE') then
    raise exception 'match_phil_memory_entries_lexical: anon holds EXECUTE';
  end if;

  if has_function_privilege('authenticated', v_fn, 'EXECUTE') then
    raise exception 'match_phil_memory_entries_lexical: authenticated holds EXECUTE';
  end if;

  if not has_function_privilege('service_role', v_fn, 'EXECUTE') then
    raise exception 'match_phil_memory_entries_lexical: service_role lacks EXECUTE';
  end if;
end
$$;
