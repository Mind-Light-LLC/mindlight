-- 20261011082734_rls_team_active_membership.sql
--
-- Allocated by: npm run migrations:new -- rls_team_active_membership
--
-- THE FINDING (introspected against prod 2026-10-06, read-only, pg_policy verbatim).
-- 342 policies across the schema read public.nonprofit_team to decide "is the
-- caller on this org's team". 160 of them carry the bare subquery
--   nonprofit_id IN (SELECT nonprofit_team.nonprofit_id FROM nonprofit_team
--                     WHERE nonprofit_team.profile_id = auth.uid())
-- with no status test, on 75 tables (campaigns, grants, CRM contacts, Phil memory,
-- webhook subscriptions, storage.objects, volunteer signups, forms). The rest use
-- EXISTS forms, role filters, or already test status. nonprofit_team_status_check
-- permits ('pending','active','inactive'), and EmployeeCardModal lets a manager set
-- a member to 'inactive', so a deactivated employee kept full access to every one
-- of those tables. 20260913211720 (applied 2026-10-06) fixed the two shared
-- helpers and one expense policy; it did not reach these.
--
-- Not exploitable by today's data: all 35 pending rows carry profile_id NULL and no
-- row is inactive. Reachable through the UI the first time a manager deactivates
-- someone.
--
-- THE LEVER. Every one of those subqueries runs as the calling user, so the rows it
-- sees are the rows nonprofit_team's own SELECT policy returns. The caller's own
-- row reaches them through one branch, `profile_id = auth.uid()`. Requiring
-- `status = 'active'` on that branch makes every membership subquery, in every
-- shape, ignore a pending or inactive row, including policies written after this
-- one. One predicate instead of 342 rewrites, none of which could be grepped (the
-- 2026-08-03 normalizer built policy names by interpolation).
--
-- Who still sees which team rows: an active member sees the org roster through
-- can_access_nonprofit_id; owners and active org admins see the org roster, but
-- their own inactive team row does not count as team membership. Their separate
-- owner/admin authority remains independent. Platform admins see everything.
-- Definer helpers reading nonprofit_team bypass its RLS and test status.
--
-- ALSO, the two tables the advisor named:
--   volunteer_signups. A volunteer may commit or withdraw only before an org
--     records attendance. They cannot change the identity of a signup. An org
--     user needs volunteer-management capability and cannot record their own
--     attendance through the org policy.
--   nonprofit_forms. Managing forms needs the existing impact-CRM capability.
--     Active teammates retain draft-read access. Published anonymous reads
--     keep their separate SELECT policy.
--
-- Other team-scoped write policies remain outside this bounded migration.
--
-- Additive tightening, no data touched. Red-tier (RLS over donor and PII tables), on
-- Dishant's word 2026-10-06. Rehearsed in a rolled-back transaction on prod first.

-- ── nonprofit_team: the caller's own row counts only while active ───────────
drop policy if exists nonprofit_team_select_authenticated on public.nonprofit_team;

create policy nonprofit_team_select_authenticated on public.nonprofit_team
  as permissive for select to authenticated
  using (
    public.can_access_nonprofit_id(nonprofit_id)
    or (profile_id = (select auth.uid()) and status = 'active')
    or (
      profile_id is distinct from (select auth.uid())
      and exists (
      select 1 from public.nonprofits n
       where n.id = nonprofit_team.nonprofit_id
         and n.owner_id = (select auth.uid())
      )
    )
    or (
      profile_id is distinct from (select auth.uid())
      and exists (
      select 1 from public.nonprofit_admins na
       where na.nonprofit_id = nonprofit_team.nonprofit_id
         and na.user_id = (select auth.uid())
         and na.status = 'active'
      )
    )
  );

comment on policy nonprofit_team_select_authenticated on public.nonprofit_team is
  'Own org roster (active member, owner, active org admin, platform admin) and the '
  'caller''s own row while it is active. Owner/admin roster paths exclude their '
  'own inactive row, so membership subqueries inherit the status gate. 2026-10-06.';

-- ── volunteer_signups: a volunteer commits or withdraws, the org records attendance
drop policy if exists volunteer_signups_insert_own on public.volunteer_signups;
create policy volunteer_signups_insert_own on public.volunteer_signups
  as permissive for insert to authenticated
  with check (
    profile_id = (select auth.uid())
    and status = 'committed'
    and exists (
      select 1 from public.volunteer_opportunities o
       where o.id = volunteer_signups.opportunity_id
         and o.status = 'active'
    )
  );

drop policy if exists volunteer_signups_update_own on public.volunteer_signups;
create policy volunteer_signups_update_own on public.volunteer_signups
  as permissive for update to authenticated
  using (
    profile_id = (select auth.uid())
    and status in ('committed', 'withdrawn')
  )
  with check (
    profile_id = (select auth.uid())
    and status in ('committed', 'withdrawn')
  );

drop policy if exists volunteer_signups_update_org on public.volunteer_signups;
create policy volunteer_signups_update_org on public.volunteer_signups
  as permissive for update to authenticated
  using (
    profile_id is distinct from (select auth.uid())
    and public.user_has_capability(nonprofit_id, 'feature:volunteer_management')
  )
  with check (
    profile_id is distinct from (select auth.uid())
    and public.user_has_capability(nonprofit_id, 'feature:volunteer_management')
  );

-- A row stays attached to the same volunteer and opportunity across updates.
create or replace function public.volunteer_signups_guard_identity()
returns trigger language plpgsql security invoker
set search_path to 'public'
as $function$
begin
  if new.profile_id is distinct from old.profile_id
     or new.opportunity_id is distinct from old.opportunity_id
     or new.nonprofit_id is distinct from old.nonprofit_id then
    raise exception 'volunteer_signups: identity columns are immutable';
  end if;
  return new;
end;
$function$;

revoke all on function public.volunteer_signups_guard_identity() from public, anon, authenticated;
grant execute on function public.volunteer_signups_guard_identity() to authenticated, service_role;
drop trigger if exists tr_volunteer_signups_guard_identity on public.volunteer_signups;
create trigger tr_volunteer_signups_guard_identity
  before update on public.volunteer_signups
  for each row execute function public.volunteer_signups_guard_identity();

-- ── nonprofit_forms: management needs an explicit capability ────────────
drop policy if exists nonprofit_forms_read_team on public.nonprofit_forms;
create policy nonprofit_forms_read_team on public.nonprofit_forms
  as permissive for select to authenticated
  using (public.can_access_nonprofit_id(nonprofit_id));

drop policy if exists "Team members can manage forms" on public.nonprofit_forms;
create policy "Team members can manage forms" on public.nonprofit_forms
  as permissive for all to authenticated
  using (public.user_has_capability(nonprofit_id, 'feature:impact_crm'))
  with check (public.user_has_capability(nonprofit_id, 'feature:impact_crm'));

-- ── fail closed ─────────────────────────────────────────────────────────────
do $$
declare
  v_n int;
  v_expr text;
  v_uid uuid := gen_random_uuid();
  v_rows int;
  v_prior_claims text := current_setting('request.jwt.claims', true);
  v_prior_sub text := current_setting('request.jwt.claim.sub', true);
begin
  -- exactly one permissive SELECT policy reaches authenticated on nonprofit_team,
  -- and its own-row branch carries the status test
  select count(*), max(pg_get_expr(p.polqual, p.polrelid)) into v_n, v_expr
    from pg_policy p
   where p.polrelid = 'public.nonprofit_team'::regclass
     and p.polpermissive and p.polcmd in ('r', '*')
     and (p.polroles = '{0}'::oid[] or 'authenticated'::regrole::oid = any (p.polroles));
  if v_n <> 1 then
    raise exception 'nonprofit_team: % permissive SELECT policies reach authenticated, expected 1', v_n;
  end if;
  if regexp_replace(v_expr, '\s+', ' ', 'g') !~ 'profile_id = \( SELECT auth\.uid\(\) AS uid\)\) AND \(status = ''active''::text\)' then
    raise exception 'nonprofit_team: own-row branch lacks the status test: %', v_expr;
  end if;

  -- no forms policy reaches anon except the published-form read
  select count(*) into v_n
    from pg_policy p
   where p.polrelid = 'public.nonprofit_forms'::regclass
     and (p.polroles = '{0}'::oid[] or 'anon'::regrole::oid = any (p.polroles))
     and p.polname <> 'Anyone can read a published form';
  if v_n <> 0 then
    raise exception 'nonprofit_forms: % non-public policies still reach anon', v_n;
  end if;

  select pg_get_expr(p.polqual, p.polrelid) into v_expr
    from pg_policy p
   where p.polrelid = 'public.nonprofit_forms'::regclass
     and p.polname = 'Team members can manage forms';
  if v_expr is null or v_expr !~ 'user_has_capability.*feature:impact_crm' then
    raise exception 'nonprofit_forms: management lacks the impact-CRM capability';
  end if;

  select pg_get_expr(p.polqual, p.polrelid) into v_expr
    from pg_policy p
   where p.polrelid = 'public.nonprofit_forms'::regclass
     and p.polname = 'nonprofit_forms_read_team';
  if v_expr is null or v_expr !~ 'can_access_nonprofit_id' then
    raise exception 'nonprofit_forms: active team draft-read policy is missing';
  end if;

  select pg_get_expr(p.polqual, p.polrelid) into v_expr
    from pg_policy p
   where p.polrelid = 'public.volunteer_signups'::regclass
     and p.polname = 'volunteer_signups_update_own';
  if v_expr is null or v_expr !~ 'status.*committed.*withdrawn' then
    raise exception 'volunteer_signups: own update can rewrite recorded attendance';
  end if;

  select pg_get_expr(p.polqual, p.polrelid) into v_expr
    from pg_policy p
   where p.polrelid = 'public.volunteer_signups'::regclass
     and p.polname = 'volunteer_signups_update_org';
  if v_expr is null
     or v_expr !~ 'IS DISTINCT FROM'
     or v_expr !~ 'user_has_capability.*feature:volunteer_management' then
    raise exception 'volunteer_signups: org update lacks authority or self-exclusion';
  end if;

  if not exists (
    select 1 from pg_trigger
     where tgrelid = 'public.volunteer_signups'::regclass
       and tgname = 'tr_volunteer_signups_guard_identity'
       and not tgisinternal
  ) then
    raise exception 'volunteer_signups: identity guard trigger is absent';
  end if;

  -- a signed-in stranger sees no team rows at all
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_uid::text, true);
  execute 'set local role authenticated';
  select count(*) into v_rows from public.nonprofit_team;
  execute 'reset role';
  perform set_config('request.jwt.claims', coalesce(v_prior_claims, ''), true);
  perform set_config('request.jwt.claim.sub', coalesce(v_prior_sub, ''), true);
  if v_rows <> 0 then
    raise exception 'nonprofit_team: a stranger reads % rows', v_rows;
  end if;
end $$;
