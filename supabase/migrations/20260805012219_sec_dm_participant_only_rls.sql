-- 20260805012219_sec_dm_participant_only_rls.sql
--
-- Allocated by: npm run migrations:new -- sec_dm_participant_only_rls
--
-- EVERY ORG MEMBER CAN READ EVERY DIRECT MESSAGE.
--
-- Introspected on prod 2026-08-04. public.team_channels carries a DM flag and a
-- participant list, and NO policy on either chat table reads them:
--
--   team_channels.is_dm       boolean  default false
--   team_channels.dm_members  uuid[]   default '{}'
--
--   team_channels "Team members can view channels"  SELECT
--     USING (nonprofit_id IN (SELECT nonprofit_id FROM nonprofit_team
--                             WHERE profile_id = (SELECT auth.uid())))
--   team_messages "Team members can view messages"  SELECT
--     USING (nonprofit_id IN (SELECT nonprofit_id FROM nonprofit_team
--                             WHERE profile_id = (SELECT auth.uid())))
--
-- Both reduce to "is this row's organisation one of mine". Neither mentions
-- is_dm or dm_members. So any member of an organisation can read every private
-- conversation between any two of their colleagues, with a single unfiltered
-- PostgREST select. Live census the same day: 6 channels, 3 of them DMs, every
-- one with exactly 2 participants.
--
-- RLS is the whole boundary here, not one layer of several. Introspected: anon
-- and authenticated each hold SELECT, INSERT, UPDATE and DELETE on both
-- team_channels and team_messages, so there is no grant underneath these
-- policies that would deny what they permit.
--
-- HOW DM MEMBERSHIP IS ACTUALLY MODELLED, since the fix depends on it.
-- There is no join table. dm_members is a uuid[] on the channel row holding the
-- two participants SORTED ASCENDING, and the uuids are profiles.id values,
-- which is what auth.uid() returns. Proven off the live body of
-- public.get_or_create_dm_channel(text, uuid, uuid), which resolves the pair
-- against nonprofit_team.profile_id = auth.uid() and then writes
-- array[v_uid, v_other] in sorted order. They are NOT nonprofit_team.id row
-- ids, which is the trap this repo has hit before with assignee_id.
--
-- WHY EACH VERB IS OR IS NOT TOUCHED. A read-only fix here would be one verb
-- too narrow, a mistake this repo has already shipped twice, so every verb on
-- both tables is named below whether or not it changes.
--
--   team_channels SELECT   TIGHTENED. Non-DM rows stay org-visible; a DM row is
--                          visible only to a uuid in its dm_members.
--   team_channels INSERT   TIGHTENED. A row inserted with is_dm = true must
--                          name the creator among exactly two distinct
--                          participants. Without this a member can hand-craft a
--                          DM channel between two colleagues, which leaks
--                          nothing to the attacker but does materialise a
--                          forged conversation in both victims' sidebars:
--                          src/features/team/internal/components/chat/ChannelSidebar.tsx
--                          renders every is_dm row it can see as a DM with "the
--                          other member".
--   team_channels UPDATE   ALREADY DENIED, and deliberately left that way. The
--                          table has no permissive UPDATE policy at all, so RLS
--                          default-deny means nobody can rewrite dm_members to
--                          add themselves to an existing DM. This migration
--                          ASSERTS that absence at apply time rather than
--                          assuming it; adding an UPDATE policy here would open
--                          the exact hole the SELECT fix closes.
--   team_channels DELETE   UNCHANGED, and named as a known non-change: it stays
--                          (created_by = auth.uid() OR org owner/admin). An org
--                          owner or admin can therefore destroy a DM channel and
--                          the FK cascade takes its messages with it. That is a
--                          retention and offboarding power held by a named
--                          authority, not a way to READ a private conversation,
--                          so it is out of scope for a privacy fix. Written down
--                          so the next reader does not have to rediscover that
--                          it was considered.
--
--   team_messages SELECT   TIGHTENED. Same test, resolved through channel_id.
--   team_messages INSERT   TIGHTENED. This is the verb that makes the fix whole:
--                          without it a non-participant keeps the ability to
--                          POST into someone else's DM, which the old policy
--                          permitted outright.
--   team_messages UPDATE   TIGHTENED on BOTH sides. USING keeps the author test.
--                          WITH CHECK gains the participant test because the old
--                          WITH CHECK constrained only user_id: an author could
--                          UPDATE their own message's channel_id to a DM they
--                          are not in and inject content into a private thread
--                          without ever calling INSERT.
--   team_messages DELETE   UNCHANGED. It is already user_id = auth.uid(), and
--                          after this migration every message in a DM has an
--                          author who is a participant, so author-scoped is
--                          strictly narrower than participant-scoped. Adding the
--                          test would deny nothing that DELETE can reach.
--
-- OTHER READ PATHS, checked rather than assumed, because a policy is only as
-- good as the surfaces that route around it:
--   * No views select from either table (information_schema.views: 0 rows).
--   * chat_notifications FKs both tables but stores NO content, only ids, and
--     its SELECT is user_id = auth.uid(), so it reveals nothing to a
--     non-participant.
--   * team_channel_reads is user_id = auth.uid() FOR ALL and carries no content.
--   * The three SECURITY DEFINER functions that touch these tables
--     (ensure_default_channel, get_or_create_dm_channel,
--     provision_demo_workspace) were hardened on 2026-08-04 by 20260805005207
--     and 20260805005210; none of them returns message bodies.
--   * supabase/functions/outbox-dispatcher/lib/store.ts already refuses to post
--     into a DM: rows.filter((c) => c.is_dm !== true).
--
-- DATA SAFETY, measured on prod before writing this:
--   * 3 DM channels, every one with exactly 2 participants; 0 with a null or
--     empty dm_members. No live DM becomes unreadable.
--   * 0 messages in a DM channel whose author is outside dm_members, so no
--     existing row is orphaned by the new INSERT and UPDATE rules.
--   * All 3 DM channels have their creator inside dm_members.
--   * 3 non-DM channels, all with dm_members = '{}', so the non-DM branch keeps
--     them org-visible exactly as today.
--   * One dm_members entry does not resolve to a profiles row and is not an
--     active nonprofit_team member of that channel's org (channel 868251e0,
--     0 messages). That is pre-existing dangling data and is NOT repaired here:
--     the effect under the new policy is that the surviving participant still
--     reads their own DM and nobody else does, which is the correct outcome.
--
-- coalesce is used on both columns throughout because is_dm and dm_members are
-- both NULLABLE. A bare is_dm = false evaluates to NULL, not true, for a legacy
-- row with a null flag, and that row would silently vanish from every member's
-- channel list.
--
-- Not normalized: 20260803044000_normalize_permissive_policies.sql does not list
-- either table (their policies still carry the original prose names) and it is
-- one-shot DDL with no trigger, so nothing re-derives these policies later and
-- clobbers this fix.
--
-- ROLLBACK. Restores the exact live predicates introspected 2026-08-04:
--
--   begin;
--   drop policy if exists "Team members can view channels" on public.team_channels;
--   create policy "Team members can view channels" on public.team_channels
--     for select using (nonprofit_id in (
--       select nonprofit_team.nonprofit_id from public.nonprofit_team
--       where nonprofit_team.profile_id = (select auth.uid())));
--
--   drop policy if exists "Team members can create channels" on public.team_channels;
--   create policy "Team members can create channels" on public.team_channels
--     for insert with check (nonprofit_id in (
--       select nonprofit_team.nonprofit_id from public.nonprofit_team
--       where nonprofit_team.profile_id = (select auth.uid()))
--       and created_by = (select auth.uid()));
--
--   drop policy if exists "Team members can view messages" on public.team_messages;
--   create policy "Team members can view messages" on public.team_messages
--     for select using (nonprofit_id in (
--       select nonprofit_team.nonprofit_id from public.nonprofit_team
--       where nonprofit_team.profile_id = (select auth.uid())));
--
--   drop policy if exists "Team members can send messages" on public.team_messages;
--   create policy "Team members can send messages" on public.team_messages
--     for insert with check (nonprofit_id in (
--       select nonprofit_team.nonprofit_id from public.nonprofit_team
--       where nonprofit_team.profile_id = (select auth.uid()))
--       and user_id = (select auth.uid()));
--
--   drop policy if exists "Users can edit own messages" on public.team_messages;
--   create policy "Users can edit own messages" on public.team_messages
--     for update using (user_id = (select auth.uid()))
--     with check (user_id = (select auth.uid()));
--   commit;
--
-- POST-APPLY CHECKS: at the foot of this file.

begin;

-- ---------------------------------------------------------------------------
-- Guard. This migration's whole argument for not adding an UPDATE policy on
-- team_channels is that there is not one. Prove it at apply time rather than
-- trusting the 2026-08-04 introspection to still hold: an UPDATE policy
-- appearing later would let a member write themselves into dm_members and walk
-- straight through the SELECT fix below.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from pg_policy pol
    join pg_class c on c.oid = pol.polrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'team_channels'
      and pol.polcmd in ('w', '*')   -- UPDATE, or ALL
  ) then
    raise exception
      'team_channels has gained an UPDATE or ALL policy since 2026-08-04; dm_members is no longer immutable and this migration must be re-reasoned before it is applied';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- team_channels SELECT: a DM is visible only to its participants.
-- ---------------------------------------------------------------------------
drop policy if exists "Team members can view channels" on public.team_channels;

create policy "Team members can view channels"
  on public.team_channels
  for select
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
    and (
      coalesce(is_dm, false) = false
      or (select auth.uid()) = any (coalesce(dm_members, '{}'::uuid[]))
    )
  );

comment on policy "Team members can view channels" on public.team_channels is
  'Org membership admits non-DM channels. A DM row (is_dm true) additionally requires the reader to appear in dm_members, which holds profiles.id values, so a private conversation is readable only by its two participants.';

-- ---------------------------------------------------------------------------
-- team_channels INSERT: a hand-crafted DM must include its creator.
-- ---------------------------------------------------------------------------
drop policy if exists "Team members can create channels" on public.team_channels;

create policy "Team members can create channels"
  on public.team_channels
  for insert
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
    and created_by = (select auth.uid())
    and (
      coalesce(is_dm, false) = false
      or (
        (select auth.uid()) = any (coalesce(dm_members, '{}'::uuid[]))
        and array_length(dm_members, 1) = 2
        and dm_members[1] <> dm_members[2]
      )
    )
  );

comment on policy "Team members can create channels" on public.team_channels is
  'Unchanged for normal channels. A row inserted with is_dm true must name the creator among exactly two distinct participants, so a member cannot forge a direct message between two colleagues. The supported path remains get_or_create_dm_channel.';

-- ---------------------------------------------------------------------------
-- team_messages SELECT: messages inherit their channel's audience.
--
-- EXISTS rather than NOT EXISTS so the rule fails CLOSED: a message whose
-- channel row cannot be resolved is denied rather than allowed. The FK
-- team_messages_channel_id_fkey (ON DELETE CASCADE) means that should not
-- happen, which is the point of choosing the form that is safe if it does.
-- ---------------------------------------------------------------------------
drop policy if exists "Team members can view messages" on public.team_messages;

create policy "Team members can view messages"
  on public.team_messages
  for select
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
    and exists (
      select 1
      from public.team_channels c
      where c.id = team_messages.channel_id
        and (
          coalesce(c.is_dm, false) = false
          or (select auth.uid()) = any (coalesce(c.dm_members, '{}'::uuid[]))
        )
    )
  );

comment on policy "Team members can view messages" on public.team_messages is
  'Org membership plus the channel test. Written as EXISTS so an unresolvable channel denies rather than admits.';

-- ---------------------------------------------------------------------------
-- team_messages INSERT: you may not post into someone else's DM.
-- ---------------------------------------------------------------------------
drop policy if exists "Team members can send messages" on public.team_messages;

create policy "Team members can send messages"
  on public.team_messages
  for insert
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id
      from public.nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
    and user_id = (select auth.uid())
    and exists (
      select 1
      from public.team_channels c
      where c.id = team_messages.channel_id
        and (
          coalesce(c.is_dm, false) = false
          or (select auth.uid()) = any (coalesce(c.dm_members, '{}'::uuid[]))
        )
    )
  );

comment on policy "Team members can send messages" on public.team_messages is
  'The write half of DM privacy. The previous rule authorised any org member to insert into any channel id, including a DM between two colleagues.';

-- ---------------------------------------------------------------------------
-- team_messages UPDATE: an edit may not move a message into a DM.
-- ---------------------------------------------------------------------------
drop policy if exists "Users can edit own messages" on public.team_messages;

create policy "Users can edit own messages"
  on public.team_messages
  for update
  using (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.team_channels c
      where c.id = team_messages.channel_id
        and (
          coalesce(c.is_dm, false) = false
          or (select auth.uid()) = any (coalesce(c.dm_members, '{}'::uuid[]))
        )
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.team_channels c
      where c.id = team_messages.channel_id
        and (
          coalesce(c.is_dm, false) = false
          or (select auth.uid()) = any (coalesce(c.dm_members, '{}'::uuid[]))
        )
    )
  );

comment on policy "Users can edit own messages" on public.team_messages is
  'Author test on both sides, plus the channel test on both sides. WITH CHECK carries it because the old rule constrained only user_id, so an author could retarget channel_id at a DM they are not in.';

commit;

-- ---------------------------------------------------------------------------
-- POST-APPLY CHECKS. Run these against prod after applying. Expected results
-- are stated inline; anything else means the apply did not take.
--
-- 1. All five predicates mention dm_members. Expect 5 rows, covers_dm true on
--    every one.
--
--    select p.tablename, p.policyname, p.cmd,
--           (coalesce(pg_get_expr(pol.polqual, pol.polrelid), '') ||
--            coalesce(pg_get_expr(pol.polwithcheck, pol.polrelid), ''))
--             like '%dm_members%' as covers_dm
--    from pg_policies p
--    join pg_class c on c.relname = p.tablename
--    join pg_namespace n on n.oid = c.relnamespace and n.nspname = p.schemaname
--    join pg_policy pol on pol.polname = p.policyname and pol.polrelid = c.oid
--    where p.schemaname = 'public'
--      and p.tablename in ('team_channels', 'team_messages')
--      and p.policyname in ('Team members can view channels',
--                           'Team members can create channels',
--                           'Team members can view messages',
--                           'Team members can send messages',
--                           'Users can edit own messages');
--
-- 2. team_channels still has NO update policy. Expect 0.
--
--    select count(*) from pg_policy pol
--    join pg_class c on c.oid = pol.polrelid
--    join pg_namespace n on n.oid = c.relnamespace
--    where n.nspname = 'public' and c.relname = 'team_channels'
--      and pol.polcmd in ('w', '*');
--
-- 3. No live DM lost its audience. Expect 0.
--
--    select count(*) from public.team_channels
--    where is_dm is true and coalesce(array_length(dm_members, 1), 0) <> 2;
--
-- 4. Behavioural, inside a transaction you ROLL BACK: a non-participant member
--    of the same org must read 0 rows of a DM and 0 of its messages, and be
--    refused an insert into it; a participant must read 1 and all of them. The
--    rehearsal used to prove this migration before it was committed is
--    scripts/tools/security/dm_privacy_probe.sql.
-- ---------------------------------------------------------------------------
