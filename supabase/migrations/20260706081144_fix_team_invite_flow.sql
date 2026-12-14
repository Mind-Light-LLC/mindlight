-- 20260706120000_fix_team_invite_flow.sql
-- Repairs the team-invitation pipeline end to end (diagnosed 2026-07-06).
--
-- 1) SELECT policy on nonprofit_invitations queried auth.users, which the
--    authenticated role cannot read (42501 "permission denied for table
--    users"). Because the client inserts with RETURNING, EVERY invitation
--    insert aborted - zero invitations have ever been created. The invitee
--    check now reads the JWT email claim instead.
-- 2) Invite authorization ("add" privileges): tier <= 1 roles (founder,
--    owner, executive_director, board_chair, admin) can invite same-tier or
--    below by default. Members below tier 1 can be EXTENDED the invite
--    privilege by granting 'feature:team_management' in
--    nonprofit_team.capabilities (Team > Settings), letting them invite
--    strictly below their own tier. Previously the capability was required
--    for everyone but never seeded, and the strict tier check blocked admins
--    from inviting admins/board members.
-- 3) 'board_member' (offered in the invite modal) was unmapped in
--    nonprofit_team_role_tier and fell to ELSE 1; it is now explicit tier 1.
-- 4) Member MANAGEMENT (update/delete of nonprofit_team rows) stays strict:
--    tier <= 1 AND strictly-below-target only - the settings extension grants
--    invite rights, not roster-management rights. Also adds a founder
--    fallback (nonprofits.owner_id) so org creators without a team row can
--    invite and manage.
-- 5) Acceptance was RLS-impossible: can_manage_nonprofit_team_member returns
--    false for self, so an invitee could never insert their own
--    nonprofit_team row. accept_team_invitation() (SECURITY DEFINER) now
--    performs the whole acceptance atomically: token+email+expiry validation,
--    team-row upsert with role-template capabilities, invitation ->
--    'accepted', and a correctly-shaped audit_logs row.
-- 6) UNIQUE(nonprofit_id, email) was status-blind: a revoked/expired/accepted
--    invitation permanently blocked re-inviting that address. Replaced with a
--    partial unique index on pending invitations, plus a BEFORE INSERT
--    trigger that flips stale pending rows to 'expired' so re-invites of
--    lapsed invitations succeed while duplicate LIVE invites still 23505.

-- -- 1. Invitee visibility without auth.users -----------------------------

drop policy "Invitations are viewable by assigned emails or users with capab"
  on public.nonprofit_invitations;

create policy "Invitations are viewable by assigned emails or users with capab"
  on public.nonprofit_invitations for select using (
    lower(email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
    or invited_by = (select auth.uid())
    or nonprofit_id in (
      select nt.nonprofit_id from public.nonprofit_team nt
      where nt.profile_id = (select auth.uid())
        and coalesce(nt.status, 'active') = 'active'
    )
  );

-- -- 2. Role tier map: board_member is governance tier 1 ------------------

create or replace function public.nonprofit_team_role_tier(input_role text)
returns integer
language sql
immutable
set search_path to 'public', 'pg_temp'
as $$
  select case lower(coalesce(input_role, ''))
    when 'founder' then 0 when 'owner' then 0 when 'executive_director' then 0 when 'board_chair' then 0
    when 'admin' then 1 when 'board_member' then 1
    when 'director' then 2 when 'development_director' then 2 when 'program_director' then 2 when 'finance' then 2 when 'operations' then 2
    when 'manager' then 3
    when 'staff' then 4 when 'member' then 4
    when 'volunteer' then 5
    when 'intern' then 6
    else 1 end;
$$;

-- -- 3. Invite ("add") gate ------------------------------------------------

create or replace function public.can_manage_nonprofit_team_role(target_nonprofit_id text, target_role text)
returns boolean
language plpgsql
stable security definer
set search_path to 'public'
as $$
declare
  actor_tier integer;
  actor_capabilities text[];
  target_tier integer;
begin
  if auth.uid() is null then return false; end if;
  if public.is_admin() then return true; end if;

  select public.nonprofit_team_role_tier(nt.role), coalesce(nt.capabilities, array[]::text[])
    into actor_tier, actor_capabilities
  from public.nonprofit_team nt
  where nt.nonprofit_id = target_nonprofit_id
    and nt.profile_id = auth.uid()
    and nt.status = 'active'
  order by nt.joined_at asc nulls last
  limit 1;

  -- Org creators without a team row act as tier 0 (founder fallback).
  if actor_tier is null and exists (
    select 1 from public.nonprofits n
    where n.id = target_nonprofit_id and n.owner_id = auth.uid()
  ) then
    actor_tier := 0;
    actor_capabilities := array[]::text[];
  end if;

  if actor_tier is null then return false; end if;

  target_tier := public.nonprofit_team_role_tier(target_role);

  -- Leadership (tier <= 1) invites same-tier or below by default.
  if actor_tier <= 1 then
    return target_tier >= actor_tier;
  end if;

  -- Extended privilege: settings-granted members invite strictly below them.
  return 'feature:team_management' = any(actor_capabilities)
    and target_tier > actor_tier;
end;
$$;

-- -- 4. Member management stays strict (no capability extension) ----------

create or replace function public.can_manage_nonprofit_team_member(target_nonprofit_id text, target_profile_id uuid, target_role text default null::text)
returns boolean
language plpgsql
stable security definer
set search_path to 'public'
as $$
declare
  actor_tier integer;
  existing_target_role text;
  target_tier integer;
begin
  if auth.uid() is null then return false; end if;
  if target_profile_id = auth.uid() then return false; end if;
  if public.is_admin() then return true; end if;

  select public.nonprofit_team_role_tier(nt.role)
    into actor_tier
  from public.nonprofit_team nt
  where nt.nonprofit_id = target_nonprofit_id
    and nt.profile_id = auth.uid()
    and nt.status = 'active'
  order by nt.joined_at asc nulls last
  limit 1;

  if actor_tier is null and exists (
    select 1 from public.nonprofits n
    where n.id = target_nonprofit_id and n.owner_id = auth.uid()
  ) then
    actor_tier := 0;
  end if;

  if actor_tier is null or actor_tier > 1 then return false; end if;

  select nt.role into existing_target_role
  from public.nonprofit_team nt
  where nt.nonprofit_id = target_nonprofit_id and nt.profile_id = target_profile_id
  order by nt.joined_at asc nulls last
  limit 1;

  target_tier := public.nonprofit_team_role_tier(coalesce(target_role, existing_target_role));
  return actor_tier < target_tier;
end;
$$;

-- -- 5. Acceptance RPC -----------------------------------------------------

-- Default workspace capabilities per role. Mirrors the send-team-invitation
-- edge function's ROLE_TEMPLATES with one deliberate difference:
-- 'feature:team_management' is seeded ONLY for tier <= 1 roles - for everyone
-- else invite rights are an explicit settings grant, not a default.
create or replace function public.nonprofit_team_default_capabilities(input_role text)
returns text[]
language sql
immutable
set search_path to 'public', 'pg_temp'
as $$
  select case
    when public.nonprofit_team_role_tier(input_role) <= 1 then array[
      'feature:core_dashboard','feature:impact_crm','feature:volunteer_management',
      'feature:phil_ai','feature:impact_reporting','feature:grant_orchestrator',
      'feature:team_management','feature:campaign_manager','feature:video_portal',
      'feature:financial_command_center','feature:discovery_map','feature:settings_admin']
    when public.nonprofit_team_role_tier(input_role) <= 3 then array[
      'feature:core_dashboard','feature:impact_crm','feature:volunteer_management',
      'feature:phil_ai','feature:impact_reporting','feature:grant_orchestrator',
      'feature:campaign_manager','feature:video_portal']
    when public.nonprofit_team_role_tier(input_role) <= 4 then array[
      'feature:core_dashboard','feature:impact_crm','feature:volunteer_management',
      'feature:phil_ai','feature:impact_reporting']
    else array['feature:core_dashboard']
  end;
$$;

create or replace function public.accept_team_invitation(p_token text, p_job_title text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_inv public.nonprofit_invitations%rowtype;
  v_member_id uuid;
  v_caps text[];
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_inv
  from public.nonprofit_invitations
  where token = p_token and status = 'pending' and expires_at > now()
  for update;

  if not found then
    raise exception 'Invitation not found, expired, or already used' using errcode = 'P0002';
  end if;

  if v_email = '' or lower(v_inv.email) <> v_email then
    raise exception 'This invitation was sent to a different email address' using errcode = '42501';
  end if;

  v_caps := public.nonprofit_team_default_capabilities(v_inv.role);

  select id into v_member_id
  from public.nonprofit_team
  where nonprofit_id = v_inv.nonprofit_id and profile_id = v_uid
  order by joined_at asc nulls last
  limit 1;

  if v_member_id is null then
    insert into public.nonprofit_team
      (nonprofit_id, profile_id, role, job_title, proposed_position, capabilities, status)
    values
      (v_inv.nonprofit_id, v_uid, v_inv.role, p_job_title, v_inv.proposed_position, v_caps, 'active')
    returning id into v_member_id;
  else
    update public.nonprofit_team nt
    set role = v_inv.role,
        status = 'active',
        job_title = coalesce(p_job_title, nt.job_title),
        capabilities = (
          select array(select distinct cap from unnest(coalesce(nt.capabilities, array[]::text[]) || v_caps) as cap)
        )
    where nt.id = v_member_id;
  end if;

  update public.nonprofit_invitations
  set status = 'accepted', accepted_at = now()
  where id = v_inv.id;

  insert into public.audit_logs (user_id, nonprofit_id, action, status, metadata)
  values (v_uid, v_inv.nonprofit_id, 'JOIN_NONPROFIT', 'success',
          jsonb_build_object('invitation_id', v_inv.id, 'role', v_inv.role,
                             'job_title', p_job_title, 'proposed_position', v_inv.proposed_position));

  return jsonb_build_object(
    'team_member_id', v_member_id,
    'nonprofit_id', v_inv.nonprofit_id,
    'role', v_inv.role
  );
end;
$$;

revoke all on function public.accept_team_invitation(text, text) from public, anon;
grant execute on function public.accept_team_invitation(text, text) to authenticated, service_role;
revoke all on function public.nonprofit_team_default_capabilities(text) from public, anon;
grant execute on function public.nonprofit_team_default_capabilities(text) to authenticated, service_role;

-- -- 6. Re-invites: uniqueness only among LIVE pending invitations ---------

alter table public.nonprofit_invitations
  drop constraint nonprofit_invitations_nonprofit_id_email_key;

create unique index nonprofit_invitations_pending_email_ux
  on public.nonprofit_invitations (nonprofit_id, lower(email))
  where status = 'pending';

-- Lapsed pending invites flip to 'expired' when the same address is
-- re-invited, so the partial unique index only blocks LIVE duplicates.
create or replace function public.expire_stale_pending_invitations()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  update public.nonprofit_invitations
  set status = 'expired'
  where nonprofit_id = new.nonprofit_id
    and lower(email) = lower(new.email)
    and status = 'pending'
    and expires_at <= now();
  return new;
end;
$$;

drop trigger if exists tr_expire_stale_pending_invitations on public.nonprofit_invitations;
create trigger tr_expire_stale_pending_invitations
  before insert on public.nonprofit_invitations
  for each row
  execute function public.expire_stale_pending_invitations();
