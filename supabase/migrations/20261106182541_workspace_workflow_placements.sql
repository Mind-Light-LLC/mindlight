-- 20261106182541_workspace_workflow_placements.sql
--
-- Allocated by: npm run migrations:new -- workspace_workflow_placements
--
-- State what this changes and why. A migration is the one artifact a reader
-- cannot re-run to understand, so the header is the explanation.
--
-- Additive changes may land unattended. Anything destructive (drop, destructive
-- alter, backfill) waits for a person: see .claude/rules/multi-agent-factory.md.
--
-- Every public.* table needs id / tenant_id / created_at / updated_at /
-- deleted_at or migrations:verify will refuse it. See DATA_CONTRACT.md.

-- Built-in workflow placements are layout metadata. A workflow still executes
-- through its existing surface and authorization path. Null page_id is Overview.
create table public.workspace_workflow_placements (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text generated always as (nonprofit_id) stored,
  workspace_tab text not null,
  page_id uuid,
  workflow_key text not null,
  position integer not null default 0,
  pinned boolean not null default false,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workspace_workflow_placements_tab_check
    check (workspace_tab in ('programs', 'grants', 'donors', 'financials')),
  constraint workspace_workflow_placements_key_check
    check (workflow_key ~ '^[a-z][a-z0-9.-]{0,79}$'),
  constraint workspace_workflow_placements_known_key_check check (
    (workspace_tab = 'grants' and workflow_key in
      ('applications', 'library', 'playbooks', 'approvals', 'audit'))
    or (workspace_tab = 'financials' and workflow_key in
      ('overview', 'income', 'funds', 'spending', 'tax'))
    or (workspace_tab = 'donors' and workflow_key in
      ('today', 'directory', 'segments', 'commitments', 'outreach', 'automations', 'reports'))
    or (workspace_tab = 'programs' and workflow_key in
      ('directory', 'portfolio', 'templates', 'people', 'enrolled', 'campaigns',
       'campaigns.case-builder', 'campaigns.quiet-phase', 'campaigns.timeline'))
  ),
  constraint workspace_workflow_placements_position_check
    check (position between 0 and 999),
  constraint workspace_workflow_placements_page_scope_fkey
    foreign key (page_id, nonprofit_id, workspace_tab)
    references public.workspace_pages (id, nonprofit_id, workspace_tab)
    on delete cascade
);

create unique index workspace_workflow_placements_live_key
  on public.workspace_workflow_placements (
    nonprofit_id, workspace_tab,
    coalesce(page_id, '00000000-0000-0000-0000-000000000000'::uuid),
    workflow_key
  ) where deleted_at is null;
create index workspace_workflow_placements_page_order
  on public.workspace_workflow_placements
    (nonprofit_id, workspace_tab, page_id, pinned desc, position, id)
  where deleted_at is null;

create trigger workspace_workflow_placements_touch_updated_at
  before update on public.workspace_workflow_placements
  for each row execute function public.update_updated_at_column();

alter table public.workspace_workflow_placements enable row level security;
revoke all on table public.workspace_workflow_placements
  from public, anon, authenticated, phil_task_runner;
grant select, insert on table public.workspace_workflow_placements to authenticated;
grant update (position, pinned, deleted_at)
  on table public.workspace_workflow_placements to authenticated;
grant all on table public.workspace_workflow_placements to service_role;

-- The shared page layout is editable by any active seat in its nonprofit.
-- Team and admin checks match workspace_pages, and an archived page has no
-- visible or writable placements even if its rows remain for the record.
create policy workspace_workflow_placements_select
  on public.workspace_workflow_placements for select to authenticated
  using (
    (
      exists (
        select 1 from public.nonprofit_team t
        where t.nonprofit_id = workspace_workflow_placements.nonprofit_id
          and t.profile_id = (select auth.uid()) and t.status = 'active'
          and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
      )
      or exists (
        select 1 from public.nonprofit_admins a
        where a.nonprofit_id = workspace_workflow_placements.nonprofit_id
          and a.user_id = (select auth.uid()) and a.status = 'active'
          and a.role in ('owner', 'admin', 'member')
      )
    )
    and (
      page_id is null or exists (
        select 1 from public.workspace_pages p
        where p.id = workspace_workflow_placements.page_id
          and p.nonprofit_id = workspace_workflow_placements.nonprofit_id
          and p.workspace_tab = workspace_workflow_placements.workspace_tab
          and p.archived_at is null and p.deleted_at is null
      )
    )
  );

create policy workspace_workflow_placements_insert
  on public.workspace_workflow_placements for insert to authenticated
  with check (
    created_by = (select auth.uid()) and deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team t
        where t.nonprofit_id = workspace_workflow_placements.nonprofit_id
          and t.profile_id = (select auth.uid()) and t.status = 'active'
          and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
      )
      or exists (
        select 1 from public.nonprofit_admins a
        where a.nonprofit_id = workspace_workflow_placements.nonprofit_id
          and a.user_id = (select auth.uid()) and a.status = 'active'
          and a.role in ('owner', 'admin', 'member')
      )
    )
    and (
      page_id is null or exists (
        select 1 from public.workspace_pages p
        where p.id = workspace_workflow_placements.page_id
          and p.nonprofit_id = workspace_workflow_placements.nonprofit_id
          and p.workspace_tab = workspace_workflow_placements.workspace_tab
          and p.archived_at is null and p.deleted_at is null
      )
    )
  );

create policy workspace_workflow_placements_update
  on public.workspace_workflow_placements for update to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team t
        where t.nonprofit_id = workspace_workflow_placements.nonprofit_id
          and t.profile_id = (select auth.uid()) and t.status = 'active'
          and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
      )
      or exists (
        select 1 from public.nonprofit_admins a
        where a.nonprofit_id = workspace_workflow_placements.nonprofit_id
          and a.user_id = (select auth.uid()) and a.status = 'active'
          and a.role in ('owner', 'admin', 'member')
      )
    )
    and (
      page_id is null or exists (
        select 1 from public.workspace_pages p
        where p.id = workspace_workflow_placements.page_id
          and p.nonprofit_id = workspace_workflow_placements.nonprofit_id
          and p.workspace_tab = workspace_workflow_placements.workspace_tab
          and p.archived_at is null and p.deleted_at is null
      )
    )
  )
  with check (
    (
      exists (
        select 1 from public.nonprofit_team t
        where t.nonprofit_id = workspace_workflow_placements.nonprofit_id
          and t.profile_id = (select auth.uid()) and t.status = 'active'
          and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
      )
      or exists (
        select 1 from public.nonprofit_admins a
        where a.nonprofit_id = workspace_workflow_placements.nonprofit_id
          and a.user_id = (select auth.uid()) and a.status = 'active'
          and a.role in ('owner', 'admin', 'member')
      )
    )
    and (
      page_id is null or exists (
        select 1 from public.workspace_pages p
        where p.id = workspace_workflow_placements.page_id
          and p.nonprofit_id = workspace_workflow_placements.nonprofit_id
          and p.workspace_tab = workspace_workflow_placements.workspace_tab
          and p.archived_at is null and p.deleted_at is null
      )
    )
  );
