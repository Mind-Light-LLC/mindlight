-- 20260706081339_fix_team_invite_flow_owner_fallback.sql
-- Corrective for 20260706081144: the founder fallback referenced
-- nonprofits.created_by, which does not exist; the real column is
-- nonprofits.owner_id. Recreates both gate functions with the correct
-- column. (The 20260706081144 file in this repo is already written with
-- owner_id, so a fresh replay makes this a no-op; this file exists so the
-- local history matches the versions recorded on the remote.)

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
