-- ═══════════════════════════════════════════════════════════════════════════
-- OPERATIONS RUNG: the third onboarding stage, for orgs that move physical goods
--
-- Food banks, pantries and distribution orgs run a warehouse. The ladder stopped
-- at donor CRM, which is where a food bank's real operating question begins: how
-- does food move in and out, and who tracks it.
--
-- Two constraints from the LA Regional Food Bank call are load-bearing here.
--
-- 1. ASK THE HUMAN ARRANGEMENT, NEVER THE VENDOR. Their development lead could
--    not name their own warehouse system; he called it "the Microsoft division".
--    A rung that says "connect NetSuite" dead-ends on almost everyone. So this
--    rung's cost is 'owner_knowledge', NOT 'credential'. That is mechanical, not
--    cosmetic: only a credential rung renders as a card with a Connect button,
--    and this one must render as prose plus reply chips.
--
-- 2. WE HAVE ZERO WAREHOUSE OR ERP ADAPTERS. Verified 2026-08-05 against
--    supabase/functions/_shared/adapters/: 14 adapters, all donor CRM, accounting
--    or banking. Nothing for NetSuite, Dynamics, Primarius, Ceres, Link2Feed or
--    MealConnect. So there is deliberately no credential follow-on rung, because
--    it would dead-end. When an org names a system we RECORD it as demand
--    telemetry and promise nothing.
--
-- WHY THE PROGRAM SIGNAL CANNOT BE READ AT PROVISION TIME. The obvious place for
-- this rung is _internal.seed_workspace_setup, next to the other eight. The
-- PROGRAM-based tiers cannot go there. That function is reached from a trigger on
-- nonprofits INSERT, and at that instant the org has zero nonprofit_programs
-- rows, so a program signal is empty for every new org. Those tiers are therefore
-- unlocked by confirm_programs (sort_index 10, cost 'derived'), which is exactly
-- the moment the ladder learns what the org actually does.
--
-- THE ORG-NAME TIER IS THE EXCEPTION, AND IT IS WHY THERE ARE TWO SEED PATHS.
-- An organization's own name is written at INSERT, so unlike programs it IS
-- available at provision time. "Community Food Bank" was created 2026-08-06 with
-- zero programs and would have waited for the confirm_programs transition to be
-- offered a rung its name already justified. So the INSERT path below also calls
-- maybe_seed_operations_rung, and the confirm_programs trigger stays exactly as
-- it is. The two paths are complementary, both route through the same idempotent
-- function, and an org matching both is seeded once via the unique constraint.
--
-- WHY NOT NTEE OR CATEGORY. Introspected against live prod 2026-08-06, see
-- .claude/plans/2026-08-05-setup-operations-rung/schema-attestation.md. All four
-- live orgs:
--   All Peoples Community Center   category Community Services  ntee P200
--   Mind Light Demo Nonprofit      category Community Services  ntee S20
--   Stars                          category Education           ntee P20
--   Los Angeles Regional Food Bank category Community Services  ntee NULL
-- The one org that is definitionally a food bank has NO ntee_code, and its
-- category is the same bucket as the demo org. nonprofits.category has two
-- distinct values in the entire table. A classification predicate would have
-- missed the only case this rung exists for, and seeded two orgs it should not.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── The predicate ──────────────────────────────────────────────────────────
-- THREE tiers. The first reads the organization itself; the other two read its
-- programs, and the split between those two is forced by measured data rather
-- than taste.
--
-- TIER 1, THE ORG'S OWN IDENTITY. Unambiguous ORG-level phrases only. An
-- organization called "Community Food Bank" is a food bank whatever its programs
-- table says, and its name costs nothing to read and exists from the first
-- instant. This tier deliberately does NOT contain a bare '%food%': a "Food
-- Justice Education" advocacy nonprofit would qualify for a warehouse rung.
--
-- The name gets the full phrase list. Mission and description get a NARROWER
-- one, and that asymmetry is the same lesson as the program tiers, one level up.
-- Measured on all 5 live orgs: applying the full list to mission text selects
-- LARFB on the sentence "To mobilize resources to alleviate hunger in Los Angeles
-- County", which is precisely the sentence an anti-hunger ADVOCACY org writes
-- while owning no warehouse at all. So 'hunger' and 'feeding ' are name-only, and
-- the prose fields see only phrases that name a physical facility.
--
-- Honest measurement: the prose half changes NOTHING on today's data. Both food
-- banks already match on name. It is kept because it names a facility and cannot
-- describe pure advocacy, so it is free recall for an org like "Second Harvest"
-- whose description mentions the food bank it operates.
--
-- TIERS 2 AND 3, THE PROGRAMS. The split here is forced by measured data.
--
-- Stars is a youth education nonprofit. Its "Wellness" program is DESCRIBED as
-- "exercise, and food programs. In 2024: 35,100 lbs of food distributed and
-- 7,240 balanced meals & snacks for students." So scanning descriptions for
-- 'food', 'distribut' or 'meal' selects an education org. Measured on live prod:
-- each of those three terms matches Stars on name||description and matches only
-- the food bank on name alone.
--
-- Hence: broad single words are matched against the short curated LABEL
-- (name plus category), where they are diagnostic. Unambiguous multi-word
-- phrases are matched against the description too, where they buy real recall at
-- no measured cost.
--
-- 'mobile' is absent from both lists on purpose: it matches the demo org's
-- "Watts Mobile Health Clinic" in every position.
--
-- Kept as its own function so the keyword lists exist in exactly ONE place in
-- SQL, and so the rule can be queried directly when someone asks why a given org
-- did or did not get the rung. Mirrored in
-- src/api/domains/workspaceSetupOperations.ts, which is the tested copy.

create or replace function _internal.org_moves_physical_goods(p_nonprofit_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
  -- Tier 1: the organization itself. Available from INSERT onward.
  exists (
    select 1
    from public.nonprofits n
    where n.id = p_nonprofit_id
      and (
        lower(coalesce(n.name, '')) like any (array[
          '%food bank%', '%food pantry%', '%feeding %', '%hunger%', '%pantry%'
        ])
        or
        -- Facility phrases only. No 'hunger', no 'feeding ': see the note above.
        lower(coalesce(n.mission_statement, '') || ' ' || coalesce(n.description, ''))
          like any (array[
            '%food bank%', '%food pantry%', '%food distribution%', '%pantry%'
          ])
      )
  )
  or
  -- Tiers 2 and 3: the org's programs. Empty until programs exist.
  exists (
    select 1
    from public.nonprofit_programs p
    where p.nonprofit_id = p_nonprofit_id
      and (
        -- Broad signals: label only (name plus category).
        lower(coalesce(p.name, '') || ' ' || coalesce(p.category, '')) like any (array[
          '%food%', '%meal%', '%pantry%', '%distribution%',
          '%diaper%', '%clothing%', '%furniture%', '%commodity%'
        ])
        or
        -- Phrase signals: anywhere, including the description.
        lower(
          coalesce(p.name, '') || ' ' ||
          coalesce(p.category, '') || ' ' ||
          coalesce(p.description, '')
        ) like any (array[
          '%food bank%', '%food pantry%', '%food distribution%', '%food rescue%',
          '%food drive%', '%meals on wheels%', '%brown bag%', '%grocer%',
          '%warehouse%', '%cold storage%', '%pallet%', '%fresh produce%',
          '%supply drive%', '%diaper bank%', '%clothing closet%', '%hunger relief%'
        ])
      )
  );
$$;

comment on function _internal.org_moves_physical_goods(text) is
  'True when the org''s own name or mission names a food bank or pantry, OR any of its programs signals physical goods movement. Broad program terms match name plus category only; phrases may match the description. See the 2026-08-05 attestation for the measured false positives that forced both splits.';

revoke all on function _internal.org_moves_physical_goods(text) from public;

-- ── The conditional seed ───────────────────────────────────────────────────
-- Same shape as _internal.seed_workspace_setup: SECURITY DEFINER, search_path
-- pinned, execute revoked from public, and `on conflict do nothing` so it is
-- safe to call repeatedly. sort_index 45 places it after the finance rungs and
-- before donor CRM. Verified free on live prod: zero rows at 45, zero rows with
-- step_key 'operations_tracking'.
--
-- cost is 'owner_knowledge' by the reasoning at the top of this file. unlocks is
-- 'programs' because operations is where a distribution program comes to life.

create or replace function _internal.maybe_seed_operations_rung(p_nonprofit_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.workspace_setup (nonprofit_id, step_key, sort_index, cost, unlocks)
  select p_nonprofit_id, 'operations_tracking', 45, 'owner_knowledge', 'programs'
  where _internal.org_moves_physical_goods(p_nonprofit_id)
  on conflict (nonprofit_id, step_key) do nothing;
$$;

comment on function _internal.maybe_seed_operations_rung(text) is
  'Adds the operations_tracking rung only for orgs whose programs move physical goods. No-op otherwise, and idempotent.';

revoke all on function _internal.maybe_seed_operations_rung(text) from public;

-- ── The unlock ─────────────────────────────────────────────────────────────
-- Fires on the confirm_programs transition to done, which is the first moment
-- the org's programs are both present and confirmed.
--
-- The WHEN clause requires old.status to be distinct from 'done', so this runs
-- on the TRANSITION and not on every later update of an already-done row.
--
-- Verb coverage, stated rather than assumed (security-truth): this watches
-- UPDATE only, not INSERT. That is deliberate. A row can only be inserted at
-- status 'done' by something other than _internal.seed_workspace_setup, which
-- always inserts at the 'pending' column default. The cost of a miss here is a
-- rung that is not offered, never an unauthorized read or write.
--
-- No recursion: this INSERTs into workspace_setup, and the only other trigger on
-- that table is workspace_setup_touch, which is BEFORE UPDATE.

create or replace function _internal.seed_operations_rung_on_confirm_programs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform _internal.maybe_seed_operations_rung(new.nonprofit_id);
  return null;
end;
$$;

revoke all on function _internal.seed_operations_rung_on_confirm_programs() from public;

drop trigger if exists workspace_setup_seed_operations_rung on public.workspace_setup;
create trigger workspace_setup_seed_operations_rung
  after update on public.workspace_setup
  for each row
  when (
    new.step_key = 'confirm_programs'
    and new.status = 'done'
    and old.status is distinct from 'done'
  )
  execute function _internal.seed_operations_rung_on_confirm_programs();

-- ── The provision-time path ────────────────────────────────────────────────
-- The org-name tier is readable at INSERT, so a new food bank should not have to
-- wait for programs to be offered a rung its own name already justifies.
--
-- This REPLACES _internal.seed_workspace_setup_for_new_org, the existing trigger
-- function on nonprofits INSERT (migration 20260804160000), rather than adding a
-- second trigger. One trigger with two calls is easier to reason about than two
-- triggers whose relative order is implicit in their names.
--
-- _internal.seed_workspace_setup is left untouched. It is documented there as the
-- canonical eight-rung ladder, shared by the trigger and that migration's
-- backfill so the two cannot disagree; folding a CONDITIONAL rung into it would
-- break exactly that property.
--
-- Ordering inside the function matters and is deliberate: the eight fixed rungs
-- are seeded first, so the ladder exists before the conditional rung is slotted
-- into it at 45. Both calls are idempotent.
--
-- The AFTER INSERT timing is what makes this work. The row is already in
-- public.nonprofits when the trigger body runs, so the tier-1 lookup by id finds
-- the name it needs. Proven by inserting a test org inside a rolled-back
-- transaction, not assumed.

create or replace function _internal.seed_workspace_setup_for_new_org()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform _internal.seed_workspace_setup(new.id);
  perform _internal.maybe_seed_operations_rung(new.id);
  return new;
end;
$$;

revoke all on function _internal.seed_workspace_setup_for_new_org() from public;

-- ── Backfill ───────────────────────────────────────────────────────────────
-- Existing orgs never get the confirm_programs transition or the INSERT trigger
-- retroactively, so they are seeded once here. Routed through the same function
-- as both triggers so none of the three paths can disagree about the predicate.
--
-- Additive and idempotent: the unique constraint on (nonprofit_id, step_key)
-- makes a re-run a no-op. Nothing is updated and nothing is deleted.
--
-- Measured on prod 2026-08-06 across all 5 orgs: TWO rows. la-regional-food-bank
-- qualifies on programs and on name; Community Food Bank qualifies on name alone
-- with zero programs, which is the case the org tier was added for. Stars, the
-- demo org and All Peoples Community Center do not qualify. The notice reports
-- the real count so the applier can compare against that number instead of
-- trusting this comment.

do $$
declare
  org record;
  seeded integer := 0;
begin
  for org in select id from public.nonprofits loop
    perform _internal.maybe_seed_operations_rung(org.id);
  end loop;

  select count(*) into seeded
  from public.workspace_setup
  where step_key = 'operations_tracking';

  raise notice 'operations_tracking rungs present after backfill: %', seeded;
end;
$$;
