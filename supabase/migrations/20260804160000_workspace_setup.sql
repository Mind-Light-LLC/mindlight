-- ═══════════════════════════════════════════════════════════════════════════
-- WORKSPACE SETUP: the durable setup ladder, one row per step per organization
--
-- Setup moved out of the signup chain and into the workspace, where it runs as a
-- conversation with Phil across days rather than a wizard across minutes. That
-- only works if the state survives leaving: the previous first-run signal was a
-- localStorage key (`mlf_onboarded_<id>`), which is per-device, so switching
-- machines erased the fact that setup had ever started and left Phil with
-- nothing to resume from.
--
-- What is deliberately NOT here: the copy. No label, no prompt, no button text.
-- Phil composes the ask for each step in the org's own terms from what he knows
-- about them, so storing a canned sentence beside the row would create a second
-- source of truth that drifts and cannot be personalized. This table holds
-- STRUCTURE (which steps, in what order, what each costs, what it unlocks) and
-- STATE. The words are generated per organization, every time.
--
-- Types verified against live prod (zdcbqrqriawuutsbambd) on 2026-08-04, see
-- .claude/plans/2026-08-04-phil-guided-setup/schema-attestation.md:
--   nonprofits.id is TEXT, not uuid. So is nonprofit_team.nonprofit_id.
--   nonprofit_team links to auth via profile_id; it has NO user_id column.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists public.workspace_setup (
  id uuid primary key default gen_random_uuid(),

  -- TEXT, not uuid. See FINDING 1 in the attestation.
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,

  -- Stable identifier for the step. The ladder is seeded below; a future step is
  -- an insert, never a renumbering, so a key never changes meaning.
  step_key text not null,

  -- Presentation order. Gaps are intentional (increments of 10) so a step can be
  -- inserted between two existing ones without rewriting every row.
  sort_index integer not null default 0,

  -- What the step COSTS the organization, which is the only distinction that
  -- changes how it should be asked for:
  --   derived          Phil already drafted it; they confirm or correct. Costs a glance.
  --   owner_knowledge  it exists in nobody's system, only in their heads. Costs attention.
  --   credential       needs a key from another platform, often held by a third party.
  cost text not null default 'owner_knowledge',

  status text not null default 'pending',

  -- The workspace tab this step brings to life, so Phil can name the payoff
  -- concretely ("Finance is live") instead of generically ("step complete").
  -- Matches a WORKSPACE_NAV_PILLS id where one applies; null where none does.
  unlocks text,

  -- Delegation: a credential step whose key the person onboarding does not hold.
  -- Recorded so Phil can say "still waiting on Marcus" rather than re-asking the
  -- person who already told him they cannot do it.
  delegated_to_email text,
  delegated_at timestamptz,

  completed_at timestamptz,

  -- Free-form provenance for what Phil learned while working the step. Never
  -- read for authorization, only for continuity of the conversation.
  detail jsonb not null default '{}'::jsonb,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Row contract (docs/engineering/DATA_CONTRACT.md). Generated rather than
  -- stored separately so it can never disagree with nonprofit_id, which is the
  -- real tenant key here. Same shape as grant_approval_events.
  tenant_id text generated always as (nonprofit_id) stored,

  -- Soft delete; null = live. Retiring a step must not break the audit trail of
  -- what Phil already asked and the org already answered.
  deleted_at timestamptz,

  constraint workspace_setup_org_step_unique unique (nonprofit_id, step_key),
  constraint workspace_setup_cost_check
    check (cost in ('derived', 'owner_knowledge', 'credential')),
  constraint workspace_setup_status_check
    check (status in ('pending', 'active', 'waiting', 'done', 'skipped'))
);

comment on table public.workspace_setup is
  'The setup ladder, one row per step per organization. Structure and state only; Phil generates the copy.';
comment on column public.workspace_setup.cost is
  'derived | owner_knowledge | credential. Determines how Phil asks, not whether he may.';
comment on column public.workspace_setup.status is
  'pending | active | waiting | done | skipped. waiting means delegated and not yet returned.';

-- The read Phil makes every turn: this org's ladder in order. Also serves the
-- "what is next" lookup, which is the same scan with a status filter.
create index if not exists workspace_setup_org_order_idx
  on public.workspace_setup (nonprofit_id, sort_index);

-- ── RLS ────────────────────────────────────────────────────────────────────
-- Per-verb, never FOR ALL. The predicate is `_internal.is_member_of_tenant`,
-- chosen over the explicit nonprofit_team join that phil_work_items uses because
-- current_tenant_ids() also unions nonprofit_admins, and an owner who sits only
-- in that table must still see their own setup state (FINDING 2).
--
-- THREE policies, not four: there is deliberately no DELETE policy, so no browser
-- role can delete a row at all. The ladder is a fixed sequence; retiring a step is
-- an UPDATE to 'skipped', never a delete.

alter table public.workspace_setup enable row level security;

drop policy if exists workspace_setup_select on public.workspace_setup;
create policy workspace_setup_select
  on public.workspace_setup
  for select
  to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id));

drop policy if exists workspace_setup_insert on public.workspace_setup;
create policy workspace_setup_insert
  on public.workspace_setup
  for insert
  to authenticated
  with check (_internal.is_member_of_tenant(nonprofit_id));

drop policy if exists workspace_setup_update on public.workspace_setup;
create policy workspace_setup_update
  on public.workspace_setup
  for update
  to authenticated
  using (_internal.is_member_of_tenant(nonprofit_id))
  with check (_internal.is_member_of_tenant(nonprofit_id));

-- ── updated_at ─────────────────────────────────────────────────────────────

create or replace function _internal.touch_workspace_setup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function _internal.touch_workspace_setup() from public;

drop trigger if exists workspace_setup_touch on public.workspace_setup;
create trigger workspace_setup_touch
  before update on public.workspace_setup
  for each row execute function _internal.touch_workspace_setup();

-- ── Seeding ────────────────────────────────────────────────────────────────
-- The canonical ladder. Kept as a set-returning function so the backfill below
-- and the new-org trigger cannot disagree about what the ladder is.
--
-- SECURITY DEFINER with execute revoked from public/anon/authenticated, so it is
-- not a SEC-02 surface: no browser role can call it. It is reached only by the
-- trigger and by the backfill in this migration.

create or replace function _internal.seed_workspace_setup(p_nonprofit_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.workspace_setup (nonprofit_id, step_key, sort_index, cost, unlocks)
  values
    (p_nonprofit_id, 'confirm_programs',      10, 'derived',         'programs'),
    (p_nonprofit_id, 'fiscal_year_and_funds', 20, 'owner_knowledge', 'financials'),
    (p_nonprofit_id, 'connect_bank',          30, 'credential',      'financials'),
    (p_nonprofit_id, 'connect_accounting',    40, 'credential',      'financials'),
    (p_nonprofit_id, 'connect_donor_crm',     50, 'credential',      'donors'),
    (p_nonprofit_id, 'invite_team',           60, 'owner_knowledge', 'team'),
    (p_nonprofit_id, 'verify_org',            70, 'owner_knowledge', 'verification'),
    (p_nonprofit_id, 'enable_giving',         80, 'credential',      'discovery-map')
  on conflict (nonprofit_id, step_key) do nothing;
$$;

revoke all on function _internal.seed_workspace_setup(text) from public;

create or replace function _internal.seed_workspace_setup_for_new_org()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform _internal.seed_workspace_setup(new.id);
  return new;
end;
$$;

revoke all on function _internal.seed_workspace_setup_for_new_org() from public;

drop trigger if exists nonprofits_seed_workspace_setup on public.nonprofits;
create trigger nonprofits_seed_workspace_setup
  after insert on public.nonprofits
  for each row execute function _internal.seed_workspace_setup_for_new_org();

-- Backfill every organization that already exists. Idempotent via the unique
-- constraint, so re-running this migration cannot duplicate a ladder.
do $$
declare
  org record;
begin
  for org in select id from public.nonprofits loop
    perform _internal.seed_workspace_setup(org.id);
  end loop;
end;
$$;
