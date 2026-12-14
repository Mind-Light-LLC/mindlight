-- 20261006170505_org_feature_flags.sql
--
-- Allocated by: npm run migrations:new -- org_feature_flags (live ledger consulted).
--
-- WHY. D-2026-10-06a (AGENTS.md, "deploy is not release"): new user-visible work lands in
-- production dark, behind a per-organization flag that defaults off, and reaches a customer
-- only when that flag is turned on. This is the database half of that registry. The flag
-- DEFINITIONS (key, owner, description, red-tier) live in code, in
-- src/features/feature-flags/registry.ts; this table only stores per-organization overrides.
-- A missing row means OFF. See docs/engineering/FEATURE_FLAGS.md.
--
-- WHAT THIS ADDS (additive only, nothing existing is altered):
--   public.org_feature_flags            one live row per (organization, flag key)
--   public.set_org_feature_flag(...)     the one write door: platform operator only
--   public.retire_org_feature_flag(...)  soft-deletes every row of a key after full rollout
--   trigger org_feature_flags_audit      every insert, update and delete lands in audit_logs
--
-- WHO MAY REACH WHAT (read on production 2026-10-06, see
-- .claude/plans/2026-10-06-org-feature-flags-db/schema-attestation.md):
--   anon           nothing. Every privilege is revoked; no policy names anon.
--   authenticated  SELECT, and only the live rows of an organization where the caller is an
--                  active nonprofit_team member, an active nonprofit_admins row, the
--                  nonprofits.owner_id, or a platform admin (_internal.is_platform_admin(),
--                  the search-path-hardened one, which reads profiles.role). No INSERT,
--                  UPDATE, DELETE or TRUNCATE grant, so no write policy is needed or present.
--   service_role   SELECT only, for Edge readers. It cannot write the table directly.
--   writes         only through set_org_feature_flag / retire_org_feature_flag, SECURITY
--                  DEFINER, which raise 42501 unless _internal.is_platform_admin() is true for
--                  auth.uid(). An operator in the SQL editor sets their own JWT sub first; the
--                  runbook is in docs/engineering/FEATURE_FLAGS.md.
--
-- BORN-OPEN DEFAULTS (gotcha-new-tables-are-born-granted-to-anon, ...-functions-...-public):
-- on production pg_default_acl makes every new public table grant anon rxtm (postgres) or
-- arwdDxtm (supabase_admin) and authenticated arwdDxtm, and every new function executable by
-- PUBLIC, anon and authenticated. So this file revokes everything from public, anon and
-- authenticated on the table and both functions, grants back exactly what is listed above,
-- and the final DO block fails the migration if any of that did not hold.
--
-- AUDIT. Reuses public.fn_audit_log_slim() (live, SECURITY DEFINER, fail closed: an audit
-- insert that fails aborts the flip). It records actor (updated_by, then auth.uid()),
-- nonprofit_id, action org_feature_flags_insert / _update / _delete, both row images and the
-- changed field names. The reason column rides in the row image, so every flip carries why.
--
-- RED TIER. Which flags need Dishant's word before they are turned on for a customer
-- (money, grants, publication, sensitive data, billing) is recorded per flag in the code
-- registry, not here. The database does not enforce it: that is a human control, stated as
-- such in the doc.
--
-- ROLLBACK (only before any reader ships; it drops data):
--   drop function if exists public.retire_org_feature_flag(text, text);
--   drop function if exists public.set_org_feature_flag(text, text, boolean, text);
--   drop table if exists public.org_feature_flags;

create table if not exists public.org_feature_flags (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,
  flag_key text not null
    constraint org_feature_flags_key_shape
    check (flag_key ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$' and char_length(flag_key) <= 64),
  enabled boolean not null default false,
  reason text not null
    constraint org_feature_flags_reason_present
    check (char_length(btrim(reason)) between 1 and 500),
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.org_feature_flags is
  'Per-organization feature flag overrides (D-2026-10-06a). Missing row = off. Definitions '
  'live in src/features/feature-flags/registry.ts. Write only through '
  'set_org_feature_flag / retire_org_feature_flag (platform operator). Audited.';

create unique index if not exists org_feature_flags_live_key
  on public.org_feature_flags (nonprofit_id, flag_key)
  where deleted_at is null;

create index if not exists org_feature_flags_live_flag_key
  on public.org_feature_flags (flag_key)
  where deleted_at is null;

alter table public.org_feature_flags enable row level security;

revoke all on table public.org_feature_flags from public;
revoke all on table public.org_feature_flags from anon;
revoke all on table public.org_feature_flags from authenticated;
revoke all on table public.org_feature_flags from service_role;
grant select on table public.org_feature_flags to authenticated;
grant select on table public.org_feature_flags to service_role;

drop policy if exists org_feature_flags_select_member on public.org_feature_flags;
create policy org_feature_flags_select_member on public.org_feature_flags
  as permissive for select to authenticated
  using (
    deleted_at is null
    and (
      exists (
        select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = org_feature_flags.nonprofit_id
           and nt.profile_id = (select auth.uid())
           and nt.status = 'active'
      )
      or exists (
        select 1 from public.nonprofit_admins na
         where na.nonprofit_id = org_feature_flags.nonprofit_id
           and na.user_id = (select auth.uid())
           and na.status = 'active'
      )
      or exists (
        select 1 from public.nonprofits n
         where n.id = org_feature_flags.nonprofit_id
           and n.owner_id = (select auth.uid())
      )
      or (select _internal.is_platform_admin())
    )
  );

comment on policy org_feature_flags_select_member on public.org_feature_flags is
  'Live flags of an organization the caller belongs to (active team row, active admin row, '
  'owner) or any organization for a platform admin. The membership subqueries read the '
  'caller''s OWN rows, which nonprofit_team_select_authenticated and "Users can view own '
  'admin records" both admit. 2026-10-06.';

drop trigger if exists org_feature_flags_audit on public.org_feature_flags;
create trigger org_feature_flags_audit
  after insert or update or delete on public.org_feature_flags
  for each row execute function public.fn_audit_log_slim();

-- The one write door. Upserts the live row for (organization, key).
create or replace function public.set_org_feature_flag(
  p_nonprofit_id text,
  p_flag_key text,
  p_enabled boolean,
  p_reason text
)
returns public.org_feature_flags
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_row public.org_feature_flags;
begin
  if v_uid is null or not _internal.is_platform_admin() then
    raise exception 'set_org_feature_flag: only a platform operator may change a feature flag'
      using errcode = '42501';
  end if;
  if p_enabled is null then
    raise exception 'set_org_feature_flag: enabled must be true or false' using errcode = '22004';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'set_org_feature_flag: a reason is required for every flip'
      using errcode = '22023';
  end if;
  if not exists (select 1 from public.nonprofits n where n.id = p_nonprofit_id) then
    raise exception 'set_org_feature_flag: no organization %', p_nonprofit_id
      using errcode = 'P0002';
  end if;

  insert into public.org_feature_flags as f (nonprofit_id, flag_key, enabled, reason, updated_by)
  values (p_nonprofit_id, p_flag_key, p_enabled, btrim(p_reason), v_uid)
  on conflict (nonprofit_id, flag_key) where deleted_at is null
  do update set
    enabled = excluded.enabled,
    reason = excluded.reason,
    updated_by = excluded.updated_by,
    updated_at = now()
  returning f.* into v_row;

  return v_row;
end;
$function$;

comment on function public.set_org_feature_flag(text, text, boolean, text) is
  'Turn one feature flag on or off for one organization. Platform operator only '
  '(_internal.is_platform_admin() for auth.uid()); reason required; audited by '
  'org_feature_flags_audit. D-2026-10-06a.';

-- Removal after full rollout: soft-delete every live row of a key, so readers fall back to
-- the code default. Returns how many organizations it touched.
create or replace function public.retire_org_feature_flag(
  p_flag_key text,
  p_reason text
)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null or not _internal.is_platform_admin() then
    raise exception 'retire_org_feature_flag: only a platform operator may retire a feature flag'
      using errcode = '42501';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) = 0 then
    raise exception 'retire_org_feature_flag: a reason is required' using errcode = '22023';
  end if;

  update public.org_feature_flags f
     set deleted_at = now(),
         reason = btrim(p_reason),
         updated_by = v_uid,
         updated_at = now()
   where f.flag_key = p_flag_key
     and f.deleted_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;

comment on function public.retire_org_feature_flag(text, text) is
  'Soft-delete every live row of one flag key once the flag is removed from code. Platform '
  'operator only; reason required; audited. D-2026-10-06a.';

revoke all on function public.set_org_feature_flag(text, text, boolean, text) from public;
revoke all on function public.set_org_feature_flag(text, text, boolean, text) from anon;
revoke all on function public.set_org_feature_flag(text, text, boolean, text) from authenticated;
revoke all on function public.set_org_feature_flag(text, text, boolean, text) from service_role;
grant execute on function public.set_org_feature_flag(text, text, boolean, text) to authenticated;

revoke all on function public.retire_org_feature_flag(text, text) from public;
revoke all on function public.retire_org_feature_flag(text, text) from anon;
revoke all on function public.retire_org_feature_flag(text, text) from authenticated;
revoke all on function public.retire_org_feature_flag(text, text) from service_role;
grant execute on function public.retire_org_feature_flag(text, text) to authenticated;

-- Fail closed: the migration aborts unless the grants and RLS are exactly as stated above.
do $$
declare
  v_role text;
  v_priv text;
begin
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.org_feature_flags'::regclass) then
    raise exception 'org_feature_flags: row level security is off';
  end if;

  foreach v_priv in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
    if has_table_privilege('anon', 'public.org_feature_flags', v_priv) then
      raise exception 'org_feature_flags: anon holds %', v_priv;
    end if;
  end loop;

  foreach v_role in array array['authenticated', 'service_role'] loop
    if not has_table_privilege(v_role, 'public.org_feature_flags', 'SELECT') then
      raise exception 'org_feature_flags: % lost SELECT', v_role;
    end if;
    foreach v_priv in array array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
      if has_table_privilege(v_role, 'public.org_feature_flags', v_priv) then
        raise exception 'org_feature_flags: % holds %', v_role, v_priv;
      end if;
    end loop;
  end loop;

  if exists (
    select 1 from pg_policy p
     where p.polrelid = 'public.org_feature_flags'::regclass
       and (p.polcmd <> 'r' or p.polroles = '{0}'::oid[] or 'anon'::regrole::oid = any (p.polroles))
  ) then
    raise exception 'org_feature_flags: a policy other than the authenticated SELECT exists';
  end if;

  if has_function_privilege('anon', 'public.set_org_feature_flag(text, text, boolean, text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.retire_org_feature_flag(text, text)', 'EXECUTE')
     or has_function_privilege('service_role', 'public.set_org_feature_flag(text, text, boolean, text)', 'EXECUTE')
     or has_function_privilege('service_role', 'public.retire_org_feature_flag(text, text)', 'EXECUTE') then
    raise exception 'org_feature_flags: a write function is executable by anon or service_role';
  end if;
  if exists (
    select 1
      from pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     where p.oid in ('public.set_org_feature_flag(text, text, boolean, text)'::regprocedure,
                     'public.retire_org_feature_flag(text, text)'::regprocedure)
       and a.grantee = 0
  ) then
    raise exception 'org_feature_flags: a write function is still executable by PUBLIC';
  end if;
end $$;
