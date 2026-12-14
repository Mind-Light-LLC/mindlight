-- 20261005175751_nonprofit_team_member_read.sql
--
-- Version allocated by: npm run migrations:new -- nonprofit_team_member_read
-- (live ledger consulted). Rebuilt from the 2026-09-26 draft
-- .factory/patches/security-2026-09-26/cross-org-reads/nonprofit_team_read.sql
-- against a fresh read-only read of prod on 2026-10-05.
--
-- RED-TIER (staff PII: salary, phone). Applies on Dishant's word.
--
-- THE FINDING (live pg_policy, 2026-10-05). Five policies, all normalizer copies:
--
--   nonprofit_team_select_authenticated_norm  SELECT TO authenticated USING (
--     nonprofit_id = 'mind-light-test-nonprofit'
--     OR can_access_nonprofit_id(nonprofit_id)
--     OR nonprofit_id = 'demo-horizon-foundation'
--     OR (is_public = true AND status = 'active'))
--   nonprofit_team_select_anon_norm            SELECT TO anon USING (
--     test org OR demo org OR (is_public AND status = 'active'))
--   plus _insert_norm, _update_norm, _delete_norm (not touched here).
--
--   authenticated holds column SELECT on all 24 columns, including salary,
--   phone, alert_preferences, capabilities and invite_email. anon holds 13,
--   including phone and bio. The demo org id does not exist.
--
--   Reachable by any signed-in account or by anon today: 11 of 46 rows
--   (5 test-org rows, 6 is_public+active rows) across 4 orgs. salary and phone
--   are null on all 46, so the exposure is latent; it becomes a leak the first
--   time an org fills in salary, which the Team settings UI invites.
--
-- WHO READS ANOTHER ORG'S ROSTER: nobody. Audited on origin/release 2026-10-05:
-- every user-JWT read in src/ and supabase/functions/ is keyed on the caller's
-- own profile_id or the workspace org; there is no anon read; invite acceptance
-- runs through accept_team_invitation (SECURITY DEFINER); nonprofit_team_view
-- (security_invoker) has no src consumer. The two invoker triggers that read
-- this table (reports_to, peer links) look up rows in the caller's own org.
-- Of the 205 anon-reachable policies elsewhere that subquery nonprofit_team,
-- all but three key on auth.uid(), and those three go through the definer
-- helper can_manage_nonprofit_team_role.
--
-- WHAT THIS DOES
--   authenticated reads: rows of orgs the caller can access
--     (can_access_nonprofit_id: platform admin, or team member; active only
--     once 20260913211720 is applied), the caller's OWN row at any status, and
--     rows of orgs the caller owns or actively administers. Pending owners are
--     excluded on purpose: an unverified claim must not read staff salary.
--   anon reads: no rows. The anon policy is dropped. anon keeps its column
--     grants except phone, because policy subqueries elsewhere reference
--     nonprofit_team columns as anon, and a full revoke would turn each of
--     those into "permission denied" instead of an empty match.
--
-- The own-row branch (profile_id = auth.uid()) is load-bearing: 340 policies on
-- 131 tables subquery nonprofit_team as `... WHERE profile_id = auth.uid()`,
-- and those subqueries run under THIS table's RLS.
--
-- NOT CHANGED: within-org salary visibility (any member sees every salary).
-- That is a role gate or a split table, its own cell.
--
-- ROLLBACK: recreate the two _norm policies from THE FINDING verbatim and
--   grant select (phone) on public.nonprofit_team to anon;

drop policy if exists nonprofit_team_select_authenticated_norm on public.nonprofit_team;
drop policy if exists nonprofit_team_select_anon_norm on public.nonprofit_team;
drop policy if exists nonprofit_team_select_authenticated on public.nonprofit_team;

create policy nonprofit_team_select_authenticated on public.nonprofit_team
  as permissive for select to authenticated
  using (
    public.can_access_nonprofit_id(nonprofit_id)
    or profile_id = (select auth.uid())
    or exists (
      select 1 from public.nonprofits n
       where n.id = nonprofit_team.nonprofit_id
         and n.owner_id = (select auth.uid())
    )
    or exists (
      select 1 from public.nonprofit_admins na
       where na.nonprofit_id = nonprofit_team.nonprofit_id
         and na.user_id = (select auth.uid())
         and na.status = 'active'
    )
  );

comment on policy nonprofit_team_select_authenticated on public.nonprofit_team is
  'Own org roster (team member, owner, active org admin, platform admin) and the '
  'caller''s own row. No cross-org branch: replaces the normalizer copy that OR-ed '
  'is_public AND status=active plus test and demo carve-outs. 2026-10-05.';

revoke select (phone) on public.nonprofit_team from anon;

-- Fail closed.
do $$
declare
  v_n int;
  v_uid uuid := gen_random_uuid();
  v_rows int;
begin
  if exists (
    select 1 from pg_policy p
    where p.polrelid = 'public.nonprofit_team'::regclass
      and p.polpermissive and p.polcmd in ('r', '*')
      and (p.polroles = '{0}'::oid[] or 'anon'::regrole::oid = any (p.polroles))
  ) then
    raise exception 'nonprofit_team: a permissive SELECT policy still reaches anon';
  end if;

  select count(*) into v_n from pg_policy p
  where p.polrelid = 'public.nonprofit_team'::regclass
    and p.polpermissive and p.polcmd in ('r', '*')
    and (p.polroles = '{0}'::oid[] or 'authenticated'::regrole::oid = any (p.polroles));
  if v_n <> 1 then
    raise exception 'nonprofit_team: % permissive SELECT policies reach authenticated, expected 1', v_n;
  end if;

  if has_column_privilege('anon', 'public.nonprofit_team', 'phone', 'SELECT') then
    raise exception 'nonprofit_team: anon still reads phone';
  end if;
  if not has_column_privilege('anon', 'public.nonprofit_team', 'profile_id', 'SELECT') then
    raise exception 'nonprofit_team: anon lost profile_id; policy subqueries would now 42501';
  end if;

  -- A signed-in stranger sees zero roster rows.
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_uid::text, true);
  execute 'set local role authenticated';
  select count(*) into v_rows from public.nonprofit_team;
  execute 'reset role';
  if v_rows <> 0 then
    raise exception 'nonprofit_team: a stranger still reads % rows', v_rows;
  end if;

  -- anon sees zero roster rows.
  execute 'set local role anon';
  select count(*) into v_rows from public.nonprofit_team;
  execute 'reset role';
  if v_rows <> 0 then
    raise exception 'nonprofit_team: anon still reads % rows', v_rows;
  end if;
end $$;
