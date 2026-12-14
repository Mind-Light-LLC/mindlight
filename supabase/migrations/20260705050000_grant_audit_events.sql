-- Grant audit events: one append-only, auditable row per governed action on a
-- grant application. Each row records the event type (ingestion, eligibility,
-- draft, approval, export, or edit), a plain-language summary line, an optional
-- actor_id (the acting profile, or null for a system or parser-driven event), and
-- an optional jsonb detail carrying provenance (method, counts, parser or model
-- version). The feed is DERIVED by simply reading this log newest-first; the table
-- itself is a plain append-only history. No donor, payment, or PII data lives here.
--
-- Append-only posture: RLS is org-membership scoped to authenticated only, using
-- inline nonprofit_team subqueries (no SECURITY DEFINER helper in the policy body)
-- to avoid the anon-execute-grant regression, mirroring the grant approval events
-- policies. ONLY select and insert policies exist; there is no update and no delete
-- policy, so default-deny keeps the history immutable. nonprofit_id is denormalized
-- onto the table for a single-hop membership check. actor_id is nullable here
-- (unlike grant_approval_events) because system-generated events have no signer.

create table if not exists public.grant_audit_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null
    references public.nonprofit_grant_applications(id) on delete cascade,
  nonprofit_id text not null,
  tenant_id text not null generated always as (nonprofit_id) stored,
  event_type text not null
    check (event_type in ('ingestion', 'eligibility', 'draft', 'approval', 'export', 'edit')),
  actor_id uuid,                           -- nullable: null for system or parser events
  summary text not null,                   -- plain-language line
  detail jsonb,                            -- nullable provenance: method, counts, versions
  order_index integer not null default 0,
  source_system text not null default 'mindlight',
  source_record_id text,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_grant_audit_events_application
  on public.grant_audit_events (application_id, created_at, order_index);

-- updated_at maintenance (reuses the shared trigger function). Harmless with the
-- insert-only usage; required so the row contract enforced by migrations:verify
-- is satisfied.
drop trigger if exists set_grant_audit_events_updated_at
  on public.grant_audit_events;
create trigger set_grant_audit_events_updated_at
  before update on public.grant_audit_events
  for each row execute function public.update_updated_at_column();

-- RLS: org members can read and append their org's audit events. Append-only:
-- no update policy, no delete policy, so the history is immutable.
alter table public.grant_audit_events enable row level security;

-- Idempotent re-apply: drop policies first in case a prior partial apply created them.
drop policy if exists "Team can read grant audit events" on public.grant_audit_events;
drop policy if exists "Team can insert grant audit events" on public.grant_audit_events;

create policy "Team can read grant audit events"
  on public.grant_audit_events for select to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
create policy "Team can insert grant audit events"
  on public.grant_audit_events for insert to authenticated
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from public.nonprofit_team
      where nonprofit_team.profile_id = auth.uid()
    )
  );
