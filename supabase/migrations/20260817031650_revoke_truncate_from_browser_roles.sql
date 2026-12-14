-- Revoke TRUNCATE from the two browser-reachable roles on every table in public.
--
-- WHY TRUNCATE SPECIFICALLY, and not the other write verbs
--
-- Measured on prod 2026-08-16:
--
--   anon           DELETE 251  INSERT 251  UPDATE 251  TRUNCATE 249
--   authenticated  DELETE 264  INSERT 264  UPDATE 271  TRUNCATE 257
--
-- That is Supabase's default GRANT ALL, not something this repo asked for. Row
-- Level Security is enabled on all 269 public tables and gates INSERT, UPDATE
-- and DELETE, so those grants are backstopped: a policy decides every row.
--
-- RLS DOES NOT APPLY TO TRUNCATE. It is a table-level operation, so a policy
-- cannot narrow it and no predicate is ever consulted. TRUNCATE is therefore the
-- one verb in that matrix with nothing behind it, which is why it is the only
-- one revoked here. Revoking the other three would break real features; the
-- deliberate anon INSERT policy on analytics_events is one of them.
--
-- HOW REACHABLE IS IT TODAY
--
-- Not remotely. PostgREST has no TRUNCATE verb, so nothing reaching the API as
-- anon or authenticated can emit one. This closes a latent hole rather than a
-- live one: it matters the moment any path lets those roles run arbitrary SQL,
-- which a SECURITY DEFINER function doing dynamic SQL, or any future direct
-- connection using those roles, would do.
--
-- WHAT THIS MIGRATION CANNOT DO, stated because the gap outlives the fix
--
-- New tables will be born with TRUNCATE granted again. The default privilege
-- that does it belongs to supabase_admin:
--
--   defacl owner=supabase_admin schema=public
--   acl={anon=arwdDxtm/supabase_admin, authenticated=arwdDxtm/supabase_admin, ...}
--
-- where D is TRUNCATE. Migrations run as `postgres`, and postgres cannot change
-- another role's defaults. Verified 2026-08-16, in a rolled-back transaction:
--
--   alter default privileges for role supabase_admin in schema public
--     revoke truncate on tables from anon, authenticated;
--   ERROR:  permission denied to change default privileges
--
-- So this is a point-in-time cleanup, not a permanent property. Two consequences
-- worth carrying rather than discovering again:
--
--   1. Any migration creating a table should revoke TRUNCATE in the same file,
--      the same way it is already expected to enable RLS there.
--   2. The durable control is a recurring check. security:posture SEC-06 already
--      watches this, but only on AUTHORITY tables; the other ~250 are unwatched.
--      Broadening it is its own cell.
--
-- Fixing the default itself needs supabase_admin, which means the Supabase
-- dashboard or their support, and therefore a human.
--
-- REVERSAL: grant truncate on all tables in schema public to anon, authenticated;
-- Nothing in the product would need that; it is recorded only for completeness.

-- NO explicit begin/commit in this file, deliberately. The migration runner
-- wraps each file in its own transaction, and a file that issues its own
-- `commit;` ENDS that wrapper: everything after it runs outside the caller's
-- transaction, so a dry run wrapped in begin/rollback no longer holds and the
-- statements reach prod for real. That happened on 2026-08-15; "no transaction
-- in progress" on the rollback was the tell. Let the runner own the boundary.

revoke truncate on all tables in schema public from anon;
revoke truncate on all tables in schema public from authenticated;

-- Prove it inside the same transaction. If a future Postgres or Supabase change
-- makes the revoke a silent no-op, this fails the migration rather than letting
-- it report success having changed nothing.
do $$
declare
  remaining integer;
begin
  select count(distinct table_name) into remaining
  from information_schema.role_table_grants
  where table_schema = 'public'
    and grantee in ('anon', 'authenticated')
    and privilege_type = 'TRUNCATE';

  if remaining <> 0 then
    raise exception
      'revoke did not take: % table(s) still grant TRUNCATE to anon or authenticated', remaining;
  end if;
end $$;
