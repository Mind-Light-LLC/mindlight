-- Grant approval events: one append-only, auditable row per reviewer sign-off on
-- a grant application. Each row records the reviewer role that signed off
-- (grants_lead, program, finance, or executive), the decision (approved,
-- changes_requested, or rejected), an optional plain-language note, and the
-- signing profile id (actor_id), recorded immutably. The current per-role state
-- and an overall readiness signal are DERIVED in code from this event log; the
-- table itself is a plain append-only history. No donor, payment, or PII data
-- lives here.
--
-- Append-only posture: RLS is org-membership scoped to authenticated only, using
-- inline nonprofit_team subqueries (no SECURITY DEFINER helper in the policy body)
-- to avoid the anon-execute-grant regression, mirroring the grant eligibility
-- decisions policies. ONLY select and insert policies exist; there is no update
-- and no delete policy, so default-deny keeps the history immutable.
-- nonprofit_id is denormalized onto the table for a single-hop membership check.

create table if not exists public.grant_approval_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null
    references public.nonprofit_grant_applications(id) on delete cascade,
  nonprofit_id text not null,
  tenant_id text not null generated always as (nonprofit_id) stored,
  reviewer_role text not null
    check (reviewer_role in ('grants_lead', 'program', 'finance', 'executive')),
  decision text not null
    check (decision in ('approved', 'changes_requested', 'rejected')),
  note text,                               -- plain-language note, nullable
  actor_id uuid not null,                  -- the signing profile, recorded immutably
  order_index integer not null default 0,
  source_system text not null default 'mindlight',
  source_record_id text,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_grant_approval_events_application
  on public.grant_approval_events (application_id, created_at, order_index);

-- updated_at maintenance (reuses the shared trigger function). Harmless with the
-- insert-only usage; required so the row contract enforced by migrations:verify
-- is satisfied.
drop trigger if exists set_grant_approval_events_updated_at
  on public.grant_approval_events;
create trigger set_grant_approval_events_updated_at
  before update on public.grant_approval_events
  for each row execute function public.update_updated_at_column();

-- RLS: org members can read and append their org's approval events. Append-only:
-- no update policy, no delete policy, so the history is immutable.
alter table public.grant_approval_events enable row level security;

-- Idempotent re-apply: drop policies first in case a prior partial apply created them.
drop policy if exists "Team can read grant approval events" on public.grant_approval_events;
drop policy if exists "Team can insert grant approval events" on public.grant_approval_events;

create policy "Team can read grant approval events"
  on public.grant_approval_events for select to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can insert grant approval events"
  on public.grant_approval_events for insert to authenticated
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
