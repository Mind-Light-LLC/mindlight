-- 20261110191428_phil_training_consent_gate.sql
--
-- Allocated by: npm run migrations:new -- phil_training_consent_gate
--
-- Training consent is public.org_feature_flags.flag_key = 'phil.training_consent'.
-- A missing row is off. This file does not add a second store in team_settings.
--
-- WHAT IT DOES.
--   1. Deletes phil_preferences rows whose organization does not have that flag
--      explicitly on. Preference rows mined before the gate are customer content
--      and must not stay in the training table.
--   2. Adds set_phil_training_consent(text, boolean), the leadership write.
--      Turning the flag off in the same statement deletes that organization's
--      phil_preferences rows. The existing org_feature_flags audit trigger
--      records the flag change. This function also writes audit_logs so the
--      deletion count is attributed to the same person and time.
--
-- WHO MAY CALL THE WRITE. An authenticated leader of that organization:
-- active nonprofit_team role owner, founder, executive_director, or admin;
-- nonprofits.owner_id; or a platform admin. Everyone else gets 42501.
-- anon and service_role cannot execute it.
--
-- NOT APPLIED BY THE CHANGE THAT ADDED THIS FILE. The live database was not
-- introspected while writing it. The statements follow
-- 20261006170505_org_feature_flags.sql and the committed phil_preferences
-- table. Apply it by hand, then read the row counts back. The DELETE is
-- destructive and waits for that.

-- ---------------------------------------------------------------------------
-- 1. Drop preference rows the organization has not consented to keep
-- ---------------------------------------------------------------------------
delete from public.phil_preferences p
where not exists (
  select 1
  from public.org_feature_flags f
  where f.nonprofit_id = p.nonprofit_id
    and f.flag_key = 'phil.training_consent'
    and f.enabled is true
    and f.deleted_at is null
);

-- ---------------------------------------------------------------------------
-- 2. Leadership write. One statement flips the flag and, when off, the rows.
-- ---------------------------------------------------------------------------
create or replace function public.set_phil_training_consent(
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
  v_deleted integer := 0;
  v_reason text := 'Leadership set Phil training consent in Settings.';
begin
  if v_uid is null then
    raise exception 'set_phil_training_consent: sign in required'
      using errcode = '42501';
  end if;
  if p_enabled is null then
    raise exception 'set_phil_training_consent: enabled must be true or false'
      using errcode = '22023';
  end if;
  if p_nonprofit_id is null or btrim(p_nonprofit_id) = '' then
    raise exception 'set_phil_training_consent: organization is required'
      using errcode = '22023';
  end if;
  if not exists (select 1 from public.nonprofits n where n.id = p_nonprofit_id) then
    raise exception 'set_phil_training_consent: no organization %', p_nonprofit_id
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
        and (t.status is null or t.status = 'active')
        and t.role in ('owner', 'founder', 'executive_director', 'admin')
    )
  ) then
    raise exception 'set_phil_training_consent: only leadership may change training consent'
      using errcode = '42501';
  end if;

  insert into public.org_feature_flags as f (
    nonprofit_id, flag_key, enabled, reason, updated_by
  )
  values (p_nonprofit_id, 'phil.training_consent', p_enabled, v_reason, v_uid)
  on conflict (nonprofit_id, flag_key) where deleted_at is null
  do update set
    enabled = excluded.enabled,
    reason = excluded.reason,
    updated_by = excluded.updated_by,
    updated_at = now();

  if p_enabled is not true then
    delete from public.phil_preferences prefs
    where prefs.nonprofit_id = p_nonprofit_id;
    get diagnostics v_deleted = row_count;
  end if;

  insert into public.audit_logs (
    user_id, nonprofit_id, action, status, metadata
  )
  values (
    v_uid,
    p_nonprofit_id,
    'phil_training_consent_set',
    'completed',
    jsonb_build_object(
      'enabled', p_enabled,
      'preferences_deleted', v_deleted,
      'flag_key', 'phil.training_consent',
      'source', 'set_phil_training_consent'
    )
  );

  return jsonb_build_object(
    'nonprofit_id', p_nonprofit_id,
    'enabled', p_enabled is true,
    'preferences_deleted', v_deleted
  );
end;
$function$;

comment on function public.set_phil_training_consent(text, boolean) is
  'Leadership sets phil.training_consent for one organization. Off deletes that '
  'organization''s phil_preferences rows in the same transaction. Audited. '
  'Default remains off when no row exists.';

revoke all on function public.set_phil_training_consent(text, boolean) from public;
revoke all on function public.set_phil_training_consent(text, boolean) from anon;
revoke all on function public.set_phil_training_consent(text, boolean) from authenticated;
revoke all on function public.set_phil_training_consent(text, boolean) from service_role;
grant execute on function public.set_phil_training_consent(text, boolean) to authenticated;

do $$
begin
  if has_function_privilege('anon', 'public.set_phil_training_consent(text, boolean)', 'EXECUTE')
     or has_function_privilege('service_role', 'public.set_phil_training_consent(text, boolean)', 'EXECUTE')
  then
    raise exception 'set_phil_training_consent is executable by anon or service_role';
  end if;
  if not has_function_privilege(
    'authenticated', 'public.set_phil_training_consent(text, boolean)', 'EXECUTE'
  ) then
    raise exception 'set_phil_training_consent is not executable by authenticated';
  end if;
  if exists (
    select 1
      from pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     where p.oid = 'public.set_phil_training_consent(text, boolean)'::regprocedure
       and a.grantee = 0
  ) then
    raise exception 'set_phil_training_consent is still executable by PUBLIC';
  end if;
end;
$$;
