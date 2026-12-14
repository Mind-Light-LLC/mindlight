-- Build-plan 4.3: phil_memory_graph_edges, the rebuildable memory-graph projection.
-- Spec: docs/engineering/MEMORY_ARCHITECTURE.md section 4 (the graph is a REBUILDABLE CACHE,
-- re-derivable from the durable `content`, NEVER a source of truth), section 2/3 (the assertion
-- model), section 10 decision 1 (GRAPH SPINE NOW) and the Phase-4 build sequence (4.3).
--
-- ONE ROW = one directed structural edge between two durable memory records (a phil_memory_entries
-- assertion or a nonprofit_field_facts winner), STRUCTURALLY derived (no LLM this slice). The graph
-- is the explicit entity/relation projection over the durable assertions; multi-hop recall walks
-- 1-hop neighbors of the flat-recalled memory nodes.
--
-- REBUILDABLE CACHE / FULL-REBUILD LIFECYCLE (read this before touching the columns): this table is
-- a projection, NOT a source of truth. Its real lifecycle is FULL REBUILD per org: the projection
-- builder reads an org's current durable records, derives the edge set deterministically, and
-- UPSERTS it (replacing the org's prior edges). It carries the data-contract row columns
-- (tenant_id / deleted_at) ONLY so the row-contract gate (scripts/audit/verify_migrations.mjs) and
-- the warehouse CDC treat it uniformly; deleted_at is NOT the lifecycle here and stays NULL in
-- normal operation (the builder deletes-and-reinserts, it does not soft-delete). On any durable-data
-- change or a derivation-rule change, the org's edges are rebuilt from the durable `content`; nothing
-- is lost because the meaning lives in the assertions, not here.
--
-- SCORE-INTEGRITY: edges are derived ONLY from structural facts (shared field_key, supersession
-- chains, shared provenance source, shared program/grant subject) and a fixed [0,1] structural
-- weight. NEVER from tier, payment, or partnership. There is no ranking-by-plan anywhere in the
-- derivation or this store.
--
-- ADDITIVE / NET-NEW table. Idempotent (create table if not exists, do-guarded constraints, create
-- index if not exists, drop-then-create policy). RLS ON, DEFAULT-DENY, mirroring nonprofit_field_facts:
-- members of the nonprofit may READ; there is NO anon read (this is org data, not public) and NO
-- app-role write policy (the projection is rebuilt server-side via the service-role / Edge client,
-- which bypasses RLS; app roles never hand-write edges). The tenant key is nonprofit_id (text),
-- matching the rest of the org-owned schema; tenant_id is the generated row-contract shadow.

begin;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. Table
-- ────────────────────────────────────────────────────────────────────────────

create table if not exists public.phil_memory_graph_edges (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  -- Row-contract tenant key. Shadows nonprofit_id (text) at zero write cost; becomes the authoritative
  -- key after the planned uuid tenant migration. Same pattern as nonprofit_field_facts + the Mission
  -- Ledger tables.
  tenant_id text not null generated always as (nonprofit_id) stored,

  -- The directed edge endpoints. Each endpoint is a durable record addressed by (kind, id):
  --   'memory_entry' = a phil_memory_entries row id; 'field_fact' = a nonprofit_field_facts row id.
  -- Kept as (kind, id) rather than a hard FK because the endpoints live in two different durable
  -- tables; referential integrity is upheld by the full-rebuild (it only ever derives edges between
  -- records it just read live), and the cascade on nonprofit_id drops an org's edges with the org.
  src_kind text not null,
  src_id uuid not null,
  dst_kind text not null,
  dst_id uuid not null,

  -- The structural relation this edge encodes. Closed set (CHECK below):
  --   'same_field'  = both records resolve / describe the same normalized field_key / subject field.
  --   'supersedes'  = src supersedes dst (phil_memory_entries.supersedes_id or field-fact
  --                   superseded_by chains). Directed src -> dst (newer -> older).
  --   'same_source' = both records share a provenance source / source_record_id.
  --   'co_subject'  = both records reference the same program / grant id in their structured payload.
  edge_type text not null,

  -- Structural confidence of the edge in [0,1]. A fixed per-edge-type weight set by the deriver
  -- (e.g. supersedes is a hard structural link = 1; co_subject a looser association < 1). It is a
  -- structural signal ONLY; it is NEVER derived from tier / payment / partner.
  weight numeric not null default 1,

  -- Bounded structural detail the deriver attaches (e.g. the shared field_key, the shared source, the
  -- shared subject id). Used for debugging + future fused-retrieval weighting; never holds PII.
  metadata jsonb not null default '{}'::jsonb,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Present for row-contract compliance ONLY. The real lifecycle is full-rebuild (delete + reinsert
  -- the org's edge set), NOT soft-delete; deleted_at stays NULL in normal operation. See the table
  -- comment and the row-contract note above.
  deleted_at timestamptz
);

comment on table public.phil_memory_graph_edges is
  'Rebuildable memory-graph projection (build-plan 4.3). One row = one directed STRUCTURAL edge between '
  'two durable memory records (phil_memory_entries assertion or nonprofit_field_facts winner), derived '
  'structurally with no LLM. The explicit entity/relation projection over the durable assertions '
  '(MEMORY_ARCHITECTURE.md section 4: a REBUILDABLE CACHE, re-derivable from durable content, never a '
  'source of truth). Lifecycle is FULL REBUILD per org (derive + upsert, replacing the org edge set), '
  'NOT soft-delete (deleted_at present only for the row contract, stays NULL). Edges derive ONLY from '
  'structural facts (shared field_key, supersession chains, shared source, shared subject); weight is a '
  'fixed structural [0,1] signal; NEVER tier/payment/partner. RLS: members read, no anon, service-role / '
  'Edge writes only.';

comment on column public.phil_memory_graph_edges.src_kind is
  'Source endpoint table: ''memory_entry'' (phil_memory_entries) or ''field_fact'' (nonprofit_field_facts).';
comment on column public.phil_memory_graph_edges.dst_kind is
  'Destination endpoint table: ''memory_entry'' (phil_memory_entries) or ''field_fact'' (nonprofit_field_facts).';
comment on column public.phil_memory_graph_edges.edge_type is
  'The structural relation: same_field | supersedes (src newer -> dst older) | same_source | co_subject. '
  'Closed set; derived structurally, no LLM.';
comment on column public.phil_memory_graph_edges.weight is
  'Structural confidence in [0,1]. A fixed per-edge-type weight set by the deriver. Structural signal '
  'ONLY; NEVER derived from tier/payment/partner.';
comment on column public.phil_memory_graph_edges.deleted_at is
  'Present for row-contract compliance only. The lifecycle is full-rebuild (delete + reinsert the org edge '
  'set), not soft-delete; this stays NULL in normal operation.';

-- ────────────────────────────────────────────────────────────────────────────
-- 2. Constraints (do-guarded so the migration is idempotent)
-- ────────────────────────────────────────────────────────────────────────────

-- src_kind is one of the two durable endpoint tables.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'phil_memory_graph_edges_src_kind_check'
      and conrelid = 'public.phil_memory_graph_edges'::regclass
  ) then
    alter table public.phil_memory_graph_edges
      add constraint phil_memory_graph_edges_src_kind_check
      check (src_kind in ('memory_entry', 'field_fact'));
  end if;
end$$;

-- dst_kind is one of the two durable endpoint tables.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'phil_memory_graph_edges_dst_kind_check'
      and conrelid = 'public.phil_memory_graph_edges'::regclass
  ) then
    alter table public.phil_memory_graph_edges
      add constraint phil_memory_graph_edges_dst_kind_check
      check (dst_kind in ('memory_entry', 'field_fact'));
  end if;
end$$;

-- edge_type is on the closed structural-relation set.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'phil_memory_graph_edges_edge_type_check'
      and conrelid = 'public.phil_memory_graph_edges'::regclass
  ) then
    alter table public.phil_memory_graph_edges
      add constraint phil_memory_graph_edges_edge_type_check
      check (edge_type in ('same_field', 'supersedes', 'same_source', 'co_subject'));
  end if;
end$$;

-- weight is a structural confidence in [0,1].
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'phil_memory_graph_edges_weight_range_check'
      and conrelid = 'public.phil_memory_graph_edges'::regclass
  ) then
    alter table public.phil_memory_graph_edges
      add constraint phil_memory_graph_edges_weight_range_check
      check (weight >= 0 and weight <= 1);
  end if;
end$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 3. Indexes
-- ────────────────────────────────────────────────────────────────────────────

-- The projection invariant: one row per directed (endpoints + relation) within an org. A rebuild
-- UPSERTS on this key so re-running the deriver replaces, never duplicates, the org edge set.
create unique index if not exists uq_phil_memory_graph_edges_edge
  on public.phil_memory_graph_edges (nonprofit_id, src_kind, src_id, dst_kind, dst_id, edge_type);

-- Neighbor lookup: fetch the 1-hop out-edges of a given source node within an org (the multi-hop
-- recall read). Covers the (nonprofit_id, src_kind, src_id) prefix.
create index if not exists idx_phil_memory_graph_edges_src
  on public.phil_memory_graph_edges (nonprofit_id, src_kind, src_id);

-- ────────────────────────────────────────────────────────────────────────────
-- 4. updated_at trigger (reuses the baseline function)
-- ────────────────────────────────────────────────────────────────────────────

drop trigger if exists trg_phil_memory_graph_edges_updated_at on public.phil_memory_graph_edges;
create trigger trg_phil_memory_graph_edges_updated_at
  before update on public.phil_memory_graph_edges
  for each row execute function public.update_updated_at_column();

-- ────────────────────────────────────────────────────────────────────────────
-- 5. Row Level Security: DEFAULT-DENY.
--
-- Posture mirrors nonprofit_field_facts (build-plan 4.2):
--   - READ  : team members of the nonprofit (and platform_admin). No anon read; this is org-derived
--             data, not public, and it projects over sensitive assertions, so it never gets a
--             permissive anon SELECT.
--   - WRITE : no INSERT / UPDATE / DELETE policy for app roles. The projection is rebuilt server-side
--             (service-role / Edge), which bypasses RLS. App roles (anon, authenticated) therefore
--             cannot write edges directly, which is the contract we want: a graph edge is only ever
--             written by the projection builder, never hand-set from the browser client.
-- Donor / non-member exclusion is implicit: no nonprofit_team row -> is_member_of_tenant() is false.
-- ────────────────────────────────────────────────────────────────────────────

alter table public.phil_memory_graph_edges enable row level security;

drop policy if exists phil_memory_graph_edges_select on public.phil_memory_graph_edges;
create policy phil_memory_graph_edges_select on public.phil_memory_graph_edges
  for select
  using (
    _internal.is_member_of_tenant(nonprofit_id)
    or _internal.is_platform_admin()
  );

-- No INSERT / UPDATE / DELETE policy: writes are service-role / Edge only (the projection rebuild
-- path). This is intentional default-deny for app roles; see the table comment and section 5 above.

commit;
