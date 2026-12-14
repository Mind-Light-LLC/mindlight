-- 20261211055110_workspace_card_and_page_sharing.sql
--
-- Phase 3: First-class UUID identities for Action Cards, Per-Workspace Placements
-- (with soft-discard), Individual Card Shares, and Cross-Org Workspace Page Shares.
--
-- WHY
-- 1. Individual Action Cards (`workspace_action_cards`) carry their own UUID so a
--    card can live in multiple workspaces, be shared individually across workspaces
--    or nonprofits (`live_linked` under a bilateral grant or `descriptor_only`
--    template share per D-2026-10-06d), or be soft-discarded from one workspace
--    without destroying its audit trail or affecting other workspaces.
-- 2. Individual Workspace Pages (`workspace_page_shares`) carry their own page UUID
--    so a nonprofit can share one workspace room with an individual, another
--    nonprofit, a foundation, or a corporate partner without granting org-wide
--    team access.
--
-- SECURITY
-- * Zero SECURITY DEFINER functions. All RLS policies use `auth.uid()` and the
--   existing SECURITY INVOKER helper `public.stakeholder_scope_access`.
-- * Confidential cards (`confidentiality = 'restricted_never_share'`) are blocked
--   from `workspace_card_shares` at the RLS `WITH CHECK` layer.
-- * Born-open defaults are explicitly revoked from PUBLIC and anon.
-- * Additive only: four new tables, indexes, and RLS policies. Nothing existing
--   is dropped or altered.

-- ---------------------------------------------------------------------------
-- 1. public.workspace_action_cards
-- ---------------------------------------------------------------------------

create table if not exists public.workspace_action_cards (
  id uuid primary key default gen_random_uuid(),
  owner_scope_id text not null check (char_length(owner_scope_id) between 1 and 200),
  tenant_id text not null generated always as (owner_scope_id) stored,
  contract_key text not null check (char_length(btrim(contract_key)) between 1 and 120),
  origin_card_id uuid references public.workspace_action_cards(id) on delete set null,
  confidentiality text not null default 'standard'
    check (confidentiality in ('standard', 'restricted_never_share')),
  descriptor_config jsonb not null default '{}'::jsonb
    check (jsonb_typeof(descriptor_config) = 'object'),
  status text not null default 'active'
    check (status in ('active', 'discarded', 'archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists workspace_action_cards_owner_idx
  on public.workspace_action_cards (owner_scope_id, status)
  where deleted_at is null;

create index if not exists workspace_action_cards_origin_idx
  on public.workspace_action_cards (origin_card_id)
  where origin_card_id is not null;

-- ---------------------------------------------------------------------------
-- 2. public.workspace_card_placements
-- ---------------------------------------------------------------------------

create table if not exists public.workspace_card_placements (
  id uuid primary key default gen_random_uuid(),
  workspace_scope_id text not null check (char_length(workspace_scope_id) between 1 and 200),
  tenant_id text not null generated always as (workspace_scope_id) stored,
  page_id uuid not null,
  card_id uuid not null references public.workspace_action_cards(id) on delete cascade,
  grid_slot jsonb not null default '{"colSpan":2,"rowSpan":1,"order":0}'::jsonb
    check (jsonb_typeof(grid_slot) = 'object'),
  discarded_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create unique index if not exists workspace_card_placements_page_card_uniq
  on public.workspace_card_placements (page_id, card_id)
  where deleted_at is null;

create index if not exists workspace_card_placements_scope_page_idx
  on public.workspace_card_placements (workspace_scope_id, page_id)
  where deleted_at is null and discarded_at is null;

-- ---------------------------------------------------------------------------
-- 3. public.workspace_card_shares
-- ---------------------------------------------------------------------------

create table if not exists public.workspace_card_shares (
  id uuid primary key default gen_random_uuid(),
  owner_scope_id text not null check (char_length(owner_scope_id) between 1 and 200),
  tenant_id text not null generated always as (owner_scope_id) stored,
  card_id uuid not null references public.workspace_action_cards(id) on delete cascade,
  target_scope_id text not null check (char_length(target_scope_id) between 1 and 200),
  target_kind text not null check (target_kind in ('nonprofit', 'principal', 'user')),
  bilateral_grant_id uuid references public.bilateral_workspace_grants(id) on delete set null,
  share_mode text not null check (share_mode in ('live_linked', 'descriptor_only')),
  access_level text not null default 'view' check (access_level in ('view', 'interact')),
  status text not null default 'active' check (status in ('active', 'revoked')),
  expires_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint workspace_card_shares_live_grant_check
    check (share_mode = 'descriptor_only' or bilateral_grant_id is not null or target_kind = 'user')
);

create index if not exists workspace_card_shares_target_idx
  on public.workspace_card_shares (target_scope_id, status)
  where deleted_at is null;

create index if not exists workspace_card_shares_card_idx
  on public.workspace_card_shares (card_id, status)
  where deleted_at is null;

-- ---------------------------------------------------------------------------
-- 4. public.workspace_page_shares
-- ---------------------------------------------------------------------------

create table if not exists public.workspace_page_shares (
  id uuid primary key default gen_random_uuid(),
  owner_scope_id text not null check (char_length(owner_scope_id) between 1 and 200),
  tenant_id text not null generated always as (owner_scope_id) stored,
  page_id uuid not null,
  target_scope_id text not null check (char_length(target_scope_id) between 1 and 200),
  target_kind text not null check (target_kind in ('nonprofit', 'principal', 'user')),
  bilateral_grant_id uuid references public.bilateral_workspace_grants(id) on delete set null,
  access_level text not null default 'view' check (access_level in ('view', 'interact', 'coordinate')),
  status text not null default 'active' check (status in ('active', 'revoked')),
  expires_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists workspace_page_shares_target_idx
  on public.workspace_page_shares (target_scope_id, status)
  where deleted_at is null;

create index if not exists workspace_page_shares_page_idx
  on public.workspace_page_shares (page_id, status)
  where deleted_at is null;

-- ---------------------------------------------------------------------------
-- 5. Privileges & RLS (strip born-open defaults)
-- ---------------------------------------------------------------------------

revoke all on table public.workspace_action_cards from public, anon, authenticated, service_role;
revoke all on table public.workspace_card_placements from public, anon, authenticated, service_role;
revoke all on table public.workspace_card_shares from public, anon, authenticated, service_role;
revoke all on table public.workspace_page_shares from public, anon, authenticated, service_role;

grant select, insert, update on table public.workspace_action_cards to authenticated;
grant select, insert, update on table public.workspace_card_placements to authenticated;
grant select, insert, update on table public.workspace_card_shares to authenticated;
grant select, insert, update on table public.workspace_page_shares to authenticated;

grant all on table public.workspace_action_cards to service_role;
grant all on table public.workspace_card_placements to service_role;
grant all on table public.workspace_card_shares to service_role;
grant all on table public.workspace_page_shares to service_role;

alter table public.workspace_action_cards enable row level security;
alter table public.workspace_card_placements enable row level security;
alter table public.workspace_card_shares enable row level security;
alter table public.workspace_page_shares enable row level security;

-- workspace_action_cards policies
drop policy if exists workspace_action_cards_select on public.workspace_action_cards;
create policy workspace_action_cards_select on public.workspace_action_cards
  for select to authenticated
  using (
    deleted_at is null
    and (
      public.stakeholder_scope_access(owner_scope_id, null, false)
      or (
        confidentiality <> 'restricted_never_share'
        and exists (
          select 1
          from public.workspace_card_shares s
          where s.card_id = workspace_action_cards.id
            and s.deleted_at is null
            and s.status = 'active'
            and (s.expires_at is null or s.expires_at > now())
            and (
              (s.target_kind = 'user' and s.target_scope_id = (select auth.uid())::text)
              or (
                s.target_kind in ('nonprofit', 'principal')
                and public.stakeholder_scope_access(s.target_scope_id, s.target_kind, false)
              )
            )
        )
      )
    )
  );

drop policy if exists workspace_action_cards_insert on public.workspace_action_cards;
create policy workspace_action_cards_insert on public.workspace_action_cards
  for insert to authenticated
  with check (
    public.stakeholder_scope_access(owner_scope_id, null, true)
  );

drop policy if exists workspace_action_cards_update on public.workspace_action_cards;
create policy workspace_action_cards_update on public.workspace_action_cards
  for update to authenticated
  using (public.stakeholder_scope_access(owner_scope_id, null, true))
  with check (public.stakeholder_scope_access(owner_scope_id, null, true));

-- workspace_card_placements policies
drop policy if exists workspace_card_placements_select on public.workspace_card_placements;
create policy workspace_card_placements_select on public.workspace_card_placements
  for select to authenticated
  using (
    deleted_at is null
    and (
      public.stakeholder_scope_access(workspace_scope_id, null, false)
      or exists (
        select 1
        from public.workspace_page_shares ps
        where ps.page_id = workspace_card_placements.page_id
          and ps.deleted_at is null
          and ps.status = 'active'
          and (ps.expires_at is null or ps.expires_at > now())
          and (
            (ps.target_kind = 'user' and ps.target_scope_id = (select auth.uid())::text)
            or (
              ps.target_kind in ('nonprofit', 'principal')
              and public.stakeholder_scope_access(ps.target_scope_id, ps.target_kind, false)
            )
          )
      )
    )
  );

drop policy if exists workspace_card_placements_insert on public.workspace_card_placements;
create policy workspace_card_placements_insert on public.workspace_card_placements
  for insert to authenticated
  with check (public.stakeholder_scope_access(workspace_scope_id, null, true));

drop policy if exists workspace_card_placements_update on public.workspace_card_placements;
create policy workspace_card_placements_update on public.workspace_card_placements
  for update to authenticated
  using (public.stakeholder_scope_access(workspace_scope_id, null, true))
  with check (public.stakeholder_scope_access(workspace_scope_id, null, true));

-- workspace_card_shares policies (never allow sharing confidential cards)
drop policy if exists workspace_card_shares_select on public.workspace_card_shares;
create policy workspace_card_shares_select on public.workspace_card_shares
  for select to authenticated
  using (
    deleted_at is null
    and (
      public.stakeholder_scope_access(owner_scope_id, null, false)
      or (target_kind = 'user' and target_scope_id = (select auth.uid())::text)
      or (
        target_kind in ('nonprofit', 'principal')
        and public.stakeholder_scope_access(target_scope_id, target_kind, false)
      )
    )
  );

drop policy if exists workspace_card_shares_insert on public.workspace_card_shares;
create policy workspace_card_shares_insert on public.workspace_card_shares
  for insert to authenticated
  with check (
    public.stakeholder_scope_access(owner_scope_id, null, true)
    and exists (
      select 1
      from public.workspace_action_cards c
      where c.id = workspace_card_shares.card_id
        and c.owner_scope_id = workspace_card_shares.owner_scope_id
        and c.deleted_at is null
        and c.confidentiality <> 'restricted_never_share'
    )
  );

drop policy if exists workspace_card_shares_update on public.workspace_card_shares;
create policy workspace_card_shares_update on public.workspace_card_shares
  for update to authenticated
  using (public.stakeholder_scope_access(owner_scope_id, null, true))
  with check (public.stakeholder_scope_access(owner_scope_id, null, true));

-- workspace_page_shares policies
drop policy if exists workspace_page_shares_select on public.workspace_page_shares;
create policy workspace_page_shares_select on public.workspace_page_shares
  for select to authenticated
  using (
    deleted_at is null
    and (
      public.stakeholder_scope_access(owner_scope_id, null, false)
      or (target_kind = 'user' and target_scope_id = (select auth.uid())::text)
      or (
        target_kind in ('nonprofit', 'principal')
        and public.stakeholder_scope_access(target_scope_id, target_kind, false)
      )
    )
  );

drop policy if exists workspace_page_shares_insert on public.workspace_page_shares;
create policy workspace_page_shares_insert on public.workspace_page_shares
  for insert to authenticated
  with check (public.stakeholder_scope_access(owner_scope_id, null, true));

drop policy if exists workspace_page_shares_update on public.workspace_page_shares;
create policy workspace_page_shares_update on public.workspace_page_shares
  for update to authenticated
  using (public.stakeholder_scope_access(owner_scope_id, null, true))
  with check (public.stakeholder_scope_access(owner_scope_id, null, true));
