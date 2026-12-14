-- 20261205210200_clearinghouse_csr_rfp_and_pass_holds.sql
--
-- Cell 2 of the Multi-Stakeholder Data Orchestration Layer: Bilateral Clearinghouse.
-- Depends on 20261205210100_multi_stakeholder_principals_and_grants.sql for
-- public.stakeholder_principals, public.principal_memberships, and
-- public.bilateral_workspace_grants.
--
-- Tables created (additive only, full ROW_CONTRACT compliance, zero PII in pass table):
--   1. public.corporate_csr_policies
--   2. public.team_volunteer_shift_holds
--   3. public.foundation_grant_rfps
--   4. public.beneficiary_pass_allowances
--
-- Security posture:
--   * Every foreign key column is backed by an unconditional B-tree index
--     (corporate_csr_policies.principal_id is indexed by corporate_csr_policies_pkey).
--   * RLS enabled and forced on all four tables at creation.
--   * Born-open grants revoked from PUBLIC, anon, authenticated, and service_role;
--     authenticated receives SELECT, INSERT, UPDATE only; service_role receives ALL.
--   * Every policy uses (select auth.uid()) for initPlan caching and enforces
--     bilateral visibility without permissive leaks.
--   * No em dashes and no explicit transaction wrapper so dry-run rollback wraps cleanly.

-- ---------------------------------------------------------------------------
-- 1. public.corporate_csr_policies
-- ---------------------------------------------------------------------------

create table if not exists public.corporate_csr_policies (
  id uuid not null unique default gen_random_uuid(),
  principal_id uuid primary key references public.stakeholder_principals(id) on delete cascade,
  tenant_id text not null generated always as (principal_id::text) stored,
  annual_pool_cents bigint not null default 0 check (annual_pool_cents >= 0),
  deployed_cents bigint not null default 0 check (deployed_cents >= 0),
  match_ratio numeric(5,2) not null default 1.00 check (match_ratio >= 0),
  per_employee_cap_cents bigint not null default 200000 check (per_employee_cap_cents >= 0),
  team_grant_auto_limit_cents bigint not null default 250000 check (team_grant_auto_limit_cents >= 0),
  cover_processing_fees boolean not null default true,
  require_ca_ab488_verified boolean not null default true,
  slack_team_id text,
  mcp_enabled boolean not null default false,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.corporate_csr_policies is
  'Corporate CSR matching, team volunteer grant limits, and CA AB 488 verification policy keyed by corporate stakeholder_principals.id.';

create trigger corporate_csr_policies_touch_updated_at
  before update on public.corporate_csr_policies
  for each row execute function public.update_updated_at_column();

alter table public.corporate_csr_policies enable row level security;
alter table public.corporate_csr_policies force row level security;

revoke all on table public.corporate_csr_policies from public, anon, authenticated, service_role;
grant select, insert, update on table public.corporate_csr_policies to authenticated;
grant select, insert, update, delete on table public.corporate_csr_policies to service_role;

create policy corporate_csr_policies_select
  on public.corporate_csr_policies
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = corporate_csr_policies.principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
      )
      or exists (
        select 1
        from public.bilateral_workspace_grants bwg
        where bwg.grantee_principal_id = corporate_csr_policies.principal_id
          and bwg.relationship_kind = 'corporate_csr_partner'
          and bwg.status = 'active'
          and (bwg.expires_at is null or bwg.expires_at > now())
          and (
            exists (
              select 1
              from public.nonprofit_team nt
              where nt.nonprofit_id = bwg.grantor_nonprofit_id
                and nt.profile_id = (select auth.uid())
                and nt.status = 'active'
            )
            or exists (
              select 1
              from public.nonprofit_admins na
              where na.nonprofit_id = bwg.grantor_nonprofit_id
                and na.user_id = (select auth.uid())
                and na.status = 'active'
            )
            or exists (
              select 1
              from public.nonprofits n
              where n.id = bwg.grantor_nonprofit_id
                and n.owner_id = (select auth.uid())
            )
          )
      )
    )
  );

create policy corporate_csr_policies_insert
  on public.corporate_csr_policies
  for insert
  to authenticated
  with check (
    deleted_at is null
    and exists (
      select 1
      from public.stakeholder_principals sp
      where sp.id = corporate_csr_policies.principal_id
        and sp.principal_kind = 'corporate'
    )
    and exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = corporate_csr_policies.principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  );

create policy corporate_csr_policies_update
  on public.corporate_csr_policies
  for update
  to authenticated
  using (
    deleted_at is null
    and exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = corporate_csr_policies.principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  )
  with check (
    exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = corporate_csr_policies.principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  );

-- ---------------------------------------------------------------------------
-- 2. public.team_volunteer_shift_holds
-- ---------------------------------------------------------------------------

create table if not exists public.team_volunteer_shift_holds (
  id uuid primary key default gen_random_uuid(),
  corporate_principal_id uuid not null references public.stakeholder_principals(id) on delete cascade,
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  opportunity_id uuid,
  shift_title text not null check (btrim(shift_title) <> ''),
  shift_starts_at timestamptz not null,
  spots_held integer not null check (spots_held > 0),
  staged_grant_cents bigint not null default 0 check (staged_grant_cents >= 0),
  source_channel text not null default 'web'
    check (source_channel in ('web', 'slack', 'teams', 'mcp', 'phil')),
  ab488_verified boolean not null default false,
  status text not null default 'staged'
    check (status in ('staged', 'approved', 'released', 'completed', 'cancelled')),
  governed_action_id uuid,
  requested_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  hold_expires_at timestamptz,
  receipt_digest text,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.team_volunteer_shift_holds is
  'Bilateral corporate volunteer shift holds paired with staged team grants. Visible to active corporate principal members and active nonprofit team members.';

create index if not exists idx_team_volunteer_shift_holds_corporate_principal_id
  on public.team_volunteer_shift_holds (corporate_principal_id);

create index if not exists idx_team_volunteer_shift_holds_nonprofit_id
  on public.team_volunteer_shift_holds (nonprofit_id);

create index if not exists idx_team_volunteer_shift_holds_requested_by
  on public.team_volunteer_shift_holds (requested_by);

create index if not exists idx_team_volunteer_shift_holds_approved_by
  on public.team_volunteer_shift_holds (approved_by);

create trigger team_volunteer_shift_holds_touch_updated_at
  before update on public.team_volunteer_shift_holds
  for each row execute function public.update_updated_at_column();

alter table public.team_volunteer_shift_holds enable row level security;
alter table public.team_volunteer_shift_holds force row level security;

revoke all on table public.team_volunteer_shift_holds from public, anon, authenticated, service_role;
grant select, insert, update on table public.team_volunteer_shift_holds to authenticated;
grant select, insert, update, delete on table public.team_volunteer_shift_holds to service_role;

create policy team_volunteer_shift_holds_select
  on public.team_volunteer_shift_holds
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = team_volunteer_shift_holds.corporate_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofit_team nt
        where nt.nonprofit_id = team_volunteer_shift_holds.nonprofit_id
          and nt.profile_id = (select auth.uid())
          and nt.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofit_admins na
        where na.nonprofit_id = team_volunteer_shift_holds.nonprofit_id
          and na.user_id = (select auth.uid())
          and na.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofits n
        where n.id = team_volunteer_shift_holds.nonprofit_id
          and n.owner_id = (select auth.uid())
      )
    )
  );

create policy team_volunteer_shift_holds_insert
  on public.team_volunteer_shift_holds
  for insert
  to authenticated
  with check (
    deleted_at is null
    and status = 'staged'
    and approved_by is null
    and (requested_by is null or requested_by = (select auth.uid()))
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = team_volunteer_shift_holds.corporate_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.role_tier in ('owner', 'admin', 'approver', 'member')
      )
      or exists (
        select 1
        from public.nonprofit_team nt
        where nt.nonprofit_id = team_volunteer_shift_holds.nonprofit_id
          and nt.profile_id = (select auth.uid())
          and nt.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofit_admins na
        where na.nonprofit_id = team_volunteer_shift_holds.nonprofit_id
          and na.user_id = (select auth.uid())
          and na.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofits n
        where n.id = team_volunteer_shift_holds.nonprofit_id
          and n.owner_id = (select auth.uid())
      )
    )
  );

create policy team_volunteer_shift_holds_update
  on public.team_volunteer_shift_holds
  for update
  to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = team_volunteer_shift_holds.corporate_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.role_tier in ('owner', 'admin', 'approver')
      )
      or exists (
        select 1
        from public.nonprofit_team nt
        where nt.nonprofit_id = team_volunteer_shift_holds.nonprofit_id
          and nt.profile_id = (select auth.uid())
          and nt.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofit_admins na
        where na.nonprofit_id = team_volunteer_shift_holds.nonprofit_id
          and na.user_id = (select auth.uid())
          and na.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofits n
        where n.id = team_volunteer_shift_holds.nonprofit_id
          and n.owner_id = (select auth.uid())
      )
    )
  )
  with check (
    (
      status not in ('approved', 'released', 'completed')
      or (
        (approved_by is null or approved_by = (select auth.uid()))
        and (
          ab488_verified = true
          or not exists (
            select 1
            from public.corporate_csr_policies ccp
            where ccp.principal_id = team_volunteer_shift_holds.corporate_principal_id
              and ccp.deleted_at is null
              and ccp.require_ca_ab488_verified = true
          )
        )
      )
    )
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = team_volunteer_shift_holds.corporate_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.role_tier in ('owner', 'admin', 'approver')
      )
      or exists (
        select 1
        from public.nonprofit_team nt
        where nt.nonprofit_id = team_volunteer_shift_holds.nonprofit_id
          and nt.profile_id = (select auth.uid())
          and nt.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofit_admins na
        where na.nonprofit_id = team_volunteer_shift_holds.nonprofit_id
          and na.user_id = (select auth.uid())
          and na.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofits n
        where n.id = team_volunteer_shift_holds.nonprofit_id
          and n.owner_id = (select auth.uid())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 3. public.foundation_grant_rfps
-- ---------------------------------------------------------------------------

create table if not exists public.foundation_grant_rfps (
  id uuid primary key default gen_random_uuid(),
  foundation_principal_id uuid not null references public.stakeholder_principals(id) on delete cascade,
  tenant_id text not null generated always as (foundation_principal_id::text) stored,
  title text not null check (btrim(title) <> ''),
  program_area text,
  total_pool_cents bigint not null default 0 check (total_pool_cents >= 0),
  min_award_cents bigint not null default 0 check (min_award_cents >= 0),
  max_award_cents bigint not null default 0 check (max_award_cents >= 0),
  due_at timestamptz,
  status text not null default 'draft'
    check (status in ('draft', 'open', 'reviewing', 'awarded', 'closed')),
  eligibility_criteria jsonb not null default '{}'::jsonb,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.foundation_grant_rfps is
  'Foundation grant RFPs owned by foundation stakeholder principals. Draft RFPs stay foundation-internal; active RFPs are bilaterally visible to granted nonprofits.';

create index if not exists idx_foundation_grant_rfps_foundation_principal_id
  on public.foundation_grant_rfps (foundation_principal_id);

create trigger foundation_grant_rfps_touch_updated_at
  before update on public.foundation_grant_rfps
  for each row execute function public.update_updated_at_column();

alter table public.foundation_grant_rfps enable row level security;
alter table public.foundation_grant_rfps force row level security;

revoke all on table public.foundation_grant_rfps from public, anon, authenticated, service_role;
grant select, insert, update on table public.foundation_grant_rfps to authenticated;
grant select, insert, update, delete on table public.foundation_grant_rfps to service_role;

create policy foundation_grant_rfps_select
  on public.foundation_grant_rfps
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = foundation_grant_rfps.foundation_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
      )
      or (
        foundation_grant_rfps.status in ('open', 'reviewing', 'awarded')
        and exists (
          select 1
          from public.bilateral_workspace_grants bwg
          where bwg.grantee_principal_id = foundation_grant_rfps.foundation_principal_id
            and bwg.relationship_kind = 'foundation_grantee_room'
            and bwg.status = 'active'
            and (bwg.expires_at is null or bwg.expires_at > now())
            and (
              exists (
                select 1
                from public.nonprofit_team nt
                where nt.nonprofit_id = bwg.grantor_nonprofit_id
                  and nt.profile_id = (select auth.uid())
                  and nt.status = 'active'
              )
              or exists (
                select 1
                from public.nonprofit_admins na
                where na.nonprofit_id = bwg.grantor_nonprofit_id
                  and na.user_id = (select auth.uid())
                  and na.status = 'active'
              )
              or exists (
                select 1
                from public.nonprofits n
                where n.id = bwg.grantor_nonprofit_id
                  and n.owner_id = (select auth.uid())
              )
            )
        )
      )
    )
  );

create policy foundation_grant_rfps_insert
  on public.foundation_grant_rfps
  for insert
  to authenticated
  with check (
    deleted_at is null
    and exists (
      select 1
      from public.stakeholder_principals sp
      where sp.id = foundation_grant_rfps.foundation_principal_id
        and sp.principal_kind = 'foundation'
    )
    and exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = foundation_grant_rfps.foundation_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  );

create policy foundation_grant_rfps_update
  on public.foundation_grant_rfps
  for update
  to authenticated
  using (
    deleted_at is null
    and exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = foundation_grant_rfps.foundation_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  )
  with check (
    exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = foundation_grant_rfps.foundation_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  );

-- ---------------------------------------------------------------------------
-- 4. public.beneficiary_pass_allowances (Zero-PII design)
-- ---------------------------------------------------------------------------

create table if not exists public.beneficiary_pass_allowances (
  id uuid primary key default gen_random_uuid(),
  beneficiary_principal_id uuid not null references public.stakeholder_principals(id) on delete cascade,
  sponsoring_nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (sponsoring_nonprofit_id) stored,
  program_label text not null check (btrim(program_label) <> ''),
  allowed_mcc_categories text[] not null default array['grocery', 'transit', 'utility']::text[],
  allowance_cents bigint not null default 0 check (allowance_cents >= 0),
  remaining_cents bigint not null default 0 check (remaining_cents >= 0 and remaining_cents <= allowance_cents),
  pass_status text not null default 'staged'
    check (pass_status in ('staged', 'active', 'paused', 'expired')),
  expires_at timestamptz,
  zero_pii_attestation boolean not null default true check (zero_pii_attestation = true),
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.beneficiary_pass_allowances is
  'Zero-PII Mind Light Pass program allowances. Stores MCC category bounds and cent balances only; never stores residential address, SSN, DOB, or HMIS case notes.';

create index if not exists idx_beneficiary_pass_allowances_beneficiary_principal_id
  on public.beneficiary_pass_allowances (beneficiary_principal_id);

create index if not exists idx_beneficiary_pass_allowances_sponsoring_nonprofit_id
  on public.beneficiary_pass_allowances (sponsoring_nonprofit_id);

create trigger beneficiary_pass_allowances_touch_updated_at
  before update on public.beneficiary_pass_allowances
  for each row execute function public.update_updated_at_column();

alter table public.beneficiary_pass_allowances enable row level security;
alter table public.beneficiary_pass_allowances force row level security;

revoke all on table public.beneficiary_pass_allowances from public, anon, authenticated, service_role;
grant select, insert, update on table public.beneficiary_pass_allowances to authenticated;
grant select, insert, update, delete on table public.beneficiary_pass_allowances to service_role;

create policy beneficiary_pass_allowances_select
  on public.beneficiary_pass_allowances
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = beneficiary_pass_allowances.beneficiary_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofit_team nt
        where nt.nonprofit_id = beneficiary_pass_allowances.sponsoring_nonprofit_id
          and nt.profile_id = (select auth.uid())
          and nt.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofit_admins na
        where na.nonprofit_id = beneficiary_pass_allowances.sponsoring_nonprofit_id
          and na.user_id = (select auth.uid())
          and na.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofits n
        where n.id = beneficiary_pass_allowances.sponsoring_nonprofit_id
          and n.owner_id = (select auth.uid())
      )
    )
  );

create policy beneficiary_pass_allowances_insert
  on public.beneficiary_pass_allowances
  for insert
  to authenticated
  with check (
    deleted_at is null
    and zero_pii_attestation = true
    and exists (
      select 1
      from public.stakeholder_principals sp
      where sp.id = beneficiary_pass_allowances.beneficiary_principal_id
        and sp.principal_kind = 'beneficiary'
    )
    and (
      exists (
        select 1
        from public.nonprofit_team nt
        where nt.nonprofit_id = beneficiary_pass_allowances.sponsoring_nonprofit_id
          and nt.profile_id = (select auth.uid())
          and nt.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofit_admins na
        where na.nonprofit_id = beneficiary_pass_allowances.sponsoring_nonprofit_id
          and na.user_id = (select auth.uid())
          and na.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofits n
        where n.id = beneficiary_pass_allowances.sponsoring_nonprofit_id
          and n.owner_id = (select auth.uid())
      )
    )
  );

create policy beneficiary_pass_allowances_update
  on public.beneficiary_pass_allowances
  for update
  to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1
        from public.nonprofit_team nt
        where nt.nonprofit_id = beneficiary_pass_allowances.sponsoring_nonprofit_id
          and nt.profile_id = (select auth.uid())
          and nt.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofit_admins na
        where na.nonprofit_id = beneficiary_pass_allowances.sponsoring_nonprofit_id
          and na.user_id = (select auth.uid())
          and na.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofits n
        where n.id = beneficiary_pass_allowances.sponsoring_nonprofit_id
          and n.owner_id = (select auth.uid())
      )
    )
  )
  with check (
    zero_pii_attestation = true
    and (
      exists (
        select 1
        from public.nonprofit_team nt
        where nt.nonprofit_id = beneficiary_pass_allowances.sponsoring_nonprofit_id
          and nt.profile_id = (select auth.uid())
          and nt.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofit_admins na
        where na.nonprofit_id = beneficiary_pass_allowances.sponsoring_nonprofit_id
          and na.user_id = (select auth.uid())
          and na.status = 'active'
      )
      or exists (
        select 1
        from public.nonprofits n
        where n.id = beneficiary_pass_allowances.sponsoring_nonprofit_id
          and n.owner_id = (select auth.uid())
      )
    )
  );
