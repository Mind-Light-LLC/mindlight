-- Grant extracted requirements: one normalized, auditable row per requirement the
-- NOFO parser already surfaces during intake (deadlines, funding limits, eligibility
-- criteria, required sections, required attachments, review criteria). A single
-- additive table with a `kind` discriminator, not a five-table split. Each row can
-- carry a citation back to the exact NOFO passage it came from, so the Requirements
-- stage cites its source rather than fabricating one.
--
-- RLS is org-membership scoped to authenticated only, using inline nonprofit_team
-- subqueries (no SECURITY DEFINER helper in the policy body) to avoid the
-- anon-execute-grant regression, mirroring the four grant_milestones policies
-- verbatim. nonprofit_id is denormalized onto the table for a single-hop membership
-- check. No donor, payment, or PII data lives here.

-- Row-contract tenant key: shadows nonprofit_id (text) at zero write cost, same
-- pattern as grant_application_sections and grant_milestones.
create table if not exists public.grant_extracted_requirements (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null
    references public.nonprofit_grant_applications(id) on delete cascade,
  nonprofit_id text not null,
  tenant_id text not null generated always as (nonprofit_id) stored,
  kind text not null
    check (kind in ('deadline', 'funding', 'eligibility', 'section', 'attachment', 'review_criterion')),
  label text not null,
  value text,
  citation jsonb,                         -- { doc_id, page, snippet }, nullable
  confidence numeric,                     -- nullable; parser confidence when present
  source text not null default 'nofo-parser',
  model_version text,                     -- nullable provenance stamp
  order_index integer not null default 0, -- stable within-kind display order
  source_system text not null default 'mindlight',
  source_record_id text,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_grant_requirements_application
  on public.grant_extracted_requirements (application_id, kind, order_index);

-- updated_at maintenance (reuses the shared trigger function).
drop trigger if exists set_grant_extracted_requirements_updated_at on public.grant_extracted_requirements;
create trigger set_grant_extracted_requirements_updated_at
  before update on public.grant_extracted_requirements
  for each row execute function public.update_updated_at_column();

-- RLS: org members have full access to their org's extracted requirements.
alter table public.grant_extracted_requirements enable row level security;

-- Idempotent re-apply: drop policies first in case a prior partial apply created them.
drop policy if exists "Team can read grant requirements" on public.grant_extracted_requirements;
drop policy if exists "Team can insert grant requirements" on public.grant_extracted_requirements;
drop policy if exists "Team can update grant requirements" on public.grant_extracted_requirements;
drop policy if exists "Team can delete grant requirements" on public.grant_extracted_requirements;

create policy "Team can read grant requirements"
  on public.grant_extracted_requirements for select to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can insert grant requirements"
  on public.grant_extracted_requirements for insert to authenticated
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can update grant requirements"
  on public.grant_extracted_requirements for update to authenticated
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
create policy "Team can delete grant requirements"
  on public.grant_extracted_requirements for delete to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
