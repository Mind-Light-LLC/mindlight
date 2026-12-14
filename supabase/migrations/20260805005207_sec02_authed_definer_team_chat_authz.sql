-- 20260805005207_sec02_authed_definer_team_chat_authz.sql
--
-- Allocated by: npm run migrations:new -- sec02_authed_definer_team_chat_authz
--
-- SEC-02. Three team-chat SECURITY DEFINER functions are executable by
-- `authenticated`, are NOT executable by `anon`, and contain no authorization
-- check of any kind. Introspected on prod 2026-08-04:
--
--   public.ensure_default_channel(text, uuid)              acl: authenticated=X
--   public.get_or_create_dm_channel(text, uuid, uuid)      acl: authenticated=X
--   public.mark_channel_notifications_read(uuid, uuid)     acl: authenticated=X
--
-- "Authenticated" is not a trust boundary. Anyone can sign up, so the caller is
-- an arbitrary internet user with a session. Each of these three takes the
-- organisation id and/or the acting user id as a PARAMETER and trusts it, which
-- is the same shape that produced the 2026-07-31 findings.
--
-- What the definer bypass actually buys an attacker today, read off the live
-- policies rather than assumed:
--
--   team_channels INSERT       WITH CHECK (nonprofit_id IN (my teams)
--                                          AND created_by = auth.uid())
--   team_messages INSERT       WITH CHECK (nonprofit_id IN (my teams)
--                                          AND user_id = auth.uid())
--   chat_notifications UPDATE  USING and WITH CHECK (user_id = auth.uid())
--
-- Every one of those is the correct rule, and every one of them is bypassed,
-- because the functions run as `postgres`, for which pg_roles.rolbypassrls is
-- true. So any signed-up user can today:
--
--   * create a #general channel plus a system message inside ANY organisation,
--     attributed to ANY profile id, using a nonprofit id read off the public
--     discovery map;
--   * create a DM channel inside ANY organisation between ANY two profile ids;
--   * clear ANY other user's unread notification badges.
--
-- THE FIX, AND WHICH INPUT EACH PART VALIDATES.
--
--   1. `auth.uid()` becomes the only source of the acting user. `p_user_id` and
--      `p_user_a` are no longer trusted for identity. They stay in the
--      signature because src/types/supabase.ts and the three live call sites
--      pass them, and dropping them would force a types regeneration for no
--      security gain. Every live call site already passes the session's own id:
--        src/features/team/hooks/teamChatDataAccess.ts:8
--        src/features/team/hooks/useTeamChat.ts:53
--        src/features/team/hooks/useTeamChat.ts:311
--
--   2. `p_nonprofit_id` is validated against the caller's ACTIVE membership of
--      that organisation, read from public.nonprofit_team by auth.uid().
--
--   3. For a DM, the OTHER participant is validated the same way, so the
--      function can no longer attach an arbitrary profile id to an
--      organisation's channel list, nor be used to probe whether a given uuid
--      names a real profile.
--
-- WHY THE MEMBERSHIP TEST IS WRITTEN INLINE RATHER THAN VIA
-- public.check_nonprofit_access, WHICH IS THE HELPER THIS REPO'S SEC-02
-- DETECTOR LOOKS FOR. Introspected, not assumed. That helper weights exactly
-- four role names (owner 100, admin 80, editor 60, viewer 20) and sends
-- everything else to `ELSE 0`, so it returns false for any other role. The live
-- public.nonprofit_team is:
--
--   admin | active              4
--   executive_director | active 2
--   staff | active              1
--
-- Three of those seven active members score 0 and would fail even the 'viewer'
-- floor. Gating team chat on that helper would lock an executive director out
-- of their own organisation's chat. public.nonprofit_team_role_tier knows all
-- fourteen role names and is the repo's real role ladder, but chat membership
-- is not a ladder question: every active member of an organisation belongs in
-- its chat, whatever their title. So the correct predicate here is
-- role-agnostic membership, and it is written out in full. It still names
-- auth.uid(), which is what the detector is actually looking for.
--
-- The `nonprofits.owner_id` branch mirrors the fallback already live in
-- can_manage_org_sso and can_manage_nonprofit_team_role: an organisation's
-- owner may have no team row of their own, which is the state a freshly
-- created organisation is in. Zero live organisations are in that state today
-- (verified), so this branch is insurance rather than a behaviour change.
--
-- VERB COVERAGE, stated because this repo has already shipped a guard one verb
-- too narrow. These are functions, not policies, so there is one verb to cover:
-- EXECUTE. Every raise below sits before every INSERT and UPDATE the function
-- performs, and no branch reaches a write with the guard unevaluated.
--
-- COMPOSITION. This fix depends on no helper it cannot see. It reads
-- public.nonprofit_team and public.nonprofits directly, as the definer, so RLS
-- on those tables neither helps nor hinders it and is not part of the claim.
-- The one layer it does depend on is auth.uid() resolving from the verified JWT
-- rather than from anything caller-controlled, which is a Supabase platform
-- property, and the same property every RLS policy on this database already
-- rests on.
--
-- Not destructive: three CREATE OR REPLACE, no signature change, no data
-- touched, no grant changed. src/types/supabase.ts is unaffected.

-- ── ensure_default_channel ───────────────────────────────────────────────────
create or replace function public.ensure_default_channel(
  p_nonprofit_id text,
  p_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_channel_id uuid;
  v_uid uuid := auth.uid();
begin
  -- Fail closed on a session-less caller. Stated on its own line, not folded
  -- into the membership AND below: a null test that only runs as one conjunct
  -- of a larger condition is the SEC-04 defect, where a null user skips the
  -- guard entirely.
  if v_uid is null then
    raise exception 'ensure_default_channel: not signed in' using errcode = '28000';
  end if;

  -- The organisation is validated against the SESSION. p_nonprofit_id is an
  -- untrusted input from here on, and this is the only thing that makes it safe
  -- to use below.
  if not exists (
    select 1 from public.nonprofit_team nt
    where nt.nonprofit_id = p_nonprofit_id
      and nt.profile_id = v_uid
      and nt.status = 'active'
  ) and not exists (
    select 1 from public.nonprofits n
    where n.id = p_nonprofit_id and n.owner_id = v_uid
  ) then
    raise exception 'ensure_default_channel: not a member of this organisation'
      using errcode = '42501';
  end if;

  select id into v_channel_id
  from public.team_channels
  where nonprofit_id = p_nonprofit_id and name = 'general';

  if v_channel_id is null then
    -- created_by is the SESSION, not p_user_id. created_by is the exact column
    -- the team_channels INSERT policy checks, so writing auth.uid() here makes
    -- the definer path produce the same row the policy would have allowed.
    insert into public.team_channels (nonprofit_id, name, description, created_by, is_default)
    values (p_nonprofit_id, 'general', 'Organization-wide announcements & updates', v_uid, true)
    returning id into v_channel_id;

    insert into public.team_messages (channel_id, nonprofit_id, user_id, content, is_system)
    values (v_channel_id, p_nonprofit_id, v_uid,
            '👋 Welcome to your team chat! This is the #general channel, for org-wide updates and announcements.',
            true);
  end if;

  return v_channel_id;
end;
$function$;

comment on function public.ensure_default_channel(text, uuid) is
  'Creates the #general channel for an organisation the CALLER is an active member of. '
  'p_user_id is kept for call-site compatibility and is NOT trusted for identity: created_by '
  'is always auth.uid(). SEC-02.';

-- ── get_or_create_dm_channel ─────────────────────────────────────────────────
create or replace function public.get_or_create_dm_channel(
  p_nonprofit_id text,
  p_user_a uuid,
  p_user_b uuid
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_channel_id uuid;
  v_sorted_members uuid[];
  v_uid uuid := auth.uid();
  v_other uuid;
begin
  if v_uid is null then
    raise exception 'get_or_create_dm_channel: not signed in' using errcode = '28000';
  end if;

  if not exists (
    select 1 from public.nonprofit_team nt
    where nt.nonprofit_id = p_nonprofit_id
      and nt.profile_id = v_uid
      and nt.status = 'active'
  ) and not exists (
    select 1 from public.nonprofits n
    where n.id = p_nonprofit_id and n.owner_id = v_uid
  ) then
    raise exception 'get_or_create_dm_channel: not a member of this organisation'
      using errcode = '42501';
  end if;

  -- The caller is always one end of the conversation. Whichever parameter they
  -- put themselves in, the OTHER is the counterparty; a call naming two third
  -- parties is refused outright.
  if v_uid = p_user_a then
    v_other := p_user_b;
  elsif v_uid = p_user_b then
    v_other := p_user_a;
  else
    raise exception 'get_or_create_dm_channel: a direct message must include the caller'
      using errcode = '42501';
  end if;

  if v_other is null or v_other = v_uid then
    raise exception 'get_or_create_dm_channel: pick someone else to message'
      using errcode = '22023';
  end if;

  -- The counterparty must be an active member of the SAME organisation.
  if not exists (
    select 1 from public.nonprofit_team nt
    where nt.nonprofit_id = p_nonprofit_id
      and nt.profile_id = v_other
      and nt.status = 'active'
  ) then
    raise exception 'get_or_create_dm_channel: that person is not on this team'
      using errcode = '42501';
  end if;

  if v_uid < v_other then
    v_sorted_members := array[v_uid, v_other];
  else
    v_sorted_members := array[v_other, v_uid];
  end if;

  select id into v_channel_id
  from public.team_channels
  where nonprofit_id = p_nonprofit_id
    and is_dm = true
    and dm_members = v_sorted_members;

  if v_channel_id is null then
    -- The name is derived from the SORTED pair, so the same two people get the
    -- same channel name regardless of who opened it first. dm_members was
    -- already the lookup key, so this changes nothing about identity.
    insert into public.team_channels (
      nonprofit_id, name, description, created_by, is_default, is_dm, dm_members
    ) values (
      p_nonprofit_id,
      'dm-' || left(v_sorted_members[1]::text, 8) || '-' || left(v_sorted_members[2]::text, 8),
      'Direct message',
      v_uid,
      false,
      true,
      v_sorted_members
    )
    returning id into v_channel_id;
  end if;

  return v_channel_id;
end;
$function$;

comment on function public.get_or_create_dm_channel(text, uuid, uuid) is
  'Opens or returns a DM channel. Validates that the caller is an active member of '
  'p_nonprofit_id, that the caller is one of the two participants, and that the counterparty '
  'is an active member of the same organisation. Neither uuid parameter is trusted for '
  'identity. SEC-02.';

-- ── mark_channel_notifications_read ──────────────────────────────────────────
create or replace function public.mark_channel_notifications_read(
  p_channel_id uuid,
  p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'mark_channel_notifications_read: not signed in' using errcode = '28000';
  end if;

  -- p_user_id is IGNORED for the predicate. Only the session's own rows are
  -- ever touched, which is exactly what the chat_notifications UPDATE policy
  -- (USING and WITH CHECK both `user_id = auth.uid()`) says, and which the
  -- definer bypass was defeating. A caller passing someone else's id now gets a
  -- silent zero-row update rather than an error, which matches the
  -- fire-and-forget call site at src/features/team/hooks/useTeamChat.ts:53 that
  -- does not read the result.
  update public.chat_notifications
  set is_read = true
  where channel_id = p_channel_id
    and user_id = v_uid
    and is_read = false;
end;
$function$;

comment on function public.mark_channel_notifications_read(uuid, uuid) is
  'Marks the CALLER''S unread notifications in a channel as read. p_user_id is kept for '
  'call-site compatibility and is not trusted: the predicate uses auth.uid(). SEC-02.';

-- ── Post-apply verification (run these, do not assume) ───────────────────────
--
-- 1. All three now name an authorization helper, so SEC-02 stops counting them:
--      select p.proname
--        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public'
--         and p.proname in ('ensure_default_channel','get_or_create_dm_channel',
--                           'mark_channel_notifications_read')
--         and pg_get_functiondef(p.oid) !~* '(is_platform_admin|is_member_of_tenant|nonprofit_team_role_tier|check_nonprofit_access|auth\.uid)';
--    Expect 0 rows.
--
-- 2. Signatures unchanged, so no types regeneration is owed:
--      select p.proname || '(' || pg_catalog.oidvectortypes(p.proargtypes) || ') -> '
--             || pg_get_function_result(p.oid)
--        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public'
--         and p.proname in ('ensure_default_channel','get_or_create_dm_channel',
--                           'mark_channel_notifications_read');
--    Expect ensure_default_channel(text, uuid) -> uuid,
--           get_or_create_dm_channel(text, uuid, uuid) -> uuid,
--           mark_channel_notifications_read(uuid, uuid) -> void.
--
-- 3. Grants unchanged (authenticated yes, anon no):
--      select p.proname, has_function_privilege('anon', p.oid, 'EXECUTE') as anon,
--             has_function_privilege('authenticated', p.oid, 'EXECUTE') as authed
--        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public'
--         and p.proname in ('ensure_default_channel','get_or_create_dm_channel',
--                           'mark_channel_notifications_read');
--    Expect anon = f, authed = t for all three.
--
-- 4. Behavioural check, as a real signed-in user, and do the executive_director
--    one FIRST because that is the account the rejected helper would have
--    broken: open team chat for your own organisation (channels load, #general
--    is there), then open a DM with a teammate. Then call
--    ensure_default_channel with an organisation id you are not a member of; it
--    must raise 42501 and create nothing.
