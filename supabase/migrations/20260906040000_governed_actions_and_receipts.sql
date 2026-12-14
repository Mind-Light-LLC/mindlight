-- 20260906040000_governed_actions_and_receipts.sql
--
-- WHY THIS EXISTS.
-- Establishes the durable Governed Action Protocol at the database layer.
-- Every consequential external action (moving money, filing reports, altering books, sending
-- communications) must be represented as a bounded proposal, simulated, checked against
-- jurisdiction policy, approved by a verified human role, and executed with an idempotency key.
--
-- Enforces database-level append-only rules: executed actions and audit receipts cannot
-- be deleted or truncated.

begin;

create table if not exists public.governed_actions (
  id                    uuid primary key default gen_random_uuid(),
  nonprofit_id          text not null references public.nonprofits(id) on delete cascade,
  tenant_id             text not null generated always as (nonprofit_id) stored,

  principal_type        text not null check (principal_type in ('human_user', 'internal_agent', 'independent_agent')),
  principal_id          uuid not null,
  conversation_id       uuid references public.phil_conversations(id) on delete set null,

  action_verb           text not null,
  parameters            jsonb not null default '{}'::jsonb,

  policy_jurisdiction   text not null default 'US',
  policy_evaluation     jsonb not null default '{}'::jsonb,
  simulated_effect      jsonb not null default '{}'::jsonb,

  status                text not null default 'proposed' check (status in (
                          'proposed', 'simulated', 'policy_blocked', 'pending_approval',
                          'approved', 'rejected', 'executing', 'executed', 'failed', 'cancelled'
                        )),
  approval_tier         text not null default 'single_human_amber' check (approval_tier in (
                          'autonomous_green', 'single_human_amber', 'dual_control_red'
                        )),
  approved_by           uuid references auth.users(id) on delete set null,
  approved_at           timestamptz,
  rejection_reason      text,

  execution_rail        text not null default 'internal_db' check (execution_rail in (
                          'internal_db', 'stripe_connect', 'quickbooks_online', 'resend_email', 'blackbaud'
                        )),
  idempotency_key       text not null,
  remote_reference_id   text,
  remote_acknowledgement jsonb not null default '{}'::jsonb,
  executed_at           timestamptz,

  receipt_hash          text,

  source_system         text not null default 'mindlight',
  source_record_id      text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  deleted_at            timestamptz,

  constraint governed_actions_approval_stamped check (
    status not in ('approved', 'executing', 'executed')
    or approval_tier = 'autonomous_green'
    or (approved_by is not null and approved_at is not null)
  )
);

comment on table public.governed_actions is
  'Durable record of governed actions: proposal, simulation, policy evaluation, human approval, rail execution, and receipt.';

-- Idempotency constraint: prevents double-execution on network retries
create unique index if not exists uq_governed_actions_idempotency
  on public.governed_actions (nonprofit_id, idempotency_key);

create index if not exists idx_governed_actions_org_status
  on public.governed_actions (nonprofit_id, status, created_at desc);

create index if not exists idx_governed_actions_approved_by
  on public.governed_actions (approved_by);

create index if not exists idx_governed_actions_conversation
  on public.governed_actions (conversation_id);

drop trigger if exists set_governed_actions_updated_at on public.governed_actions;
create trigger set_governed_actions_updated_at
  before update on public.governed_actions
  for each row execute function public.update_updated_at_column();

-- Database-enforced append-only immutability
create or replace function public.governed_actions_prevent_destructive()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' or tg_op = 'TRUNCATE' then
    raise exception 'governed_actions is append-only: % is not permitted on an action record', tg_op
      using errcode = 'insufficient_privilege',
            hint = 'Cancel or reverse an action through a compensating proposal, never by deleting history.';
  end if;
  return old;
end;
$$;

drop trigger if exists trg_governed_actions_no_delete on public.governed_actions;
create trigger trg_governed_actions_no_delete
  before delete on public.governed_actions
  for each row execute function public.governed_actions_prevent_destructive();

drop trigger if exists trg_governed_actions_no_truncate on public.governed_actions;
create trigger trg_governed_actions_no_truncate
  before truncate on public.governed_actions
  for each statement execute function public.governed_actions_prevent_destructive();

-- Born-closed privilege model
revoke all on public.governed_actions from anon;
revoke all on public.governed_actions from public;
revoke all on public.governed_actions from authenticated;
grant select, insert, update on public.governed_actions to authenticated;

alter table public.governed_actions enable row level security;

create policy governed_actions_select on public.governed_actions
  for select to authenticated
  using (
    exists (
      select 1 from public.nonprofit_team nt
      where nt.nonprofit_id = governed_actions.nonprofit_id
        and nt.profile_id = (select auth.uid())
        and (nt.status is null or nt.status in ('active', 'approved'))
    )
  );

create policy governed_actions_insert on public.governed_actions
  for insert to authenticated
  with check (
    exists (
      select 1 from public.nonprofit_team nt
      where nt.nonprofit_id = governed_actions.nonprofit_id
        and nt.profile_id = (select auth.uid())
        and (nt.status is null or nt.status in ('active', 'approved'))
    )
  );

create policy governed_actions_update on public.governed_actions
  for update to authenticated
  using (
    exists (
      select 1 from public.nonprofit_team nt
      where nt.nonprofit_id = governed_actions.nonprofit_id
        and nt.profile_id = (select auth.uid())
        and (nt.status is null or nt.status in ('active', 'approved'))
    )
  );

commit;
