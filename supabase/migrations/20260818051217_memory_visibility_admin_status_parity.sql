-- Close the admin-status divergence between the RLS policy and the recall port.
--
-- THE DIVERGENCE, named by the code itself and never closed.
-- `supabase/functions/phil-v3/lib/memoryVisibility.ts` mirrors this SELECT policy
-- for the recall path, and its header says:
--
--   "One deliberate divergence from the SQL policy, tightening not loosening:
--    admin elevation here also requires nonprofit_team.status = 'active', so a
--    removed (inactive) or not-yet-accepted (pending) admin cannot pull
--    admins-only rows into a turn. The SQL policy omits that check; closing it
--    there is tracked separately so this change stays reviewable."
--
-- This is that separate change. Until now, recall was strict and DIRECT CLIENT
-- READS were not: a removed or pending admin, still holding a row in
-- nonprofit_team with role owner/admin/executive_director, satisfied the policy
-- and could read `admins`-tier memory straight from PostgREST.
--
-- That is the composition failure `.claude/rules/security-truth.md` exists to
-- catch: two layers each described as safe, where one was relied on to backstop
-- the other and did not.
--
-- SIZING, introspected 2026-08-17 rather than assumed:
--   inactive or pending admin-tier team rows: 5
--   phil_memory_entries at visibility 'admins': 0
--
-- So the exposure today is ZERO, because nothing routes to the admins tier yet.
-- That is precisely why this closes now: the tier is enforced but unused, and
-- the moment content starts landing there (donor capacity notes, HR, board
-- executive session) those 5 accounts would read it.
--
-- WHAT CHANGES: two EXISTS clauses gain `nt.status = 'active'`. Nothing else.
-- The tenant predicate, the team tier, and the private tier are byte-identical
-- to the live definition captured with rls:truth.
--
-- SAFE TO RECREATE, checked rather than assumed: this table carries FOUR
-- policies, all source-named, and ZERO `_norm` copies, with no overlapping
-- permissive (role, command) pairs. On a normalized table recreating a source
-- policy is a silent no-op because the `_norm` copy keeps OR-ing the old
-- predicate back in; that is not the situation here.
--
-- NARROWING ONLY. No caller gains access. A removed admin loses a read they
-- should never have had.
--
-- No explicit commit in this file.

drop policy if exists "Team can read phil memory entries" on public.phil_memory_entries;

create policy "Team can read phil memory entries"
  on public.phil_memory_entries
  for select
  using (
    nonprofit_id in (
      select nt.nonprofit_id from public.nonprofit_team nt
      where nt.profile_id = (select auth.uid())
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
            -- ADDED: parity with memoryVisibility.ts. A removed or pending
            -- admin keeps its nonprofit_team row and its role; only status
            -- distinguishes them.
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
                -- ADDED: same reason.
                and nt.status = 'active'
            )
          )
        )
      )
    )
  );

comment on policy "Team can read phil memory entries" on public.phil_memory_entries is
  'Tenant scope plus the three visibility tiers. Admin elevation requires an '
  'ACTIVE nonprofit_team row: a removed or pending admin keeps its role and was '
  'previously able to read admins-tier memory from a direct client read, while '
  'the recall port already refused. Parity added 20260818051217.';
