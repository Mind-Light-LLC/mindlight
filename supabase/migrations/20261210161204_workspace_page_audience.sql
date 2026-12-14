-- 20261210161204_workspace_page_audience.sql
--
-- Allocated by: npm run migrations:new -- workspace_page_audience
--
-- Who can see a workspace page, and who runs it (thread 8, cell T28).
--
-- Adds two nullable columns to public.workspace_pages:
--   audience                text, default 'team': who can see the page.
--                           'team'         every active seat (today's rule);
--                           'coordinators' the page's coordinator and admins;
--                           'admins'       admins only.
--                           Null reads as 'team'.
--   coordinator_profile_id  uuid, the person the page is "Run by". On a
--                           'coordinators' page they can see it, so the existing
--                           card policies let them edit its cards. They gain no
--                           page update right, so they cannot archive or delete it.
--
-- "Admin" is the same rule workspace_pages_update already uses for editing any
-- page: an active nonprofit_admins owner or admin, or an active nonprofit_team
-- seat whose operator role (or legacy role) maps to owner or admin.
--
-- RLS change (needs review): one new RESTRICTIVE select policy,
-- workspace_pages_audience_select, for authenticated. It is ANDed with every
-- permissive select policy (workspace_pages_select and
-- workspace_pages_principal_select), so it can only hide rows, never expose
-- one. Rows whose audience is 'team' or null pass it unchanged, and every
-- existing row takes the 'team' default, so no one loses access on deploy.
-- The card policies on task_installs and workspace_workflow_placements read
-- workspace_pages under the caller's RLS, so a hidden page also hides its cards.
-- No existing policy is dropped or edited. phil_task_runner is not a member of
-- authenticated and keeps workspace_pages_runner_select unchanged.
--
-- RLS change (needs review): one new PERMISSIVE update policy on task_installs,
-- task_installs_page_coordinator_update, so the coordinator edits any card on a
-- live page they run (today a member edits only the cards they added). It widens
-- access only for a page's coordinator, and no page has one until the approval
-- commit sets it, so it changes no one's access on deploy.
--
-- No new grants. authenticated already holds table-level select and insert,
-- which cover the new columns; it gets no update on them, so only the
-- service-role approval commit (workspaceAgencyPageCommit.ts) changes them.

alter table public.workspace_pages
  add column if not exists audience text default 'team',
  add column if not exists coordinator_profile_id uuid
    references auth.users(id) on delete set null;

do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.workspace_pages'::regclass
      and conname = 'workspace_pages_audience_check'
  ) then
    alter table public.workspace_pages add constraint workspace_pages_audience_check
      check (audience is null or audience in ('team', 'coordinators', 'admins'));
  end if;
end $$;

create index if not exists workspace_pages_coordinator_profile_idx
  on public.workspace_pages (coordinator_profile_id)
  where coordinator_profile_id is not null;

comment on column public.workspace_pages.audience is
  'Who can see the page: team (default, every active seat), coordinators (the coordinator and admins) or admins. Null reads as team.';
comment on column public.workspace_pages.coordinator_profile_id is
  'The person the page is Run by. Sees a coordinators page and edits its cards; cannot archive or delete the page.';

drop policy if exists workspace_pages_audience_select on public.workspace_pages;
create policy workspace_pages_audience_select on public.workspace_pages
  as restrictive for select to authenticated
  using (
    coalesce(audience, 'team') = 'team'
    or (
      audience = 'coordinators'
      and coordinator_profile_id = (select auth.uid())
    )
    or exists (
      select 1 from public.nonprofit_admins a
      where a.nonprofit_id = workspace_pages.nonprofit_id
        and a.user_id = (select auth.uid()) and a.status = 'active'
        and a.role in ('owner', 'admin')
    )
    or exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = workspace_pages.nonprofit_id
        and t.profile_id = (select auth.uid()) and t.status = 'active'
        and coalesce(t.operator_role, case lower(btrim(coalesce(t.role, '')))
          when 'owner' then 'owner' when 'founder' then 'owner'
          when 'admin' then 'admin' when 'executive_director' then 'admin'
          else 'operator' end) in ('owner', 'admin')
    )
  );

-- The coordinator edits the page's cards: an active seat may update any card on a
-- live page they coordinate, and the card must stay on such a page. The check repeats
-- the member limits of task_installs_update (never level 'auto', a visible template),
-- because permissive checks are ORed. The restrictive task_installs_page_update still
-- requires the page to be visible to them.
drop policy if exists task_installs_page_coordinator_update on public.task_installs;
create policy task_installs_page_coordinator_update on public.task_installs
  for update to authenticated
  using (
    page_id is not null
    and exists (
      select 1 from public.workspace_pages p
      where p.id = task_installs.page_id and p.nonprofit_id = task_installs.nonprofit_id
        and p.coordinator_profile_id = (select auth.uid())
        and p.archived_at is null and p.deleted_at is null
    )
    and exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = task_installs.nonprofit_id
        and t.profile_id = (select auth.uid()) and t.status = 'active'
        and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
    )
  )
  with check (
    page_id is not null
    and level <> 'auto'
    and exists (
      select 1 from public.workspace_pages p
      where p.id = task_installs.page_id and p.nonprofit_id = task_installs.nonprofit_id
        and p.coordinator_profile_id = (select auth.uid())
        and p.archived_at is null and p.deleted_at is null
    )
    and exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = task_installs.nonprofit_id
        and t.profile_id = (select auth.uid()) and t.status = 'active'
        and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
    )
    and exists (
      select 1 from public.task_templates tt
      where tt.id = task_installs.template_id
        and tt.deleted_at is null
        and (
          (tt.visibility = 'shared' and tt.review_status = 'listed')
          or tt.author_nonprofit_id = task_installs.nonprofit_id
        )
        and (task_installs.level <> 'auto' or tt.author_nonprofit_id = task_installs.nonprofit_id)
    )
  );
