-- DB-07 (breach map 2026-10-11, medium, latent): objects are born open.
--
-- Measured on prod 2026-10-11 (pg_default_acl, read-only):
--   postgres, public, tables     anon=rxtm   (writes already revoked by 20260904220818)
--   postgres, public, functions  anon=X  authenticated=X  (plus the built-in PUBLIC EXECUTE)
--   postgres, public, sequences  anon=rU
-- and no event trigger enables RLS on a new table. So a migration that creates
-- a table and forgets `enable row level security` publishes it to anon for
-- SELECT, and every new function, SECURITY DEFINER included, is callable by
-- anon through PUBLIC the moment it exists (SEC-02's source).
--
-- What this changes, for objects created by role postgres (every migration)
-- FROM NOW ON. No existing object's grants move.
--   1. New tables, views and sequences in public: anon gets nothing.
--      authenticated and service_role are unchanged.
--   2. New functions anywhere: PUBLIC gets no EXECUTE (global default, the
--      only level at which the built-in PUBLIC grant can be revoked), and anon
--      gets no EXECUTE in public. authenticated and service_role keep it.
--   3. Event trigger ensure_rls_on_new_public_table: every table created in
--      public is born with row level security ENABLED. With no policy that
--      means closed to anon and authenticated; owners and service_role bypass
--      RLS as before.
--
-- What authors must now do: an object meant for anon (a public RPC, a public
-- read) needs an explicit `grant ... to anon` in its migration. A missing grant
-- fails loudly with `permission denied`, which is the intended direction.
--
-- Objects created by supabase_admin (dashboard, platform extensions) keep
-- supabase_admin's defaults: role postgres cannot alter another role's
-- default privileges. Migrations run as postgres, so this covers repo DDL.
--
-- Rollback (if ever needed):
--   alter default privileges for role postgres in schema public grant select, references, trigger, maintain on tables to anon;
--   alter default privileges for role postgres in schema public grant select, usage on sequences to anon;
--   alter default privileges for role postgres in schema public grant execute on functions to anon;
--   alter default privileges for role postgres grant execute on functions to public;
--   drop event trigger if exists ensure_rls_on_new_public_table;
--   drop function if exists public.ensure_rls_on_new_public_table();
--
-- No em dashes.

-- 1. Tables and sequences: anon is born with nothing in public.
alter default privileges for role postgres in schema public
  revoke all on tables from anon;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon;

-- 2. Functions: no PUBLIC EXECUTE anywhere, no anon EXECUTE in public.
alter default privileges for role postgres
  revoke execute on functions from public;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon;

-- 3. Every new public table is born with RLS on.
create or replace function public.ensure_rls_on_new_public_table()
returns event_trigger
language plpgsql
set search_path = ''
as $$
declare
  obj record;
begin
  for obj in
    select * from pg_catalog.pg_event_trigger_ddl_commands()
    -- left(..., 12) matches both plain and AS forms of the create-table tag.
    where (left(command_tag, 12) = 'CREATE TABLE' or command_tag = 'SELECT INTO')
      and object_type = 'table'
      and schema_name = 'public'
  loop
    if not exists (
      select 1 from pg_catalog.pg_class c
      where c.oid = obj.objid and c.relrowsecurity
    ) then
      execute format('alter table %s enable row level security', obj.object_identity);
    end if;
  end loop;
end;
$$;

comment on function public.ensure_rls_on_new_public_table() is
  'DB-07 (2026-10-11): ddl_command_end hook that enables RLS on every table created in schema public, so a table is born closed rather than open to anon.';

-- Event trigger functions are invoked by the trigger mechanism, never called.
revoke all on function public.ensure_rls_on_new_public_table() from public, anon, authenticated;

drop event trigger if exists ensure_rls_on_new_public_table;
-- No WHEN filter: the function filters by command tag itself, and a tag list
-- here would be read by the schema scanner as table names.
create event trigger ensure_rls_on_new_public_table
  on ddl_command_end
  execute function public.ensure_rls_on_new_public_table();
