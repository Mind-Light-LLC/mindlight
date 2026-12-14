-- 20260903154933_phil_turns_org_admin_read.sql
--
-- Give an org's own admins SELECT on their own Phil transcripts. Nothing else.
--
-- WHY THIS EXISTS. public.phil_turns was created 2026-07-27 as service-role
-- only, on purpose (20260727040000_phil_turns_sink.sql): RLS on, zero policies,
-- `revoke all ... from anon, authenticated`. That header's reasoning was about
-- keeping verbatim conversation content off the browser client, and it worked.
-- The consequence nobody chose is the asymmetry it produced: Mind Light reads a
-- customer's verbatim questions and answers with the service key (the online
-- graders sample this table on a schedule) while the customer has no way to
-- read their own workspace's assistant history at all. That is indefensible in
-- a product that publishes an audit-trail claim on /security, and it is the
-- cheapest of the open asymmetries to close.
--
-- WHAT THIS DOES NOT DO. It touches ONE table. phil_conversations,
-- phil_llm_calls and every other phil_* sibling are left exactly as they are.
-- It adds SELECT and nothing else: no INSERT, no UPDATE, no DELETE, no
-- TRUNCATE, and no grant to anon in any form. That is not caution for its own
-- sake. SEC-06 in `npm run security:posture` fails when anon or authenticated
-- holds INSERT / DELETE / TRUNCATE on an authority table, and SEC-01 fails a
-- FOR ALL policy on one, so a wider grant here would ratchet a live baseline
-- the wrong way.
--
-- WHAT A READER MUST NOT ASSUME. Verified against production 2026-09-03,
-- BEFORE this file was written, with `npm run rls:truth -- public.phil_turns`:
-- row security ENABLED, POLICIES (0), grants to service_role (and the postgres
-- owner plus a ci_gate SELECT) only. So this table carries NO `_norm` copy,
-- which means the 2026-08-03 policy-normalizer trap does not apply to it: on a
-- normalized table, recreating a source policy name is a silent no-op because
-- the `_norm` copy keeps OR-ing the old predicate back in. Do NOT carry that
-- conclusion to another table. Re-run `rls:truth` there.
--
-- AUTHORITY, AND WHY IT IS SHAPED THIS WAY. public.nonprofit_team carries BOTH
-- `role` and `operator_role`. The established pattern (see "Admins can read
-- Phil governance events" in the baseline) COALESCEs `operator_role` over a
-- derivation from `role`, so an explicitly set operator_role wins over the
-- nominal title. This policy keeps that shape, but derives the fallback from
-- public.nonprofit_team_role_tier(text), the SQL authority function, rather
-- than hand-rolling the same CASE a fourth time. The tier function is the
-- authority model; it is not reimplemented here and must never be
-- reimplemented in TypeScript.
--
-- `status = 'active'` is required and is not decoration. 22 policies were
-- narrowed on 2026-08-27 for exactly this omission, and on the live database
-- today 35 of 44 nonprofit_team rows are `pending`. A pending member reads
-- nothing.
--
-- ADDITIVE AND IDEMPOTENT. No existing policy is dropped and no existing grant
-- is removed. The `revoke ... from anon` below is a no-op against the live
-- state (anon holds nothing on this table); it is written down because every
-- new relation in this database is born granted to anon by a default ACL, so
-- stating the intent in SQL is cheaper than rediscovering it.

-- Read for the org's own admins. Explicitly NOT insert, update, delete.
grant select on public.phil_turns to authenticated;

-- Pin the intent rather than rely on the current state staying current.
revoke all on public.phil_turns from anon;

drop policy if exists "Org admins can read their own Phil turns" on public.phil_turns;

create policy "Org admins can read their own Phil turns"
  on public.phil_turns
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.nonprofit_team nt
      where nt.nonprofit_id = phil_turns.nonprofit_id
        and nt.profile_id = (select auth.uid())
        and nt.status = 'active'
        and coalesce(
              nullif(lower(nt.operator_role), ''),
              case
                when public.nonprofit_team_role_tier(nt.role) <= 1 then 'admin'
                else 'member'
              end
            ) = any (array['owner', 'admin'])
    )
  );

comment on policy "Org admins can read their own Phil turns" on public.phil_turns is
  'SELECT only, for ACTIVE owner/admin members of the row''s own org. operator_role wins when set; otherwise nonprofit_team_role_tier(role) <= 1 (founder, owner, executive_director, board_chair, admin, board_member). Volunteers, staff, and pending members read nothing. Added 2026-09-03 to end the asymmetry where the graders read a customer transcript and the customer could not.';
