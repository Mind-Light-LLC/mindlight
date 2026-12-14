-- Grant eligibility decisions: one normalized, auditable row per eligibility
-- criterion, layered on top of the eligibility_trail the nofo-parser already
-- writes. Each row records the decision status, the method that produced it
-- (deterministic field check, the model's own verdict, or a human override), a
-- plain-language reason, an optional citation carried forward from the trail
-- (never fabricated), and the org field ids the deterministic check consulted.
-- A single additive table, not a rules-plus-decisions split: the field registry
-- is code, not a table. No donor, payment, or PII data lives here.
--
-- RLS is org-membership scoped to authenticated only, using inline nonprofit_team
-- subqueries (no SECURITY DEFINER helper in the policy body) to avoid the
-- anon-execute-grant regression, mirroring the four grant_extracted_requirements
-- policies verbatim. nonprofit_id is denormalized onto the table for a single-hop
-- membership check.

create table if not exists public.grant_eligibility_decisions (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null
    references public.nonprofit_grant_applications(id) on delete cascade,
  nonprofit_id text not null,
  tenant_id text not null generated always as (nonprofit_id) stored,
  criterion_label text not null,
  status text not null
    check (status in ('pass', 'fail', 'needs_review')),
  method text not null
    check (method in ('deterministic', 'model', 'human')),
  reason text not null default '',
  citation jsonb,                          -- { kind, ref_id, snippet }, nullable, never fabricated
  field_refs jsonb,                        -- array of org field ids consulted, nullable
  order_index integer not null default 0,
  source_system text not null default 'mindlight',
  source_record_id text,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_grant_eligibility_decisions_application
  on public.grant_eligibility_decisions (application_id, order_index);

-- updated_at maintenance (reuses the shared trigger function).
drop trigger if exists set_grant_eligibility_decisions_updated_at
  on public.grant_eligibility_decisions;
create trigger set_grant_eligibility_decisions_updated_at
  before update on public.grant_eligibility_decisions
  for each row execute function public.update_updated_at_column();

-- RLS: org members have full access to their org's eligibility decisions.
alter table public.grant_eligibility_decisions enable row level security;

-- Idempotent re-apply: drop policies first in case a prior partial apply created them.
drop policy if exists "Team can read grant eligibility decisions" on public.grant_eligibility_decisions;
drop policy if exists "Team can insert grant eligibility decisions" on public.grant_eligibility_decisions;
drop policy if exists "Team can update grant eligibility decisions" on public.grant_eligibility_decisions;
drop policy if exists "Team can delete grant eligibility decisions" on public.grant_eligibility_decisions;

create policy "Team can read grant eligibility decisions"
  on public.grant_eligibility_decisions for select to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can insert grant eligibility decisions"
  on public.grant_eligibility_decisions for insert to authenticated
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can update grant eligibility decisions"
  on public.grant_eligibility_decisions for update to authenticated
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
create policy "Team can delete grant eligibility decisions"
  on public.grant_eligibility_decisions for delete to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
