-- org_artifacts: the general document spine.
--
-- An artifact is a ProseMirror/TipTap document TREE, not a string. Every
-- capability the artifact program needs is downstream of that: provenance
-- becomes a mark on a range rather than a footnote in prose, so a citation
-- survives editing, invalidates when the text under it changes, and renders to
-- docx / pdf / html from one source.
--
-- WHY A NEW TABLE RATHER THAN GENERALIZING public.program_artifacts.
--
-- That table is the closest existing thing and its column vocabulary is
-- deliberately copied here (content jsonb, version, parent_*_id,
-- lifecycle_state, visibility, published_at, source_system/source_record_id,
-- soft delete) so a later consolidation is mechanical rather than a redesign.
-- It was NOT generalized in place because `program_id` is NOT NULL with eight
-- consumers across src/ and supabase/functions/, and widening it would mean
-- editing live program-workspace code from an unrelated cell.
--
-- STORAGE SHAPE, and why versions are not copies-per-save.
--
-- `org_artifacts.doc` is the CURRENT document and is updated in place by
-- autosave. `org_artifact_versions` holds immutable snapshots taken only at
-- meaningful checkpoints (generated, approved, published, or an explicit
-- "save version"). Snapshotting per keystroke would make storage O(edits) for
-- a history nobody reads; this makes it O(checkpoints).
--
-- CITATION INDEXING, and the one thing not to misread.
--
-- `citation_refs` is GENERATED ALWAYS, so it cannot drift from `doc` the way a
-- trigger-maintained column can. It answers "which artifacts cite this evidence
-- row" through a GIN containment probe instead of scanning every document.
--
-- It contains DUPLICATES by construction: the `$.**` accessor visits both the
-- marks array and its elements, so one citation appears more than once. That is
-- harmless for `@>` containment, which is its only purpose, and de-duplicating
-- would require a subquery, which Postgres forbids in a generation expression
-- (verified 2026-08-17: "cannot use subquery in column generation expression").
-- Do NOT read jsonb_array_length(citation_refs) as a citation count. The count
-- comes from walking the doc, in citationMarks.ts.
--
-- Staleness is deliberately NOT a column. A citation is intact when the hash in
-- its mark still matches the text it covers, which is derived state; storing it
-- would create a field that can lie about the document sitting next to it.

create table if not exists public.org_artifacts (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null,
  tenant_id text,

  -- What kind of document this is ("board-report", "minutes"). Open text, not an
  -- enum: artifact kinds are template-defined and orgs add their own, so a CHECK
  -- here would mean a migration every time somebody writes a new template.
  kind text not null,
  title text not null default 'Untitled',

  -- The ProseMirror document. `{"type":"doc","content":[]}` is a valid empty doc.
  doc jsonb not null default '{"type":"doc","content":[]}'::jsonb,

  -- Membership index over the citation marks inside `doc`. See the header.
  citation_refs jsonb generated always as (
    jsonb_path_query_array(doc, '$.**.marks[*] ? (@.type == "citation").attrs.ref')
  ) stored,

  lifecycle_state text not null default 'draft'
    check (lifecycle_state in ('draft', 'in_review', 'approved', 'published', 'archived')),
  visibility text not null default 'internal'
    check (visibility in ('internal', 'shared', 'public')),

  -- Provenance of the document itself: which skill drafted it, and the Phil run
  -- that produced it, so a generated artifact is traceable to its turn.
  skill_slug text,
  phil_run_id uuid,

  -- Template lineage. Fork-on-edit: an org's copy points at what it forked from,
  -- so a system template can be improved without clobbering a customized fork.
  template_slug text,
  parent_artifact_id uuid references public.org_artifacts (id) on delete set null,

  version integer not null default 1,
  published_at timestamptz,
  created_by uuid,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on column public.org_artifacts.doc is
  'ProseMirror document tree. Citations are marks of type "citation" carrying '
  '{ref, h}; staleness is derived by comparing h to a hash of the covered text.';
comment on column public.org_artifacts.citation_refs is
  'GENERATED membership index for GIN containment. Contains duplicates by '
  'construction; never read as a count.';

create table if not exists public.org_artifact_versions (
  id uuid primary key default gen_random_uuid(),
  artifact_id uuid not null references public.org_artifacts (id) on delete cascade,
  nonprofit_id text not null,
  version integer not null,
  doc jsonb not null,
  -- Why this snapshot exists, so history reads as a narrative rather than a pile.
  reason text not null default 'checkpoint'
    check (reason in ('generated', 'checkpoint', 'approved', 'published', 'restored')),
  created_by uuid,
  tenant_id text,
  created_at timestamptz not null default now(),
  -- updated_at and deleted_at are carried for the row contract (RLS, soft delete,
  -- audit, warehouse CDC all assume every public.* row has them; see
  -- docs/engineering/DATA_CONTRACT.md). They do NOT weaken immutability: a
  -- snapshot has no UPDATE and no DELETE policy, so nothing reachable through
  -- the API can move either one. Immutability is enforced by the policies, which
  -- is where it belongs; a missing column is a weak way to express a guarantee.
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (artifact_id, version)
);

-- Bring an already-created instance into line with the columns above. Written as
-- separate idempotent ALTERs rather than by dropping and recreating: this file
-- had already been applied when the row-contract gate flagged the omission, and
-- a drop is the wrong shape for a file that may ever meet real rows later.
alter table public.org_artifact_versions add column if not exists tenant_id text;
alter table public.org_artifact_versions add column if not exists updated_at timestamptz not null default now();
alter table public.org_artifact_versions add column if not exists deleted_at timestamptz;

-- The list query: one org's artifacts of one kind, newest first, excluding
-- deleted. Partial so the index does not carry soft-deleted rows.
create index if not exists org_artifacts_org_kind_updated_idx
  on public.org_artifacts (nonprofit_id, kind, updated_at desc)
  where deleted_at is null;

-- "Which artifacts cite this evidence row." jsonb_path_ops is the smaller and
-- faster operator class, and containment is the only operator used here.
create index if not exists org_artifacts_citation_refs_idx
  on public.org_artifacts using gin (citation_refs jsonb_path_ops);

create index if not exists org_artifacts_parent_idx
  on public.org_artifacts (parent_artifact_id)
  where parent_artifact_id is not null;

create index if not exists org_artifact_versions_artifact_idx
  on public.org_artifact_versions (artifact_id, version desc);

-- Each policy is preceded by a drop: Postgres has no `create policy if not
-- exists`, and without it re-running this file errors instead of no-opping,
-- which breaks the from-scratch rebuild that replays every migration. Safe
-- here because these tables are new and carry no `_norm` merged copies; on a
-- normalized table, recreating a source policy name is inert (see
-- .claude/rules/security-truth.md).
-- ---------------------------------------------------------------------------
-- RLS. Default deny, org membership via nonprofit_team, matching the pattern in
-- 20260811153115_file_ingest_extractions.
--
-- `(select auth.uid())` rather than a bare `auth.uid()` is deliberate: the
-- scalar subquery is evaluated once as an InitPlan instead of once per row.
-- This repo already did that sweep; a new table must not reintroduce the
-- per-row call.
-- ---------------------------------------------------------------------------
alter table public.org_artifacts enable row level security;
alter table public.org_artifact_versions enable row level security;

drop policy if exists "Team can read org artifacts" on public.org_artifacts;
create policy "Team can read org artifacts"
  on public.org_artifacts
  for select
  to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  );

drop policy if exists "Team can insert org artifacts" on public.org_artifacts;
create policy "Team can insert org artifacts"
  on public.org_artifacts
  for insert
  to authenticated
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  );

-- USING and WITH CHECK are both stated. USING alone would let a member move a
-- row to another org by updating nonprofit_id, because nothing would validate
-- the NEW value.
drop policy if exists "Team can update org artifacts" on public.org_artifacts;
create policy "Team can update org artifacts"
  on public.org_artifacts
  for update
  to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  )
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  );

-- No DELETE policy: removal is a soft delete via the UPDATE policy above, which
-- keeps version history reachable. Deliberate, not an omission.

drop policy if exists "Team can read org artifact versions" on public.org_artifact_versions;
create policy "Team can read org artifact versions"
  on public.org_artifact_versions
  for select
  to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  );

drop policy if exists "Team can insert org artifact versions" on public.org_artifact_versions;
create policy "Team can insert org artifact versions"
  on public.org_artifact_versions
  for insert
  to authenticated
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  );

-- Snapshots are immutable: no UPDATE and no DELETE policy. A version that can be
-- rewritten is not a version.

-- ---------------------------------------------------------------------------
-- Grants. New tables are born with ALL granted to anon and authenticated, and
-- new functions with EXECUTE granted to PUBLIC, neither of which this repo asks
-- for. RLS gates INSERT/UPDATE/DELETE but NOT TRUNCATE, which is table-level and
-- consults no policy. Revoked here in the same migration, per the standing rule.
-- ---------------------------------------------------------------------------
revoke all on public.org_artifacts from anon;
revoke all on public.org_artifact_versions from anon;
revoke truncate on public.org_artifacts from authenticated;
revoke truncate on public.org_artifact_versions from authenticated;

create or replace function public.org_artifacts_touch_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Same migration, per the standing rule: a new function is born executable by
-- PUBLIC, and this one is SECURITY DEFINER in `public`, which is exactly the
-- shape SEC-02 counts against a baseline of 0.
revoke all on function public.org_artifacts_touch_updated_at() from public;
revoke all on function public.org_artifacts_touch_updated_at() from anon;
revoke all on function public.org_artifacts_touch_updated_at() from authenticated;

drop trigger if exists tr_org_artifacts_touch on public.org_artifacts;
create trigger tr_org_artifacts_touch
  before update on public.org_artifacts
  for each row execute function public.org_artifacts_touch_updated_at();

-- Prove the grant posture inside the same transaction, so a future default
-- change that makes a revoke a no-op fails here instead of shipping.
do $$
begin
  if has_function_privilege('anon', 'public.org_artifacts_touch_updated_at()', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.org_artifacts_touch_updated_at()', 'EXECUTE') then
    raise exception 'org_artifacts_touch_updated_at is still executable by a browser role';
  end if;
  if has_table_privilege('anon', 'public.org_artifacts', 'SELECT')
     or has_table_privilege('authenticated', 'public.org_artifacts', 'TRUNCATE') then
    raise exception 'org_artifacts grants did not take';
  end if;
end $$;
