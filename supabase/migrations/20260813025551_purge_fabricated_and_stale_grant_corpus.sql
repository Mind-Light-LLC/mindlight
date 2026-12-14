-- 20260813025551_purge_fabricated_and_stale_grant_corpus.sql
--
-- STOP ANSWERING GRANT DISCOVERY FROM A SCRAPED CORPUS.
--
-- Decision 2026-08-12: grant discovery is LIVE retrieval, and this table is a
-- write-back cache of what live retrieval verified, never a source of truth. A
-- corpus of private foundations cannot exist (funders publish no structured NOFOs)
-- and a scraped one is stale by construction: 84% expired, roughly one new row a
-- day. The table stays. Its stale contents do not.
--
-- WHAT MADE THIS URGENT, verified live on prod 2026-08-13. Asked "Find grants we
-- should apply to", the deployed agent returned 25 rows whose top nine included
-- THREE fabricated `dev_seed` funders (Sunlit Horizons at rank 2, Cedar Branch at
-- 3 and 9), alongside a satellite methane project, earthquake early warning for
-- airports, and reusable beverage container infrastructure, every one of them
-- scored 70 to 74 percent "by mission-embedding similarity" while
-- `embedding_v3` is populated on zero rows. A real organisation acting on that
-- answer would chase funders that do not exist.
--
-- THE CASCADE, and why this migration is surgical rather than a truncate.
-- `nonprofit_grant_applications.grant_opportunity_id` is ON DELETE CASCADE.
-- Deleting an opportunity SILENTLY DELETES the application built on it, and its
-- sections with it. Introspected before writing this:
--
--     FY 2020 NSGP NOFO          user_uploaded_rfp   22 sections,  0 written
--     Community Nutrition Fund   demo_seed            5 sections,  2 WRITTEN
--     Emergency Food Assistance  demo_seed            5 sections,  2 WRITTEN
--     3 x simpler_grants_gov                          0 sections
--     NOFO SAMPLE 1              user_uploaded_rfp    0 sections
--
-- Those four written sections are the ONLY human-authored grant prose in the
-- database, and they sit on top of two fabricated funders. A blanket purge would
-- have destroyed them. So this deletes ONLY rows that no application references.
-- The two `demo_seed` rows survive on that rule; they are already
-- `is_discoverable = false` and so were never part of the harm. Retiring them
-- means first re-anchoring the work they carry, which is a separate decision and
-- a separate cell.
--
-- `user_uploaded_rfp` is preserved unconditionally even when unreferenced: it is
-- the organisation's own uploaded document, not scraped supply.
--
-- REVERSIBLE. Every deleted row is copied to `grant_opportunities_purged_20260813`
-- first. That table is locked to service-role only. `tr_audit_grant_opportunities`
-- additionally records each delete, so there are two independent trails.
--
-- Counts at authoring time: 546 rows total, 538 deleted, 8 preserved.
-- Not destructive to any application, any section, or any user upload.

begin;

-- ─────────────────────────────────────────────────────────────────────────────
-- 0. Count what must survive, BEFORE anything is removed.
--
-- Added 2026-08-16. The assertion in section 3 originally compared against three
-- constants read off prod on 2026-08-13 (7 applications, 32 sections, 4 written).
-- That is a true statement about one database at one instant, not an invariant,
-- and it made this migration unreplayable anywhere else: on a fresh database
-- every count is 0, so it raised "expected 7, found 0. The cascade fired." and
-- stopped a from-scratch rebuild at 291 of 299.
--
-- The claim being defended is a RELATIONSHIP, not a number: the purge must not
-- reduce applications, sections, or written prose. Comparing the database to
-- itself checks exactly that, and it checks it on prod too, where the numbers
-- happened to be 7, 32 and 4.
-- ─────────────────────────────────────────────────────────────────────────────

create temporary table _purge_guard_before on commit drop as
select
  (select count(*) from public.nonprofit_grant_applications) as apps,
  (select count(*) from public.grant_application_sections where deleted_at is null) as sections,
  (select count(*) from public.grant_application_sections where draft_content is not null) as written;

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Snapshot, before anything is removed.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.grant_opportunities_purged_20260813 as
select *
from public.grant_opportunities o
where not exists (
    select 1 from public.nonprofit_grant_applications a
    where a.grant_opportunity_id = o.id
  )
  and o.source <> 'user_uploaded_rfp';

comment on table public.grant_opportunities_purged_20260813 is
  'Snapshot of the 538 scraped and fabricated grant_opportunities rows removed on 2026-08-13, when discovery moved to live retrieval. Restore source for that purge. Service-role only.';

-- Every new table is born granted to anon AND authenticated, TRUNCATE included.
-- Revoking anon alone is the trap, so both go. Nothing is granted back: this
-- holds no answer any browser should read, only a restore trail.
alter table public.grant_opportunities_purged_20260813 enable row level security;
revoke all on public.grant_opportunities_purged_20260813 from anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. The purge. Fabricated rows and stale scraped supply, never a referenced row.
-- ─────────────────────────────────────────────────────────────────────────────

delete from public.grant_opportunities o
where not exists (
    select 1 from public.nonprofit_grant_applications a
    where a.grant_opportunity_id = o.id
  )
  and o.source <> 'user_uploaded_rfp';

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Prove the cascade did not fire. A silent application loss is the one
--    outcome this migration exists to avoid, so it asserts rather than trusts.
-- ─────────────────────────────────────────────────────────────────────────────

do $$
declare
  before_apps integer;
  before_sections integer;
  before_written integer;
  apps integer;
  sections integer;
  written integer;
  fakes integer;
begin
  select b.apps, b.sections, b.written
    into before_apps, before_sections, before_written
    from _purge_guard_before b;

  select count(*) into apps from public.nonprofit_grant_applications;
  select count(*) into sections
    from public.grant_application_sections where deleted_at is null;
  select count(*) into written
    from public.grant_application_sections where draft_content is not null;
  select count(*) into fakes
    from public.grant_opportunities where source = 'dev_seed';

  -- Compared to this database before the purge, not to prod on 2026-08-13.
  -- `<>` rather than `<` on purpose: a count that ROSE inside this transaction
  -- would mean the migration is doing something nobody wrote, and silence there
  -- is how the next surprise gets normalised.
  if apps <> before_apps then
    raise exception 'application count changed: was %, now %. The cascade fired.', before_apps, apps;
  end if;
  if sections <> before_sections then
    raise exception 'section count changed: was %, now %. The cascade fired.', before_sections, sections;
  end if;
  if written <> before_written then
    raise exception 'written sections changed: was %, now %. Human work was lost.', before_written, written;
  end if;
  -- Absolute, correctly: zero fabricated funders is the goal state, not a
  -- relationship. A fresh database satisfies it by having none to begin with.
  if fakes <> 0 then
    raise exception 'dev_seed rows survive: found %. The fabricated funders are still discoverable.', fakes;
  end if;
end;
$$;

commit;
