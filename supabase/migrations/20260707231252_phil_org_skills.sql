-- Phil org skills: one row per org-built Phil skill recipe. A recipe is pure
-- data (slug, intent phrases, allowed source classes, instructions, decline
-- conditions) validated by the shared Edge parser and executed by the SAME
-- v3 recipe skill factory the built-in wave uses, so an org skill can never
-- bypass the evidence gate or the approval classes. Creation is governed:
-- rows are inserted ONLY by the phil-v3 skill_builder commit action (service
-- role) after an explicit human approval in chat. No donor, payment, or PII
-- data lives here; the recipe jsonb is bounded by the Edge validator.
--
-- Posture: members can read their org's skills and manage lifecycle (status
-- toggle, delete) from Settings; there is deliberately NO authenticated
-- insert policy, because creation must ride the audited approve-to-commit
-- channel. RLS is org-membership scoped to authenticated only, using inline
-- nonprofit_team subqueries (no SECURITY DEFINER helper in the policy body)
-- to avoid the anon-execute-grant regression. nonprofit_id is denormalized
-- for a single-hop membership check.

create table if not exists public.phil_org_skills (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null,
  tenant_id text not null generated always as (nonprofit_id) stored,
  slug text not null,
  title text not null,
  description text not null,
  recipe jsonb not null,
  status text not null default 'active'
    check (status in ('draft', 'active', 'disabled')),
  created_by uuid,                          -- approving user (auth.uid())
  order_index integer not null default 0,
  source_system text not null default 'mindlight',
  source_record_id text,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (nonprofit_id, slug)
);

create index if not exists idx_phil_org_skills_nonprofit
  on public.phil_org_skills (nonprofit_id, status, order_index);

-- updated_at maintenance (reuses the shared trigger function).
drop trigger if exists set_phil_org_skills_updated_at
  on public.phil_org_skills;
create trigger set_phil_org_skills_updated_at
  before update on public.phil_org_skills
  for each row execute function public.update_updated_at_column();

-- RLS: members read + manage lifecycle; creation is service-role only (the
-- governed skill_builder commit), so there is NO authenticated insert policy.
alter table public.phil_org_skills enable row level security;

-- Idempotent re-apply: drop policies first in case a prior partial apply created them.
drop policy if exists "Team can read phil org skills" on public.phil_org_skills;
drop policy if exists "Team can update phil org skills" on public.phil_org_skills;
drop policy if exists "Team can delete phil org skills" on public.phil_org_skills;

create policy "Team can read phil org skills"
  on public.phil_org_skills for select to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can update phil org skills"
  on public.phil_org_skills for update to authenticated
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
create policy "Team can delete phil org skills"
  on public.phil_org_skills for delete to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
