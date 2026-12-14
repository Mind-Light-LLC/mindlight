-- 20261212224211_grant_is_synthetic_org_authenticated.sql
--
-- Allocated by: npm run migrations:new -- grant_is_synthetic_org_authenticated
--
-- Fix 42501 "permission denied for function is_synthetic_org" on authenticated
-- browser UPDATEs to public.nonprofits (such as uploading an organization logo
-- or saving Organization Profile details).
--
-- Live read 2026-12-12 on zdcbqrqriawuutsbambd:
--   * public.nonprofits carries check constraint nonprofits_synthetic_is_hidden_check:
--       CHECK (((NOT is_synthetic_org(data_sources)) OR (is_hidden IS TRUE)))
--   * Postgres evaluates table CHECK constraints under the invoking session role
--     (authenticated for PostgREST user-JWT writes).
--   * public.is_synthetic_org(jsonb) is a pure IMMUTABLE SQL predicate
--     (select coalesce(p_data_sources ->> 'synthetic', '') = 'true') with
--     search_path = '' and prosecdef = false, but its ACL only granted EXECUTE
--     to postgres, service_role, and toolhouse_reader, omitting authenticated.
--     Every authenticated UPDATE on public.nonprofits therefore failed with
--     HTTP 403 / SQLSTATE 42501.
--
-- This additive migration ensures public.is_synthetic_org(jsonb) exists in
-- fresh/staging environments, keeps PUBLIC and anon revoked, preserves
-- toolhouse_reader where present, grants EXECUTE to authenticated and
-- service_role, and self-verifies the resulting function privileges.
-- No em dashes.

create or replace function public.is_synthetic_org(p_data_sources jsonb)
returns boolean
language sql
immutable
parallel safe
set search_path to ''
as $function$
  select coalesce(p_data_sources ->> 'synthetic', '') = 'true'
$function$;

comment on function public.is_synthetic_org(jsonb) is
  'Pure immutable predicate returning true when data_sources->>''synthetic'' = ''true''. '
  'Executable by authenticated and service_role because nonprofits_synthetic_is_hidden_check '
  'evaluates under the updating caller.';

revoke all on function public.is_synthetic_org(jsonb) from public;
revoke all on function public.is_synthetic_org(jsonb) from anon;
grant execute on function public.is_synthetic_org(jsonb) to authenticated, service_role;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'toolhouse_reader') then
    execute 'grant execute on function public.is_synthetic_org(jsonb) to toolhouse_reader';
  end if;

  if has_function_privilege('anon', 'public.is_synthetic_org(jsonb)', 'EXECUTE') then
    raise exception 'is_synthetic_org(jsonb) must not be executable by anon';
  end if;

  if not has_function_privilege('authenticated', 'public.is_synthetic_org(jsonb)', 'EXECUTE') then
    raise exception 'is_synthetic_org(jsonb) must be executable by authenticated';
  end if;

  if not has_function_privilege('service_role', 'public.is_synthetic_org(jsonb)', 'EXECUTE') then
    raise exception 'is_synthetic_org(jsonb) must be executable by service_role';
  end if;

  if exists (
    select 1
      from pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     where p.oid = 'public.is_synthetic_org(jsonb)'::regprocedure
       and a.grantee = 0
  ) then
    raise exception 'is_synthetic_org(jsonb) is still executable by PUBLIC';
  end if;
end;
$$;

notify pgrst, 'reload schema';
