-- Re-sweep TRUNCATE off the browser roles, and say why a sweep was needed twice.
--
-- Allocated by: npm run migrations:new -- resweep_truncate_from_browser_roles
--
-- 20260817031650_revoke_truncate_from_browser_roles.sql did this same sweep on
-- 2026-08-16 and drove the count from 506 tables to 0. Measured live on
-- 2026-08-26 it was back to 3: `donor_call_list`, `donor_giving_rollup` and
-- `grant_discovery_dismissals`, each granting the full row verb set plus
-- TRUNCATE to `authenticated`.
--
-- The sweep did not regress. It was never the fix. `REVOKE ... ON ALL TABLES`
-- acts on the tables that exist when it runs; it says nothing about the ones
-- created afterwards. The thing that keeps re-opening these is `pg_default_acl`,
-- introspected the same day:
--
--   schema | owner          | objtype | acl
--   public | postgres       | r       | anon=arwdDxtm/postgres, authenticated=arwdDxtm/...
--   public | supabase_admin | r       | anon=arwdDxtm/supabase_admin, authenticated=...
--
-- `arwdDxtm` is INSERT, SELECT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER,
-- MAINTAIN. Every new table in `public` is BORN with all of it granted to both
-- browser roles, so a migration that revokes only the verbs its author was
-- thinking about leaves the rest. That is how three tables created since August
-- 16 arrived open, and how `nonprofit_network_members` did today: its own revoke
-- named insert, update and delete, ran green, and left TRUNCATE granted.
--
-- TRUNCATE is the verb where the grant is the entire control. It is not
-- policy-checked, so RLS does not filter it and default-deny does not stop it.
-- `grant_discovery_dismissals` has RLS ON and was still truncatable by any
-- signed-in user. `donor_call_list` and `donor_giving_rollup` have RLS OFF, so
-- for those two every verb was reachable, not only this one. That half is a
-- policy decision on donor financial data and is ESCALATED, not fixed here.
--
-- THIS MIGRATION IS A FLOOR, NOT A FIX. The durable fix is to stop the default
-- ACL granting TRUNCATE on new relations at all:
--
--   alter default privileges for role postgres in schema public
--     revoke truncate on tables from anon, authenticated;
--   -- and the same for role supabase_admin
--
-- That is deliberately NOT run here. It changes what every future table looks
-- like, it has to be issued per owning role, and one of those owners is
-- Supabase's. It needs a human who wants that behaviour, not a migration that
-- assumes it. Until then this sweep has to be re-run whenever a table is added,
-- which is precisely the argument for doing it properly.
--
-- Idempotent and non-destructive: revoking a privilege nobody holds is a no-op,
-- and TRUNCATE is not a verb any application path issues.

revoke truncate on all tables in schema public from anon, authenticated;

-- Assert rather than hope. If anything still holds TRUNCATE the migration fails
-- here rather than reporting success having left the hole open.
do $$
declare
  remaining int;
begin
  select count(distinct table_name) into remaining
    from information_schema.role_table_grants
   where table_schema = 'public'
     and grantee in ('anon', 'authenticated')
     and privilege_type = 'TRUNCATE';

  if remaining <> 0 then
    raise exception
      'TRUNCATE still granted to a browser role on % table(s) in public', remaining;
  end if;
end $$;
