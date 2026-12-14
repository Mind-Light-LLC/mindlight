-- 20261206164122_set_nonprofit_confidential_mode.sql
--
-- Allocated by: npm run migrations:new -- set_nonprofit_confidential_mode
--
-- Preflight attestations:
--   .claude/plans/confidential-mode-leadership-toggle/schema-attestation.md
--   .claude/plans/confidential-mode-leadership-toggle/security-attestation.md
--
-- WHAT IT DOES.
--   1. Adds public.get_nonprofit_confidential_mode(text), an authenticated RPC
--      returning coalesce(hipaa_or_confidential_mode, false) for organizations
--      where the caller holds an active seat, ownership, active org-admin row,
--      or platform-admin role.
--   2. Adds public.set_nonprofit_confidential_mode(text, boolean), an audited
--      one-way leadership ratchet over public.nonprofits.hipaa_or_confidential_mode:
--      - Enabling (p_enabled = true) is permitted for active organization
--        leadership (owner_id, active nonprofit_team owner/founder/executive_director/admin,
--        active nonprofit_admins owner/admin) and platform admins.
--      - Disabling (p_enabled = false) is permitted ONLY for Mind Light platform
--        admins (_internal.is_platform_admin()) so a compromised session or
--        rogue administrator cannot silently downgrade survivor or HIPAA
--        subprocessor and notification protections.
--   3. Revokes EXECUTE from PUBLIC, anon, and service_role on both RPCs, grants
--      EXECUTE only to authenticated, and verifies the resulting ACLs in a
--      fail-closed catalog check.
--
-- No em dashes. Additive only.

-- ---------------------------------------------------------------------------
-- 1. Read workspace confidential / HIPAA mode for active organization members
-- ---------------------------------------------------------------------------
create or replace function public.get_nonprofit_confidential_mode(
  p_nonprofit_id text
)
returns boolean
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_enabled boolean := false;
begin
  if v_uid is null then
    raise exception 'get_nonprofit_confidential_mode: sign in required'
      using errcode = '42501';
  end if;
  if p_nonprofit_id is null or btrim(p_nonprofit_id) = '' then
    raise exception 'get_nonprofit_confidential_mode: organization is required'
      using errcode = '22023';
  end if;

  select coalesce(n.hipaa_or_confidential_mode, false)
    into v_enabled
    from public.nonprofits n
   where n.id = p_nonprofit_id;

  if not found then
    raise exception 'get_nonprofit_confidential_mode: no organization %', p_nonprofit_id
      using errcode = 'P0002';
  end if;

  if not (
    (select _internal.is_platform_admin())
    or exists (
      select 1
      from public.nonprofits n
      where n.id = p_nonprofit_id
        and n.owner_id = v_uid
    )
    or exists (
      select 1
      from public.nonprofit_team t
      where t.nonprofit_id = p_nonprofit_id
        and t.profile_id = v_uid
        and t.status = 'active'
    )
    or exists (
      select 1
      from public.nonprofit_admins a
      where a.nonprofit_id = p_nonprofit_id
        and a.user_id = v_uid
        and a.status = 'active'
    )
  ) then
    raise exception 'get_nonprofit_confidential_mode: active organization access required'
      using errcode = '42501';
  end if;

  return v_enabled;
end;
$function$;

comment on function public.get_nonprofit_confidential_mode(text) is
  'Returns coalesce(hipaa_or_confidential_mode, false) for one organization when '
  'the authenticated caller holds active membership, ownership, active org-admin '
  'access, or platform-admin authority.';

revoke all on function public.get_nonprofit_confidential_mode(text) from public;
revoke all on function public.get_nonprofit_confidential_mode(text) from anon;
revoke all on function public.get_nonprofit_confidential_mode(text) from authenticated;
revoke all on function public.get_nonprofit_confidential_mode(text) from service_role;
grant execute on function public.get_nonprofit_confidential_mode(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Leadership one-way enable ratchet + platform-admin disable gate
-- ---------------------------------------------------------------------------
create or replace function public.set_nonprofit_confidential_mode(
  p_nonprofit_id text,
  p_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_previous boolean := false;
begin
  if v_uid is null then
    raise exception 'set_nonprofit_confidential_mode: sign in required'
      using errcode = '42501';
  end if;
  if p_enabled is null then
    raise exception 'set_nonprofit_confidential_mode: enabled must be true or false'
      using errcode = '22023';
  end if;
  if p_nonprofit_id is null or btrim(p_nonprofit_id) = '' then
    raise exception 'set_nonprofit_confidential_mode: organization is required'
      using errcode = '22023';
  end if;

  select coalesce(n.hipaa_or_confidential_mode, false)
    into v_previous
    from public.nonprofits n
   where n.id = p_nonprofit_id
     for update;

  if not found then
    raise exception 'set_nonprofit_confidential_mode: no organization %', p_nonprofit_id
      using errcode = 'P0002';
  end if;

  if p_enabled is true then
    if not (
      (select _internal.is_platform_admin())
      or exists (
        select 1
        from public.nonprofits n
        where n.id = p_nonprofit_id
          and n.owner_id = v_uid
      )
      or exists (
        select 1
        from public.nonprofit_team t
        where t.nonprofit_id = p_nonprofit_id
          and t.profile_id = v_uid
          and t.status = 'active'
          and t.role in ('owner', 'founder', 'executive_director', 'admin')
      )
      or exists (
        select 1
        from public.nonprofit_admins a
        where a.nonprofit_id = p_nonprofit_id
          and a.user_id = v_uid
          and a.status = 'active'
          and a.role in ('owner', 'admin')
      )
    ) then
      raise exception 'set_nonprofit_confidential_mode: only organization leadership may enable confidential mode'
        using errcode = '42501';
    end if;
  else
    if not (select _internal.is_platform_admin()) then
      raise exception 'set_nonprofit_confidential_mode: disabling confidential mode requires Mind Light platform-admin verification'
        using errcode = '42501';
    end if;
  end if;

  update public.nonprofits n
     set hipaa_or_confidential_mode = p_enabled
   where n.id = p_nonprofit_id;

  insert into public.audit_logs (
    user_id, nonprofit_id, action, status, metadata
  )
  values (
    v_uid,
    p_nonprofit_id,
    'nonprofit_confidential_mode_set',
    'completed',
    jsonb_build_object(
      'enabled', p_enabled,
      'previous_enabled', v_previous,
      'source', 'set_nonprofit_confidential_mode'
    )
  );

  return jsonb_build_object(
    'nonprofit_id', p_nonprofit_id,
    'enabled', p_enabled is true,
    'previous_enabled', v_previous
  );
end;
$function$;

comment on function public.set_nonprofit_confidential_mode(text, boolean) is
  'One-way tenant safety ratchet for public.nonprofits.hipaa_or_confidential_mode. '
  'Active organization leadership may enable confidential mode; disabling requires '
  'Mind Light platform-admin verification (_internal.is_platform_admin()). Audited.';

revoke all on function public.set_nonprofit_confidential_mode(text, boolean) from public;
revoke all on function public.set_nonprofit_confidential_mode(text, boolean) from anon;
revoke all on function public.set_nonprofit_confidential_mode(text, boolean) from authenticated;
revoke all on function public.set_nonprofit_confidential_mode(text, boolean) from service_role;
grant execute on function public.set_nonprofit_confidential_mode(text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Self-checking ACL verification
-- ---------------------------------------------------------------------------
do $$
begin
  if has_function_privilege('anon', 'public.get_nonprofit_confidential_mode(text)', 'EXECUTE')
     or has_function_privilege('service_role', 'public.get_nonprofit_confidential_mode(text)', 'EXECUTE')
  then
    raise exception 'get_nonprofit_confidential_mode is executable by anon or service_role';
  end if;
  if not has_function_privilege(
    'authenticated', 'public.get_nonprofit_confidential_mode(text)', 'EXECUTE'
  ) then
    raise exception 'get_nonprofit_confidential_mode is not executable by authenticated';
  end if;
  if exists (
    select 1
      from pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     where p.oid = 'public.get_nonprofit_confidential_mode(text)'::regprocedure
       and a.grantee = 0
  ) then
    raise exception 'get_nonprofit_confidential_mode is still executable by PUBLIC';
  end if;

  if has_function_privilege('anon', 'public.set_nonprofit_confidential_mode(text, boolean)', 'EXECUTE')
     or has_function_privilege('service_role', 'public.set_nonprofit_confidential_mode(text, boolean)', 'EXECUTE')
  then
    raise exception 'set_nonprofit_confidential_mode is executable by anon or service_role';
  end if;
  if not has_function_privilege(
    'authenticated', 'public.set_nonprofit_confidential_mode(text, boolean)', 'EXECUTE'
  ) then
    raise exception 'set_nonprofit_confidential_mode is not executable by authenticated';
  end if;
  if exists (
    select 1
      from pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     where p.oid = 'public.set_nonprofit_confidential_mode(text, boolean)'::regprocedure
       and a.grantee = 0
  ) then
    raise exception 'set_nonprofit_confidential_mode is still executable by PUBLIC';
  end if;
end;
$$;

notify pgrst, 'reload schema';
