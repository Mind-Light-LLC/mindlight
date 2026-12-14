-- Grant package versions: one append-only, immutable row per locked version of a
-- grant application package. When every required reviewer role has approved, a
-- reviewer mints a versioned snapshot: a monotonic version number (per
-- application), a deterministic client-computed hash of the answers snapshot
-- (package_hash), the answers snapshot itself (answers_snapshot), and a per-role
-- decision snapshot at lock time (approval_summary). This is the defensible record
-- of exactly what was approved. No donor, payment, or PII data lives here.
--
-- Append-only posture: RLS is org-membership scoped to authenticated only, using
-- inline nonprofit_team subqueries (no SECURITY DEFINER helper in the policy body)
-- to avoid the anon-execute-grant regression, mirroring the grant audit events
-- policies. ONLY select and insert policies exist; there is no update and no delete
-- policy, so default-deny keeps a locked version immutable (a correction is a new
-- version, never an edit). nonprofit_id is denormalized onto the table for a
-- single-hop membership check. locked_by is provenance (the locking user), stamped
-- from the session in the @api module. A unique index on (application_id, version)
-- is the authority for version monotonicity; a concurrent collision is rejected.

create table if not exists public.grant_package_versions (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null
    references public.nonprofit_grant_applications(id) on delete cascade,
  nonprofit_id text not null,
  tenant_id text not null generated always as (nonprofit_id) stored,
  version integer not null,                 -- monotonic per application
  package_hash text not null,               -- from computePackageHash(question_answers)
  locked_by uuid,                           -- auth.uid() at lock time
  locked_at timestamptz not null default timezone('utc', now()),
  answers_snapshot jsonb,                   -- question_answers captured at lock
  approval_summary jsonb,                   -- per-role decision snapshot at lock
  order_index integer not null default 0,
  source_system text not null default 'mindlight',
  source_record_id text,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists uq_grant_package_versions_app_version
  on public.grant_package_versions (application_id, version);
create index if not exists idx_grant_package_versions_application
  on public.grant_package_versions (application_id, version desc);

-- updated_at maintenance (reuses the shared trigger function). Harmless with the
-- insert-only usage; required so the row contract enforced by migrations:verify
-- is satisfied.
drop trigger if exists set_grant_package_versions_updated_at
  on public.grant_package_versions;
create trigger set_grant_package_versions_updated_at
  before update on public.grant_package_versions
  for each row execute function public.update_updated_at_column();

-- RLS: org members can read and append their org's package versions. Append-only:
-- no update policy, no delete policy, so a locked version is immutable.
alter table public.grant_package_versions enable row level security;

-- Idempotent re-apply: drop policies first in case a prior partial apply created them.
drop policy if exists "Team can read grant package versions" on public.grant_package_versions;
drop policy if exists "Team can insert grant package versions" on public.grant_package_versions;

create policy "Team can read grant package versions"
  on public.grant_package_versions for select to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can insert grant package versions"
  on public.grant_package_versions for insert to authenticated
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
