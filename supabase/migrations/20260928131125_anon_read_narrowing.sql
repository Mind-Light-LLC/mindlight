-- 20260928131125_anon_read_narrowing.sql
--
-- Allocated by: npm run migrations:new -- anon_read_narrowing
--
-- Ledger T576, with T520. RED tier: RLS on event, program and volunteer-hour
-- rows. Applies on Dishant's word only, as one file, verified by object.
-- Evidence: .claude/plans/2026-09-28-anon-read-narrowing/ (security and schema
-- attestations). Behaviour: supabase/tests/anonReadNarrowing.test.sql and
-- anonReadNarrowingFresh.test.sql (runner: supabase/tests/runFinanceSqlTest.mjs).
--
-- ---------------------------------------------------------------------------
-- BEFORE. Read-only on prod 2026-09-28 (npm run rls:truth -- <table>; pg_policy).
-- ---------------------------------------------------------------------------
--
-- 1. nonprofit_events_select_norm, TO anon, authenticated
--      USING (true OR ((nonprofit_id IN (orgs the caller owns))
--             OR (nonprofit_id IN (nonprofit_team rows of the caller with role
--                 admin, owner or executive_director, any status))))
--    The leading true decides. The anon key reads every event row and every
--    column: Phil drafts, unpublished and private events, budget,
--    actual_revenue, actual_expense and the revenue splits. rls:truth did not
--    flag it, because its detector only matched a trailing "OR true".
--    20260805043751 narrowed this same policy and was never applied: the live
--    predicate and comment are still the 2026-08-03 normalizer's.
--
-- 2. volunteer_logs_select_norm, TO anon, authenticated
--      USING ((profile_id = auth.uid()) OR (nonprofit_id IN (nonprofit_team
--             rows of the caller, any status)) OR true)
--    0 rows today. The first shift import would have been world readable.
--
-- 3. volunteer_logs_insert_norm and volunteer_logs_update_norm (T520),
--    TO anon, authenticated
--      WITH CHECK ((profile_id = auth.uid()) OR (nonprofit_id IN (nonprofit_team
--                  rows of the caller, any status)))
--      (UPDATE: the same predicate as USING and WITH CHECK)
--    Any signed-in user could log hours for ANY organization in ANY status,
--    'verified' included, and later edit their own row to 'verified'. A
--    pending, never accepted invitee counted as team.
--
-- 4. nonprofit_programs_select_anon_norm, TO anon
--      USING (status = 'active')
--    nonprofit_programs_select_authenticated_norm, TO authenticated
--      USING ((status = 'active') OR user_has_capability(nonprofit_id,
--             'feature:impact_crm'))
--    Anyone read every active program, confidential ones included
--    (nonprofit_programs.confidential; 1 of 25 active programs today).
--
-- ---------------------------------------------------------------------------
-- AFTER. One permissive policy per browser role and command.
-- ---------------------------------------------------------------------------
--
--   PUBLIC EVENT   is_published is true and is_public is true
--                  and status is distinct from 'draft'
--                  A null flag reads as not public (fail closed). 0 rows have
--                  a null flag. rsvp_as_guest and event_ticket_types_select_norm
--                  already refuse a private or unpublished event to anon.
--   PUBLIC PROGRAM status = 'active' and confidential is false
--   MEMBER(org)    org in (select _internal.current_tenant_ids()): the caller's
--                  nonprofit_team or nonprofit_admins rows whose status is
--                  active, approved or null. The same tenant set 92 live
--                  policies use through _internal.is_member_of_tenant. A
--                  pending invitee is not a member.
--   PLATFORM ADMIN public.is_admin() (profiles.role = 'admin'), the test
--                  user_has_capability already applies first.
--
--   nonprofit_events_select_anon, TO anon
--     PUBLIC EVENT
--   nonprofit_events_select_authenticated, TO authenticated
--     PUBLIC EVENT or MEMBER(nonprofit_id) or the org's owner (carried from
--     today's branch) or host_id = auth.uid() (the host UPDATE branch needs the
--     row visible) or PLATFORM ADMIN (reads every event today, still does)
--   nonprofit_programs_select_anon, TO anon
--     PUBLIC PROGRAM
--   nonprofit_programs_select_authenticated, TO authenticated
--     PUBLIC PROGRAM or (status = 'active' and MEMBER(nonprofit_id)) or
--     user_has_capability(nonprofit_id, 'feature:impact_crm'), unchanged, which
--     carries the platform admin path. A member keeps their own confidential
--     program: the program_enrollments, program_field_channels and
--     program_surface_records INSERT policies subquery nonprofit_programs as
--     the caller.
--   volunteer_logs, anon
--     no policy, and SELECT revoked. Nothing anonymous reads this table.
--   volunteer_logs_select_authenticated, TO authenticated
--     profile_id = auth.uid() or MEMBER(nonprofit_id) or PLATFORM ADMIN
--   volunteer_logs_insert_authenticated, TO authenticated
--     MEMBER(nonprofit_id), any status; or the volunteer themself:
--     profile_id = auth.uid(), status pending (or omitted), verified_by and
--     verified_at null, and an ACTIVE nonprofit_volunteers row for that org
--   volunteer_logs_update_authenticated, TO authenticated
--     USING MEMBER(nonprofit_id) or (own row and still pending)
--     WITH CHECK as the insert, so a volunteer cannot verify their own hours
--
-- ---------------------------------------------------------------------------
-- WHO READS THESE TABLES ANONYMOUSLY, AND WHAT THEY KEEP
-- ---------------------------------------------------------------------------
--   /event/:id and /events/:id/stage (eventsApi.getWithNonprofit), the map
--     checkout drawer: every published, public, non-draft event. All 12 live
--     events qualify.
--   fetchDiscoveryProfile (the discovery sheet, /nonprofit/:id, the volunteer
--     page, the map editor preview): already filters is_public = true on
--     events and active + show_in_public_profile on programs. Unchanged.
--   phil-public, public-org-context, donate-public: service role. RLS does
--     not apply to them, so this migration changes nothing they return.
--   volunteer_logs: no anonymous reader in src/ or supabase/functions.
--   Deliberately NOT kept: a private (is_public = false) event opened by link
--   while signed out. The event creator's Private chip says "Only people with
--   the link"; that promise held only because this policy read true. 0 private
--   events exist today. See the security attestation, decision D1.
--
-- ---------------------------------------------------------------------------
-- WHY THE NORMALIZER CANNOT UNDO THIS, AND WHY EACH DROP IS NAMED
-- ---------------------------------------------------------------------------
--   Permissive policies are OR-ed, so a narrowing holds only if no sibling
--   policy covering the same role and command survives. That is the trap that
--   made 20260803044500 inert on prod and 20260805043751 inert on every fresh
--   build: on a fresh build the normalizer skips nonprofit_events (the
--   20260805043751 comment starts with its marker text), so "Events are
--   viewable by everyone" USING (true) survives there. This file drops the
--   _norm copies (prod) and that source policy (fresh builds) by name, then
--   the assertion below refuses to commit while any other permissive policy
--   covers these commands for anon or authenticated.
--   One known residual is allowed, on fresh builds only: "Owners/Admins can
--   manage events" (FOR ALL, baseline). Every branch of it requires
--   auth.uid() to own the org or hold a team row, so it admits nothing to anon
--   and nothing to a stranger, which the behavioural probe checks. On prod the
--   normalizer already folded it into the untouched _norm write policies.
--   20260817023006 (the normalizer) is inert on prod: it skips entirely while
--   at least 50 policies carry its 2026-08-03 comment (298 today, 292 after
--   this file), and it skips any table that carries one (each of these three
--   tables keeps its untouched _norm write policies). It only ORs policies that
--   already exist, so it cannot recreate a true branch this file removed.
--   Do not apply 20260805043751 after this file. This file supersedes it.
--
-- ---------------------------------------------------------------------------
-- ALIGNMENT, COMPOSITION, AND WHAT THIS DOES NOT CHANGE
-- ---------------------------------------------------------------------------
--   The volunteer branch trusts nonprofit_volunteers.status = 'active', the
--   state 20260926085515 (security-2026-09-26/volunteer-insert, not yet
--   applied) reserves for a trusted writer. Until that lands, any signed-in
--   user can self-insert an active nonprofit_volunteers row and could then log
--   PENDING hours there. Never verified hours: the status test here and the
--   update check hold regardless. Apply 20260926085515 first. The assertion
--   below follows that package's fail-closed style.
--   Unchanged, recorded as findings: the DELETE policies on volunteer_logs and
--   nonprofit_events and the INSERT, UPDATE and DELETE policies on
--   nonprofit_events still read nonprofit_team without a status test; the
--   budget, revenue and split columns of PUBLIC events stay anon readable
--   because every public reader selects '*' (a column revoke would 42501 them).
--   No table, column, function, trigger or data changes. Types do not change.

begin;

set local lock_timeout = '5s';

-- ── nonprofit_events ────────────────────────────────────────────────────────

drop policy if exists nonprofit_events_select_norm on public.nonprofit_events;
-- Fresh builds only (see above). Absent on prod.
drop policy if exists "Events are viewable by everyone" on public.nonprofit_events;
-- This file's own names, so a second apply recreates rather than fails.
drop policy if exists nonprofit_events_select_anon on public.nonprofit_events;
drop policy if exists nonprofit_events_select_authenticated on public.nonprofit_events;

create policy nonprofit_events_select_anon
  on public.nonprofit_events
  as permissive
  for select
  to anon
  using (
    is_published is true
    and is_public is true
    and status is distinct from 'draft'
  );

create policy nonprofit_events_select_authenticated
  on public.nonprofit_events
  as permissive
  for select
  to authenticated
  using (
    (
      is_published is true
      and is_public is true
      and status is distinct from 'draft'
    )
    or nonprofit_id in (select _internal.current_tenant_ids())
    or nonprofit_id in (
      select n.id from public.nonprofits n where n.owner_id = (select auth.uid())
    )
    or host_id = (select auth.uid())
    or (select public.is_admin())
  );

comment on policy nonprofit_events_select_anon on public.nonprofit_events is
  '20260928131125 (T576): anon reads published, public, non-draft events only. Replaces nonprofit_events_select_norm, whose leading true exposed every event.';
comment on policy nonprofit_events_select_authenticated on public.nonprofit_events is
  '20260928131125 (T576): public events, plus the rows of orgs the caller is an active tenant member of, owns or hosts, plus platform admins.';

-- ── nonprofit_programs ──────────────────────────────────────────────────────

drop policy if exists nonprofit_programs_select_anon_norm on public.nonprofit_programs;
drop policy if exists nonprofit_programs_select_authenticated_norm on public.nonprofit_programs;
drop policy if exists nonprofit_programs_select_anon on public.nonprofit_programs;
drop policy if exists nonprofit_programs_select_authenticated on public.nonprofit_programs;

create policy nonprofit_programs_select_anon
  on public.nonprofit_programs
  as permissive
  for select
  to anon
  using (
    status = 'active'
    and confidential is false
  );

create policy nonprofit_programs_select_authenticated
  on public.nonprofit_programs
  as permissive
  for select
  to authenticated
  using (
    (status = 'active' and confidential is false)
    or (status = 'active' and nonprofit_id in (select _internal.current_tenant_ids()))
    or public.user_has_capability(nonprofit_id, 'feature:impact_crm')
  );

comment on policy nonprofit_programs_select_anon on public.nonprofit_programs is
  '20260928131125 (T576): anon reads active, non-confidential programs only.';
comment on policy nonprofit_programs_select_authenticated on public.nonprofit_programs is
  '20260928131125 (T576): active non-confidential programs, the active programs of orgs the caller is a tenant member of, and every program where user_has_capability(feature:impact_crm) holds (platform admins included).';

-- ── volunteer_logs ──────────────────────────────────────────────────────────

drop policy if exists volunteer_logs_select_norm on public.volunteer_logs;
drop policy if exists volunteer_logs_insert_norm on public.volunteer_logs;
drop policy if exists volunteer_logs_update_norm on public.volunteer_logs;
drop policy if exists volunteer_logs_select_authenticated on public.volunteer_logs;
drop policy if exists volunteer_logs_insert_authenticated on public.volunteer_logs;
drop policy if exists volunteer_logs_update_authenticated on public.volunteer_logs;

create policy volunteer_logs_select_authenticated
  on public.volunteer_logs
  as permissive
  for select
  to authenticated
  using (
    profile_id = (select auth.uid())
    or nonprofit_id in (select _internal.current_tenant_ids())
    or (select public.is_admin())
  );

create policy volunteer_logs_insert_authenticated
  on public.volunteer_logs
  as permissive
  for insert
  to authenticated
  with check (
    nonprofit_id in (select _internal.current_tenant_ids())
    or (
      profile_id = (select auth.uid())
      and coalesce(status, 'pending') = 'pending'
      and verified_by is null
      and verified_at is null
      and exists (
        select 1
        from public.nonprofit_volunteers v
        where v.nonprofit_id = volunteer_logs.nonprofit_id
          and v.user_id = (select auth.uid())
          and v.status = 'active'
      )
    )
  );

create policy volunteer_logs_update_authenticated
  on public.volunteer_logs
  as permissive
  for update
  to authenticated
  using (
    nonprofit_id in (select _internal.current_tenant_ids())
    or (
      profile_id = (select auth.uid())
      and coalesce(status, 'pending') = 'pending'
    )
  )
  with check (
    nonprofit_id in (select _internal.current_tenant_ids())
    or (
      profile_id = (select auth.uid())
      and coalesce(status, 'pending') = 'pending'
      and verified_by is null
      and verified_at is null
      and exists (
        select 1
        from public.nonprofit_volunteers v
        where v.nonprofit_id = volunteer_logs.nonprofit_id
          and v.user_id = (select auth.uid())
          and v.status = 'active'
      )
    )
  );

comment on policy volunteer_logs_select_authenticated on public.volunteer_logs is
  '20260928131125 (T576): own rows, the rows of orgs the caller is a tenant member of, and platform admins. anon has no policy and no SELECT grant.';
comment on policy volunteer_logs_insert_authenticated on public.volunteer_logs is
  '20260928131125 (T520): tenant members log any hours for their org; an active volunteer logs only their own hours, pending and unverified.';
comment on policy volunteer_logs_update_authenticated on public.volunteer_logs is
  '20260928131125 (T520): tenant members edit and verify; a volunteer edits only their own pending row and cannot verify it.';

-- Nothing anonymous reads volunteer_logs. Revoking the grant means a permissive
-- policy added later still cannot hand this table to the anon key.
revoke select on public.volunteer_logs from anon;

-- ── Fail closed ─────────────────────────────────────────────────────────────
--
-- Raises, which aborts and rolls back this whole file, unless all hold:
--   (a) the permissive policies covering each command below for anon and for
--       authenticated (PUBLIC included) are exactly the ones created above,
--       apart from the one named fresh-build residual;
--   (b) no browser-role SELECT policy on these tables has a bare true branch;
--   (c) anon holds no SELECT on volunteer_logs;
--   (d) acting as anon, and as authenticated with a random uid that owns,
--       hosts and belongs to nothing, the rows visible equal the rows matching
--       PUBLIC EVENT and PUBLIC PROGRAM, counted as the table owner, and no
--       volunteer_logs row is visible. So no other policy admits either.
-- Reads only. No probe row is written.

do $$
declare
  fresh_residual constant text := 'Owners/Admins can manage events';
  probe_uid constant uuid := gen_random_uuid();
  prev_sub constant text := current_setting('request.jwt.claim.sub', true);
  prev_claims constant text := current_setting('request.jwt.claims', true);
  expected_policies record;
  open_policy record;
  found_names text[];
  failures text[] := '{}';
  public_events bigint;
  public_programs bigint;
  seen bigint;
  probe_role text;
begin
  -- (a)
  for expected_policies in
    select v.tbl, v.cmd, v.role_name, v.expected
    from (
      values
        ('public.nonprofit_events', 'r', 'anon', array['nonprofit_events_select_anon']),
        ('public.nonprofit_events', 'r', 'authenticated', array['nonprofit_events_select_authenticated']),
        ('public.nonprofit_programs', 'r', 'anon', array['nonprofit_programs_select_anon']),
        ('public.nonprofit_programs', 'r', 'authenticated', array['nonprofit_programs_select_authenticated']),
        ('public.volunteer_logs', 'r', 'anon', array[]::text[]),
        ('public.volunteer_logs', 'r', 'authenticated', array['volunteer_logs_select_authenticated']),
        ('public.volunteer_logs', 'a', 'anon', array[]::text[]),
        ('public.volunteer_logs', 'a', 'authenticated', array['volunteer_logs_insert_authenticated']),
        ('public.volunteer_logs', 'w', 'anon', array[]::text[]),
        ('public.volunteer_logs', 'w', 'authenticated', array['volunteer_logs_update_authenticated'])
    ) as v (tbl, cmd, role_name, expected)
  loop
    select coalesce(array_agg(p.polname::text order by p.polname::text), '{}')
      into found_names
      from pg_policy p
     where p.polrelid = expected_policies.tbl::regclass
       and p.polpermissive
       and p.polcmd::text in (expected_policies.cmd, '*')
       and p.polroles && array[0::oid, expected_policies.role_name::regrole::oid]
       and not (
         expected_policies.tbl = 'public.nonprofit_events'
         and p.polname = fresh_residual
         and p.polcmd::text = '*'
       );

    if found_names is distinct from expected_policies.expected then
      failures := failures || format(
        '%s command %s for %s: expected %s, found %s',
        expected_policies.tbl, expected_policies.cmd, expected_policies.role_name,
        expected_policies.expected, found_names
      );
    end if;
  end loop;

  -- (b)
  for open_policy in
    select c.relname::text as tbl, p.polname::text as polname,
           pg_get_expr(p.polqual, p.polrelid) as qual
      from pg_policy p
      join pg_class c on c.oid = p.polrelid
     where p.polrelid in (
             'public.nonprofit_events'::regclass,
             'public.nonprofit_programs'::regclass,
             'public.volunteer_logs'::regclass
           )
       and p.polpermissive
       and p.polcmd::text in ('r', '*')
       and p.polroles && array[0::oid, 'anon'::regrole::oid, 'authenticated'::regrole::oid]
  loop
    if open_policy.qual is null
       or open_policy.qual ~* '^[(\s]*true[)\s]*$'
       or open_policy.qual ~* '(^|\()\s*true\s+or\M'
       or open_policy.qual ~* '\mor\s+true\s+or\M'
       or open_policy.qual ~* '\mor\s+true[)\s]*$' then
      failures := failures || format('%s.%s has a bare true branch: %s',
        open_policy.tbl, open_policy.polname, coalesce(open_policy.qual, '(no USING)'));
    end if;
  end loop;

  -- (c)
  if has_table_privilege('anon', 'public.volunteer_logs', 'select') then
    failures := failures || 'anon still holds SELECT on public.volunteer_logs'::text;
  end if;

  -- (d) counted as the table owner, which RLS does not filter.
  select count(*) into public_events
    from public.nonprofit_events
   where is_published is true and is_public is true and status is distinct from 'draft';
  select count(*) into public_programs
    from public.nonprofit_programs
   where status = 'active' and confidential is false;

  foreach probe_role in array array['anon', 'authenticated'] loop
    if probe_role = 'anon' then
      perform set_config('request.jwt.claim.sub', '', true);
      perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
      set local role anon;
    else
      perform set_config('request.jwt.claim.sub', probe_uid::text, true);
      perform set_config('request.jwt.claims',
        json_build_object('sub', probe_uid, 'role', 'authenticated')::text, true);
      set local role authenticated;
    end if;

    select count(*) into seen from public.nonprofit_events;
    if seen <> public_events then
      failures := failures || format('%s sees %s events, %s are public', probe_role, seen, public_events);
    end if;

    select count(*) into seen from public.nonprofit_programs;
    if seen <> public_programs then
      failures := failures || format('%s sees %s programs, %s are public', probe_role, seen, public_programs);
    end if;

    begin
      select count(*) into seen from public.volunteer_logs;
      if seen <> 0 then
        failures := failures || format('%s sees %s volunteer_logs rows', probe_role, seen);
      elsif probe_role = 'anon' then
        failures := failures || 'anon read volunteer_logs without a permission error'::text;
      end if;
    exception
      when insufficient_privilege then
        if probe_role <> 'anon' then
          failures := failures || 'authenticated lost its SELECT grant on volunteer_logs'::text;
        end if;
    end;

    reset role;
  end loop;

  perform set_config('request.jwt.claim.sub', coalesce(prev_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(prev_claims, ''), true);

  if cardinality(failures) > 0 then
    raise exception 'anon_read_narrowing: refusing to commit: %', array_to_string(failures, '; ');
  end if;
end;
$$;

commit;
