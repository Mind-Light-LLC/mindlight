-- ═══════════════════════════════════════════════════════════════════════════
-- Narrow public SELECT on volunteer_opportunities to published rows only.
--
-- VERIFIED AGAINST THE LIVE DATABASE, not against a migration file, using
-- `npm run rls:truth -- public.volunteer_opportunities` (added in this cell).
--
-- WHAT IS ACTUALLY RUNNING (2026-08-11):
--   public.volunteer_opportunities has RLS enabled and exactly FOUR policies,
--   every one of them a normalizer output. The originals no longer exist.
--
--   volunteer_opportunities_select_norm
--     SELECT, permissive, roles authenticated + anon
--     USING ((nonprofit_id IN (SELECT nonprofit_team.nonprofit_id
--                              FROM nonprofit_team
--                              WHERE profile_id = auth.uid()
--                                AND role = ANY(ARRAY['admin','owner',
--                                                     'executive_director'])))
--            OR true)
--     comment: normalized 2026-08-03, OR of:
--              Admins can manage own opportunities | Anyone can read active opportunities
--
-- THE DEFECT. That predicate ends in `OR true`, so it returns every row to
-- every caller including anon. The `nonprofit_team` join sitting beside it
-- reads as a guard and decides nothing. Draft, cancelled and finished shifts
-- are as public as live ones.
--
-- The policy in the baseline named `Anyone can read active opportunities` does
-- NOT exist on the live database. The 2026-08-03 normalizer swallowed it into
-- the `_norm` copy above and dropped the source. So the migration file that
-- appears to govern this table has not governed it since 2026-08-03. That is
-- exactly the trap recorded after migration 20260803044500 was found applied
-- and inert: on a normalized table, recreating a SOURCE policy name changes
-- nothing, because the `_norm` copy keeps OR-ing in the old predicate.
--
-- THIS MIGRATION THEREFORE REPLACES THE `_norm` POLICY ITSELF, under its own
-- name, which is the only edit that has any effect here.
--
-- WHY IT IS SAFE TO REPLACE RATHER THAN DROP. Every branch of the live
-- predicate was read before rewriting it, per the rule learned on `nonprofits`
-- where dropping a `_norm` copy silently stripped platform staff of UPDATE.
-- This predicate has exactly two branches: the nonprofit_team check and the
-- bare `OR true`. The team branch is preserved verbatim below. Only the open
-- branch is narrowed, so no caller loses access they legitimately had.
--
-- BLAST RADIUS. `select count(*) from public.volunteer_opportunities` returns
-- ZERO on production right now, so no live row changes visibility today. This
-- lands before the phone app reads the table rather than after, which is the
-- whole point of doing it now.
--
-- STATUS VOCABULARY. `status` is nullable with no column default. The only
-- literal the application writes is 'active'
-- (src/features/volunteers, confirmed by grep). NULL is deliberately treated as
-- NOT public: a row with no status has not been published, and failing closed on
-- an unset value is the correct direction for a predicate that decides what
-- strangers can read.
--
-- NOT ADDRESSED HERE, and carried separately: `anon` holds
-- DELETE, INSERT, TRUNCATE and UPDATE grants on this table. RLS is what
-- currently stops anon writing, because the INSERT/UPDATE/DELETE `_norm`
-- policies require an auth.uid() that anon does not have. The grant is still
-- wider than it should be and is SEC-06 shaped. Narrowing a GRANT is a
-- different blast radius from narrowing a policy and does not belong in the
-- same migration.
--
-- Reversible: the previous predicate is quoted verbatim above.
-- ═══════════════════════════════════════════════════════════════════════════

DROP POLICY IF EXISTS "volunteer_opportunities_select_norm"
  ON "public"."volunteer_opportunities";

CREATE POLICY "volunteer_opportunities_select_norm"
  ON "public"."volunteer_opportunities"
  FOR SELECT
  TO "authenticated", "anon"
  USING (
    -- Branch 1, preserved verbatim from the live predicate: org staff see every
    -- opportunity belonging to their own organization, including unpublished
    -- ones, which is what the Opportunities subtab depends on.
    (
      "nonprofit_id" IN (
        SELECT "nonprofit_team"."nonprofit_id"
        FROM "nonprofit_team"
        WHERE (
          ("nonprofit_team"."profile_id" = (SELECT "auth"."uid"() AS "uid"))
          AND ("nonprofit_team"."role" = ANY (ARRAY[
            'admin'::"text", 'owner'::"text", 'executive_director'::"text"
          ]))
        )
      )
    )
    -- Branch 2, replacing the bare `OR true`: everyone else, signed in or not,
    -- sees only rows the organization has published.
    OR ("status" = 'active'::"text")
  );

COMMENT ON POLICY "volunteer_opportunities_select_norm"
  ON "public"."volunteer_opportunities" IS
  'Narrowed 2026-08-11 (20260812002236). Was: normalized 2026-08-03, OR of: '
  'Admins can manage own opportunities | Anyone can read active opportunities, '
  'whose predicate ended in OR true and returned every row to anon. Team branch '
  'preserved verbatim; the open branch is now status = active. Verified live '
  'with npm run rls:truth before and after.';
