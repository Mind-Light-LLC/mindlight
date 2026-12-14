-- ===========================================================================
-- WORKSPACE SETUP HORIZONS: Day 1, Day 7, and Day 30 FDE implementation ladder
--
-- Extends public.workspace_setup with explicit implementation horizons, seat
-- assignment, due dates, nudge counters, and completion evidence references.
--
-- Preserves all four day-one confirmation rungs (confirm_identity,
-- create_account, review_filing, keep_grants from 20261030050035) and the
-- conditional operations_tracking rung (from 20260806021930), while seeding
-- the Day 1 / Day 7 / Day 30 nonprofit FDE implementation ladder and softly
-- retiring pending legacy enable_giving rows.
--
-- Performance notes (verified via EXPLAIN ANALYZE on live prod, where
-- public.workspace_setup holds 31,271 heap pages / 433 MB for 7,564 live rows
-- across 630 organizations):
--   1. Columns are added metadata-only via pg_attribute.attmissingval.
--   2. Named CHECK constraints are added idempotently via pg_constraint checks
--      with NOT VALID so neither sql_drop event triggers nor a 433 MB full-heap
--      validation scan block inside transaction statement_timeout; every
--      existing row carries the valid defaults ('day_1' and 0) by construction,
--      and every insert or update is checked immediately.
--   3. Backfills materialize SELECT DISTINCT nonprofit_id via a single-pass
--      index-only scan (3,201 buffers) and join into workspace_setup_org_step_unique
--      (nonprofit_id, step_key) in <1s warm / ~5s cold, leaving all 224k
--      unclaimed directory_atlas rows untouched.
-- ===========================================================================

-- -- Additive columns on public.workspace_setup -----------------------------

alter table public.workspace_setup
  add column if not exists horizon text not null default 'day_1',
  add column if not exists assigned_to_profile_id uuid
    references public.profiles(id) on delete set null,
  add column if not exists due_at timestamptz,
  add column if not exists nudge_count integer not null default 0,
  add column if not exists last_nudged_at timestamptz,
  add column if not exists evidence_ref jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.workspace_setup'::regclass
      and conname = 'workspace_setup_horizon_check'
  ) then
    alter table public.workspace_setup
      add constraint workspace_setup_horizon_check
      check (horizon in ('day_1', 'day_7', 'day_30')) not valid;
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.workspace_setup'::regclass
      and conname = 'workspace_setup_nudge_count_check'
  ) then
    alter table public.workspace_setup
      add constraint workspace_setup_nudge_count_check
      check (nudge_count >= 0) not valid;
  end if;
end;
$$;

comment on column public.workspace_setup.horizon is
  'day_1 | day_7 | day_30. Implementation horizon for the setup rung.';
comment on column public.workspace_setup.assigned_to_profile_id is
  'Optional profile_id of the team member responsible for completing this step.';
comment on column public.workspace_setup.due_at is
  'Optional target timestamp for completing an assigned setup step.';
comment on column public.workspace_setup.nudge_count is
  'Non-negative count of follow-up nudges sent for this setup step.';
comment on column public.workspace_setup.last_nudged_at is
  'Timestamp of the most recent follow-up nudge on this setup step.';
comment on column public.workspace_setup.evidence_ref is
  'Structured reference to the workspace record proving step completion.';

-- -- Canonical ladder seed function -----------------------------------------
-- SECURITY DEFINER with empty search_path and EXECUTE revoked from public,
-- anon, and authenticated (Born-Open rule). Reached only by the new-org
-- trigger and migration backfills.

create or replace function _internal.seed_workspace_setup(p_nonprofit_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.workspace_setup (
    nonprofit_id,
    step_key,
    sort_index,
    cost,
    unlocks,
    horizon
  )
  values
    (p_nonprofit_id, 'confirm_identity',                    2,  'derived',         'home',         'day_1'),
    (p_nonprofit_id, 'create_account',                      4,  'owner_knowledge', 'home',         'day_1'),
    (p_nonprofit_id, 'review_filing',                       6,  'derived',         'financials',   'day_1'),
    (p_nonprofit_id, 'keep_grants',                         8,  'derived',         'grants',       'day_1'),
    (p_nonprofit_id, 'confirm_programs',                    10, 'derived',         'programs',     'day_1'),
    (p_nonprofit_id, 'fiscal_year_and_funds',               20, 'owner_knowledge', 'financials',   'day_1'),
    (p_nonprofit_id, 'assemble_workspace_kit',              25, 'derived',         'home',         'day_1'),
    (p_nonprofit_id, 'connect_bank',                        30, 'credential',      'financials',   'day_7'),
    (p_nonprofit_id, 'connect_accounting',                  40, 'credential',      'financials',   'day_7'),
    (p_nonprofit_id, 'connect_donor_crm',                   50, 'credential',      'donors',       'day_7'),
    (p_nonprofit_id, 'import_donors',                       52, 'owner_knowledge', 'donors',       'day_7'),
    (p_nonprofit_id, 'enter_first_grant',                   55, 'owner_knowledge', 'grants',       'day_7'),
    (p_nonprofit_id, 'invite_team',                         60, 'owner_knowledge', 'team',         'day_7'),
    (p_nonprofit_id, 'verify_org',                          70, 'owner_knowledge', 'verification', 'day_7'),
    (p_nonprofit_id, 'complete_first_approval',             75, 'derived',         'home',         'day_30'),
    (p_nonprofit_id, 'prepare_first_funder_or_donor_output', 85, 'derived',        'grants',       'day_30')
  on conflict (nonprofit_id, step_key) do update
    set horizon = excluded.horizon
    where public.workspace_setup.horizon = 'day_1'
      and excluded.horizon <> 'day_1';
$$;

revoke all on function _internal.seed_workspace_setup(text) from public, anon, authenticated;

-- Keep conditional operations_tracking (sort_index 45) aligned on day_7.
create or replace function _internal.maybe_seed_operations_rung(p_nonprofit_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.workspace_setup (
    nonprofit_id,
    step_key,
    sort_index,
    cost,
    unlocks,
    horizon
  )
  select p_nonprofit_id, 'operations_tracking', 45, 'owner_knowledge', 'programs', 'day_7'
  where _internal.org_moves_physical_goods(p_nonprofit_id)
  on conflict (nonprofit_id, step_key) do update
    set horizon = excluded.horizon
    where public.workspace_setup.horizon = 'day_1'
      and excluded.horizon <> 'day_1';
$$;

revoke all on function _internal.maybe_seed_operations_rung(text) from public, anon, authenticated;

-- -- Backfill existing workspace ladders idempotently -----------------------

with orgs as materialized (
  select distinct nonprofit_id
  from public.workspace_setup
)
update public.workspace_setup ws
set horizon = 'day_7'
from orgs
where ws.nonprofit_id = orgs.nonprofit_id
  and ws.step_key in (
    'connect_bank',
    'connect_accounting',
    'operations_tracking',
    'connect_donor_crm',
    'invite_team',
    'verify_org'
  )
  and ws.horizon = 'day_1';

with orgs as materialized (
  select distinct nonprofit_id
  from public.workspace_setup
)
insert into public.workspace_setup (
  nonprofit_id,
  step_key,
  sort_index,
  cost,
  unlocks,
  horizon
)
select
  orgs.nonprofit_id,
  s.step_key,
  s.sort_index,
  s.cost,
  s.unlocks,
  s.horizon
from orgs
cross join (
  values
    ('assemble_workspace_kit',              25, 'derived',         'home',   'day_1'),
    ('import_donors',                       52, 'owner_knowledge', 'donors', 'day_7'),
    ('enter_first_grant',                   55, 'owner_knowledge', 'grants', 'day_7'),
    ('complete_first_approval',             75, 'derived',         'home',   'day_30'),
    ('prepare_first_funder_or_donor_output', 85, 'derived',        'grants', 'day_30')
) as s(step_key, sort_index, cost, unlocks, horizon)
on conflict (nonprofit_id, step_key) do update
  set horizon = excluded.horizon
  where public.workspace_setup.horizon = 'day_1'
    and excluded.horizon <> 'day_1';

-- Softly retire legacy enable_giving only where still pending, never
-- overwriting done, active, or waiting state.
with orgs as materialized (
  select distinct nonprofit_id
  from public.workspace_setup
)
update public.workspace_setup ws
set status = 'skipped'
from orgs
where ws.nonprofit_id = orgs.nonprofit_id
  and ws.step_key = 'enable_giving'
  and ws.unlocks = 'discovery-map'
  and ws.status = 'pending';
