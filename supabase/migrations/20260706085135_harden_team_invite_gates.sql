-- 20260706085135_harden_team_invite_gates.sql
-- Hardening pass from adversarial review of the invite-flow fix
-- (20260706081144). Four changes:
-- 1) nonprofit_team_role_tier ELSE arm fails closed (99) instead of open
--    (tier 1 leadership) for NULL/unknown role strings. Verified live data:
--    all existing nonprofit_team.role values are mapped.
-- 2) accept_team_invitation: refuses self-sent invitations (an inviter could
--    otherwise re-grant themselves pruned capabilities via the role
--    template), never demotes an ACTIVE member's role or resurrects pruned
--    capabilities via a same-or-lower invitation (invitation-based demotion
--    of the org owner), and falls back to profiles.email when the JWT
--    carries no email claim (phone/SSO signups).
-- 3) Invitation SELECT policy arm 3 scoped to actors who pass the invite
--    gate for that row's role, so invitation tokens (the accept credential)
--    are no longer readable by every active member of the org.
-- 4) All SECURITY DEFINER plpgsql functions pin search_path to
--    public,pg_temp (temp-schema shadowing hygiene).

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
    else 99 end;
$$;

create or replace function public.can_manage_nonprofit_team_role(target_nonprofit_id text, target_role text)
returns boolean
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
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

  if actor_tier is null and exists (
    select 1 from public.nonprofits n
    where n.id = target_nonprofit_id and n.owner_id = auth.uid()
  ) then
    actor_tier := 0;
    actor_capabilities := array[]::text[];
  end if;

  if actor_tier is null then return false; end if;

  target_tier := public.nonprofit_team_role_tier(target_role);

  if actor_tier <= 1 then
    return target_tier >= actor_tier;
  end if;

  return 'feature:team_management' = any(actor_capabilities)
    and target_tier > actor_tier;
end;
$$;

create or replace function public.can_manage_nonprofit_team_member(target_nonprofit_id text, target_profile_id uuid, target_role text default null::text)
returns boolean
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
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

create or replace function public.accept_team_invitation(p_token text, p_job_title text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_inv public.nonprofit_invitations%rowtype;
  v_member_id uuid;
  v_existing_role text;
  v_existing_status text;
  v_caps text[];
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  -- Phone/SSO sessions may carry no email claim; fall back to profile email.
  if v_email = '' then
    select lower(coalesce(p.email, '')) into v_email
    from public.profiles p where p.id = v_uid;
    v_email := coalesce(v_email, '');
  end if;

  select * into v_inv
  from public.nonprofit_invitations
  where token = p_token and status = 'pending' and expires_at > now()
  for update;

  if not found then
    raise exception 'Invitation not found, expired, or already used' using errcode = 'P0002';
  end if;

  -- An inviter accepting their own invitation could re-grant themselves
  -- pruned capabilities via the role template; refuse outright.
  if v_inv.invited_by = v_uid then
    raise exception 'You cannot accept an invitation you sent yourself' using errcode = '42501';
  end if;

  if v_email = '' or lower(v_inv.email) <> v_email then
    raise exception 'This invitation was sent to a different email address' using errcode = '42501';
  end if;

  v_caps := public.nonprofit_team_default_capabilities(v_inv.role);

  select id, role, status into v_member_id, v_existing_role, v_existing_status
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
  elsif coalesce(v_existing_status, '') <> 'active' then
    -- Reactivation: the invitation decides the role and capability floor.
    update public.nonprofit_team nt
    set role = v_inv.role,
        status = 'active',
        job_title = coalesce(p_job_title, nt.job_title),
        capabilities = (
          select array(select distinct cap from unnest(coalesce(nt.capabilities, array[]::text[]) || v_caps) as cap)
        )
    where nt.id = v_member_id;
  elsif public.nonprofit_team_role_tier(v_inv.role) < public.nonprofit_team_role_tier(v_existing_role) then
    -- Promotion: raise the role and union in the higher template.
    update public.nonprofit_team nt
    set role = v_inv.role,
        job_title = coalesce(p_job_title, nt.job_title),
        capabilities = (
          select array(select distinct cap from unnest(coalesce(nt.capabilities, array[]::text[]) || v_caps) as cap)
        )
    where nt.id = v_member_id;
  else
    -- Same-or-lower invitation for an ACTIVE member must never demote the
    -- role or resurrect pruned capabilities.
    update public.nonprofit_team nt
    set job_title = coalesce(p_job_title, nt.job_title)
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

create or replace function public.expire_stale_pending_invitations()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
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

drop policy "Invitations are viewable by assigned emails or users with capab"
  on public.nonprofit_invitations;

create policy "Invitations are viewable by assigned emails or users with capab"
  on public.nonprofit_invitations for select using (
    lower(email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
    or invited_by = (select auth.uid())
    or public.can_manage_nonprofit_team_role(nonprofit_id, role)
  );
