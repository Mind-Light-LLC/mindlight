-- Capture of the two live triggers on auth.users, introspected from prod on
-- 2026-08-24 (pg_get_triggerdef via scripts/tools/supabase-db-url.sh --psql).
--
-- Why this migration exists: `supabase db dump` excludes the auth schema, so the
-- 00000000000000_baseline.sql carries BOTH trigger functions (handle_new_user,
-- sync_profile_email_from_auth) but NEITHER trigger. A migrations-built sandbox
-- therefore creates no public.profiles row on signup, and every local signup
-- dies at nonprofit_team_profile_id_fkey the moment the claim flow writes a
-- team row. Prod has had both triggers all along (22 auth users, 22 profiles,
-- 2026-08-19 census); the repo just never recorded them. This is the
-- prod-ahead drift class named in .claude/rules/schema-truth.md.
--
-- Idempotent and prod-safe by construction: each trigger is created only if
-- absent, so applying this to prod (where both exist) executes NO DDL against
-- auth.users at all. That also sidesteps hosted-role ownership: on hosted
-- Supabase the `postgres` role cannot create triggers on auth.users (owned by
-- supabase_auth_admin), but it never needs to — the create branch only runs on
-- a fresh local sandbox, where the CLI applies migrations as a superuser.
--
-- Function bodies are NOT redefined here: the live bodies of both functions
-- were introspected (pg_get_functiondef) and are byte-identical to what the
-- migration set already produces (baseline + 20260427154500).

do $$
begin
  if not exists (
    select 1
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'auth'
      and c.relname = 'users'
      and t.tgname = 'on_auth_user_created'
  ) then
    -- Verbatim from prod (function reference schema-qualified for determinism):
    -- CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
    --   FOR EACH ROW EXECUTE FUNCTION handle_new_user()
    execute 'create trigger on_auth_user_created '
         || 'after insert on auth.users '
         || 'for each row execute function public.handle_new_user()';
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'auth'
      and c.relname = 'users'
      and t.tgname = 'trigger_sync_profile_email_from_auth'
  ) then
    -- Verbatim from prod:
    -- CREATE TRIGGER trigger_sync_profile_email_from_auth
    --   AFTER INSERT OR UPDATE OF email ON auth.users
    --   FOR EACH ROW EXECUTE FUNCTION sync_profile_email_from_auth()
    execute 'create trigger trigger_sync_profile_email_from_auth '
         || 'after insert or update of email on auth.users '
         || 'for each row execute function public.sync_profile_email_from_auth()';
  end if;
end $$;

-- Grant alignment with prod's live ACL on handle_new_user, which is
-- {postgres=X/postgres,service_role=X/postgres} — no PUBLIC, no anon, no
-- authenticated. 20260527140000 revoked only PUBLIC and kept anon on the
-- recorded belief that the signup handshake needs caller EXECUTE; prod
-- disproves that belief (anon/authenticated were later revoked live, and
-- signups kept working, because a trigger fires under its definer regardless
-- of the inserting role's EXECUTE privilege). Mirror prod so the sandbox and
-- any future environment match. On prod this is a no-op.
do $$
begin
  execute 'revoke execute on function public.handle_new_user() from public, anon, authenticated';
  execute 'grant execute on function public.handle_new_user() to service_role';
exception
  when undefined_function then null;
end $$;
