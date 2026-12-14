-- 20261206200000_network_wave1_funder_data_rooms_and_warm_intros.sql
--
-- WHY THIS EXISTS.
-- Wave 1A schema for Mind Light Connected Platform Wave 1 (D-2026-12-06a,
-- dark-gated on mind-light-test-nonprofit first under the deploy-is-not-release
-- rule in AGENTS.md).
--
--   public.funder_data_rooms        Per-nonprofit configuration for the reusable
--                                   3-tier shared funder data room.
--   public.data_room_access_grants  Per-funder access requests, verification
--                                   tier, access tier, and approval/revocation
--                                   state for a nonprofit's data room.
--   public.warm_intro_threads       Zero-signup warm intro threads using a
--                                   SHA-256 hashed magic token for recipient
--                                   open, reply, and org claim flows.
--
-- Schema facts (live readback 2026-12-06):
--   * public.nonprofits.id is text.
--   * public.stakeholder_is_nonprofit_member(text) and
--     public.stakeholder_is_nonprofit_admin(text) exist in public.
--   * public.update_updated_at_column() exists in public.
--
-- Security posture (authenticated and service_role only; anon and PUBLIC hold
-- nothing):
--   * funder_data_rooms: read by active nonprofit members; insert/update/delete
--     by active nonprofit admins only.
--   * data_room_access_grants: read by active members of the target nonprofit
--     or requester org; insert by target nonprofit admins or as a pending
--     request by an active member of requester_org_id; update/delete by target
--     nonprofit admins only.
--   * warm_intro_threads: read by sender user, active members of sender_org_id,
--     or active members of claimed_org_id; insert by sender_user_id = auth.uid()
--     for an org they actively belong to; update/delete by sender user or
--     active admin of sender_org_id. Zero-signup magic-link actions run through
--     Edge Functions with service_role after hashing the presented token.
--
-- Additive only: three new tables, indexes, trigger, RLS, grants, policies.
-- No drops or alters to existing tables. No top-level transaction control.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.funder_data_rooms (
  nonprofit_id text primary key references public.nonprofits(id) on delete cascade,
  status text not null default 'draft'
    constraint funder_data_rooms_status_check
    check (status in ('draft', 'active', 'paused', 'archived')),
  public_profile_enabled boolean not null default false,
  standard_room_enabled boolean not null default false,
  auto_approve_verified_funders boolean not null default false,
  allowed_sections jsonb not null default '["overview","financials","programs","governance","compliance"]'::jsonb
    constraint funder_data_rooms_allowed_sections_array_check
    check (jsonb_typeof(allowed_sections) = 'array'),
  tenant_id text not null generated always as (nonprofit_id) stored,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.funder_data_rooms is
  'Reusable 3-tier shared funder data room configuration per nonprofit. Wave 1, D-2026-12-06a.';

create table if not exists public.data_room_access_grants (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  requester_org_id text,
  requester_org_name text not null
    constraint data_room_access_grants_org_name_length
    check (char_length(btrim(requester_org_name)) between 1 and 200),
  requester_org_type text not null
    constraint data_room_access_grants_org_type_check
    check (requester_org_type in ('foundation', 'corporation', 'nonprofit')),
  requester_ein text
    constraint data_room_access_grants_ein_format
    check (requester_ein is null or requester_ein ~ '^[0-9]{2}-?[0-9]{7}$'),
  verification_tier text not null default 'unclaimed_shadow'
    constraint data_room_access_grants_verification_tier_check
    check (verification_tier in ('unclaimed_shadow', 'claimed_unverified', 'verified_ein_domain')),
  access_tier text not null default 'standard'
    constraint data_room_access_grants_access_tier_check
    check (access_tier in ('standard', 'grant_addon')),
  grant_id text,
  status text not null default 'pending'
    constraint data_room_access_grants_status_check
    check (status in ('pending', 'approved', 'revoked')),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  revoked_at timestamptz,
  tenant_id text not null generated always as (nonprofit_id) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.data_room_access_grants is
  'Access grants and pending requests for a nonprofit funder data room. Wave 1, D-2026-12-06a.';

create table if not exists public.warm_intro_threads (
  id uuid primary key default gen_random_uuid(),
  sender_org_id text not null,
  sender_user_id uuid not null references auth.users(id) on delete cascade,
  target_org_name text not null
    constraint warm_intro_threads_target_org_name_length
    check (char_length(btrim(target_org_name)) between 1 and 200),
  target_org_type text not null
    constraint warm_intro_threads_target_org_type_check
    check (target_org_type in ('nonprofit', 'foundation', 'corporation')),
  target_ein text
    constraint warm_intro_threads_target_ein_format
    check (target_ein is null or target_ein ~ '^[0-9]{2}-?[0-9]{7}$'),
  target_email text
    constraint warm_intro_threads_target_email_length
    check (target_email is null or char_length(target_email) <= 320),
  magic_token_hash text not null unique
    constraint warm_intro_threads_magic_token_hash_format
    check (magic_token_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'draft'
    constraint warm_intro_threads_status_check
    check (status in ('draft', 'sent', 'opened', 'replied', 'claimed', 'expired')),
  subject text not null
    constraint warm_intro_threads_subject_length
    check (char_length(btrim(subject)) between 1 and 240),
  message_body text not null
    constraint warm_intro_threads_message_body_length
    check (char_length(btrim(message_body)) between 1 and 8000),
  claimed_org_id text,
  expires_at timestamptz not null,
  tenant_id text not null generated always as (sender_org_id) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.warm_intro_threads is
  'Zero-signup warm intro threads. Stores only the SHA-256 hex hash of the magic token. Wave 1, D-2026-12-06a.';

-- ---------------------------------------------------------------------------
-- 2. Indexes
-- ---------------------------------------------------------------------------

create index if not exists idx_data_room_access_grants_nonprofit_id
  on public.data_room_access_grants (nonprofit_id);
create index if not exists idx_data_room_access_grants_nonprofit_status
  on public.data_room_access_grants (nonprofit_id, status);
create index if not exists idx_data_room_access_grants_requester_org_id
  on public.data_room_access_grants (requester_org_id);
create index if not exists idx_data_room_access_grants_approved_by
  on public.data_room_access_grants (approved_by);

create index if not exists idx_warm_intro_threads_sender_org_id
  on public.warm_intro_threads (sender_org_id);
create index if not exists idx_warm_intro_threads_sender_user_id
  on public.warm_intro_threads (sender_user_id);
create index if not exists idx_warm_intro_threads_sender_org_status
  on public.warm_intro_threads (sender_org_id, status);
create index if not exists idx_warm_intro_threads_claimed_org_id
  on public.warm_intro_threads (claimed_org_id);

-- ---------------------------------------------------------------------------
-- 3. Triggers
-- ---------------------------------------------------------------------------

drop trigger if exists funder_data_rooms_updated_at on public.funder_data_rooms;
create trigger funder_data_rooms_updated_at
  before update on public.funder_data_rooms
  for each row execute function public.update_updated_at_column();

drop trigger if exists data_room_access_grants_updated_at on public.data_room_access_grants;
create trigger data_room_access_grants_updated_at
  before update on public.data_room_access_grants
  for each row execute function public.update_updated_at_column();

drop trigger if exists warm_intro_threads_updated_at on public.warm_intro_threads;
create trigger warm_intro_threads_updated_at
  before update on public.warm_intro_threads
  for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- 4. RLS, grants, and least-privilege policies
-- ---------------------------------------------------------------------------

alter table public.funder_data_rooms enable row level security;
alter table public.data_room_access_grants enable row level security;
alter table public.warm_intro_threads enable row level security;

revoke all on table public.funder_data_rooms from public, anon, authenticated, service_role;
revoke all on table public.data_room_access_grants from public, anon, authenticated, service_role;
revoke all on table public.warm_intro_threads from public, anon, authenticated, service_role;

grant select, insert, update, delete on table public.funder_data_rooms to authenticated;
grant select, insert, update, delete on table public.data_room_access_grants to authenticated;
grant select, insert, update, delete on table public.warm_intro_threads to authenticated;

grant select, insert, update, delete on table public.funder_data_rooms to service_role;
grant select, insert, update, delete on table public.data_room_access_grants to service_role;
grant select, insert, update, delete on table public.warm_intro_threads to service_role;

-- funder_data_rooms policies
drop policy if exists funder_data_rooms_select_member on public.funder_data_rooms;
create policy funder_data_rooms_select_member
  on public.funder_data_rooms
  for select
  to authenticated
  using (public.stakeholder_is_nonprofit_member(nonprofit_id));

drop policy if exists funder_data_rooms_insert_admin on public.funder_data_rooms;
create policy funder_data_rooms_insert_admin
  on public.funder_data_rooms
  for insert
  to authenticated
  with check (public.stakeholder_is_nonprofit_admin(nonprofit_id));

drop policy if exists funder_data_rooms_update_admin on public.funder_data_rooms;
create policy funder_data_rooms_update_admin
  on public.funder_data_rooms
  for update
  to authenticated
  using (public.stakeholder_is_nonprofit_admin(nonprofit_id))
  with check (public.stakeholder_is_nonprofit_admin(nonprofit_id));

drop policy if exists funder_data_rooms_delete_admin on public.funder_data_rooms;
create policy funder_data_rooms_delete_admin
  on public.funder_data_rooms
  for delete
  to authenticated
  using (public.stakeholder_is_nonprofit_admin(nonprofit_id));

-- data_room_access_grants policies
drop policy if exists data_room_access_grants_select_parties on public.data_room_access_grants;
create policy data_room_access_grants_select_parties
  on public.data_room_access_grants
  for select
  to authenticated
  using (
    public.stakeholder_is_nonprofit_member(nonprofit_id)
    or (
      requester_org_id is not null
      and public.stakeholder_is_nonprofit_member(requester_org_id)
    )
  );

drop policy if exists data_room_access_grants_insert_admin_or_request on public.data_room_access_grants;
create policy data_room_access_grants_insert_admin_or_request
  on public.data_room_access_grants
  for insert
  to authenticated
  with check (
    public.stakeholder_is_nonprofit_admin(nonprofit_id)
    or (
      status = 'pending'
      and approved_by is null
      and approved_at is null
      and revoked_at is null
      and requester_org_id is not null
      and public.stakeholder_is_nonprofit_member(requester_org_id)
    )
  );

drop policy if exists data_room_access_grants_update_admin on public.data_room_access_grants;
create policy data_room_access_grants_update_admin
  on public.data_room_access_grants
  for update
  to authenticated
  using (public.stakeholder_is_nonprofit_admin(nonprofit_id))
  with check (public.stakeholder_is_nonprofit_admin(nonprofit_id));

drop policy if exists data_room_access_grants_delete_admin on public.data_room_access_grants;
create policy data_room_access_grants_delete_admin
  on public.data_room_access_grants
  for delete
  to authenticated
  using (public.stakeholder_is_nonprofit_admin(nonprofit_id));

-- warm_intro_threads policies
drop policy if exists warm_intro_threads_select_parties on public.warm_intro_threads;
create policy warm_intro_threads_select_parties
  on public.warm_intro_threads
  for select
  to authenticated
  using (
    sender_user_id = (select auth.uid())
    or public.stakeholder_is_nonprofit_member(sender_org_id)
    or (
      claimed_org_id is not null
      and public.stakeholder_is_nonprofit_member(claimed_org_id)
    )
  );

drop policy if exists warm_intro_threads_insert_sender on public.warm_intro_threads;
create policy warm_intro_threads_insert_sender
  on public.warm_intro_threads
  for insert
  to authenticated
  with check (
    sender_user_id = (select auth.uid())
    and public.stakeholder_is_nonprofit_member(sender_org_id)
  );

drop policy if exists warm_intro_threads_update_sender_or_admin on public.warm_intro_threads;
create policy warm_intro_threads_update_sender_or_admin
  on public.warm_intro_threads
  for update
  to authenticated
  using (
    sender_user_id = (select auth.uid())
    or public.stakeholder_is_nonprofit_admin(sender_org_id)
  )
  with check (
    sender_user_id = (select auth.uid())
    or public.stakeholder_is_nonprofit_admin(sender_org_id)
  );

drop policy if exists warm_intro_threads_delete_sender_or_admin on public.warm_intro_threads;
create policy warm_intro_threads_delete_sender_or_admin
  on public.warm_intro_threads
  for delete
  to authenticated
  using (
    sender_user_id = (select auth.uid())
    or public.stakeholder_is_nonprofit_admin(sender_org_id)
  );
