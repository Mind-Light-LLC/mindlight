-- ═══════════════════════════════════════════════════════════════════════════
-- DAY-ONE SETUP STEPS: the four confirmations, shared between web and iMessage
--
-- Day one is four confirmations: the organization (name, EIN, mission, the
-- programs read off its website), the account (the person, prefilled from the
-- Form 990 officer list), the last filing (Part I finances, read back for a
-- "looks right"), and the grants Phil matched (which ones to keep). A person
-- can answer them on the web wizard or by texting Phil, and may switch between
-- the two mid-way. The one thing that makes that work is a single per-org
-- record of which step is done, which channel did it, and when, so neither
-- channel ever asks the same question twice.
--
-- That record already exists: public.workspace_setup, one row per step per
-- organization (migration 20260804160000). This migration adds the four steps
-- to its seed, in front of the existing ladder, and one column that says
-- which channel completed a step. It does NOT redefine
-- _internal.seed_workspace_setup_for_new_org, which 20260806021930 replaced
-- to also seed the operations rung; that trigger function calls
-- _internal.seed_workspace_setup, so extending the seed is enough.
--
-- SORT INDEX. The four steps take 2, 4, 6 and 8 so they come before
-- confirm_programs (10) and the rest, and leave gaps for a later insert.
--
-- COST. confirm_identity, review_filing and keep_grants are 'derived': Phil
-- already drafted the answer from public sources and the person confirms or
-- corrects it. create_account is 'owner_knowledge': the email and the
-- person's own say-so exist nowhere Phil can read.
--
-- BACKFILL. Every organization that already exists gets the four rows as
-- 'skipped' with a detail note, not 'pending'. An established workspace has
-- already been through some version of day one, and seeding these as pending
-- would make selectNextSetupStep raise "confirm your organization" to a
-- nonprofit that has used the product for months. New organizations get them
-- pending from the seed function, like every other step.
--
-- No em dashes.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Which channel completed the step ────────────────────────────────────────
-- Null until a step completes. The check is an allowlist (compat shim rule):
-- a third channel is an ALTER, never a free-text value.

alter table public.workspace_setup
  add column if not exists completed_via text;

alter table public.workspace_setup
  drop constraint if exists workspace_setup_completed_via_check;

alter table public.workspace_setup
  add constraint workspace_setup_completed_via_check
  check (completed_via is null or completed_via in ('web', 'imessage'));

comment on column public.workspace_setup.completed_via is
  'web | imessage | null. The channel that completed the step, so the other channel can say so instead of re-asking.';

-- ── Seed: the four day-one steps in front of the ladder ─────────────────────
-- Same shape and security posture as the original: SECURITY DEFINER, empty
-- search_path, execute revoked from public. Reached only by the new-org trigger
-- and by backfills.

create or replace function _internal.seed_workspace_setup(p_nonprofit_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.workspace_setup (nonprofit_id, step_key, sort_index, cost, unlocks)
  values
    (p_nonprofit_id, 'confirm_identity',      2,  'derived',         'home'),
    (p_nonprofit_id, 'create_account',        4,  'owner_knowledge', 'home'),
    (p_nonprofit_id, 'review_filing',         6,  'derived',         'financials'),
    (p_nonprofit_id, 'keep_grants',           8,  'derived',         'grants'),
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

-- ── Backfill existing organizations as skipped ──────────────────────────────
-- Idempotent through the unique constraint: an org that already has a row for
-- one of these keys (none should, but a re-run must be safe) is left alone.

insert into public.workspace_setup
  (nonprofit_id, step_key, sort_index, cost, unlocks, status, detail)
select
  n.id,
  s.step_key,
  s.sort_index,
  s.cost,
  s.unlocks,
  'skipped',
  jsonb_build_object(
    'backfill', '20261030050035_day_one_setup_steps',
    'reason', 'organization existed before day-one steps were added'
  )
from public.nonprofits n
cross join (
  values
    ('confirm_identity', 2, 'derived',         'home'),
    ('create_account',   4, 'owner_knowledge', 'home'),
    ('review_filing',    6, 'derived',         'financials'),
    ('keep_grants',      8, 'derived',         'grants')
) as s(step_key, sort_index, cost, unlocks)
on conflict (nonprofit_id, step_key) do nothing;
