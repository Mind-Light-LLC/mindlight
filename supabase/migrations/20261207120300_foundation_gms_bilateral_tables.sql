-- 20261207120300_foundation_gms_bilateral_tables.sql
--
-- Wave 0 Bilateral Schema Migration (M0.3): Foundation Grant Management System (GMS)
-- and Bilateral Clarification Threads.
--
-- Depends on:
--   * 20261205210100_multi_stakeholder_principals_and_grants.sql
--     (public.stakeholder_principals, public.principal_memberships,
--      public.is_principal_member, public.stakeholder_is_nonprofit_member,
--      public.stakeholder_is_nonprofit_admin)
--   * 20261205210200_clearinghouse_csr_rfp_and_pass_holds.sql
--     (public.foundation_grant_rfps)
--
-- Schema facts:
--   * public.nonprofits.id is text; every nonprofit_id FK column is text.
--   * public.stakeholder_principals.id is uuid; every principal FK column is uuid.
--   * public.update_updated_at_column() exists in public.
--
-- Tables created (additive only, full ROW_CONTRACT compliance):
--   1. public.foundation_rfp_submissions
--   2. public.foundation_application_reviews
--   3. public.foundation_advised_funds
--   4. public.foundation_grant_awards
--   5. public.foundation_grant_tranches
--   6. public.foundation_site_visits
--   7. public.bilateral_clarification_threads
--
-- Security posture:
--   * Every foreign key column is backed by an unconditional B-tree index.
--   * RLS is enabled and forced on every table at creation.
--   * Default grants are revoked from PUBLIC, anon, authenticated, and service_role;
--     authenticated receives SELECT, INSERT, UPDATE only (soft delete via deleted_at);
--     service_role receives SELECT, INSERT, UPDATE, DELETE.
--   * Every policy uses (select auth.uid()) for initPlan caching and enforces strict
--     bilateral or foundation-internal boundaries without permissive OR leaks.
--   * No em dashes and no top-level BEGIN/COMMIT transaction wrapper.

-- ---------------------------------------------------------------------------
-- 1. public.foundation_rfp_submissions
-- ---------------------------------------------------------------------------

create table if not exists public.foundation_rfp_submissions (
  id uuid primary key default gen_random_uuid(),
  rfp_id uuid references public.foundation_grant_rfps(id) on delete set null,
  foundation_principal_id uuid not null references public.stakeholder_principals(id) on delete cascade,
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (foundation_principal_id::text) stored,
  submission_title text not null
    constraint foundation_rfp_submissions_title_length
    check (char_length(btrim(submission_title)) between 1 and 240),
  program_area text,
  requested_amount_cents bigint not null default 0
    constraint foundation_rfp_submissions_requested_amount_nonneg
    check (requested_amount_cents >= 0),
  status text not null default 'draft'
    constraint foundation_rfp_submissions_status_check
    check (status in (
      'draft', 'submitted', 'under_review', 'clarification_requested',
      'recommended', 'approved', 'declined', 'withdrawn'
    )),
  submitted_by uuid references auth.users(id) on delete set null,
  submitted_at timestamptz,
  decision_at timestamptz,
  decision_notes text,
  narrative_payload jsonb not null default '{}'::jsonb,
  budget_payload jsonb not null default '{}'::jsonb,
  data_room_snapshot_id uuid,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.foundation_rfp_submissions is
  'Bilateral RFP applications submitted by nonprofits to foundation principals. Draft submissions stay nonprofit-private until submitted; submitted applications are visible to both parties.';

create index if not exists idx_foundation_rfp_submissions_rfp_id
  on public.foundation_rfp_submissions (rfp_id);
create index if not exists idx_foundation_rfp_submissions_foundation_principal_id
  on public.foundation_rfp_submissions (foundation_principal_id);
create index if not exists idx_foundation_rfp_submissions_nonprofit_id
  on public.foundation_rfp_submissions (nonprofit_id);
create index if not exists idx_foundation_rfp_submissions_submitted_by
  on public.foundation_rfp_submissions (submitted_by);
create index if not exists idx_foundation_rfp_submissions_foundation_status
  on public.foundation_rfp_submissions (foundation_principal_id, status);

drop trigger if exists foundation_rfp_submissions_touch_updated_at on public.foundation_rfp_submissions;
create trigger foundation_rfp_submissions_touch_updated_at
  before update on public.foundation_rfp_submissions
  for each row execute function public.update_updated_at_column();

alter table public.foundation_rfp_submissions enable row level security;
alter table public.foundation_rfp_submissions force row level security;

revoke all on table public.foundation_rfp_submissions from public, anon, authenticated, service_role;
grant select, insert, update on table public.foundation_rfp_submissions to authenticated;
grant select, insert, update, delete on table public.foundation_rfp_submissions to service_role;

create policy foundation_rfp_submissions_select
  on public.foundation_rfp_submissions
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      public.stakeholder_is_nonprofit_member(nonprofit_id)
      or (
        status <> 'draft'
        and exists (
          select 1
          from public.principal_memberships pm
          where pm.principal_id = foundation_rfp_submissions.foundation_principal_id
            and pm.user_id = (select auth.uid())
            and pm.status = 'active'
            and pm.deleted_at is null
        )
      )
    )
  );

create policy foundation_rfp_submissions_insert
  on public.foundation_rfp_submissions
  for insert
  to authenticated
  with check (
    deleted_at is null
    and status in ('draft', 'submitted')
    and decision_at is null
    and (submitted_by is null or submitted_by = (select auth.uid()))
    and public.stakeholder_is_nonprofit_member(nonprofit_id)
    and exists (
      select 1
      from public.stakeholder_principals sp
      where sp.id = foundation_rfp_submissions.foundation_principal_id
        and sp.principal_kind = 'foundation'
        and sp.deleted_at is null
    )
  );

create policy foundation_rfp_submissions_update
  on public.foundation_rfp_submissions
  for update
  to authenticated
  using (
    deleted_at is null
    and (
      (
        status in ('draft', 'submitted', 'clarification_requested')
        and public.stakeholder_is_nonprofit_member(nonprofit_id)
      )
      or (
        status <> 'draft'
        and exists (
          select 1
          from public.principal_memberships pm
          where pm.principal_id = foundation_rfp_submissions.foundation_principal_id
            and pm.user_id = (select auth.uid())
            and pm.status = 'active'
            and pm.deleted_at is null
            and pm.role_tier in ('owner', 'admin', 'approver')
        )
      )
    )
  )
  with check (
    (
      status in ('draft', 'submitted', 'clarification_requested', 'withdrawn')
      and decision_at is null
      and (submitted_by is null or submitted_by = (select auth.uid()))
      and public.stakeholder_is_nonprofit_member(nonprofit_id)
    )
    or (
      status in ('submitted', 'under_review', 'clarification_requested', 'recommended', 'approved', 'declined')
      and exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = foundation_rfp_submissions.foundation_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver')
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 2. public.foundation_application_reviews
-- ---------------------------------------------------------------------------

create table if not exists public.foundation_application_reviews (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.foundation_rfp_submissions(id) on delete cascade,
  foundation_principal_id uuid not null references public.stakeholder_principals(id) on delete cascade,
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (foundation_principal_id::text) stored,
  reviewer_user_id uuid not null references auth.users(id) on delete cascade,
  review_stage text not null default 'initial_screen'
    constraint foundation_application_reviews_stage_check
    check (review_stage in ('initial_screen', 'program_review', 'due_diligence', 'committee', 'board_docket')),
  recommendation text not null default 'pending'
    constraint foundation_application_reviews_recommendation_check
    check (recommendation in ('pending', 'advance', 'clarify', 'recommend_award', 'decline', 'recused')),
  overall_score numeric(5,2)
    constraint foundation_application_reviews_score_range
    check (overall_score is null or (overall_score >= 0 and overall_score <= 100)),
  rubric_scores jsonb not null default '{}'::jsonb,
  conflict_of_interest_disclosed boolean not null default false,
  internal_notes text,
  completed_at timestamptz,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint foundation_application_reviews_unique_reviewer_stage
    unique (submission_id, reviewer_user_id, review_stage)
);

comment on table public.foundation_application_reviews is
  'Confidential foundation-internal rubric evaluations and conflict-of-interest disclosures for RFP submissions. Never visible to applicant nonprofits.';

create index if not exists idx_foundation_application_reviews_submission_id
  on public.foundation_application_reviews (submission_id);
create index if not exists idx_foundation_application_reviews_foundation_principal_id
  on public.foundation_application_reviews (foundation_principal_id);
create index if not exists idx_foundation_application_reviews_nonprofit_id
  on public.foundation_application_reviews (nonprofit_id);
create index if not exists idx_foundation_application_reviews_reviewer_user_id
  on public.foundation_application_reviews (reviewer_user_id);

drop trigger if exists foundation_application_reviews_touch_updated_at on public.foundation_application_reviews;
create trigger foundation_application_reviews_touch_updated_at
  before update on public.foundation_application_reviews
  for each row execute function public.update_updated_at_column();

alter table public.foundation_application_reviews enable row level security;
alter table public.foundation_application_reviews force row level security;

revoke all on table public.foundation_application_reviews from public, anon, authenticated, service_role;
grant select, insert, update on table public.foundation_application_reviews to authenticated;
grant select, insert, update, delete on table public.foundation_application_reviews to service_role;

create policy foundation_application_reviews_select
  on public.foundation_application_reviews
  for select
  to authenticated
  using (
    deleted_at is null
    and exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = foundation_application_reviews.foundation_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.deleted_at is null
    )
  );

create policy foundation_application_reviews_insert
  on public.foundation_application_reviews
  for insert
  to authenticated
  with check (
    deleted_at is null
    and reviewer_user_id = (select auth.uid())
    and exists (
      select 1
      from public.stakeholder_principals sp
      where sp.id = foundation_application_reviews.foundation_principal_id
        and sp.principal_kind = 'foundation'
        and sp.deleted_at is null
    )
    and exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = foundation_application_reviews.foundation_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.deleted_at is null
        and pm.role_tier in ('owner', 'admin', 'approver', 'member')
    )
  );

create policy foundation_application_reviews_update
  on public.foundation_application_reviews
  for update
  to authenticated
  using (
    deleted_at is null
    and (
      (
        reviewer_user_id = (select auth.uid())
        and exists (
          select 1
          from public.principal_memberships pm
          where pm.principal_id = foundation_application_reviews.foundation_principal_id
            and pm.user_id = (select auth.uid())
            and pm.status = 'active'
            and pm.deleted_at is null
        )
      )
      or exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = foundation_application_reviews.foundation_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver')
      )
    )
  )
  with check (
    (
      reviewer_user_id = (select auth.uid())
      and exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = foundation_application_reviews.foundation_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
      )
    )
    or exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = foundation_application_reviews.foundation_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.deleted_at is null
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  );

-- ---------------------------------------------------------------------------
-- 3. public.foundation_advised_funds
-- ---------------------------------------------------------------------------

create table if not exists public.foundation_advised_funds (
  id uuid primary key default gen_random_uuid(),
  foundation_principal_id uuid not null references public.stakeholder_principals(id) on delete cascade,
  advisor_principal_id uuid references public.stakeholder_principals(id) on delete set null,
  designated_nonprofit_id text references public.nonprofits(id) on delete set null,
  tenant_id text not null generated always as (foundation_principal_id::text) stored,
  fund_name text not null
    constraint foundation_advised_funds_name_length
    check (char_length(btrim(fund_name)) between 1 and 200),
  fund_code text
    constraint foundation_advised_funds_code_length
    check (fund_code is null or char_length(btrim(fund_code)) between 1 and 64),
  fund_type text not null default 'donor_advised'
    constraint foundation_advised_funds_type_check
    check (fund_type in (
      'donor_advised', 'field_of_interest', 'designated',
      'unrestricted', 'scholarship', 'agency_endowment'
    )),
  balance_cents bigint not null default 0
    constraint foundation_advised_funds_balance_nonneg
    check (balance_cents >= 0),
  available_to_grant_cents bigint not null default 0
    constraint foundation_advised_funds_available_nonneg
    check (available_to_grant_cents >= 0),
  spending_policy_rate numeric(5,4)
    constraint foundation_advised_funds_spending_rate_range
    check (spending_policy_rate is null or (spending_policy_rate >= 0 and spending_policy_rate <= 1)),
  status text not null default 'active'
    constraint foundation_advised_funds_status_check
    check (status in ('draft', 'active', 'paused', 'closed')),
  primary_advisor_user_id uuid references auth.users(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.foundation_advised_funds is
  'Donor-advised, field-of-interest, designated, and endowment sub-funds administered by a foundation principal.';

create index if not exists idx_foundation_advised_funds_foundation_principal_id
  on public.foundation_advised_funds (foundation_principal_id);
create index if not exists idx_foundation_advised_funds_advisor_principal_id
  on public.foundation_advised_funds (advisor_principal_id);
create index if not exists idx_foundation_advised_funds_designated_nonprofit_id
  on public.foundation_advised_funds (designated_nonprofit_id);
create index if not exists idx_foundation_advised_funds_primary_advisor_user_id
  on public.foundation_advised_funds (primary_advisor_user_id);

drop trigger if exists foundation_advised_funds_touch_updated_at on public.foundation_advised_funds;
create trigger foundation_advised_funds_touch_updated_at
  before update on public.foundation_advised_funds
  for each row execute function public.update_updated_at_column();

alter table public.foundation_advised_funds enable row level security;
alter table public.foundation_advised_funds force row level security;

revoke all on table public.foundation_advised_funds from public, anon, authenticated, service_role;
grant select, insert, update on table public.foundation_advised_funds to authenticated;
grant select, insert, update, delete on table public.foundation_advised_funds to service_role;

create policy foundation_advised_funds_select
  on public.foundation_advised_funds
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = foundation_advised_funds.foundation_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
      )
      or (
        advisor_principal_id is not null
        and exists (
          select 1
          from public.principal_memberships pm
          where pm.principal_id = foundation_advised_funds.advisor_principal_id
            and pm.user_id = (select auth.uid())
            and pm.status = 'active'
            and pm.deleted_at is null
        )
      )
      or primary_advisor_user_id = (select auth.uid())
    )
  );

create policy foundation_advised_funds_insert
  on public.foundation_advised_funds
  for insert
  to authenticated
  with check (
    deleted_at is null
    and exists (
      select 1
      from public.stakeholder_principals sp
      where sp.id = foundation_advised_funds.foundation_principal_id
        and sp.principal_kind = 'foundation'
        and sp.deleted_at is null
    )
    and exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = foundation_advised_funds.foundation_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.deleted_at is null
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  );

create policy foundation_advised_funds_update
  on public.foundation_advised_funds
  for update
  to authenticated
  using (
    deleted_at is null
    and exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = foundation_advised_funds.foundation_principal_id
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
      where pm.principal_id = foundation_advised_funds.foundation_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.deleted_at is null
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  );

-- ---------------------------------------------------------------------------
-- 4. public.foundation_grant_awards
-- ---------------------------------------------------------------------------

create table if not exists public.foundation_grant_awards (
  id uuid primary key default gen_random_uuid(),
  foundation_principal_id uuid not null references public.stakeholder_principals(id) on delete cascade,
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  rfp_id uuid references public.foundation_grant_rfps(id) on delete set null,
  submission_id uuid references public.foundation_rfp_submissions(id) on delete set null,
  advised_fund_id uuid references public.foundation_advised_funds(id) on delete set null,
  tenant_id text not null generated always as (foundation_principal_id::text) stored,
  award_number text
    constraint foundation_grant_awards_number_length
    check (award_number is null or char_length(btrim(award_number)) between 1 and 80),
  award_title text not null
    constraint foundation_grant_awards_title_length
    check (char_length(btrim(award_title)) between 1 and 240),
  award_amount_cents bigint not null
    constraint foundation_grant_awards_amount_positive
    check (award_amount_cents > 0),
  disbursed_cents bigint not null default 0
    constraint foundation_grant_awards_disbursed_nonneg
    check (disbursed_cents >= 0),
  restriction_type text not null default 'general_operating'
    constraint foundation_grant_awards_restriction_check
    check (restriction_type in (
      'general_operating', 'program_restricted', 'capital',
      'capacity_building', 'endowment', 'fiscal_sponsorship'
    )),
  grant_start_date date,
  grant_end_date date,
  status text not null default 'staged'
    constraint foundation_grant_awards_status_check
    check (status in ('staged', 'offered', 'active', 'reporting', 'completed', 'amended', 'cancelled')),
  agreement_signed_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  accepted_by uuid references auth.users(id) on delete set null,
  reporting_requirements jsonb not null default '[]'::jsonb,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint foundation_grant_awards_date_order
    check (grant_end_date is null or grant_start_date is null or grant_end_date >= grant_start_date)
);

comment on table public.foundation_grant_awards is
  'Bilateral grant award agreements between a foundation principal and a nonprofit. Staged awards stay foundation-internal until offered.';

create index if not exists idx_foundation_grant_awards_foundation_principal_id
  on public.foundation_grant_awards (foundation_principal_id);
create index if not exists idx_foundation_grant_awards_nonprofit_id
  on public.foundation_grant_awards (nonprofit_id);
create index if not exists idx_foundation_grant_awards_rfp_id
  on public.foundation_grant_awards (rfp_id);
create index if not exists idx_foundation_grant_awards_submission_id
  on public.foundation_grant_awards (submission_id);
create index if not exists idx_foundation_grant_awards_advised_fund_id
  on public.foundation_grant_awards (advised_fund_id);
create index if not exists idx_foundation_grant_awards_approved_by
  on public.foundation_grant_awards (approved_by);
create index if not exists idx_foundation_grant_awards_accepted_by
  on public.foundation_grant_awards (accepted_by);

drop trigger if exists foundation_grant_awards_touch_updated_at on public.foundation_grant_awards;
create trigger foundation_grant_awards_touch_updated_at
  before update on public.foundation_grant_awards
  for each row execute function public.update_updated_at_column();

alter table public.foundation_grant_awards enable row level security;
alter table public.foundation_grant_awards force row level security;

revoke all on table public.foundation_grant_awards from public, anon, authenticated, service_role;
grant select, insert, update on table public.foundation_grant_awards to authenticated;
grant select, insert, update, delete on table public.foundation_grant_awards to service_role;

create policy foundation_grant_awards_select
  on public.foundation_grant_awards
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = foundation_grant_awards.foundation_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
      )
      or (
        status <> 'staged'
        and public.stakeholder_is_nonprofit_member(nonprofit_id)
      )
    )
  );

create policy foundation_grant_awards_insert
  on public.foundation_grant_awards
  for insert
  to authenticated
  with check (
    deleted_at is null
    and (approved_by is null or approved_by = (select auth.uid()))
    and accepted_by is null
    and exists (
      select 1
      from public.stakeholder_principals sp
      where sp.id = foundation_grant_awards.foundation_principal_id
        and sp.principal_kind = 'foundation'
        and sp.deleted_at is null
    )
    and exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = foundation_grant_awards.foundation_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.deleted_at is null
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  );

create policy foundation_grant_awards_update
  on public.foundation_grant_awards
  for update
  to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = foundation_grant_awards.foundation_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver')
      )
      or (
        status = 'offered'
        and public.stakeholder_is_nonprofit_admin(nonprofit_id)
      )
    )
  )
  with check (
    exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = foundation_grant_awards.foundation_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.deleted_at is null
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
    or (
      status in ('offered', 'active')
      and accepted_by = (select auth.uid())
      and public.stakeholder_is_nonprofit_admin(nonprofit_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 5. public.foundation_grant_tranches
-- ---------------------------------------------------------------------------

create table if not exists public.foundation_grant_tranches (
  id uuid primary key default gen_random_uuid(),
  award_id uuid not null references public.foundation_grant_awards(id) on delete cascade,
  foundation_principal_id uuid not null references public.stakeholder_principals(id) on delete cascade,
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (foundation_principal_id::text) stored,
  tranche_number integer not null
    constraint foundation_grant_tranches_number_positive
    check (tranche_number > 0),
  amount_cents bigint not null
    constraint foundation_grant_tranches_amount_positive
    check (amount_cents > 0),
  scheduled_date date not null,
  disbursed_at timestamptz,
  payment_method text not null default 'ach'
    constraint foundation_grant_tranches_payment_method_check
    check (payment_method in ('ach', 'wire', 'check', 'daf_transfer', 'other')),
  payment_reference text,
  status text not null default 'scheduled'
    constraint foundation_grant_tranches_status_check
    check (status in (
      'scheduled', 'pending_conditions', 'ready_for_release',
      'disbursed', 'reconciled', 'held', 'cancelled'
    )),
  release_conditions jsonb not null default '[]'::jsonb,
  conditions_met_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint foundation_grant_tranches_award_number_unique
    unique (award_id, tranche_number)
);

comment on table public.foundation_grant_tranches is
  'Scheduled and disbursed payment tranches for foundation grant awards. Bilaterally visible; written by foundation approvers.';

create index if not exists idx_foundation_grant_tranches_award_id
  on public.foundation_grant_tranches (award_id);
create index if not exists idx_foundation_grant_tranches_foundation_principal_id
  on public.foundation_grant_tranches (foundation_principal_id);
create index if not exists idx_foundation_grant_tranches_nonprofit_id
  on public.foundation_grant_tranches (nonprofit_id);
create index if not exists idx_foundation_grant_tranches_approved_by
  on public.foundation_grant_tranches (approved_by);

drop trigger if exists foundation_grant_tranches_touch_updated_at on public.foundation_grant_tranches;
create trigger foundation_grant_tranches_touch_updated_at
  before update on public.foundation_grant_tranches
  for each row execute function public.update_updated_at_column();

alter table public.foundation_grant_tranches enable row level security;
alter table public.foundation_grant_tranches force row level security;

revoke all on table public.foundation_grant_tranches from public, anon, authenticated, service_role;
grant select, insert, update on table public.foundation_grant_tranches to authenticated;
grant select, insert, update, delete on table public.foundation_grant_tranches to service_role;

create policy foundation_grant_tranches_select
  on public.foundation_grant_tranches
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = foundation_grant_tranches.foundation_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
      )
      or public.stakeholder_is_nonprofit_member(nonprofit_id)
    )
  );

create policy foundation_grant_tranches_insert
  on public.foundation_grant_tranches
  for insert
  to authenticated
  with check (
    deleted_at is null
    and (approved_by is null or approved_by = (select auth.uid()))
    and exists (
      select 1
      from public.stakeholder_principals sp
      where sp.id = foundation_grant_tranches.foundation_principal_id
        and sp.principal_kind = 'foundation'
        and sp.deleted_at is null
    )
    and exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = foundation_grant_tranches.foundation_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.deleted_at is null
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  );

create policy foundation_grant_tranches_update
  on public.foundation_grant_tranches
  for update
  to authenticated
  using (
    deleted_at is null
    and exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = foundation_grant_tranches.foundation_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.deleted_at is null
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  )
  with check (
    (approved_by is null or approved_by = (select auth.uid()))
    and exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = foundation_grant_tranches.foundation_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.deleted_at is null
        and pm.role_tier in ('owner', 'admin', 'approver')
    )
  );

-- ---------------------------------------------------------------------------
-- 6. public.foundation_site_visits
-- ---------------------------------------------------------------------------

create table if not exists public.foundation_site_visits (
  id uuid primary key default gen_random_uuid(),
  foundation_principal_id uuid not null references public.stakeholder_principals(id) on delete cascade,
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  submission_id uuid references public.foundation_rfp_submissions(id) on delete set null,
  award_id uuid references public.foundation_grant_awards(id) on delete set null,
  tenant_id text not null generated always as (foundation_principal_id::text) stored,
  visit_title text not null
    constraint foundation_site_visits_title_length
    check (char_length(btrim(visit_title)) between 1 and 200),
  visit_mode text not null default 'in_person'
    constraint foundation_site_visits_mode_check
    check (visit_mode in ('in_person', 'virtual', 'hybrid')),
  scheduled_start_at timestamptz not null,
  scheduled_end_at timestamptz,
  location_label text,
  status text not null default 'proposed'
    constraint foundation_site_visits_status_check
    check (status in ('proposed', 'confirmed', 'completed', 'rescheduled', 'cancelled')),
  agenda text,
  shared_summary text,
  lead_visitor_user_id uuid references auth.users(id) on delete set null,
  host_contact_user_id uuid references auth.users(id) on delete set null,
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint foundation_site_visits_time_order
    check (scheduled_end_at is null or scheduled_end_at >= scheduled_start_at)
);

comment on table public.foundation_site_visits is
  'Bilateral site visits scheduled between a foundation principal and a nonprofit, optionally linked to an RFP submission or grant award.';

create index if not exists idx_foundation_site_visits_foundation_principal_id
  on public.foundation_site_visits (foundation_principal_id);
create index if not exists idx_foundation_site_visits_nonprofit_id
  on public.foundation_site_visits (nonprofit_id);
create index if not exists idx_foundation_site_visits_submission_id
  on public.foundation_site_visits (submission_id);
create index if not exists idx_foundation_site_visits_award_id
  on public.foundation_site_visits (award_id);
create index if not exists idx_foundation_site_visits_lead_visitor_user_id
  on public.foundation_site_visits (lead_visitor_user_id);
create index if not exists idx_foundation_site_visits_host_contact_user_id
  on public.foundation_site_visits (host_contact_user_id);

drop trigger if exists foundation_site_visits_touch_updated_at on public.foundation_site_visits;
create trigger foundation_site_visits_touch_updated_at
  before update on public.foundation_site_visits
  for each row execute function public.update_updated_at_column();

alter table public.foundation_site_visits enable row level security;
alter table public.foundation_site_visits force row level security;

revoke all on table public.foundation_site_visits from public, anon, authenticated, service_role;
grant select, insert, update on table public.foundation_site_visits to authenticated;
grant select, insert, update, delete on table public.foundation_site_visits to service_role;

create policy foundation_site_visits_select
  on public.foundation_site_visits
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = foundation_site_visits.foundation_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
      )
      or public.stakeholder_is_nonprofit_member(nonprofit_id)
    )
  );

create policy foundation_site_visits_insert
  on public.foundation_site_visits
  for insert
  to authenticated
  with check (
    deleted_at is null
    and exists (
      select 1
      from public.stakeholder_principals sp
      where sp.id = foundation_site_visits.foundation_principal_id
        and sp.principal_kind = 'foundation'
        and sp.deleted_at is null
    )
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = foundation_site_visits.foundation_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver', 'member')
      )
      or public.stakeholder_is_nonprofit_member(nonprofit_id)
    )
  );

create policy foundation_site_visits_update
  on public.foundation_site_visits
  for update
  to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = foundation_site_visits.foundation_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver', 'member')
      )
      or public.stakeholder_is_nonprofit_member(nonprofit_id)
    )
  )
  with check (
    exists (
      select 1
      from public.principal_memberships pm
      where pm.principal_id = foundation_site_visits.foundation_principal_id
        and pm.user_id = (select auth.uid())
        and pm.status = 'active'
        and pm.deleted_at is null
        and pm.role_tier in ('owner', 'admin', 'approver', 'member')
    )
    or public.stakeholder_is_nonprofit_member(nonprofit_id)
  );

-- ---------------------------------------------------------------------------
-- 7. public.bilateral_clarification_threads
-- ---------------------------------------------------------------------------

create table if not exists public.bilateral_clarification_threads (
  id uuid primary key default gen_random_uuid(),
  counterparty_principal_id uuid not null references public.stakeholder_principals(id) on delete cascade,
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  submission_id uuid references public.foundation_rfp_submissions(id) on delete set null,
  award_id uuid references public.foundation_grant_awards(id) on delete set null,
  site_visit_id uuid references public.foundation_site_visits(id) on delete set null,
  tenant_id text not null generated always as (nonprofit_id) stored,
  subject text not null
    constraint bilateral_clarification_threads_subject_length
    check (char_length(btrim(subject)) between 1 and 240),
  topic_kind text not null default 'general'
    constraint bilateral_clarification_threads_topic_check
    check (topic_kind in (
      'general', 'budget', 'compliance', 'program_metrics',
      'reporting', 'site_visit', 'disbursement'
    )),
  status text not null default 'open'
    constraint bilateral_clarification_threads_status_check
    check (status in ('open', 'awaiting_nonprofit', 'awaiting_counterparty', 'resolved', 'closed')),
  messages jsonb not null default '[]'::jsonb
    constraint bilateral_clarification_threads_messages_array
    check (jsonb_typeof(messages) = 'array'),
  opened_by uuid not null references auth.users(id) on delete cascade,
  resolved_by uuid references auth.users(id) on delete set null,
  resolved_at timestamptz,
  last_message_at timestamptz not null default now(),
  source_system text not null default 'mindlight',
  source_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.bilateral_clarification_threads is
  'Bilateral clarification and Q&A threads between a stakeholder principal and a nonprofit, optionally tied to a submission, award, or site visit.';

create index if not exists idx_bilateral_clarification_threads_counterparty_principal_id
  on public.bilateral_clarification_threads (counterparty_principal_id);
create index if not exists idx_bilateral_clarification_threads_nonprofit_id
  on public.bilateral_clarification_threads (nonprofit_id);
create index if not exists idx_bilateral_clarification_threads_submission_id
  on public.bilateral_clarification_threads (submission_id);
create index if not exists idx_bilateral_clarification_threads_award_id
  on public.bilateral_clarification_threads (award_id);
create index if not exists idx_bilateral_clarification_threads_site_visit_id
  on public.bilateral_clarification_threads (site_visit_id);
create index if not exists idx_bilateral_clarification_threads_opened_by
  on public.bilateral_clarification_threads (opened_by);
create index if not exists idx_bilateral_clarification_threads_resolved_by
  on public.bilateral_clarification_threads (resolved_by);

drop trigger if exists bilateral_clarification_threads_touch_updated_at on public.bilateral_clarification_threads;
create trigger bilateral_clarification_threads_touch_updated_at
  before update on public.bilateral_clarification_threads
  for each row execute function public.update_updated_at_column();

alter table public.bilateral_clarification_threads enable row level security;
alter table public.bilateral_clarification_threads force row level security;

revoke all on table public.bilateral_clarification_threads from public, anon, authenticated, service_role;
grant select, insert, update on table public.bilateral_clarification_threads to authenticated;
grant select, insert, update, delete on table public.bilateral_clarification_threads to service_role;

create policy bilateral_clarification_threads_select
  on public.bilateral_clarification_threads
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = bilateral_clarification_threads.counterparty_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
      )
      or public.stakeholder_is_nonprofit_member(nonprofit_id)
    )
  );

create policy bilateral_clarification_threads_insert
  on public.bilateral_clarification_threads
  for insert
  to authenticated
  with check (
    deleted_at is null
    and opened_by = (select auth.uid())
    and resolved_by is null
    and resolved_at is null
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = bilateral_clarification_threads.counterparty_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver', 'member')
      )
      or public.stakeholder_is_nonprofit_member(nonprofit_id)
    )
  );

create policy bilateral_clarification_threads_update
  on public.bilateral_clarification_threads
  for update
  to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = bilateral_clarification_threads.counterparty_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver', 'member')
      )
      or public.stakeholder_is_nonprofit_member(nonprofit_id)
    )
  )
  with check (
    (resolved_by is null or resolved_by = (select auth.uid()))
    and (
      exists (
        select 1
        from public.principal_memberships pm
        where pm.principal_id = bilateral_clarification_threads.counterparty_principal_id
          and pm.user_id = (select auth.uid())
          and pm.status = 'active'
          and pm.deleted_at is null
          and pm.role_tier in ('owner', 'admin', 'approver', 'member')
      )
      or public.stakeholder_is_nonprofit_member(nonprofit_id)
    )
  );
