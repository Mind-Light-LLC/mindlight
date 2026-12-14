-- 20261008211931_widget_layout_store.sql
--
-- Allocated by: npm run migrations:new -- widget_layout_store
--
-- WHAT THIS CHANGES. The widget layout store (docs/product/task-rail/widget-model.md,
-- "Where widgets live"). task_installs generalizes into the one row per installed
-- widget per org per tab instead of gaining a sibling table; keep, replace and
-- hide are columns or a per-person row. On top of 20261005170612_task_bank_foundation:
--
--   task_templates       + kind (tool | task | kit, default task) and descriptor
--                          jsonb (a widget descriptor v1, the shape parsed by
--                          supabase/functions/_shared/widgets/descriptorV1.ts).
--   task_installs        + tab, position, schedule, kept, replaced_by,
--                          parent_install_id (kit children), added_by, retired_at;
--                          level widened to suggest | approve | auto.
--   task_install_hidden  new: "Hide for me". One row per person per widget.
--   task_runs            + level, result_summary, result_citations, work_item_ids;
--                          counted becomes a generated column.
--   phil_task_runner     new role: what a scheduled task run executes as.
--
-- WHY IT IS NOT PURELY ADDITIVE. Four statements drop something, and the land
-- classifier will (correctly) stop on them for a person to read:
--   * task_installs_level_check is replaced by a wider CHECK (adds 'auto').
--   * task_installs_org_template_key (one install per org per template) is
--     replaced by a partial unique index per tab and kit parent over live rows,
--     because a layout can hold the same template on two tabs or in two kits.
--   * task_runs.counted and its CHECK are replaced by a generated column.
-- All four objects were created by 20261005170612, which is not applied on
-- production (read live 2026-10-08: zero task_* relations), so no row can be
-- touched by them anywhere. Apply both files together, in order.
--
-- PRODUCT RULES ENCODED HERE (widget-model.md; decisions 2026-10-06, 2026-10-08):
--   * A task counts only when it is delivered at Approve or Auto. counted is
--     computed by the database: status = 'delivered' and level in (approve, auto).
--     Suggest runs, failed, blocked and cancelled runs never count.
--   * Anyone with an active seat may add a widget for their org at Suggest or
--     Approve, hide any widget for themselves, and change or remove a widget
--     they added. Auto, changing or removing another person's widget, and
--     sharing a template are owner, founder, executive director or admin only.
--     Sharing already is: task_templates_update is admin-only and unchanged.
--   * Auto runs only templates the org wrote itself. A shared template still runs
--     at Suggest or Approve only (the 2026-10-05 rule stands).
--   * Kit children and replacements live in the same org (composite FKs).
--
-- MEMBERSHIP. Same inlined predicates as 20261005170612, never membership alone:
--   member = an ACTIVE nonprofit_team row with a role (operator_role or legacy
--            role), or an ACTIVE nonprofit_admins row in owner/admin/member.
--   admin  = an ACTIVE nonprofit_admins owner/admin, or an ACTIVE nonprofit_team
--            row whose effective operator role is owner/admin (operator_role,
--            else owner/founder -> owner, admin/executive_director -> admin).
--
-- THE RUNNER ROLE (decision 2026-09-04, docs/engineering/AGENT_EXECUTION_IDENTITY.md;
-- decision 2026-10-08). A scheduled run acts on behalf of the person who added
-- the widget: the job worker mints a short-lived JWT with role phil_task_runner
-- and sub = that person, and PostgREST runs the request as this role with RLS
-- applied. Membership of authenticated buys no policy reach (measured 9/4), so
-- the role is standalone, NOINHERIT, never in the default ACL, and named in its
-- own policies. Every run re-checks, in RLS, that the person still holds an
-- active seat with a role, and an admin seat for an Auto run. Least privilege:
--   reads   task_installs, task_templates, task_template_versions (only installs
--           the person added that are enabled and live), and the person's OWN
--           seat rows (five columns of nonprofit_team, four of nonprofit_admins);
--   writes  task_runs for those installs only: insert, and update of the result
--           and lifecycle columns. A run's level can never exceed its install's.
-- It cannot read records, donors, notes or another person's anything, cannot
-- delete, and cannot change an install. Records it proposes go through the
-- approval queue in a later cell, by its own grants.
--
-- GRANTS. task_install_hidden is born granted to anon and authenticated by the
-- default ACL, so it is stripped from public, anon and authenticated and granted
-- back one verb at a time. The four task bank tables are re-stripped and granted
-- back too, so this file states every grant they carry. No SECURITY DEFINER
-- function or view is created.
--
-- DEPLOY. Do not apply from a cell. Applying is the founder's step (after
-- 20261005170612), then npm run types:supabase.
--
-- Every public.* table needs id / tenant_id / created_at / updated_at /
-- deleted_at or migrations:verify will refuse it. See DATA_CONTRACT.md.

-- New constraints are added once, by name, so a second run neither fails nor
-- reads as a drop. Only the four replacements named in the header drop anything.
create or replace function pg_temp.add_constraint_once(tbl regclass, cname text, def text)
returns void language plpgsql as $f$
begin
  if not exists (select 1 from pg_constraint where conrelid = tbl and conname = cname) then
    execute format('alter table %s add constraint %I %s', tbl, cname, def);
  end if;
end;
$f$;

-- ---------------------------------------------------------------------------
-- 1. task_templates: kind and descriptor
-- ---------------------------------------------------------------------------

alter table public.task_templates
  add column if not exists kind text not null default 'task',
  add column if not exists descriptor jsonb;

select pg_temp.add_constraint_once('public.task_templates', 'task_templates_kind_check', $c$check (kind in ('tool', 'task', 'kit'))$c$);

-- The descriptor is parsed by descriptorV1.ts before it is stored. The database
-- holds the facts it can check cheaply: an object, version 1, the same kind, a
-- known tab. The tab list is WIDGET_TABS in descriptorV1.ts: every workspace
-- pill id (decision 2026-10-08; feat/widget-descriptor-tabs). Keep them equal.
select pg_temp.add_constraint_once('public.task_templates', 'task_templates_descriptor_shape', $c$check (
    descriptor is null
    or (
      jsonb_typeof(descriptor) = 'object'
      and descriptor -> 'version' = '1'::jsonb
      and descriptor ->> 'kind' = kind
      and descriptor ->> 'tab' in (
      'phil', 'home', 'grants', 'donors', 'discovery-map', 'programs',
      'financials', 'events', 'campaigns', 'impact', 'team', 'verification'
    )
      and pg_column_size(descriptor) <= 65536
    )
  )$c$);

comment on column public.task_templates.kind is
  'tool (free, never runs), task (Phil runs it; counted when delivered at Approve or Auto) or kit (owns the installs it adds). Must equal descriptor.kind.';
comment on column public.task_templates.descriptor is
  'Widget descriptor v1 (supabase/functions/_shared/widgets/descriptorV1.ts). Data only: never records, names, amounts or notes.';

-- ---------------------------------------------------------------------------
-- 2. task_installs: the widget layout
-- ---------------------------------------------------------------------------

alter table public.task_installs
  add column if not exists tab text,
  add column if not exists position integer,
  add column if not exists schedule text,
  add column if not exists kept boolean not null default false,
  add column if not exists replaced_by uuid,
  add column if not exists parent_install_id uuid,
  add column if not exists added_by uuid default auth.uid() references auth.users(id) on delete set null,
  add column if not exists retired_at timestamptz;

alter table public.task_installs drop constraint if exists task_installs_level_check;
alter table public.task_installs
  add constraint task_installs_level_check check (level in ('suggest', 'approve', 'auto'));

select pg_temp.add_constraint_once('public.task_installs', 'task_installs_tab_check', $c$check (tab is null or tab in (
      'phil', 'home', 'grants', 'donors', 'discovery-map', 'programs',
      'financials', 'events', 'campaigns', 'impact', 'team', 'verification'
    ))$c$);

select pg_temp.add_constraint_once('public.task_installs', 'task_installs_position_check', $c$check (position is null or position between 0 and 999)$c$);

-- Five cron fields, as cronIssue() in descriptorV1.ts requires. Null means the
-- template's schedule.
select pg_temp.add_constraint_once('public.task_installs', 'task_installs_schedule_check', $c$check (
    schedule is null
    or (char_length(schedule) <= 120 and schedule ~ '^\S+(\s+\S+){4}$')
  )$c$);

select pg_temp.add_constraint_once('public.task_installs', 'task_installs_not_self_linked', $c$check (
    (replaced_by is null or replaced_by <> id)
    and (parent_install_id is null or parent_install_id <> id)
  )$c$);

-- Target of the self-references below, so a kit child or a replacement is
-- always in the same org as the row that points at it.
select pg_temp.add_constraint_once('public.task_installs', 'task_installs_id_org_key', $c$unique (id, nonprofit_id)$c$);

select pg_temp.add_constraint_once('public.task_installs', 'task_installs_replaced_by_fkey', $c$foreign key (replaced_by, nonprofit_id) references public.task_installs (id, nonprofit_id)$c$);

select pg_temp.add_constraint_once('public.task_installs', 'task_installs_parent_install_fkey', $c$foreign key (parent_install_id, nonprofit_id) references public.task_installs (id, nonprofit_id)$c$);

-- One live install of a template per org, tab and kit parent. Retired rows keep
-- their history without blocking a reinstall.
alter table public.task_installs drop constraint if exists task_installs_org_template_key;
create unique index if not exists task_installs_live_placement_key
  on public.task_installs (
    nonprofit_id,
    template_id,
    coalesce(tab, ''),
    coalesce(parent_install_id, '00000000-0000-0000-0000-000000000000'::uuid)
  )
  where retired_at is null and deleted_at is null;

create index if not exists task_installs_layout_idx
  on public.task_installs (nonprofit_id, tab, position)
  where retired_at is null and deleted_at is null;
create index if not exists task_installs_parent_idx
  on public.task_installs (parent_install_id) where parent_install_id is not null;
create index if not exists task_installs_added_by_idx
  on public.task_installs (added_by) where added_by is not null;

comment on column public.task_installs.tab is
  'Workspace tab the widget sits on (WIDGET_TABS in descriptorV1.ts). Null: installed before the layout existed, not placed on a grid.';
comment on column public.task_installs.level is
  'suggest | approve | auto. auto needs an owner, founder, executive director or admin, and a template the org wrote itself.';
comment on column public.task_installs.kept is
  'The person chose to keep this widget when Mind Light suggested a replacement.';
comment on column public.task_installs.replaced_by is
  'The install that replaced this one (same org). The replaced row is retired, not deleted.';
comment on column public.task_installs.parent_install_id is
  'The kit install that added this row (same org).';
comment on column public.task_installs.added_by is
  'Who added the widget. Scheduled runs act on behalf of this person under phil_task_runner. Defaults to the caller.';
comment on column public.task_installs.retired_at is
  'Removed from the layout. Runs and audit rows stay.';

-- ---------------------------------------------------------------------------
-- 3. task_install_hidden: Hide for me
-- ---------------------------------------------------------------------------

create table if not exists public.task_install_hidden (
  id uuid primary key default gen_random_uuid(),
  install_id uuid not null,
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint task_install_hidden_install_user_key unique (install_id, user_id),
  constraint task_install_hidden_install_fkey
    foreign key (install_id, nonprofit_id)
    references public.task_installs (id, nonprofit_id) on delete cascade
);

comment on table public.task_install_hidden is
  'Hide for me: one row per person per widget they hid. A member reads and writes only their own rows; unhide deletes the row.';

create index if not exists task_install_hidden_user_org_idx
  on public.task_install_hidden (user_id, nonprofit_id);

drop trigger if exists task_install_hidden_touch_updated_at on public.task_install_hidden;
create trigger task_install_hidden_touch_updated_at
  before update on public.task_install_hidden
  for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- 4. task_runs: level, result, and counted computed by the database
-- ---------------------------------------------------------------------------

alter table public.task_runs
  add column if not exists level text,
  add column if not exists result_summary text,
  add column if not exists result_citations jsonb not null default '[]'::jsonb,
  add column if not exists work_item_ids uuid[] not null default '{}';

select pg_temp.add_constraint_once('public.task_runs', 'task_runs_level_check', $c$check (level is null or level in ('suggest', 'approve', 'auto'))$c$);

select pg_temp.add_constraint_once('public.task_runs', 'task_runs_result_shape', $c$check (
    (result_summary is null or char_length(result_summary) <= 4000)
    and jsonb_typeof(result_citations) = 'array'
    and pg_column_size(result_citations) <= 65536
    and cardinality(work_item_ids) <= 200
    and array_position(work_item_ids, null) is null
  )$c$);

-- counted was a plain column guarded by a CHECK; now nobody can write it.
alter table public.task_runs drop constraint if exists task_runs_counted_only_delivered;
alter table public.task_runs drop column if exists counted;
alter table public.task_runs
  add column counted boolean not null
  generated always as (coalesce(status = 'delivered' and level in ('approve', 'auto'), false)) stored;

comment on column public.task_runs.counted is
  'Computed: true only when status = delivered and level is approve or auto. Suggest, failed, blocked and cancelled runs never count.';
comment on column public.task_runs.level is
  'The trust level the run executed at. Never above its install''s level when written by phil_task_runner.';
comment on column public.task_runs.work_item_ids is
  'Approval-queue work items this run proposed (one batched item per run, decision 2026-10-08).';

create index if not exists task_runs_org_counted_idx
  on public.task_runs (nonprofit_id, created_at) where counted;

-- ---------------------------------------------------------------------------
-- 5. phil_task_runner
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'phil_task_runner') then
    create role phil_task_runner nologin noinherit;
  end if;
end $$;

comment on role phil_task_runner is
  'Scheduled task runs (widget program). JWT role claim, sub = the person who added the widget. Standalone, NOINHERIT, not in the default ACL; named in every policy it uses.';

-- So PostgREST can SET ROLE to it from a minted JWT.
grant phil_task_runner to authenticator;
grant usage on schema public to phil_task_runner;
grant usage on schema auth to phil_task_runner;

-- ---------------------------------------------------------------------------
-- 6. Grants: strip, then grant back one verb at a time
-- ---------------------------------------------------------------------------

revoke all on table public.task_templates from public, anon, authenticated, phil_task_runner;
revoke all on table public.task_template_versions from public, anon, authenticated, phil_task_runner;
revoke all on table public.task_installs from public, anon, authenticated, phil_task_runner;
revoke all on table public.task_runs from public, anon, authenticated, phil_task_runner;
revoke all on table public.task_install_hidden from public, anon, authenticated, phil_task_runner;

grant select on table public.task_templates to authenticated;
grant insert on table public.task_templates to authenticated;
grant update (
  name, summary, instructions, allowed_actions, schedule, schedule_event,
  default_level, size_units, visibility, review_status, current_version,
  kind, descriptor
) on table public.task_templates to authenticated;

grant select on table public.task_template_versions to authenticated;
grant insert on table public.task_template_versions to authenticated;

grant select on table public.task_installs to authenticated;
grant insert on table public.task_installs to authenticated;
grant update (
  pinned_version, level, enabled, tab, position, schedule, kept, replaced_by, retired_at
) on table public.task_installs to authenticated;

grant select on table public.task_runs to authenticated;

grant select on table public.task_install_hidden to authenticated;
grant insert on table public.task_install_hidden to authenticated;
grant delete on table public.task_install_hidden to authenticated;

grant all on table public.task_install_hidden to service_role;
grant all on table public.task_templates to service_role;
grant all on table public.task_template_versions to service_role;
grant all on table public.task_installs to service_role;
grant all on table public.task_runs to service_role;

grant select on table public.task_installs to phil_task_runner;
grant select on table public.task_templates to phil_task_runner;
grant select on table public.task_template_versions to phil_task_runner;
grant select on table public.task_runs to phil_task_runner;
grant insert on table public.task_runs to phil_task_runner;
grant update (
  status, started_at, finished_at, result_summary, result_citations, work_item_ids,
  cost_usd, phil_assistant_run_id
) on table public.task_runs to phil_task_runner;
-- The per-run seat re-check reads only the person's own seat rows.
grant select (nonprofit_id, profile_id, status, role, operator_role)
  on table public.nonprofit_team to phil_task_runner;
grant select (nonprofit_id, user_id, status, role)
  on table public.nonprofit_admins to phil_task_runner;

-- ---------------------------------------------------------------------------
-- 7. RLS for people (authenticated)
-- ---------------------------------------------------------------------------

alter table public.task_install_hidden enable row level security;

-- Installs: any active seat adds a widget, as themselves, at Suggest or Approve;
-- Auto needs an admin seat and the org's own template. Never pre-retired or
-- pre-linked to a replacement.
drop policy if exists task_installs_insert on public.task_installs;
create policy task_installs_insert on public.task_installs
  for insert to authenticated
  with check (
    installed_by = (select auth.uid())
    and added_by = (select auth.uid())
    and retired_at is null
    and replaced_by is null
    and (
      exists (
        select 1 from public.nonprofit_team t
        where t.nonprofit_id = task_installs.nonprofit_id
          and t.profile_id = (select auth.uid())
          and t.status = 'active'
          and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
      )
      or exists (
        select 1 from public.nonprofit_admins a
        where a.nonprofit_id = task_installs.nonprofit_id
          and a.user_id = (select auth.uid())
          and a.status = 'active'
          and a.role in ('owner', 'admin', 'member')
      )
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
    and (
      level <> 'auto'
      or exists (
        select 1 from public.nonprofit_admins a
        where a.nonprofit_id = task_installs.nonprofit_id
          and a.user_id = (select auth.uid())
          and a.status = 'active'
          and a.role in ('owner', 'admin')
      )
      or exists (
        select 1 from public.nonprofit_team t
        where t.nonprofit_id = task_installs.nonprofit_id
          and t.profile_id = (select auth.uid())
          and t.status = 'active'
          and coalesce(t.operator_role, case lower(btrim(coalesce(t.role, '')))
            when 'owner' then 'owner' when 'founder' then 'owner'
            when 'admin' then 'admin' when 'executive_director' then 'admin'
            else 'operator' end) in ('owner', 'admin')
      )
    )
  );

-- Installs: the person who added a widget changes or removes (retires) it; an
-- admin changes or removes anyone's. Auto stays admin-only and own-template-only.
drop policy if exists task_installs_update on public.task_installs;
create policy task_installs_update on public.task_installs
  for update to authenticated
  using (
    (
      added_by = (select auth.uid())
      and (
        exists (
          select 1 from public.nonprofit_team t
          where t.nonprofit_id = task_installs.nonprofit_id
            and t.profile_id = (select auth.uid())
            and t.status = 'active'
            and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
        )
        or exists (
          select 1 from public.nonprofit_admins a
          where a.nonprofit_id = task_installs.nonprofit_id
            and a.user_id = (select auth.uid())
            and a.status = 'active'
            and a.role in ('owner', 'admin', 'member')
        )
      )
    )
    or exists (
      select 1 from public.nonprofit_admins a
      where a.nonprofit_id = task_installs.nonprofit_id
        and a.user_id = (select auth.uid())
        and a.status = 'active'
        and a.role in ('owner', 'admin')
    )
    or exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = task_installs.nonprofit_id
        and t.profile_id = (select auth.uid())
        and t.status = 'active'
        and coalesce(t.operator_role, case lower(btrim(coalesce(t.role, '')))
          when 'owner' then 'owner' when 'founder' then 'owner'
          when 'admin' then 'admin' when 'executive_director' then 'admin'
          else 'operator' end) in ('owner', 'admin')
    )
  )
  with check (
    (
      (
        added_by = (select auth.uid())
        and level <> 'auto'
        and (
          exists (
            select 1 from public.nonprofit_team t
            where t.nonprofit_id = task_installs.nonprofit_id
              and t.profile_id = (select auth.uid())
              and t.status = 'active'
              and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
          )
          or exists (
            select 1 from public.nonprofit_admins a
            where a.nonprofit_id = task_installs.nonprofit_id
              and a.user_id = (select auth.uid())
              and a.status = 'active'
              and a.role in ('owner', 'admin', 'member')
          )
        )
      )
      or exists (
        select 1 from public.nonprofit_admins a
        where a.nonprofit_id = task_installs.nonprofit_id
          and a.user_id = (select auth.uid())
          and a.status = 'active'
          and a.role in ('owner', 'admin')
      )
      or exists (
        select 1 from public.nonprofit_team t
        where t.nonprofit_id = task_installs.nonprofit_id
          and t.profile_id = (select auth.uid())
          and t.status = 'active'
          and coalesce(t.operator_role, case lower(btrim(coalesce(t.role, '')))
            when 'owner' then 'owner' when 'founder' then 'owner'
            when 'admin' then 'admin' when 'executive_director' then 'admin'
            else 'operator' end) in ('owner', 'admin')
      )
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

-- Hidden: a person sees, adds and removes only their own rows, in an org where
-- they hold an active seat with a role.
drop policy if exists task_install_hidden_select on public.task_install_hidden;
create policy task_install_hidden_select on public.task_install_hidden
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and (
      exists (
        select 1 from public.nonprofit_team t
        where t.nonprofit_id = task_install_hidden.nonprofit_id
          and t.profile_id = (select auth.uid())
          and t.status = 'active'
          and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
      )
      or exists (
        select 1 from public.nonprofit_admins a
        where a.nonprofit_id = task_install_hidden.nonprofit_id
          and a.user_id = (select auth.uid())
          and a.status = 'active'
          and a.role in ('owner', 'admin', 'member')
      )
    )
  );

drop policy if exists task_install_hidden_insert on public.task_install_hidden;
create policy task_install_hidden_insert on public.task_install_hidden
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      exists (
        select 1 from public.nonprofit_team t
        where t.nonprofit_id = task_install_hidden.nonprofit_id
          and t.profile_id = (select auth.uid())
          and t.status = 'active'
          and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
      )
      or exists (
        select 1 from public.nonprofit_admins a
        where a.nonprofit_id = task_install_hidden.nonprofit_id
          and a.user_id = (select auth.uid())
          and a.status = 'active'
          and a.role in ('owner', 'admin', 'member')
      )
    )
  );

drop policy if exists task_install_hidden_delete on public.task_install_hidden;
create policy task_install_hidden_delete on public.task_install_hidden
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    and (
      exists (
        select 1 from public.nonprofit_team t
        where t.nonprofit_id = task_install_hidden.nonprofit_id
          and t.profile_id = (select auth.uid())
          and t.status = 'active'
          and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
      )
      or exists (
        select 1 from public.nonprofit_admins a
        where a.nonprofit_id = task_install_hidden.nonprofit_id
          and a.user_id = (select auth.uid())
          and a.status = 'active'
          and a.role in ('owner', 'admin', 'member')
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 8. RLS for phil_task_runner
-- ---------------------------------------------------------------------------

-- Its own seat rows only. nonprofit_admins also carries a TO public self-read
-- policy on prod; this one names the role so tightening that one never breaks
-- the runner silently.
drop policy if exists nonprofit_team_task_runner_self on public.nonprofit_team;
create policy nonprofit_team_task_runner_self on public.nonprofit_team
  for select to phil_task_runner
  using (profile_id = (select auth.uid()));

drop policy if exists nonprofit_admins_task_runner_self on public.nonprofit_admins;
create policy nonprofit_admins_task_runner_self on public.nonprofit_admins
  for select to phil_task_runner
  using (user_id = (select auth.uid()));

-- Installs the person added, enabled and live, while they hold an active seat
-- with a role. This is the per-run re-check.
drop policy if exists task_installs_task_runner_select on public.task_installs;
create policy task_installs_task_runner_select on public.task_installs
  for select to phil_task_runner
  using (
    added_by = (select auth.uid())
    and enabled
    and retired_at is null
    and deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team t
        where t.nonprofit_id = task_installs.nonprofit_id
          and t.profile_id = (select auth.uid())
          and t.status = 'active'
          and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
      )
      or exists (
        select 1 from public.nonprofit_admins a
        where a.nonprofit_id = task_installs.nonprofit_id
          and a.user_id = (select auth.uid())
          and a.status = 'active'
          and a.role in ('owner', 'admin', 'member')
      )
    )
  );

-- Templates and pinned versions behind those installs (the subqueries run under
-- the runner's own install policy).
drop policy if exists task_templates_task_runner_select on public.task_templates;
create policy task_templates_task_runner_select on public.task_templates
  for select to phil_task_runner
  using (
    exists (
      select 1 from public.task_installs i
      where i.template_id = task_templates.id
    )
  );

drop policy if exists task_template_versions_task_runner_select on public.task_template_versions;
create policy task_template_versions_task_runner_select on public.task_template_versions
  for select to phil_task_runner
  using (
    exists (
      select 1 from public.task_installs i
      where i.template_id = task_template_versions.template_id
        and i.pinned_version = task_template_versions.version
    )
  );

drop policy if exists task_runs_task_runner_select on public.task_runs;
create policy task_runs_task_runner_select on public.task_runs
  for select to phil_task_runner
  using (
    exists (
      select 1 from public.task_installs i
      where i.id = task_runs.install_id
        and i.nonprofit_id = task_runs.nonprofit_id
    )
  );

-- A run is written for a visible install, in its org, at a level no higher than
-- the install's; an Auto run also needs the person's admin seat, re-read now.
drop policy if exists task_runs_task_runner_insert on public.task_runs;
create policy task_runs_task_runner_insert on public.task_runs
  for insert to phil_task_runner
  with check (
    level is not null
    and exists (
      select 1 from public.task_installs i
      where i.id = task_runs.install_id
        and i.nonprofit_id = task_runs.nonprofit_id
        and array_position(array['suggest', 'approve', 'auto'], task_runs.level)
          <= array_position(array['suggest', 'approve', 'auto'], i.level)
    )
    and (
      level <> 'auto'
      or exists (
        select 1 from public.nonprofit_admins a
        where a.nonprofit_id = task_runs.nonprofit_id
          and a.user_id = (select auth.uid())
          and a.status = 'active'
          and a.role in ('owner', 'admin')
      )
      or exists (
        select 1 from public.nonprofit_team t
        where t.nonprofit_id = task_runs.nonprofit_id
          and t.profile_id = (select auth.uid())
          and t.status = 'active'
          and coalesce(t.operator_role, case lower(btrim(coalesce(t.role, '')))
            when 'owner' then 'owner' when 'founder' then 'owner'
            when 'admin' then 'admin' when 'executive_director' then 'admin'
            else 'operator' end) in ('owner', 'admin')
      )
    )
  );

drop policy if exists task_runs_task_runner_update on public.task_runs;
create policy task_runs_task_runner_update on public.task_runs
  for update to phil_task_runner
  using (
    exists (
      select 1 from public.task_installs i
      where i.id = task_runs.install_id
        and i.nonprofit_id = task_runs.nonprofit_id
    )
  )
  with check (
    exists (
      select 1 from public.task_installs i
      where i.id = task_runs.install_id
        and i.nonprofit_id = task_runs.nonprofit_id
        and array_position(array['suggest', 'approve', 'auto'], task_runs.level)
          <= array_position(array['suggest', 'approve', 'auto'], i.level)
    )
    and (
      level <> 'auto'
      or exists (
        select 1 from public.nonprofit_admins a
        where a.nonprofit_id = task_runs.nonprofit_id
          and a.user_id = (select auth.uid())
          and a.status = 'active'
          and a.role in ('owner', 'admin')
      )
      or exists (
        select 1 from public.nonprofit_team t
        where t.nonprofit_id = task_runs.nonprofit_id
          and t.profile_id = (select auth.uid())
          and t.status = 'active'
          and coalesce(t.operator_role, case lower(btrim(coalesce(t.role, '')))
            when 'owner' then 'owner' when 'founder' then 'owner'
            when 'admin' then 'admin' when 'executive_director' then 'admin'
            else 'operator' end) in ('owner', 'admin')
      )
    )
  );
