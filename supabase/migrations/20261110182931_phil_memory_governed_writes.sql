-- 20261110182931_phil_memory_governed_writes.sql
--
-- Allocated by: npm run migrations:new -- phil_memory_governed_writes
--
-- Phil memory: every write goes through the governed Edge handlers, and reading
-- needs an active seat.
--
-- THE GAP, confirmed live 2026-11-10 (pg_policies, table ACL, npm run rls:truth).
-- The INSERT, UPDATE and DELETE policies from 20260716175000 admit any caller who
-- can see a nonprofit_team row of their own for the org, with no role check, and
-- authenticated holds INSERT, UPDATE and DELETE (granted by postgres). So every
-- active member, whatever their operator role, could from PostgREST:
--   - insert an ACTIVE team fact that Phil recalls for the whole org,
--   - flip a candidate to approved,
--   - rewrite or delete any team fact,
-- without the approver check in memory-promote, memory-update, memory-correct
-- and memory-forget, and without their governance events.
--
-- Pending and removed members were held off only indirectly: the nonprofit_team
-- read policy hides a seat from its holder unless it is active, so the memory
-- policies found no row. A platform admin (profiles.role = admin) was the
-- exception, because can_access_nonprofit_id shows them every seat, so one with
-- a pending or removed seat passed all four policies. The memory policy now asks
-- for the active seat itself instead of leaning on another table.
--
-- SIZING, read live 2026-11-10: 16 active seats, 6 of them below approver (staff
-- with no operator role or operator, one admin set to operator), who could
-- approve candidates or plant active facts the governed actions refuse them.
-- The 35 pending seats are public staff page roster rows with no linked profile,
-- no seat is inactive, and no non-active seat belongs to a platform admin or an
-- org owner. phil_memory_entries holds 64 active and 59 candidate team rows.
--
-- WHO STILL WRITES. Every writer already uses the service role. The Knowledge
-- Hub edit, correction, forget and import flows call the phil-ops memory
-- actions (memory-promote, memory-update, memory-correct, memory-forget), which
-- require an active seat, keep what an operator writes at candidate, require an
-- approver to approve, correct or forget, write with the service client and
-- append a governance event. Phil turn capture, consolidation, the phil-v3 web
-- and channel turns, the MCP memory tools, enrichment, embedding backfill,
-- thread compaction and account erasure all write with the service client too.
-- No browser code writes this table (git grep on origin/release, src/). A
-- member who deletes a conversation still removes its memory rows: the foreign
-- key cascade runs as the table owner, not as the member.
--
-- WHAT CHANGES
--   1. The three member write policies are dropped, and INSERT, UPDATE, DELETE
--      and TRUNCATE are revoked from anon and authenticated (neither holds
--      TRUNCATE today; it is listed so the revoke names the whole write
--      surface). Two locks: a later blanket re-grant still meets default-deny
--      RLS.
--   2. The read policy's tenant predicate gains nt.status = 'active'. The
--      three visibility tiers are byte-identical to 20260818051217.
--
-- NARROWING ONLY. No caller gains access. No row, column or constraint is
-- touched. The land classifier reads a policy drop with no re-create as
-- destructive, so a person applies this file by hand.
--
-- No explicit commit in this file.

drop policy if exists "Team can insert phil memory entries" on public.phil_memory_entries;
drop policy if exists "Team can update phil memory entries" on public.phil_memory_entries;
drop policy if exists "Team can delete phil memory entries" on public.phil_memory_entries;

revoke insert, update, delete, truncate on table public.phil_memory_entries from anon, authenticated;

drop policy if exists "Team can read phil memory entries" on public.phil_memory_entries;

create policy "Team can read phil memory entries"
  on public.phil_memory_entries
  for select
  using (
    nonprofit_id in (
      select nt.nonprofit_id from public.nonprofit_team nt
      where nt.profile_id = (select auth.uid())
        -- ADDED: a pending invitee and a removed member keep their row; only
        -- status tells them apart from a member.
        and nt.status = 'active'
    )
    and (
      visibility = 'team'
      or (
        visibility = 'admins'
        and exists (
          select 1 from public.nonprofit_team nt
          where nt.nonprofit_id = phil_memory_entries.nonprofit_id
            and nt.profile_id = (select auth.uid())
            and nt.role = any (array['owner', 'admin', 'executive_director'])
            and nt.status = 'active'
        )
      )
      or (
        visibility = 'private'
        and (
          profile_id = (select auth.uid())
          or (
            profile_id is null
            and exists (
              select 1 from public.nonprofit_team nt
              where nt.nonprofit_id = phil_memory_entries.nonprofit_id
                and nt.profile_id = (select auth.uid())
                and nt.role = any (array['owner', 'admin', 'executive_director'])
                and nt.status = 'active'
            )
          )
        )
      )
    )
  );

comment on policy "Team can read phil memory entries" on public.phil_memory_entries is
  'An ACTIVE seat in the org plus the three visibility tiers. The tenant '
  'predicate checks the seat status itself instead of relying on the '
  'nonprofit_team read policy to hide a pending or removed seat. No member '
  'write policy exists: writes go through the phil-ops memory actions with '
  'the service role. Active seat added 20261110182931.';
