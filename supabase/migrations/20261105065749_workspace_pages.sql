-- 20261105065749_workspace_pages.sql
-- Allocated by: npm run migrations:new -- workspace_pages
--
-- Saved pages belong to one nonprofit and one existing workspace tab. Null
-- task_installs.page_id is the implicit Overview page, so old installs remain
-- visible without a backfill. A placed widget still has one task_installs row.
-- The new live unique index permits the same template on separate pages.
--
-- The old live placement index is dropped only after the replacement exists.
-- This structural drop requires human review before production application.
-- Apply this migration before enabling the page UI. Regenerate Supabase types
-- after applying; the web API uses the existing narrow widget client seam.

create table if not exists public.workspace_pages (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text generated always as (nonprofit_id) stored,
  workspace_tab text not null,
  title text not null,
  position integer not null default 0,
  pinned boolean not null default false,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint workspace_pages_scope_key unique (id, nonprofit_id, workspace_tab),
  constraint workspace_pages_tab_check
    check (workspace_tab in ('programs', 'grants', 'donors', 'financials')),
  constraint workspace_pages_title_check
    check (char_length(btrim(title)) between 1 and 80),
  constraint workspace_pages_position_check check (position between 0 and 999),
  constraint workspace_pages_nonzero_id_check
    check (id <> '00000000-0000-0000-0000-000000000000'::uuid)
);

create index if not exists workspace_pages_visible_idx
  on public.workspace_pages (nonprofit_id, workspace_tab, pinned desc, position, id)
  where archived_at is null and deleted_at is null;

do $$ begin
  if not exists (
    select 1 from pg_trigger
    where tgrelid = 'public.workspace_pages'::regclass
      and tgname = 'workspace_pages_touch_updated_at'
  ) then
    create trigger workspace_pages_touch_updated_at
      before update on public.workspace_pages
      for each row execute function public.update_updated_at_column();
  end if;
end $$;

alter table public.workspace_pages enable row level security;
revoke all on table public.workspace_pages from public, anon, authenticated, phil_task_runner;
grant select, insert on table public.workspace_pages to authenticated;
grant update (title, position, pinned, archived_at)
  on table public.workspace_pages to authenticated;
grant select on table public.workspace_pages to phil_task_runner;
grant all on table public.workspace_pages to service_role;

-- Active seats read pages. The page creator edits their page while seated;
-- an active owner, founder, executive director or admin edits any page.
create policy workspace_pages_select on public.workspace_pages
  for select to authenticated
  using (
    exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = workspace_pages.nonprofit_id
        and t.profile_id = (select auth.uid()) and t.status = 'active'
        and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
    )
    or exists (
      select 1 from public.nonprofit_admins a
      where a.nonprofit_id = workspace_pages.nonprofit_id
        and a.user_id = (select auth.uid()) and a.status = 'active'
        and a.role in ('owner', 'admin', 'member')
    )
  );

create policy workspace_pages_insert on public.workspace_pages
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and archived_at is null and deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team t
        where t.nonprofit_id = workspace_pages.nonprofit_id
          and t.profile_id = (select auth.uid()) and t.status = 'active'
          and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
      )
      or exists (
        select 1 from public.nonprofit_admins a
        where a.nonprofit_id = workspace_pages.nonprofit_id
          and a.user_id = (select auth.uid()) and a.status = 'active'
          and a.role in ('owner', 'admin', 'member')
      )
    )
  );

create policy workspace_pages_update on public.workspace_pages
  for update to authenticated
  using (
    (
      created_by = (select auth.uid())
      and (
        exists (
          select 1 from public.nonprofit_team t
          where t.nonprofit_id = workspace_pages.nonprofit_id
            and t.profile_id = (select auth.uid()) and t.status = 'active'
            and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
        )
        or exists (
          select 1 from public.nonprofit_admins a
          where a.nonprofit_id = workspace_pages.nonprofit_id
            and a.user_id = (select auth.uid()) and a.status = 'active'
            and a.role in ('owner', 'admin', 'member')
        )
      )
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
  )
  with check (
    exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = workspace_pages.nonprofit_id
        and t.profile_id = (select auth.uid()) and t.status = 'active'
        and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
    )
    or exists (
      select 1 from public.nonprofit_admins a
      where a.nonprofit_id = workspace_pages.nonprofit_id
        and a.user_id = (select auth.uid()) and a.status = 'active'
        and a.role in ('owner', 'admin', 'member')
    )
  );

-- The task runner reads page status only so archiving stops its scheduled runs.
create policy workspace_pages_runner_select on public.workspace_pages
  for select to phil_task_runner
  using (
    exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = workspace_pages.nonprofit_id
        and t.profile_id = (select auth.uid()) and t.status = 'active'
        and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
    )
    or exists (
      select 1 from public.nonprofit_admins a
      where a.nonprofit_id = workspace_pages.nonprofit_id
        and a.user_id = (select auth.uid()) and a.status = 'active'
        and a.role in ('owner', 'admin', 'member')
    )
  );

alter table public.task_installs add column if not exists page_id uuid;

do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.task_installs'::regclass
      and conname = 'task_installs_page_tab_check'
  ) then
    alter table public.task_installs add constraint task_installs_page_tab_check
      check (page_id is null or tab is not null);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.task_installs'::regclass
      and conname = 'task_installs_page_scope_fkey'
  ) then
    alter table public.task_installs add constraint task_installs_page_scope_fkey
      foreign key (page_id, nonprofit_id, tab)
      references public.workspace_pages (id, nonprofit_id, workspace_tab);
  end if;
end $$;

create unique index if not exists task_installs_live_page_placement_key
  on public.task_installs (
    nonprofit_id, template_id, coalesce(tab, ''),
    coalesce(page_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(parent_install_id, '00000000-0000-0000-0000-000000000000'::uuid)
  ) where retired_at is null and deleted_at is null;
drop index if exists public.task_installs_live_placement_key;

create index if not exists task_installs_page_layout_idx
  on public.task_installs (nonprofit_id, tab, page_id, position)
  where retired_at is null and deleted_at is null;
grant update (page_id) on table public.task_installs to authenticated;

-- The live runner uses service_role, so RLS alone cannot stop archived tasks.
create function public.workspace_pages_disable_installs() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.task_installs set enabled = false
  where page_id = new.id and nonprofit_id = new.nonprofit_id
    and retired_at is null and deleted_at is null;
  return new;
end $$;
revoke all on function public.workspace_pages_disable_installs() from public;
create trigger workspace_pages_disable_installs
  after update of archived_at on public.workspace_pages
  for each row when (old.archived_at is null and new.archived_at is not null)
  execute function public.workspace_pages_disable_installs();

-- Restrictive policies add a page check to the existing seat and ownership
-- policies. Null page continues to mean Overview.
create policy task_installs_page_select on public.task_installs
  as restrictive for select to authenticated
  using (
    page_id is null or exists (
      select 1 from public.workspace_pages p
      where p.id = task_installs.page_id and p.nonprofit_id = task_installs.nonprofit_id
        and p.workspace_tab = task_installs.tab
        and p.archived_at is null and p.deleted_at is null
    )
  );
create policy task_installs_page_insert on public.task_installs
  as restrictive for insert to authenticated
  with check (
    page_id is null or exists (
      select 1 from public.workspace_pages p
      where p.id = task_installs.page_id and p.nonprofit_id = task_installs.nonprofit_id
        and p.workspace_tab = task_installs.tab
        and p.archived_at is null and p.deleted_at is null
    )
  );
create policy task_installs_page_update on public.task_installs
  as restrictive for update to authenticated
  using (
    page_id is null or exists (
      select 1 from public.workspace_pages p
      where p.id = task_installs.page_id and p.nonprofit_id = task_installs.nonprofit_id
        and p.workspace_tab = task_installs.tab
        and p.archived_at is null and p.deleted_at is null
    )
  )
  with check (
    page_id is null or exists (
      select 1 from public.workspace_pages p
      where p.id = task_installs.page_id and p.nonprofit_id = task_installs.nonprofit_id
        and p.workspace_tab = task_installs.tab
        and p.archived_at is null and p.deleted_at is null
    )
  );
create policy task_installs_page_runner_select on public.task_installs
  as restrictive for select to phil_task_runner
  using (
    page_id is null or exists (
      select 1 from public.workspace_pages p
      where p.id = task_installs.page_id and p.nonprofit_id = task_installs.nonprofit_id
        and p.workspace_tab = task_installs.tab
        and p.archived_at is null and p.deleted_at is null
    )
  );
