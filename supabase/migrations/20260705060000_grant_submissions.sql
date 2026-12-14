-- Grant submissions: one row per recorded submission of a grant application. Each
-- row captures how and when a package went out (method, submitted_at), the funder
-- confirmation number (nullable, a funder may not return one), and a deterministic
-- client-computed hash of the answers snapshot at record time (package_hash). This
-- closes the governed lifecycle end to end: ingestion, eligibility, draft, review,
-- and now submit, all audited. Recording is human-driven; there is no portal
-- integration and no storage of the exported package binary. No donor, payment, or
-- PII data lives here.
--
-- Full CRUD posture: unlike the append-only audit and approval tables, this table
-- carries four authenticated nonprofit_team policies (select, insert, update,
-- delete), mirroring grant_milestones, because a mis-recorded confirmation number
-- must be fixable and a mistaken record must be removable. RLS is org-membership
-- scoped to authenticated only, using inline nonprofit_team subqueries (no
-- SECURITY DEFINER helper in the policy body) to avoid the anon-execute-grant
-- regression. nonprofit_id is denormalized onto the table for a single-hop
-- membership check. actor_id is provenance (the recording user), stamped from the
-- session in the @api module, not pinned in the insert policy.

create table if not exists public.grant_submissions (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null
    references public.nonprofit_grant_applications(id) on delete cascade,
  nonprofit_id text not null,
  tenant_id text not null generated always as (nonprofit_id) stored,
  method text not null
    check (method in ('grants_gov', 'portal', 'email', 'mail', 'other')),
  submitted_at timestamptz not null default timezone('utc', now()),
  confirmation_number text,                -- nullable: funder may not return one
  package_hash text not null,              -- client-computed answers-snapshot hash
  actor_id uuid,                           -- recording user (auth.uid())
  order_index integer not null default 0,
  source_system text not null default 'mindlight',
  source_record_id text,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_grant_submissions_application
  on public.grant_submissions (application_id, submitted_at, order_index);

-- updated_at maintenance (reuses the shared trigger function). Required so the row
-- contract enforced by migrations:verify is satisfied, and correct for the update
-- path that fixes a mis-recorded confirmation number.
drop trigger if exists set_grant_submissions_updated_at
  on public.grant_submissions;
create trigger set_grant_submissions_updated_at
  before update on public.grant_submissions
  for each row execute function public.update_updated_at_column();

-- RLS: org members have full access to their org's submissions (full CRUD).
alter table public.grant_submissions enable row level security;

-- Idempotent re-apply: drop policies first in case a prior partial apply created them.
drop policy if exists "Team can read grant submissions" on public.grant_submissions;
drop policy if exists "Team can create grant submissions" on public.grant_submissions;
drop policy if exists "Team can update grant submissions" on public.grant_submissions;
drop policy if exists "Team can delete grant submissions" on public.grant_submissions;

create policy "Team can read grant submissions"
  on public.grant_submissions for select to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can create grant submissions"
  on public.grant_submissions for insert to authenticated
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
    and application_id in (
      select id from public.nonprofit_grant_applications
      where nonprofit_grant_applications.nonprofit_id = grant_submissions.nonprofit_id
    )
  );
create policy "Team can update grant submissions"
  on public.grant_submissions for update to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  )
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can delete grant submissions"
  on public.grant_submissions for delete to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
