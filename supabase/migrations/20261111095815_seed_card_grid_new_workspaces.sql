-- 20261111095815_seed_card_grid_new_workspaces.sql
--
-- Allocated by: npm run migrations:new -- seed_card_grid_new_workspaces (live ledger consulted).
--
-- WHY. Dishant authorized default rollout of the five workspace card-grid surfaces
-- (finances.card_grid, grants.card_grid, donors.card_grid, programs.card_grid, home.card_grid)
-- for every newly created nonprofit and every new account claiming an unclaimed directory
-- nonprofit, while keeping the 224,982 unclaimed directory rows unseeded and leaving
-- pre-existing staffed organizations under explicit operator flag control.
--
-- WHAT THIS ADDS (additive only):
--   _internal.workspace_has_other_human_seat(text, uuid)
--   _internal.seed_card_grid_for_workspace(text, uuid, text)
--   _internal.seed_card_grid_on_nonprofit_change() + trigger nonprofits_seed_card_grid_flags
--   _internal.seed_card_grid_on_admin_seat()       + trigger nonprofit_admins_seed_card_grid_flags
--   _internal.seed_card_grid_on_team_seat()        + trigger nonprofit_team_seed_card_grid_flags
--
-- SECURITY. Every function lives in _internal, runs SECURITY DEFINER with set search_path = '',
-- and revokes ALL from PUBLIC, anon, authenticated, and service_role. Client and Edge roles
-- gain zero direct write entry points; writes happen only from row transitions on
-- public.nonprofits, public.nonprofit_admins, and public.nonprofit_team, and every inserted
-- flag row still fires org_feature_flags_audit (public.fn_audit_log_slim()).

create or replace function _internal.workspace_has_other_human_seat(
  p_nonprofit_id text,
  p_actor uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select
    exists (
      select 1
        from public.nonprofits n
       where n.id = p_nonprofit_id
         and n.owner_id is not null
         and (p_actor is null or n.owner_id <> p_actor)
    )
    or exists (
      select 1
        from public.nonprofit_admins na
       where na.nonprofit_id = p_nonprofit_id
         and na.status = 'active'
         and na.user_id is not null
         and (p_actor is null or na.user_id <> p_actor)
    )
    or exists (
      select 1
        from public.nonprofit_team nt
       where nt.nonprofit_id = p_nonprofit_id
         and nt.status = 'active'
         and nt.profile_id is not null
         and (p_actor is null or nt.profile_id <> p_actor)
    );
$function$;

revoke all on function _internal.workspace_has_other_human_seat(text, uuid) from public;
revoke all on function _internal.workspace_has_other_human_seat(text, uuid) from anon;
revoke all on function _internal.workspace_has_other_human_seat(text, uuid) from authenticated;
revoke all on function _internal.workspace_has_other_human_seat(text, uuid) from service_role;

create or replace function _internal.seed_card_grid_for_workspace(
  p_nonprofit_id text,
  p_actor uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid;
begin
  if p_nonprofit_id is null or not exists (
    select 1 from public.nonprofits n where n.id = p_nonprofit_id
  ) then
    return;
  end if;

  if p_actor is not null and exists (
    select 1 from auth.users u where u.id = p_actor
  ) then
    v_actor := p_actor;
  else
    v_actor := null;
  end if;

  insert into public.org_feature_flags (
    nonprofit_id,
    flag_key,
    enabled,
    reason,
    updated_by
  )
  select
    p_nonprofit_id,
    k.flag_key,
    true,
    p_reason,
    v_actor
  from unnest(array[
    'finances.card_grid',
    'grants.card_grid',
    'donors.card_grid',
    'programs.card_grid',
    'home.card_grid'
  ]::text[]) as k(flag_key)
  on conflict (nonprofit_id, flag_key) where deleted_at is null
  do nothing;
end;
$function$;

revoke all on function _internal.seed_card_grid_for_workspace(text, uuid, text) from public;
revoke all on function _internal.seed_card_grid_for_workspace(text, uuid, text) from anon;
revoke all on function _internal.seed_card_grid_for_workspace(text, uuid, text) from authenticated;
revoke all on function _internal.seed_card_grid_for_workspace(text, uuid, text) from service_role;

create or replace function _internal.seed_card_grid_on_nonprofit_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    perform _internal.seed_card_grid_for_workspace(
      new.id,
      new.owner_id,
      'Default card-grid rollout for newly created nonprofit workspace'
    );
  elsif tg_op = 'UPDATE' and old.owner_id is null then
    if not _internal.workspace_has_other_human_seat(new.id, new.owner_id) then
      perform _internal.seed_card_grid_for_workspace(
        new.id,
        new.owner_id,
        'Default card-grid rollout for newly claimed nonprofit workspace'
      );
    end if;
  end if;
  return new;
end;
$function$;

revoke all on function _internal.seed_card_grid_on_nonprofit_change() from public;
revoke all on function _internal.seed_card_grid_on_nonprofit_change() from anon;
revoke all on function _internal.seed_card_grid_on_nonprofit_change() from authenticated;
revoke all on function _internal.seed_card_grid_on_nonprofit_change() from service_role;

create or replace function _internal.seed_card_grid_on_admin_seat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if (tg_op = 'INSERT' or old.status is distinct from 'active')
     and not _internal.workspace_has_other_human_seat(new.nonprofit_id, new.user_id)
  then
    perform _internal.seed_card_grid_for_workspace(
      new.nonprofit_id,
      new.user_id,
      'Default card-grid rollout for first active workspace admin account'
    );
  end if;
  return new;
end;
$function$;

revoke all on function _internal.seed_card_grid_on_admin_seat() from public;
revoke all on function _internal.seed_card_grid_on_admin_seat() from anon;
revoke all on function _internal.seed_card_grid_on_admin_seat() from authenticated;
revoke all on function _internal.seed_card_grid_on_admin_seat() from service_role;

create or replace function _internal.seed_card_grid_on_team_seat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if (
    tg_op = 'INSERT'
    or old.status is distinct from 'active'
    or old.profile_id is distinct from new.profile_id
  ) and not _internal.workspace_has_other_human_seat(new.nonprofit_id, new.profile_id)
  then
    perform _internal.seed_card_grid_for_workspace(
      new.nonprofit_id,
      new.profile_id,
      'Default card-grid rollout for first active workspace account'
    );
  end if;
  return new;
end;
$function$;

revoke all on function _internal.seed_card_grid_on_team_seat() from public;
revoke all on function _internal.seed_card_grid_on_team_seat() from anon;
revoke all on function _internal.seed_card_grid_on_team_seat() from authenticated;
revoke all on function _internal.seed_card_grid_on_team_seat() from service_role;

drop trigger if exists nonprofits_seed_card_grid_flags on public.nonprofits;
create trigger nonprofits_seed_card_grid_flags
  after insert or update of owner_id on public.nonprofits
  for each row
  when (new.owner_id is not null)
  execute function _internal.seed_card_grid_on_nonprofit_change();

drop trigger if exists nonprofit_admins_seed_card_grid_flags on public.nonprofit_admins;
create trigger nonprofit_admins_seed_card_grid_flags
  after insert or update of status on public.nonprofit_admins
  for each row
  when (new.status = 'active' and new.user_id is not null)
  execute function _internal.seed_card_grid_on_admin_seat();

drop trigger if exists nonprofit_team_seed_card_grid_flags on public.nonprofit_team;
create trigger nonprofit_team_seed_card_grid_flags
  after insert or update of status, profile_id on public.nonprofit_team
  for each row
  when (new.status = 'active' and new.profile_id is not null)
  execute function _internal.seed_card_grid_on_team_seat();

do $$
declare
  v_fn text;
  v_role text;
  v_trig text;
begin
  foreach v_fn in array array[
    '_internal.workspace_has_other_human_seat(text, uuid)',
    '_internal.seed_card_grid_for_workspace(text, uuid, text)',
    '_internal.seed_card_grid_on_nonprofit_change()',
    '_internal.seed_card_grid_on_admin_seat()',
    '_internal.seed_card_grid_on_team_seat()'
  ] loop
    foreach v_role in array array['anon', 'authenticated', 'service_role'] loop
      if has_function_privilege(v_role, v_fn, 'EXECUTE') then
        raise exception 'seed_card_grid_new_workspaces: % holds EXECUTE on %', v_role, v_fn;
      end if;
    end loop;
    if exists (
      select 1
        from pg_proc p
        cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
       where p.oid = v_fn::regprocedure
         and a.grantee = 0
    ) then
      raise exception 'seed_card_grid_new_workspaces: PUBLIC holds privilege on %', v_fn;
    end if;
  end loop;

  foreach v_trig in array array[
    'nonprofits_seed_card_grid_flags',
    'nonprofit_admins_seed_card_grid_flags',
    'nonprofit_team_seed_card_grid_flags'
  ] loop
    if not exists (
      select 1 from pg_trigger where tgname = v_trig and not tgisinternal
    ) then
      raise exception 'seed_card_grid_new_workspaces: missing trigger %', v_trig;
    end if;
  end loop;
end;
$$;
