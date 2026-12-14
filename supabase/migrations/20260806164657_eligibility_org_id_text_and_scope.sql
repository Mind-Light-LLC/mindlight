-- nonprofit_eligibility_responses: make the org key match every other table,
-- and scope its RLS to the org instead of to "is anybody logged in".
--
-- TWO DEFECTS ON ONE EMPTY TABLE. Both were found by introspecting prod on
-- 2026-08-06, neither is reachable today because the table has zero rows, and
-- both become live failures the moment anything writes to it.
--
-- 1. TYPE. `nonprofit_id` is `uuid` here and `text` in the other 209 tables
--    that carry that column, including `nonprofits.id` itself. Two of the five
--    live organisations have human-readable ids (`la-regional-food-bank`,
--    `mind-light-test-nonprofit`) which cannot be cast to uuid at all, so the
--    first eligibility response recorded for either one fails the insert. There
--    is no FK on this column, which is why nothing caught the mismatch.
--
-- 2. AUTHORIZATION. The single policy is
--       "Users can manage their responses"  FOR ALL  USING (auth.uid() IS NOT NULL)
--    The name claims ownership scoping; the predicate only asks whether the
--    caller is signed in. FOR ALL covers SELECT, INSERT, UPDATE and DELETE, so
--    any authenticated user of any organisation could read and rewrite every
--    row in this table. This is the SEC-01 shape (FOR ALL plus a predicate that
--    does not name the tenant), and the gap between the policy's name and its
--    body is exactly the failure `.claude/rules/security-truth.md` was written
--    about: a guard is a claim until it is introspected.
--
-- Both fixes are safe to apply in either order because the table is empty
-- (verified: 0 rows, 2026-08-06). The type change is additive in effect, not
-- destructive: no value is truncated or reinterpreted because no value exists.

begin;

-- ── 1. Org key becomes text, matching nonprofits.id ──────────────────────
-- The unique index on (nonprofit_id, grant_id, requirement_id) is rebuilt by
-- Postgres automatically as part of the type change.
alter table public.nonprofit_eligibility_responses
  alter column nonprofit_id type text using nonprofit_id::text;

-- Now that the types agree, the referential integrity that would have caught
-- the mismatch in the first place becomes expressible. `on delete cascade`
-- matches how the rest of the schema hangs org-owned rows off nonprofits.
alter table public.nonprofit_eligibility_responses
  drop constraint if exists nonprofit_eligibility_responses_nonprofit_id_fkey;

alter table public.nonprofit_eligibility_responses
  add constraint nonprofit_eligibility_responses_nonprofit_id_fkey
  foreign key (nonprofit_id) references public.nonprofits(id) on delete cascade;

-- ── 2. Scope authorization to the caller's organisation ──────────────────
-- Replaced rather than narrowed in place: the old policy is FOR ALL, so
-- leaving it and adding a stricter one alongside would change nothing.
-- Postgres ORs permissive policies together, and the loose one would keep
-- granting everything.
drop policy if exists "Users can manage their responses"
  on public.nonprofit_eligibility_responses;

-- Read and write are separate policies so a future change to one cannot
-- silently widen the other, which is how the FOR ALL above got here.
create policy "Eligibility responses are viewable by the owning team"
  on public.nonprofit_eligibility_responses
  for select
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  );

create policy "Eligibility responses are insertable by the owning team"
  on public.nonprofit_eligibility_responses
  for insert
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  );

-- USING gates which existing rows may be updated; WITH CHECK gates what they
-- may be updated INTO. Without the second, a member could move a row to
-- another organisation's id.
create policy "Eligibility responses are updatable by the owning team"
  on public.nonprofit_eligibility_responses
  for update
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  )
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  );

create policy "Eligibility responses are deletable by the owning team"
  on public.nonprofit_eligibility_responses
  for delete
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  );

commit;
