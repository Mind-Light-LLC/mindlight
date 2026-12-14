-- 20261005170612_task_bank_foundation.sql
--
-- Allocated by: npm run migrations:new -- task_bank_foundation
--
-- WHAT THIS ADDS. The task bank, v1 (TASK-BANK-001). Four new tables, RLS on
-- from the start, nothing existing altered, no data written:
--
--   task_templates          a template a nonprofit writes: instructions, the
--                           catalog actions it may use, a schedule and a default
--                           trust level. It never carries data; it runs inside
--                           the installer's org with the installer's permissions,
--                           and every write goes through the approval queue.
--   task_template_versions  an immutable snapshot per version, so an install
--                           pins exactly what it agreed to run.
--   task_installs           one org's install of one template at one version.
--   task_runs               one run of a task (a template install or a built-in
--                           agent). The runtime writes it with service_role.
--
-- PRODUCT RULES ENCODED HERE (founder decisions, 2026-10-04/05):
--   * A task is one DELIVERED result. task_runs.counted can only be true on a
--     delivered run, so failed, blocked and cancelled runs never count.
--   * A large skill counts as several units (1..8), declared before it runs.
--   * v1 is free sharing only: price_addon_cents is forced to 0 by a CHECK until
--     paid listings clear legal review.
--   * Shared templates run at 'suggest' or 'approve' only. There is no 'auto'.
--   * Publication is gated: an author may set review_status only to 'draft' or
--     'retired'. 'checks_passed', 'listed' and 'rejected' are set by the review
--     path (service_role), so no org lists its own template to other orgs.
--
-- KEY TYPE. public.nonprofits.id is TEXT on prod (read live 2026-10-05), so
-- every nonprofit reference here is text, not uuid. The FK would not create
-- otherwise.
--
-- MEMBERSHIP. Active rows only, in nonprofit_team (access) or nonprofit_admins
-- (ownership); ignoring nonprofit_admins.status was the 2026-09 finding
-- (20260913211720_rls_status_gates). Read live 2026-10-05: coordination_is_member
-- (text, uuid) is exactly this rule but only postgres may execute it;
-- can_access_nonprofit_id(text) on prod has no status test (20260913211720 not
-- applied); _internal.is_member_of_tenant admits a NULL status. So policies
-- inline coordination_is_member's body, the shape of bug_reports_select_org
-- (20260917095739). Every predicate carries a status AND a role test; no
-- policy admits on membership alone. Read = an ACTIVE nonprofit_team row with
-- a role (operator_role or legacy role set), or an ACTIVE nonprofit_admins row
-- in owner/admin/member. Write (admin or owner) = an ACTIVE nonprofit_admins
-- owner/admin, or an ACTIVE nonprofit_team row whose EFFECTIVE operator role is
-- owner/admin: operator_role when set, else the legacy role mapped as
-- getEffectiveOperatorRole does (owner/founder -> owner, admin/
-- executive_director -> admin), the shape of 20261007035439. Keying on the
-- legacy role alone would keep a write for a member whose operator_role was
-- lowered. No SECURITY DEFINER function or view is created.
--
-- GRANTS. New tables are born granted to anon (rxtm) and authenticated (all)
-- via pg_default_acl, so each is stripped from public, anon and authenticated,
-- then granted back the minimum; column-level UPDATE keeps authors off the
-- author, price and tenant columns. Details: docs/engineering/TASK_BANK.md.
--
-- DEPLOY. Do not apply from a cell. Applying is the founder's step, then
-- npm run types:supabase. Nothing reads these tables until then.

-- ---------------------------------------------------------------------------
-- 1. task_templates
-- ---------------------------------------------------------------------------

create table if not exists public.task_templates (
  id uuid primary key default gen_random_uuid(),
  author_nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (author_nonprofit_id) stored,
  author_user_id uuid references auth.users(id) on delete set null,
  name text not null check (char_length(name) between 3 and 120),
  summary text not null check (char_length(summary) <= 500),
  instructions text not null check (char_length(instructions) between 1 and 8000),
  allowed_actions text[] not null default '{}'
    check (cardinality(allowed_actions) <= 20 and array_position(allowed_actions, null) is null),
  schedule text not null
    check (schedule in ('on_event', 'daily', 'weekly', 'monthly', 'on_request')),
  schedule_event text
    check (schedule_event is null or char_length(schedule_event) between 1 and 120),
  default_level text not null check (default_level in ('suggest', 'approve')),
  size_units smallint not null default 1 check (size_units between 1 and 8),
  price_addon_cents integer not null default 0
    constraint task_templates_price_free_v1 check (price_addon_cents = 0),
  visibility text not null default 'private' check (visibility in ('private', 'shared')),
  review_status text not null default 'draft'
    check (review_status in ('draft', 'checks_passed', 'listed', 'rejected', 'retired')),
  current_version integer not null default 1 check (current_version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- Target of the versions table's composite FK, so a snapshot's author org is
  -- always its template's author org.
  constraint task_templates_id_author_key unique (id, author_nonprofit_id)
);

comment on table public.task_templates is
  'Task bank templates (TASK-BANK-001). Instructions plus permitted catalog actions, schedule and default trust level. Never carries data; runs in the installer''s org under the installer''s permissions. Retire instead of delete.';
comment on column public.task_templates.price_addon_cents is
  'Creator add-on per run, in cents. Forced to 0 by task_templates_price_free_v1: paid listings (creator payouts) wait for counsel. Drop that CHECK only with the legal sign-off.';
comment on column public.task_templates.review_status is
  'Authors may set draft or retired only (RLS WITH CHECK). checks_passed, listed and rejected are written by the review path with service_role.';

create index if not exists task_templates_author_idx
  on public.task_templates (author_nonprofit_id);
create index if not exists task_templates_listed_idx
  on public.task_templates (created_at desc)
  where visibility = 'shared' and review_status = 'listed' and deleted_at is null;

drop trigger if exists task_templates_touch_updated_at on public.task_templates;
create trigger task_templates_touch_updated_at
  before update on public.task_templates
  for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- 2. task_template_versions (immutable)
-- ---------------------------------------------------------------------------

create table if not exists public.task_template_versions (
  template_id uuid not null,
  version integer not null check (version >= 1),
  id uuid not null default gen_random_uuid() unique,
  author_nonprofit_id text not null,
  tenant_id text not null generated always as (author_nonprofit_id) stored,
  instructions text not null check (char_length(instructions) between 1 and 8000),
  allowed_actions text[] not null default '{}'
    check (cardinality(allowed_actions) <= 20 and array_position(allowed_actions, null) is null),
  schedule text not null
    check (schedule in ('on_event', 'daily', 'weekly', 'monthly', 'on_request')),
  schedule_event text
    check (schedule_event is null or char_length(schedule_event) between 1 and 120),
  default_level text not null check (default_level in ('suggest', 'approve')),
  size_units smallint not null default 1 check (size_units between 1 and 8),
  created_at timestamptz not null default now(),
  -- Row contract columns. A snapshot is never updated or deleted by a client:
  -- there is no UPDATE or DELETE grant or policy for authenticated.
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (template_id, version),
  constraint task_template_versions_template_fkey
    foreign key (template_id, author_nonprofit_id)
    references public.task_templates (id, author_nonprofit_id) on delete cascade
);

comment on table public.task_template_versions is
  'Immutable snapshot of a task template per version. Installs pin one. No client UPDATE or DELETE.';

-- ---------------------------------------------------------------------------
-- 3. task_installs
-- ---------------------------------------------------------------------------

create table if not exists public.task_installs (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  template_id uuid not null references public.task_templates(id) on delete cascade,
  pinned_version integer not null,
  level text not null check (level in ('suggest', 'approve')),
  enabled boolean not null default true,
  installed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint task_installs_org_template_key unique (nonprofit_id, template_id),
  constraint task_installs_version_fkey
    foreign key (template_id, pinned_version)
    references public.task_template_versions (template_id, version)
);

comment on table public.task_installs is
  'One org''s install of a task template, pinned to one immutable version. Runs in this org with this org''s permissions; writes go through the approval queue.';

create index if not exists task_installs_template_idx on public.task_installs (template_id);

drop trigger if exists task_installs_touch_updated_at on public.task_installs;
create trigger task_installs_touch_updated_at
  before update on public.task_installs
  for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- 4. task_runs (written by the runtime with service_role)
-- ---------------------------------------------------------------------------

create table if not exists public.task_runs (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  install_id uuid references public.task_installs(id) on delete set null,
  skill_key text not null check (char_length(skill_key) between 1 and 200),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'delivered', 'failed', 'blocked', 'cancelled')),
  units smallint not null default 1 check (units between 1 and 8),
  counted boolean not null default false,
  cost_usd numeric(12, 6) not null default 0 check (cost_usd >= 0),
  phil_assistant_run_id uuid,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint task_runs_counted_only_delivered check (not counted or status = 'delivered')
);

comment on table public.task_runs is
  'One run of a task. install_id is null for built-in agents. A run counts against the plan only when delivered (task_runs_counted_only_delivered); failed or blocked runs never count. Written by the runtime with service_role; members read.';

create index if not exists task_runs_org_created_idx on public.task_runs (nonprofit_id, created_at);
create index if not exists task_runs_install_idx on public.task_runs (install_id);

drop trigger if exists task_runs_touch_updated_at on public.task_runs;
create trigger task_runs_touch_updated_at
  before update on public.task_runs
  for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- 5. Grants: strip the born-open defaults, then grant back the minimum
-- ---------------------------------------------------------------------------

revoke all on table public.task_templates from public, anon, authenticated;
revoke all on table public.task_template_versions from public, anon, authenticated;
revoke all on table public.task_installs from public, anon, authenticated;
revoke all on table public.task_runs from public, anon, authenticated;

grant select, insert on table public.task_templates to authenticated;
grant update (
  name, summary, instructions, allowed_actions, schedule, schedule_event,
  default_level, size_units, visibility, review_status, current_version
) on table public.task_templates to authenticated;

grant select, insert on table public.task_template_versions to authenticated;

grant select, insert on table public.task_installs to authenticated;
grant update (pinned_version, level, enabled) on table public.task_installs to authenticated;

grant select on table public.task_runs to authenticated;

grant all on table public.task_templates to service_role;
grant all on table public.task_template_versions to service_role;
grant all on table public.task_installs to service_role;
grant all on table public.task_runs to service_role;

-- ---------------------------------------------------------------------------
-- 6. RLS
-- ---------------------------------------------------------------------------

alter table public.task_templates enable row level security;
alter table public.task_template_versions enable row level security;
alter table public.task_installs enable row level security;
alter table public.task_runs enable row level security;

-- Templates: members of the author org, or anyone signed in for a listed one.
drop policy if exists task_templates_select on public.task_templates;
create policy task_templates_select on public.task_templates
  for select to authenticated
  using (
    (visibility = 'shared' and review_status = 'listed' and deleted_at is null)
    or exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = task_templates.author_nonprofit_id
        and t.profile_id = (select auth.uid())
        and t.status = 'active'
        and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
    )
    or exists (
      select 1 from public.nonprofit_admins a
      where a.nonprofit_id = task_templates.author_nonprofit_id
        and a.user_id = (select auth.uid())
        and a.status = 'active'
        and a.role in ('owner', 'admin', 'member')
    )
  );

-- Templates: an active admin or owner of the author org creates a private
-- draft at version 1, as themselves.
drop policy if exists task_templates_insert on public.task_templates;
create policy task_templates_insert on public.task_templates
  for insert to authenticated
  with check (
    author_user_id = (select auth.uid())
    and visibility = 'private'
    and review_status = 'draft'
    and current_version = 1
    and (
      exists (
        select 1 from public.nonprofit_admins a
        where a.nonprofit_id = task_templates.author_nonprofit_id
          and a.user_id = (select auth.uid())
          and a.status = 'active'
          and a.role in ('owner', 'admin')
      )
      or exists (
        select 1 from public.nonprofit_team t
        where t.nonprofit_id = task_templates.author_nonprofit_id
          and t.profile_id = (select auth.uid())
          and t.status = 'active'
          and coalesce(t.operator_role, case lower(btrim(coalesce(t.role, '')))
            when 'owner' then 'owner' when 'founder' then 'owner'
            when 'admin' then 'admin' when 'executive_director' then 'admin'
            else 'operator' end) in ('owner', 'admin')
      )
    )
  );

-- Templates: the same admins edit; they may move review_status only to draft
-- or retired. No DELETE policy: retire instead.
drop policy if exists task_templates_update on public.task_templates;
create policy task_templates_update on public.task_templates
  for update to authenticated
  using (
    exists (
      select 1 from public.nonprofit_admins a
      where a.nonprofit_id = task_templates.author_nonprofit_id
        and a.user_id = (select auth.uid())
        and a.status = 'active'
        and a.role in ('owner', 'admin')
    )
    or exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = task_templates.author_nonprofit_id
        and t.profile_id = (select auth.uid())
        and t.status = 'active'
        and coalesce(t.operator_role, case lower(btrim(coalesce(t.role, '')))
          when 'owner' then 'owner' when 'founder' then 'owner'
          when 'admin' then 'admin' when 'executive_director' then 'admin'
          else 'operator' end) in ('owner', 'admin')
    )
  )
  with check (
    review_status in ('draft', 'retired')
    and (
      exists (
        select 1 from public.nonprofit_admins a
        where a.nonprofit_id = task_templates.author_nonprofit_id
          and a.user_id = (select auth.uid())
          and a.status = 'active'
          and a.role in ('owner', 'admin')
      )
      or exists (
        select 1 from public.nonprofit_team t
        where t.nonprofit_id = task_templates.author_nonprofit_id
          and t.profile_id = (select auth.uid())
          and t.status = 'active'
          and coalesce(t.operator_role, case lower(btrim(coalesce(t.role, '')))
            when 'owner' then 'owner' when 'founder' then 'owner'
            when 'admin' then 'admin' when 'executive_director' then 'admin'
            else 'operator' end) in ('owner', 'admin')
      )
    )
  );

-- Versions: visible exactly when the template is (the subquery runs under the
-- template's own policy).
drop policy if exists task_template_versions_select on public.task_template_versions;
create policy task_template_versions_select on public.task_template_versions
  for select to authenticated
  using (
    exists (
      select 1 from public.task_templates tt
      where tt.id = task_template_versions.template_id
    )
  );

-- Versions: written by an active admin or owner of the author org. The
-- composite FK pins author_nonprofit_id to the template's author org.
drop policy if exists task_template_versions_insert on public.task_template_versions;
create policy task_template_versions_insert on public.task_template_versions
  for insert to authenticated
  with check (
    exists (
      select 1 from public.nonprofit_admins a
      where a.nonprofit_id = task_template_versions.author_nonprofit_id
        and a.user_id = (select auth.uid())
        and a.status = 'active'
        and a.role in ('owner', 'admin')
    )
    or exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = task_template_versions.author_nonprofit_id
        and t.profile_id = (select auth.uid())
        and t.status = 'active'
        and coalesce(t.operator_role, case lower(btrim(coalesce(t.role, '')))
          when 'owner' then 'owner' when 'founder' then 'owner'
          when 'admin' then 'admin' when 'executive_director' then 'admin'
          else 'operator' end) in ('owner', 'admin')
    )
  );

-- Installs: members of the installer org read.
drop policy if exists task_installs_select on public.task_installs;
create policy task_installs_select on public.task_installs
  for select to authenticated
  using (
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
  );

-- Installs: an active admin or owner of the installer org installs, as
-- themselves, a template that is listed and shared or their own org's.
drop policy if exists task_installs_insert on public.task_installs;
create policy task_installs_insert on public.task_installs
  for insert to authenticated
  with check (
    installed_by = (select auth.uid())
    and (
      exists (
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
    )
  );

drop policy if exists task_installs_update on public.task_installs;
create policy task_installs_update on public.task_installs
  for update to authenticated
  using (
    exists (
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
      exists (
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
    )
  );

-- Runs: members of the org read. No client INSERT, UPDATE or DELETE policy:
-- the runtime writes with service_role, which bypasses RLS.
drop policy if exists task_runs_select on public.task_runs;
create policy task_runs_select on public.task_runs
  for select to authenticated
  using (
    exists (
      select 1 from public.nonprofit_team t
      where t.nonprofit_id = task_runs.nonprofit_id
        and t.profile_id = (select auth.uid())
        and t.status = 'active'
        and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
    )
    or exists (
      select 1 from public.nonprofit_admins a
      where a.nonprofit_id = task_runs.nonprofit_id
        and a.user_id = (select auth.uid())
        and a.status = 'active'
        and a.role in ('owner', 'admin', 'member')
    )
  );
