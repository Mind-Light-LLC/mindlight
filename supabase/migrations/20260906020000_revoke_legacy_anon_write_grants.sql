-- 20260906020000_revoke_legacy_anon_write_grants.sql
--
-- WHY THIS EXISTS.
-- On 2026-09-04, 20260904220818_revoke_anon_write_from_default_privileges.sql
-- updated pg_default_acl so that future tables created in public are born read-only
-- to anon (anon=rxtm).
--
-- However, ALTER DEFAULT PRIVILEGES is not retroactive. Live measurement confirmed
-- that 248 legacy tables still grant INSERT, UPDATE, DELETE, or TRUNCATE to anon,
-- and 131 of those carry an anon- or public-facing policy where RLS is the sole
-- barrier with no grant-level backstop.
--
-- WHAT THIS FILE DOES:
-- Sweeps schema public and revokes all write verbs (INSERT, UPDATE, DELETE, TRUNCATE)
-- from anon and public across legacy tables.
-- An explicit allowlist preserves the handful of tables that legitimately accept
-- unauthenticated public browser submissions (contact forms, guest RSVPs, erasure requests).
--
-- Defense-in-depth: brings the entire schema into the "donations posture" (no write
-- grant, no write policy), ensuring an unauthenticated browser cannot write to internal
-- tables even if a permissive RLS policy is mistakenly added later.

begin;

do $$
declare
  tbl record;
  allowlist text[] := array[
    'contact_submissions',
    'guest_rsvps',
    'design_partner_applications',
    'account_erasure_requests',
    'newsletter_signups',
    'waitlist_submissions'
  ];
begin
  for tbl in
    select table_name
    from information_schema.tables
    where table_schema = 'public'
      and table_type = 'BASE TABLE'
      and table_name != all(allowlist)
  loop
    execute format('revoke insert, update, delete, truncate on table public.%I from anon, public;', tbl.table_name);
  end loop;
end;
$$;

commit;
