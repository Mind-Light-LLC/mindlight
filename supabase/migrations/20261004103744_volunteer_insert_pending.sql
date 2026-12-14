-- 20261004103744_volunteer_insert_pending.sql
--
-- Allocated by: npm run migrations:new -- volunteer_insert_pending
--
-- A signed-in caller can no longer insert their own nonprofit_volunteers row
-- as 'active'. A self-inserted row is held to a request state ('pending' or
-- 'requested'); only a trusted writer (service role today) makes a volunteer
-- active. Nobody is refused entry: the request still lands, as a request.
--
-- PROVENANCE. Security finding C4 (security build plan 2026-09-27). This body
-- was drafted 2026-09-26 as 20260926085515_volunteer_insert_pending_only in a
-- gitignored patch package (.factory/patches/security-2026-09-26/) because no
-- cell could open that day. It never reached any trunk and was never applied.
-- Ported here under a freshly allocated version; the SQL is unchanged apart
-- from names. 20260928131125_anon_read_narrowing says "Apply 20260926085515
-- first": that instruction now means THIS file.
--
-- THE HOLE. Introspected read-only on prod 2026-09-26 (BEGIN READ ONLY, then
-- ROLLBACK), evidence carried into
-- .claude/plans/volunteer-insert-pending/security-attestation.md
--   * The only INSERT policy, "Users can request to volunteer", has read
--       WITH CHECK (user_id = (select auth.uid()))
--     since the baseline, TO PUBLIC, with no status test.
--   * authenticated holds table-level INSERT (no column ACLs), status defaults
--     to 'pending', and nonprofit_volunteers_status_check admits 'pending',
--     'active', 'revoked' and 'requested'.
--   * The only trigger is volunteer_updated_at, BEFORE UPDATE. Nothing rewrites
--     status on INSERT.
--   So any account could insert {user_id: self, nonprofit_id: <any org>,
--   status: 'active'} and be an active volunteer of any organisation.
--
-- WHO TRUSTS status = 'active' (pg_policy, pg_proc and pg_depend scanned):
--   1. expense_requests_insert: an active volunteer may file expense requests
--      against the org.
--   2. resolve_user_identity(uuid), reached by refresh_my_identity(), which
--      authenticated may EXECUTE: writes profiles.user_type = 'volunteer' and
--      profiles.nonprofit_id = <org>. tr_enforce_profile_authority_columns
--      refuses a non-admin caller's user_type change (42501), so a donor could
--      not convert this way; a caller already typed 'volunteer' could re-point
--      nonprofit_id (0 such profiles).
--   3. src/api/domains/nonprofits.ts resolveNonprofitId() routes an active
--      volunteer into the org's workspace.
--   4. src/api/domains/dashboard.ts lists the org's active volunteers.
--   All four test = 'active', so closing the write closes all four. None needs
--   its own change.
--
-- NOT EXPLOITED: 0 rows in nonprofit_volunteers, 0 profiles typed 'volunteer'.
--
-- WHAT THIS DOES. Recreates the INSERT policy with one added conjunct,
--     coalesce(status, 'pending') in ('pending', 'requested')
-- keeping its name, command, PERMISSIVE and the PUBLIC role list verbatim.
-- 'requested' is admitted because the table's own comment defines it as the
-- volunteer-initiated state ("requested (volunteer initiated from map)"), and
-- like 'pending' nothing trusts it. coalesce keeps a NULL status out of the
-- trusted set even if NOT NULL is ever dropped.
--
-- WHAT THIS DOES NOT DO, and why.
--   * No column-level REVOKE on status. This policy is the only INSERT policy
--     and the assertion refuses to apply if a second one exists. A column
--     revoke would also turn team.ts inviteVolunteer's explicit
--     status: 'pending' into a permission error.
--   * UPDATE and DELETE are untouched. No browser role has an UPDATE or DELETE
--     policy on this table, so approval is service-role only today; a manager
--     UPDATE policy, when one is built, is unaffected by this change.
--   * No _norm copy exists for this table (rls:truth --norm-audit), so
--     recreating by name is effective. Assertion (a) re-checks it.
--
-- ASSERTION. The DO block raises, which aborts and rolls back this migration,
-- unless all of these hold at apply time:
--   (a) exactly one permissive policy covers INSERT for PUBLIC, anon or
--       authenticated, and it is this one;
--   (b) no permissive policy covers UPDATE for those roles, so a volunteer
--       cannot promote their own row after inserting it;
--   (c) acting as authenticated with a synthetic uid, RLS refuses (42501) an
--       insert of 'active' and of 'revoked', and admits 'pending', 'requested'
--       and an omitted status. An admitted probe then fails the nonprofit_id
--       and user_id foreign keys, and every probe ends in an exception, so no
--       probe row can survive.
-- It also WARNS, without failing, when active rows already exist: a row
-- self-activated before this policy stays active after it (proven in the
-- rolled-back apply). There were 0 on 2026-09-26.
--
-- Red tier: RLS gating workspace access and a financial write
-- (expense_requests). Lands and applies on Dishant's word only.

drop policy if exists "Users can request to volunteer" on public.nonprofit_volunteers;

create policy "Users can request to volunteer" on public.nonprofit_volunteers
  as permissive
  for insert
  to public
  with check (
    (user_id = (select auth.uid()))
    and (coalesce(status, 'pending') in ('pending', 'requested'))
  );

comment on policy "Users can request to volunteer" on public.nonprofit_volunteers is
  'Self-service volunteer request: own user_id only, and only in a request state (pending or requested). Active is written by a trusted writer. 20261004103744.';

do $$
declare
  browser_roles constant oid[] := array[0::oid, 'anon'::regrole::oid, 'authenticated'::regrole::oid];
  insert_policies text[];
  update_policies text[];
  probe_uid constant uuid := gen_random_uuid();
  probe_org constant text := 'rls-probe-' || gen_random_uuid()::text;
  prev_sub constant text := current_setting('request.jwt.claim.sub', true);
  prev_claims constant text := current_setting('request.jwt.claims', true);
  probe record;
  outcome text;
  failures text[] := '{}';
  active_rows bigint;
begin
  -- (a) the recreated policy is the only permissive INSERT door for browser roles.
  select coalesce(array_agg(p.polname::text order by p.polname), '{}')
    into insert_policies
    from pg_policy p
   where p.polrelid = 'public.nonprofit_volunteers'::regclass
     and p.polpermissive
     and p.polcmd in ('a', '*')
     and p.polroles && browser_roles;

  if insert_policies is distinct from array['Users can request to volunteer'] then
    raise exception 'volunteer_insert_pending: expected exactly one permissive INSERT policy for browser roles on public.nonprofit_volunteers, found %', insert_policies;
  end if;

  -- (b) no browser role may UPDATE, so no volunteer can promote their own row.
  select coalesce(array_agg(p.polname::text order by p.polname), '{}')
    into update_policies
    from pg_policy p
   where p.polrelid = 'public.nonprofit_volunteers'::regclass
     and p.polpermissive
     and p.polcmd in ('w', '*')
     and p.polroles && browser_roles;

  if cardinality(update_policies) > 0 then
    raise exception 'volunteer_insert_pending: browser-role UPDATE policy on public.nonprofit_volunteers (%). Prove a volunteer cannot set their own status before applying.', update_policies;
  end if;

  -- (c) behaviour, as the browser would reach it.
  perform set_config('request.jwt.claim.sub', probe_uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', probe_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;

  for probe in
    select *
      from (values ('active'::text, false), ('revoked', false), ('pending', true), ('requested', true), (null, true)) as v (status, admitted)
  loop
    begin
      if probe.status is null then
        insert into public.nonprofit_volunteers (nonprofit_id, user_id) values (probe_org, probe_uid);
      else
        insert into public.nonprofit_volunteers (nonprofit_id, user_id, status) values (probe_org, probe_uid, probe.status);
      end if;
      raise exception 'probe row written';
    exception
      when insufficient_privilege then
        outcome := 'refused';
      when foreign_key_violation or raise_exception then
        outcome := 'admitted';
    end;

    if (outcome = 'admitted') is distinct from probe.admitted then
      failures := failures || format('%s was %s', coalesce(probe.status, '(default)'), outcome);
    end if;
  end loop;

  reset role;
  perform set_config('request.jwt.claim.sub', coalesce(prev_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(prev_claims, ''), true);

  if cardinality(failures) > 0 then
    raise exception 'volunteer_insert_pending: RLS disagreed with the policy: %', failures;
  end if;

  -- (d) A row made active before this policy existed is not evicted by it.
  -- 0 active rows on 2026-09-26. Anything counted here needs a person to
  -- confirm a trusted writer made it; it does not block the fix.
  select count(*) into active_rows from public.nonprofit_volunteers where status = 'active';
  if active_rows > 0 then
    raise warning 'volunteer_insert_pending: % active nonprofit_volunteers row(s) predate this policy; confirm each was written by a trusted writer', active_rows;
  end if;
end;
$$;
