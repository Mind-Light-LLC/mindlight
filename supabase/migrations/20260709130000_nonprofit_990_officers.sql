-- Authoritative officer roster from IRS Form 990 Part VII (Section A officers,
-- directors, trustees, key employees) and the Form 990EZ officer list. Public
-- IRS filing data, ingested per org by the ingest-990-officers Edge function and
-- offered to the concierge onboarding "Which one is you?" staff picker as a
-- higher-trust roster than the best-effort website discovery.
--
-- Idempotent upsert key is (nonprofit_id, name): re-ingesting a fresh 990
-- replaces the org's roster in place. compensation / avg_hours_per_week / tax_year
-- are nullable because not every filing (or every officer row) reports them.
--
-- RLS is org-membership scoped to authenticated readers (inline nonprofit_team
-- subquery plus the nonprofits owner fallback, no SECURITY DEFINER helper in the
-- policy body, mirroring the grant_eligibility_decisions posture). There is NO
-- write policy: inserts / updates / deletes are performed only by the service
-- role, which bypasses RLS. No donor, payment, or contact PII lives here.

create table if not exists public.nonprofit_990_officers (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null
    references public.nonprofits(id) on delete cascade,
  -- Data-contract tenant scope (warehouse CDC / RLS): mirrors nonprofit_id.
  tenant_id text not null generated always as (nonprofit_id) stored,
  name text not null,
  title text not null default '',
  compensation numeric,
  avg_hours_per_week numeric,
  tax_year integer,
  -- Roster provenance (always the IRS filing here). source_system / source_record_id
  -- carry the import-system + provider id (the e-file OBJECT_ID) for CDC lineage.
  source text not null default 'irs_990',
  source_system text not null default 'irs_990',
  source_record_id text,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- Idempotent upsert target: one row per (org, officer name).
create unique index if not exists nonprofit_990_officers_nonprofit_name_key
  on public.nonprofit_990_officers (nonprofit_id, name);

-- Membership lookups filter by nonprofit_id (covered by the unique index prefix,
-- kept explicit for query planner clarity on large tables).
create index if not exists idx_nonprofit_990_officers_nonprofit
  on public.nonprofit_990_officers (nonprofit_id);

-- updated_at maintenance (reuses the shared trigger function).
drop trigger if exists set_nonprofit_990_officers_updated_at
  on public.nonprofit_990_officers;
create trigger set_nonprofit_990_officers_updated_at
  before update on public.nonprofit_990_officers
  for each row execute function public.update_updated_at_column();

-- RLS: org members may read their org's officers; writes are service-role only.
alter table public.nonprofit_990_officers enable row level security;

-- Idempotent re-apply: drop the read policy first in case a prior partial apply
-- created it.
drop policy if exists "Team can read 990 officers" on public.nonprofit_990_officers;

create policy "Team can read 990 officers"
  on public.nonprofit_990_officers for select to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
    or nonprofit_id in (
      select nonprofits.id from public.nonprofits
      where nonprofits.owner_id = auth.uid()
    )
  );

comment on table public.nonprofit_990_officers is
  'Authoritative officer roster parsed from IRS Form 990 / 990EZ Part VII. Public IRS data; ingested by ingest-990-officers. RLS: org members read, service-role writes only.';
