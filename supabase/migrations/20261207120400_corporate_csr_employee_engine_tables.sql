-- 20261207120400_corporate_csr_employee_engine_tables.sql
--
-- Wave 0 Bilateral Schema Migration (M0.4): Corporate CSR Employee Giving,
-- Gift Matching, Payout Batches, and Volunteer Logs.
--
-- Depends on:
--   * 20261205210100_multi_stakeholder_principals_and_grants.sql
--     (public.stakeholder_principals, public.principal_memberships,
--      public.stakeholder_is_nonprofit_member)
--   * 20261205210200_clearinghouse_csr_rfp_and_pass_holds.sql
--     (public.corporate_csr_policies, public.team_volunteer_shift_holds)
--
-- Schema facts:
--   * public.nonprofits.id is text; every nonprofit_id FK column is text.
--   * public.stakeholder_principals.id is uuid; every principal FK column is uuid.
--   * public.update_updated_at_column() exists in public.
--
-- Tables created (additive only, full ROW_CONTRACT compliance):
--   1. public.corporate_employee_roster
--   2. public.corporate_payout_batches
--   3. public.corporate_match_requests
--   4. public.corporate_volunteer_logs
--
-- Security posture:
--   * Every foreign key column is backed by an unconditional B-tree index.
--   * RLS is enabled and forced on every table at creation.
--   * Default grants are revoked from PUBLIC, anon, authenticated, and service_role;
--     authenticated receives SELECT, INSERT, UPDATE only (soft delete via deleted_at);
--     service_role receives SELECT, INSERT, UPDATE, DELETE.
--   * Every policy uses (select auth.uid()) for initPlan caching and enforces strict
--     employee/corporate/nonprofit boundaries without permissive OR leaks.
--   * No em dashes and no top-level BEGIN/COMMIT transaction wrapper.

-- ---------------------------------------------------------------------------
-- 1. public.corporate_employee_roster
-- ---------------------------------------------------------------------------

create table if not exists public.corporate_employee_roster (
  id uuid primary key default gen_random_uuid(),
  corporate_principal_id uuid not null references public.stakeholder_principals(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  tenant_id text not null generated always as (corporate_principal_id::text) stored,
  external_employee_id text
    constraint corporate_employee_roster_external_id_length
    check (external_employee_id is null or char_length(btrim(external_employee_id)) between 1 and 120),
  work_email_hash text
    constraint corporate_employee_roster_email_hash_format
    check (work_email_hash is null or work_email_hash ~ '^[0-9a-f]{64}$'),
  display_name text not null
    constraint corporate_employee_roster_display_name_length
    check (char_length(btrim(display_name)) between 1 and 160),
  department text,
  office_location text,
  employment_status text not null default 'active'
    constraint corporate_employee_roster_status_check
    check (employment_status in ('active', 'on_leave', 'terminated')),
  annual_match_cap_override_cents bigint
    constraint corporate_employee_roster_cap_override_nonneg
    check (annual_match_cap_override_cents is null or annual_match_cap_override_cents >= 0),
  annual_match_used_cents bigint not null default 0
    constraint corporate_employee_roster_match_used_nonneg
    check (annual_match_used_cents >= 0),
  annual_volunteer_hours_logged numeric(8,2) not null default 0
    constraint corporate_employee_roster_hours_nonneg
    check (annual_volunteer_hours_logged >= 0),
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint corporate_employee_roster_principal_user_unique
    unique (corporate_principal_id, user_id)
);

comment on table public.corporate_employee_roster is
  'Corporate CSR employee eligibility roster. Visible only to corporate CSR admins/approvers and the employee themselves; never exposed to nonprofits.';

create index if not exists idx_corporate_employee_roster_corporate_principal_id
  on public.corporate_employee_roster (corporate_principal_id);
create index if not exists idx_corporate_employee_roster_user_id
  on public.corporate_employee_roster (user_id);

drop trigger if exists corporate_employee_roster_touch_updated_at on public.corporate_employee_roster;
create trigger corporate_employee_roster_touch_updated_at
  before update on public.corporate_employee_roster
  for each row execute function public.update_updated_at_column();

alter table public.corporate_employee_roster enable row level security;
alter table public.corporate_employee_roster force row level security;

revoke all on table public.corporate_employee_roster from public, anon, authenticated, service_role;
grant select, insert, update on table public.corporate_employee_roster to authenticated;
grant select, insert, update, delete on table public.corporate_employee_roster to service_role;

create policy corporate_employee_roster_select
  on public.corporate_employee_roster
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      user_id = (select auth.uid())
      or exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = corporate_employee_roster.corporate_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver')
      )
    )
  );

create policy corporate_employee_roster_insert
  on public.corporate_employee_roster
  for insert
  to authenticated
  with check (
    deleted_at is null
    and exists (
      select 1
      from public.stakeholder_principals sp
      where sp.id = corporate_employee_roster.corporate_principal_id
        and sp.principal_kind = 'corporate'
        and sp.deleted_at is null
    )
    and exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = corporate_employee_roster.corporate_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.deleted_at is null
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  );

create policy corporate_employee_roster_update
  on public.corporate_employee_roster
  for update
  to authenticated
  using (
    deleted_at is null
    and exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = corporate_employee_roster.corporate_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.deleted_at is null
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  )
  with check (
    exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = corporate_employee_roster.corporate_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.deleted_at is null
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  );

-- ---------------------------------------------------------------------------
-- 2. public.corporate_payout_batches
-- ---------------------------------------------------------------------------

create table if not exists public.corporate_payout_batches (
  id uuid primary key default gen_random_uuid(),
  corporate_principal_id uuid not null references public.stakeholder_principals(id) on delete cascade,
  nonprofit_id text references public.nonprofits(id) on delete set null,
  tenant_id text not null generated always as (corporate_principal_id::text) stored,
  batch_reference text not null
    constraint corporate_payout_batches_ref_length
    check (char_length(btrim(batch_reference)) between 1 and 120),
  period_start date not null,
  period_end date not null,
  total_amount_cents bigint not null default 0
    constraint corporate_payout_batches_amount_nonneg
    check (total_amount_cents >= 0),
  item_count integer not null default 0
    constraint corporate_payout_batches_item_count_nonneg
    check (item_count >= 0),
  payment_rail text not null default 'ach'
    constraint corporate_payout_batches_rail_check
    check (payment_rail in ('ach', 'wire', 'check', 'every_org', 'daf_clearinghouse')),
  status text not null default 'draft'
    constraint corporate_payout_batches_status_check
    check (status in ('draft', 'staged', 'approved', 'submitted', 'settled', 'failed', 'cancelled')),
  ab488_batch_verified boolean not null default false,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  settled_at timestamptz,
  settlement_reference text,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint corporate_payout_batches_period_order
    check (period_end >= period_start),
  constraint corporate_payout_batches_principal_ref_unique
    unique (corporate_principal_id, batch_reference)
);

comment on table public.corporate_payout_batches is
  'Batched corporate CSR match and volunteer-grant disbursements. Draft and staged batches stay corporate-internal; approved and settled single-nonprofit batches are visible to the recipient nonprofit.';

create index if not exists idx_corporate_payout_batches_corporate_principal_id
  on public.corporate_payout_batches (corporate_principal_id);
create index if not exists idx_corporate_payout_batches_nonprofit_id
  on public.corporate_payout_batches (nonprofit_id);
create index if not exists idx_corporate_payout_batches_approved_by
  on public.corporate_payout_batches (approved_by);

drop trigger if exists corporate_payout_batches_touch_updated_at on public.corporate_payout_batches;
create trigger corporate_payout_batches_touch_updated_at
  before update on public.corporate_payout_batches
  for each row execute function public.update_updated_at_column();

alter table public.corporate_payout_batches enable row level security;
alter table public.corporate_payout_batches force row level security;

revoke all on table public.corporate_payout_batches from public, anon, authenticated, service_role;
grant select, insert, update on table public.corporate_payout_batches to authenticated;
grant select, insert, update, delete on table public.corporate_payout_batches to service_role;

create policy corporate_payout_batches_select
  on public.corporate_payout_batches
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = corporate_payout_batches.corporate_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
      )
      or (
        nonprofit_id is not null
        and status in ('approved', 'submitted', 'settled')
        and public.stakeholder_is_nonprofit_member(nonprofit_id)
      )
    )
  );

create policy corporate_payout_batches_insert
  on public.corporate_payout_batches
  for insert
  to authenticated
  with check (
    deleted_at is null
    and status in ('draft', 'staged')
    and approved_by is null
    and approved_at is null
    and exists (
      select 1
      from public.stakeholder_principals sp
      where sp.id = corporate_payout_batches.corporate_principal_id
        and sp.principal_kind = 'corporate'
        and sp.deleted_at is null
    )
    and exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = corporate_payout_batches.corporate_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.deleted_at is null
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  );

create policy corporate_payout_batches_update
  on public.corporate_payout_batches
  for update
  to authenticated
  using (
    deleted_at is null
    and exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = corporate_payout_batches.corporate_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.deleted_at is null
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  )
  with check (
    (
      status not in ('approved', 'submitted', 'settled')
      or (
        (approved_by is null or approved_by = (select auth.uid()))
        and (
          ab488_batch_verified = true
          or not exists (
            select 1
            from public.corporate_csr_policies ccp
            where ccp.principal_id = corporate_payout_batches.corporate_principal_id
              and ccp.deleted_at is null
              and ccp.require_ca_ab488_verified = true
          )
        )
      )
    )
    and exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = corporate_payout_batches.corporate_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.deleted_at is null
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  );

-- ---------------------------------------------------------------------------
-- 3. public.corporate_match_requests
-- ---------------------------------------------------------------------------

create table if not exists public.corporate_match_requests (
  id uuid primary key default gen_random_uuid(),
  corporate_principal_id uuid not null references public.stakeholder_principals(id) on delete cascade,
  employee_id uuid not null references public.corporate_employee_roster(id) on delete cascade,
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  payout_batch_id uuid references public.corporate_payout_batches(id) on delete set null,
  tenant_id text not null generated always as (corporate_principal_id::text) stored,
  employee_user_id uuid references auth.users(id) on delete set null,
  donation_date date not null,
  employee_donation_cents bigint not null
    constraint corporate_match_requests_donation_positive
    check (employee_donation_cents > 0),
  requested_match_cents bigint not null
    constraint corporate_match_requests_requested_positive
    check (requested_match_cents > 0),
  approved_match_cents bigint
    constraint corporate_match_requests_approved_nonneg
    check (approved_match_cents is null or approved_match_cents >= 0),
  match_ratio_applied numeric(5,2) not null default 1.00
    constraint corporate_match_requests_ratio_nonneg
    check (match_ratio_applied >= 0),
  receipt_reference text,
  receipt_verified boolean not null default false,
  ab488_verified boolean not null default false,
  status text not null default 'submitted'
    constraint corporate_match_requests_status_check
    check (status in (
      'submitted', 'pending_nonprofit_verify', 'verified',
      'approved', 'batched', 'paid', 'rejected', 'cancelled'
    )),
  verified_by_nonprofit_user_id uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  rejection_reason text,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.corporate_match_requests is
  'Employee gift-matching requests linking a corporate employee, a nonprofit recipient, and an optional corporate payout batch.';

create index if not exists idx_corporate_match_requests_corporate_principal_id
  on public.corporate_match_requests (corporate_principal_id);
create index if not exists idx_corporate_match_requests_employee_id
  on public.corporate_match_requests (employee_id);
create index if not exists idx_corporate_match_requests_nonprofit_id
  on public.corporate_match_requests (nonprofit_id);
create index if not exists idx_corporate_match_requests_payout_batch_id
  on public.corporate_match_requests (payout_batch_id);
create index if not exists idx_corporate_match_requests_employee_user_id
  on public.corporate_match_requests (employee_user_id);
create index if not exists idx_corporate_match_requests_verified_by_nonprofit_user_id
  on public.corporate_match_requests (verified_by_nonprofit_user_id);
create index if not exists idx_corporate_match_requests_approved_by
  on public.corporate_match_requests (approved_by);

drop trigger if exists corporate_match_requests_touch_updated_at on public.corporate_match_requests;
create trigger corporate_match_requests_touch_updated_at
  before update on public.corporate_match_requests
  for each row execute function public.update_updated_at_column();

alter table public.corporate_match_requests enable row level security;
alter table public.corporate_match_requests force row level security;

revoke all on table public.corporate_match_requests from public, anon, authenticated, service_role;
grant select, insert, update on table public.corporate_match_requests to authenticated;
grant select, insert, update, delete on table public.corporate_match_requests to service_role;

create policy corporate_match_requests_select
  on public.corporate_match_requests
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      employee_user_id = (select auth.uid())
      or exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = corporate_match_requests.corporate_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver')
      )
      or public.stakeholder_is_nonprofit_member(nonprofit_id)
    )
  );

create policy corporate_match_requests_insert
  on public.corporate_match_requests
  for insert
  to authenticated
  with check (
    deleted_at is null
    and status in ('submitted', 'pending_nonprofit_verify')
    and approved_by is null
    and approved_at is null
    and verified_by_nonprofit_user_id is null
    and verified_at is null
    and exists (
      select 1
      from public.stakeholder_principals sp
      where sp.id = corporate_match_requests.corporate_principal_id
        and sp.principal_kind = 'corporate'
        and sp.deleted_at is null
    )
    and (
      (
        employee_user_id = (select auth.uid())
        and exists (
          select 1
          from public.corporate_employee_roster cer
          where cer.id = corporate_match_requests.employee_id
            and cer.corporate_principal_id = corporate_match_requests.corporate_principal_id
            and cer.user_id = (select auth.uid())
            and cer.employment_status = 'active'
            and cer.deleted_at is null
        )
      )
      or exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = corporate_match_requests.corporate_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver')
      )
    )
  );

create policy corporate_match_requests_update
  on public.corporate_match_requests
  for update
  to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = corporate_match_requests.corporate_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver')
      )
      or (
        status in ('submitted', 'pending_nonprofit_verify')
        and public.stakeholder_is_nonprofit_member(nonprofit_id)
      )
    )
  )
  with check (
    (
      (
        status not in ('approved', 'batched', 'paid')
        or (
          (approved_by is null or approved_by = (select auth.uid()))
          and (
            ab488_verified = true
            or not exists (
              select 1
              from public.corporate_csr_policies ccp
              where ccp.principal_id = corporate_match_requests.corporate_principal_id
                and ccp.deleted_at is null
                and ccp.require_ca_ab488_verified = true
            )
          )
        )
      )
      and exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = corporate_match_requests.corporate_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver')
      )
    )
    or (
      status in ('pending_nonprofit_verify', 'verified', 'rejected')
      and verified_by_nonprofit_user_id = (select auth.uid())
      and approved_by is null
      and public.stakeholder_is_nonprofit_member(nonprofit_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 4. public.corporate_volunteer_logs
-- ---------------------------------------------------------------------------

create table if not exists public.corporate_volunteer_logs (
  id uuid primary key default gen_random_uuid(),
  corporate_principal_id uuid not null references public.stakeholder_principals(id) on delete cascade,
  employee_id uuid not null references public.corporate_employee_roster(id) on delete cascade,
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  shift_hold_id uuid references public.team_volunteer_shift_holds(id) on delete set null,
  payout_batch_id uuid references public.corporate_payout_batches(id) on delete set null,
  tenant_id text not null generated always as (corporate_principal_id::text) stored,
  employee_user_id uuid references auth.users(id) on delete set null,
  activity_date date not null,
  activity_title text not null
    constraint corporate_volunteer_logs_title_length
    check (char_length(btrim(activity_title)) between 1 and 200),
  hours_logged numeric(6,2) not null
    constraint corporate_volunteer_logs_hours_range
    check (hours_logged > 0 and hours_logged <= 24),
  dollars_for_doers_cents bigint not null default 0
    constraint corporate_volunteer_logs_d4d_nonneg
    check (dollars_for_doers_cents >= 0),
  status text not null default 'logged'
    constraint corporate_volunteer_logs_status_check
    check (status in ('logged', 'verified', 'approved', 'batched', 'paid', 'rejected')),
  verified_by_nonprofit_user_id uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.corporate_volunteer_logs is
  'Employee volunteer time logs for corporate VTO and Dollars-for-Doers grants, optionally linked to a team volunteer shift hold and payout batch.';

create index if not exists idx_corporate_volunteer_logs_corporate_principal_id
  on public.corporate_volunteer_logs (corporate_principal_id);
create index if not exists idx_corporate_volunteer_logs_employee_id
  on public.corporate_volunteer_logs (employee_id);
create index if not exists idx_corporate_volunteer_logs_nonprofit_id
  on public.corporate_volunteer_logs (nonprofit_id);
create index if not exists idx_corporate_volunteer_logs_shift_hold_id
  on public.corporate_volunteer_logs (shift_hold_id);
create index if not exists idx_corporate_volunteer_logs_payout_batch_id
  on public.corporate_volunteer_logs (payout_batch_id);
create index if not exists idx_corporate_volunteer_logs_employee_user_id
  on public.corporate_volunteer_logs (employee_user_id);
create index if not exists idx_corporate_volunteer_logs_verified_by_nonprofit_user_id
  on public.corporate_volunteer_logs (verified_by_nonprofit_user_id);
create index if not exists idx_corporate_volunteer_logs_approved_by
  on public.corporate_volunteer_logs (approved_by);

drop trigger if exists corporate_volunteer_logs_touch_updated_at on public.corporate_volunteer_logs;
create trigger corporate_volunteer_logs_touch_updated_at
  before update on public.corporate_volunteer_logs
  for each row execute function public.update_updated_at_column();

alter table public.corporate_volunteer_logs enable row level security;
alter table public.corporate_volunteer_logs force row level security;

revoke all on table public.corporate_volunteer_logs from public, anon, authenticated, service_role;
grant select, insert, update on table public.corporate_volunteer_logs to authenticated;
grant select, insert, update, delete on table public.corporate_volunteer_logs to service_role;

create policy corporate_volunteer_logs_select
  on public.corporate_volunteer_logs
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      employee_user_id = (select auth.uid())
      or exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = corporate_volunteer_logs.corporate_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver')
      )
      or public.stakeholder_is_nonprofit_member(nonprofit_id)
    )
  );

create policy corporate_volunteer_logs_insert
  on public.corporate_volunteer_logs
  for insert
  to authenticated
  with check (
    deleted_at is null
    and status = 'logged'
    and approved_by is null
    and approved_at is null
    and verified_by_nonprofit_user_id is null
    and verified_at is null
    and exists (
      select 1
      from public.stakeholder_principals sp
      where sp.id = corporate_volunteer_logs.corporate_principal_id
        and sp.principal_kind = 'corporate'
        and sp.deleted_at is null
    )
    and (
      (
        employee_user_id = (select auth.uid())
        and exists (
          select 1
          from public.corporate_employee_roster cer
          where cer.id = corporate_volunteer_logs.employee_id
            and cer.corporate_principal_id = corporate_volunteer_logs.corporate_principal_id
            and cer.user_id = (select auth.uid())
            and cer.employment_status = 'active'
            and cer.deleted_at is null
        )
      )
      or exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = corporate_volunteer_logs.corporate_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver')
      )
    )
  );

create policy corporate_volunteer_logs_update
  on public.corporate_volunteer_logs
  for update
  to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = corporate_volunteer_logs.corporate_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver')
      )
      or (
        status = 'logged'
        and public.stakeholder_is_nonprofit_member(nonprofit_id)
      )
    )
  )
  with check (
    (
      (approved_by is null or approved_by = (select auth.uid()))
      and exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = corporate_volunteer_logs.corporate_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver')
      )
    )
    or (
      status in ('verified', 'rejected')
      and verified_by_nonprofit_user_id = (select auth.uid())
      and approved_by is null
      and public.stakeholder_is_nonprofit_member(nonprofit_id)
    )
  );
