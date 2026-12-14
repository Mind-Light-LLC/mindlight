-- 20261205210300_principal_workspaces_and_card_layouts.sql
--
-- Multi-Stakeholder Data Orchestration Layer, Cell 3 (additive only).
--
-- Creates scope-safe custom workspaces (GenesisSheet Describe / Store / CSV
-- persistence), their store rows, and per-room card size layouts
-- (1x1 | 2x1 | 2x2 | 4x1). Every row is keyed by workspace_scope_id so the same
-- tables serve a nonprofit workspace and a non-nonprofit stakeholder principal
-- (board, foundation, corporate, donor, beneficiary) whose nonprofit id is null.
--
-- KEY TYPE. public.nonprofits.id is TEXT (baseline, e.g.
-- 'mind-light-test-nonprofit'), while public.stakeholder_principals.id is uuid
-- (20261205210100). workspace_scope_id is therefore TEXT: it holds either a
-- nonprofit id or a principal uuid rendered as text. A uuid column could never
-- hold a nonprofit scope.
--
-- MEMBERSHIP. One SECURITY INVOKER helper, public.stakeholder_scope_access,
-- evaluates the caller's own membership rows under the caller's privileges:
--   * principal arm: an ACTIVE public.principal_memberships row for the caller
--     whose principal_id::text equals the scope id. Writes exclude 'observer'.
--   * nonprofit arm (repo pattern from 20261005170612_task_bank_foundation):
--     an ACTIVE nonprofit_team row with a role, or an ACTIVE nonprofit_admins
--     row in owner/admin/member. Writes exclude operator_role 'viewer'.
-- p_scope_kind narrows to one arm; null checks both (card layouts carry no
-- scope_kind column). Every arm requires a real active membership, so checking
-- both never widens access beyond the caller's own memberships.
--
-- No SECURITY DEFINER function is created. Grants are stripped from PUBLIC and
-- anon in this migration (tables and functions are born open by default ACL).
-- Additive only: every statement creates or grants; nothing existing is removed
-- or rewritten. The tables are new, so no prior policy or trigger exists.

-- ---------------------------------------------------------------------------
-- 1. Membership helper (SECURITY INVOKER)
-- ---------------------------------------------------------------------------

create or replace function public.stakeholder_scope_access(
  p_scope_id text,
  p_scope_kind text,
  p_for_write boolean
) returns boolean
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select
    p_scope_id is not null
    and (select auth.uid()) is not null
    and (
      (
        coalesce(p_scope_kind, 'principal') = 'principal'
        and exists (
          select 1
          from public.principal_memberships pm
          where pm.principal_id::text = p_scope_id
            and pm.user_id = (select auth.uid())
            and pm.status = 'active'
            and (not p_for_write or pm.role_tier in ('owner', 'admin', 'approver', 'member'))
        )
      )
      or (
        coalesce(p_scope_kind, 'nonprofit') = 'nonprofit'
        and (
          exists (
            select 1
            from public.nonprofit_team t
            where t.nonprofit_id = p_scope_id
              and t.profile_id = (select auth.uid())
              and t.status = 'active'
              and coalesce(nullif(btrim(t.operator_role), ''), nullif(btrim(t.role), '')) is not null
              and (not p_for_write or coalesce(t.operator_role, 'operator') <> 'viewer')
          )
          or exists (
            select 1
            from public.nonprofit_admins a
            where a.nonprofit_id = p_scope_id
              and a.user_id = (select auth.uid())
              and a.status = 'active'
              and a.role in ('owner', 'admin', 'member')
          )
          or exists (
            select 1
            from public.nonprofits n
            where n.id = p_scope_id
              and n.owner_id = (select auth.uid())
          )
        )
      )
    );
$$;

revoke all on function public.stakeholder_scope_access(text, text, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.stakeholder_scope_access(text, text, boolean)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. stakeholder_custom_workspaces
-- ---------------------------------------------------------------------------

create table if not exists public.stakeholder_custom_workspaces (
  id uuid primary key default gen_random_uuid(),
  workspace_scope_id text not null check (char_length(workspace_scope_id) between 1 and 200),
  tenant_id text not null generated always as (workspace_scope_id) stored,
  scope_kind text not null check (scope_kind in ('nonprofit', 'principal')),
  slug text not null check (slug ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  label text not null check (char_length(label) between 1 and 120),
  icon_name text not null default 'Layers',
  color_id text not null default 'iris',
  source_mode text not null default 'describe'
    check (source_mode in ('describe', 'store', 'csv', 'template')),
  schema_columns jsonb not null default '[]'::jsonb
    check (jsonb_typeof(schema_columns) = 'array'),
  provenance_summary text not null default 'Workspace record',
  sort_order integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (workspace_scope_id, slug)
);

create index if not exists idx_stakeholder_custom_workspaces_scope
  on public.stakeholder_custom_workspaces (workspace_scope_id);
create index if not exists idx_stakeholder_custom_workspaces_created_by
  on public.stakeholder_custom_workspaces (created_by);

-- ---------------------------------------------------------------------------
-- 3. stakeholder_store_rows
-- ---------------------------------------------------------------------------

create table if not exists public.stakeholder_store_rows (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.stakeholder_custom_workspaces(id) on delete cascade,
  workspace_scope_id text not null check (char_length(workspace_scope_id) between 1 and 200),
  tenant_id text not null generated always as (workspace_scope_id) stored,
  row_data jsonb not null default '{}'::jsonb check (jsonb_typeof(row_data) = 'object'),
  source_origin text not null default 'manual'
    check (source_origin in ('manual', 'csv', 'describe', 'template', 'phil')),
  provenance_ref text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists idx_stakeholder_store_rows_workspace_id
  on public.stakeholder_store_rows (workspace_id);
create index if not exists idx_stakeholder_store_rows_scope
  on public.stakeholder_store_rows (workspace_scope_id);
create index if not exists idx_stakeholder_store_rows_created_by
  on public.stakeholder_store_rows (created_by);

-- ---------------------------------------------------------------------------
-- 4. stakeholder_card_layouts
-- ---------------------------------------------------------------------------

create table if not exists public.stakeholder_card_layouts (
  id uuid primary key default gen_random_uuid(),
  workspace_scope_id text not null check (char_length(workspace_scope_id) between 1 and 200),
  tenant_id text not null generated always as (workspace_scope_id) stored,
  room_key text not null check (char_length(room_key) between 1 and 80),
  card_key text not null check (char_length(card_key) between 1 and 120),
  size_span text not null default '2x1' check (size_span in ('1x1', '2x1', '2x2', '4x1')),
  position_index integer not null default 0 check (position_index >= 0),
  hidden boolean not null default false,
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (workspace_scope_id, room_key, card_key)
);

create index if not exists idx_stakeholder_card_layouts_scope
  on public.stakeholder_card_layouts (workspace_scope_id);
create index if not exists idx_stakeholder_card_layouts_updated_by
  on public.stakeholder_card_layouts (updated_by);

-- ---------------------------------------------------------------------------
-- 5. updated_at maintenance
-- ---------------------------------------------------------------------------

create trigger trg_stakeholder_custom_workspaces_updated_at
  before update on public.stakeholder_custom_workspaces
  for each row execute function public.update_updated_at_column();

create trigger trg_stakeholder_store_rows_updated_at
  before update on public.stakeholder_store_rows
  for each row execute function public.update_updated_at_column();

create trigger trg_stakeholder_card_layouts_updated_at
  before update on public.stakeholder_card_layouts
  for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- 6. Grants: strip born-open defaults, grant back the minimum
-- ---------------------------------------------------------------------------

revoke all on table public.stakeholder_custom_workspaces from public, anon, authenticated, service_role;
revoke all on table public.stakeholder_store_rows from public, anon, authenticated, service_role;
revoke all on table public.stakeholder_card_layouts from public, anon, authenticated, service_role;

grant select, insert, update, delete on table public.stakeholder_custom_workspaces to authenticated;
grant select, insert, update, delete on table public.stakeholder_store_rows to authenticated;
grant select, insert, update, delete on table public.stakeholder_card_layouts to authenticated;
grant select, insert, update, delete on table public.stakeholder_custom_workspaces to service_role;
grant select, insert, update, delete on table public.stakeholder_store_rows to service_role;
grant select, insert, update, delete on table public.stakeholder_card_layouts to service_role;

-- ---------------------------------------------------------------------------
-- 7. Row level security
-- ---------------------------------------------------------------------------

alter table public.stakeholder_custom_workspaces enable row level security;
alter table public.stakeholder_store_rows enable row level security;
alter table public.stakeholder_card_layouts enable row level security;

-- Custom workspaces: active members of the scope read; non-observer members write.
create policy stakeholder_custom_workspaces_select on public.stakeholder_custom_workspaces
  for select to authenticated
  using (public.stakeholder_scope_access(workspace_scope_id, scope_kind, false));

create policy stakeholder_custom_workspaces_insert on public.stakeholder_custom_workspaces
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.stakeholder_scope_access(workspace_scope_id, scope_kind, true)
  );

create policy stakeholder_custom_workspaces_update on public.stakeholder_custom_workspaces
  for update to authenticated
  using (public.stakeholder_scope_access(workspace_scope_id, scope_kind, true))
  with check (public.stakeholder_scope_access(workspace_scope_id, scope_kind, true));

create policy stakeholder_custom_workspaces_delete on public.stakeholder_custom_workspaces
  for delete to authenticated
  using (public.stakeholder_scope_access(workspace_scope_id, scope_kind, true));

-- Store rows: visibility follows the parent workspace, and the row's scope must
-- match its parent's scope so a row can never be filed under a foreign scope.
create policy stakeholder_store_rows_select on public.stakeholder_store_rows
  for select to authenticated
  using (
    exists (
      select 1 from public.stakeholder_custom_workspaces w
      where w.id = stakeholder_store_rows.workspace_id
        and w.workspace_scope_id = stakeholder_store_rows.workspace_scope_id
        and public.stakeholder_scope_access(w.workspace_scope_id, w.scope_kind, false)
    )
  );

create policy stakeholder_store_rows_insert on public.stakeholder_store_rows
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and exists (
      select 1 from public.stakeholder_custom_workspaces w
      where w.id = stakeholder_store_rows.workspace_id
        and w.workspace_scope_id = stakeholder_store_rows.workspace_scope_id
        and public.stakeholder_scope_access(w.workspace_scope_id, w.scope_kind, true)
    )
  );

create policy stakeholder_store_rows_update on public.stakeholder_store_rows
  for update to authenticated
  using (
    exists (
      select 1 from public.stakeholder_custom_workspaces w
      where w.id = stakeholder_store_rows.workspace_id
        and w.workspace_scope_id = stakeholder_store_rows.workspace_scope_id
        and public.stakeholder_scope_access(w.workspace_scope_id, w.scope_kind, true)
    )
  )
  with check (
    exists (
      select 1 from public.stakeholder_custom_workspaces w
      where w.id = stakeholder_store_rows.workspace_id
        and w.workspace_scope_id = stakeholder_store_rows.workspace_scope_id
        and public.stakeholder_scope_access(w.workspace_scope_id, w.scope_kind, true)
    )
  );

create policy stakeholder_store_rows_delete on public.stakeholder_store_rows
  for delete to authenticated
  using (
    exists (
      select 1 from public.stakeholder_custom_workspaces w
      where w.id = stakeholder_store_rows.workspace_id
        and w.workspace_scope_id = stakeholder_store_rows.workspace_scope_id
        and public.stakeholder_scope_access(w.workspace_scope_id, w.scope_kind, true)
    )
  );

-- Card layouts: no scope_kind column, so both membership arms are evaluated.
create policy stakeholder_card_layouts_select on public.stakeholder_card_layouts
  for select to authenticated
  using (public.stakeholder_scope_access(workspace_scope_id, null, false));

create policy stakeholder_card_layouts_insert on public.stakeholder_card_layouts
  for insert to authenticated
  with check (
    updated_by = (select auth.uid())
    and public.stakeholder_scope_access(workspace_scope_id, null, true)
  );

create policy stakeholder_card_layouts_update on public.stakeholder_card_layouts
  for update to authenticated
  using (public.stakeholder_scope_access(workspace_scope_id, null, true))
  with check (
    updated_by = (select auth.uid())
    and public.stakeholder_scope_access(workspace_scope_id, null, true)
  );

create policy stakeholder_card_layouts_delete on public.stakeholder_card_layouts
  for delete to authenticated
  using (public.stakeholder_scope_access(workspace_scope_id, null, true));
