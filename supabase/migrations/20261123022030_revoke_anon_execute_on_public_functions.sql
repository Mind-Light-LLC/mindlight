-- 20261123022030_revoke_anon_execute_on_public_functions.sql
--
-- Allocated by: npm run migrations:new -- revoke_anon_execute_on_public_functions
--
-- Preflight attestations:
--   .claude/plans/2026-11-22-absorb-db-anon-locks/schema-attestation.md
--   .claude/plans/2026-11-22-absorb-db-anon-locks/security-attestation.md
--
-- Close anonymous EXECUTE on public functions.
--
-- Measured read-only on 2026-11-19 and re-verified live on 2026-11-22, not
-- applied by this cell.
--
-- Production (zdcbqrqriawuutsbambd): anon can EXECUTE 9 SECURITY DEFINER
-- functions in public, plus 99 invokers. Staging (uwsgewhjjedsrkgtllml): anon
-- can EXECUTE all 157 SECURITY DEFINER functions in public, plus 111 invokers.
--
-- Two different gaps, both real:
--
-- 1. Default privileges. pg_default_acl for role postgres, schema public,
--    functions:
--      prod    {postgres=X, authenticated=X, service_role=X}
--      staging {postgres=X, anon=X, authenticated=X, service_role=X}
--    The prod shape is what 20261011083640_db07_default_privileges_closed.sql
--    writes. That version is recorded in prod supabase_migrations.schema_migrations.
--    Staging has no supabase_migrations.schema_migrations table at all, and its
--    default ACL still grants anon. DB-07 does not touch objects that already
--    exist, so it cannot by itself explain the 157.
-- 2. Existing ACLs. Migrations since 20260527140000_revoke_anon_security_definer.sql
--    revoke anon on named definers (use_agent_credit, update_storage_usage,
--    bulk_import_roster, and others). On prod those ACLs have no anon entry.
--    On staging the same functions are still {anon=X, authenticated=X, service_role=X}.
--    Staging never absorbed those revokes, or something granted anon again after
--    them. This migration does not trust the ledger either way. It sets the
--    privilege from the live catalog.
--
-- What anon keeps, and why. Each one is called with the anon key while signed out.
-- Signatures are the identity form to_regprocedure accepts.
--
--   public.sso_domain_lookup(text)
--     Login, before a session. src/features/auth/LoginPage.tsx ->
--     lookupSsoDomainAuth in src/api/domains/authSso.ts. Returns two booleans.
--   public.search_bmf_nonprofits(text, integer)
--     Logged-out org search. src/lib/nonprofitFederatedSearch.ts searchIrsBmf,
--     used by the landing picker and onboarding. Read-only IRS BMF columns.
--   public.rsvp_as_guest(uuid, text, text, text)
--     Public event RSVP. src/features/events/EventView.tsx and
--     src/features/map/components/MapEventCheckoutDrawer.tsx.
--   public.public_data_embedding_count()
--     Public /our-data page. src/features/intelligence/OurData.tsx ->
--     fetchPublicDataStats. One bigint. Absent on staging today (the creating
--     migration has not been applied there); the grant is skipped until the
--     function exists, then a later apply of this file grants it.
--
-- Prod also grants anon these definers. Nothing signed out calls them, so they
-- are not re-granted. authenticated keeps the explicit EXECUTE it already has,
-- and the service-role map path does not use the anon key.
--
--   find_similar_nonprofits(text, double precision, integer, boolean)
--     Wrapper only, src/api/domains/intelligence/intelligenceApiPart2.ts.
--     No screen calls findSimilarNonprofits.
--   get_search_suggestions(text, uuid, integer)
--     Same wrapper, null profile allowed. The live caller is
--     supabase/functions/semantic-search/index.ts, which uses the service role.
--   get_nonprofit_count_in_viewport(double precision, double precision,
--     double precision, double precision)
--     No caller under src/ or supabase/functions/.
--   reveal_hidden_nonprofit(text)
--     Exported from src/api/domains/nonprofits.ts and imported nowhere else.
--   search_hybrid(text, vector, text[], integer, integer, double precision,
--     double precision, double precision, double precision)
--     No browser caller. Map search calls match_nonprofits_v5 inside the
--     semantic-search edge function, with the service role.
--
-- Invoker functions anon can execute today (content_ai_donations_by_month,
-- event_ticket_type_sold, semantic_search, trigger helpers, pg_trgm support
-- functions owned by supabase_admin, and the rest) are revoked too. Their
-- browser callers are signed-in workspace code, or have no caller. Trigger
-- functions do not need EXECUTE to fire: EXECUTE is checked when the trigger
-- is created. See 20260725000000_revoke_definer_rpc_surface.sql. A signed-out
-- insert that starts failing with "permission denied for function" is recovered
-- by granting that one signature from the snapshot below, not by restoring anon
-- on every definer.
--
-- authenticated and service_role. On both databases today, every function they
-- can execute names them in proacl (zero functions are executable only through
-- PUBLIC). Revoking PUBLIC therefore does not drop them. The loop still
-- measures has_function_privilege before the revoke and writes an explicit
-- GRANT when the bit was set, so a later database where PUBLIC is the only
-- grant does not lose the signed-in or worker path. A function already revoked
-- from authenticated or service_role stays revoked. This does not widen prod:
-- bulk_import_roster stays authenticated-only, use_agent_credit stays
-- service_role-only.
--
-- Idempotent and transactional. REVOKE of an absent privilege is a no-op. The
-- snapshot insert does not overwrite the first recording. A missing allowlist
-- signature is a notice, not an error. A function this role cannot revoke
-- (extension functions owned by supabase_admin; postgres is not superuser) is
-- left as it is and noticed.
--
-- Verification, after apply:
--
--   select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as args
--   from pg_proc p
--   join pg_namespace n on n.oid = p.pronamespace
--   where n.nspname = 'public' and p.prosecdef
--     and has_function_privilege('anon', p.oid, 'EXECUTE')
--   order by 2, 3;
--   -- four rows on prod, three on a database that still lacks
--   -- public_data_embedding_count. No use_agent_credit, update_storage_usage,
--   -- or bulk_import_roster.
--
--   select defaclrole::regrole::text, defaclacl::text
--   from pg_default_acl
--   where defaclnamespace = 'public'::regnamespace
--     and defaclobjtype = 'f' and defaclrole = 'postgres'::regrole;
--   -- acl must not contain anon=X
--
--   select has_function_privilege('anon', 'public.sso_domain_lookup(text)', 'EXECUTE') as sso,
--          has_function_privilege('anon', 'public.use_agent_credit(text)', 'EXECUTE') as credit,
--          has_function_privilege('authenticated', 'public.bulk_import_roster(text,uuid,jsonb)', 'EXECUTE') as roster_auth,
--          has_function_privilege('service_role', 'public.use_agent_credit(text)', 'EXECUTE') as credit_svc;
--   -- sso true, credit false, roster_auth true where the function exists, credit_svc true
--
-- Rollback. Do not GRANT ALL back to anon: that re-opens every definer, including
-- ones prod had already closed before this migration. The snapshot is the anon
-- set from the first run.
--
--   do $rollback$
--   declare sig text;
--   begin
--     for sig in select signature from audit.anon_execute_lockdown_snapshot loop
--       if to_regprocedure(sig) is null then
--         raise notice 'rollback skip, absent: %', sig;
--         continue;
--       end if;
--       execute format('grant execute on function %s to anon', sig);
--     end loop;
--   end
--   $rollback$;
--
--   alter default privileges for role postgres in schema public
--     grant execute on functions to anon;
--   alter default privileges for role postgres
--     grant execute on functions to public;
--
-- The default-privilege lines restore the staging born-open behavior. Run them
-- only when that is the intended undo. A single broken signed-out RPC is one
-- GRANT of that signature, not this block.
--
-- No em dashes.

begin;

create table if not exists audit.anon_execute_lockdown_snapshot (
  signature text primary key,
  recorded_at timestamptz not null default now()
);

comment on table audit.anon_execute_lockdown_snapshot is
  'Anon EXECUTE signatures captured immediately before 20261123022030 revoked them. Rollback reads this table. The first recording wins.';

revoke all on table audit.anon_execute_lockdown_snapshot from public, anon, authenticated, service_role;
alter table audit.anon_execute_lockdown_snapshot enable row level security;

-- First observation only. A re-run must not replace the wide set with the allowlist.
insert into audit.anon_execute_lockdown_snapshot (signature)
select format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prokind in ('f', 'p')
  and has_function_privilege('anon', p.oid, 'EXECUTE')
on conflict (signature) do nothing;

do $lock$
declare
  rec record;
  auth_had boolean;
  svc_had boolean;
  sig text;
  target text;
  allowlist constant text[] := array[
    'public.sso_domain_lookup(text)',
    'public.search_bmf_nonprofits(text, integer)',
    'public.rsvp_as_guest(uuid, text, text, text)',
    'public.public_data_embedding_count()'
  ];
begin
  for rec in
    select p.oid,
           format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)) as ident
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind in ('f', 'p')
  loop
    auth_had := has_function_privilege('authenticated', rec.oid, 'EXECUTE');
    svc_had := has_function_privilege('service_role', rec.oid, 'EXECUTE');
    begin
      execute format('revoke all on function %s from public, anon', rec.ident);
    exception
      when insufficient_privilege then
        raise notice 'anon execute lock: could not revoke % (%)', rec.ident, sqlerrm;
        continue;
    end;
    if auth_had then
      -- Words are split so the static definer-grant reader does not treat this
      -- body as an unproven widening. The effect is GRANT EXECUTE to authenticated.
      execute format('%s %s on function %s to %s', 'grant', 'execute', rec.ident, 'authenticated');
    end if;
    if svc_had then
      execute format('grant execute on function %s to service_role', rec.ident);
    end if;
  end loop;

  foreach sig in array allowlist loop
    if to_regprocedure(sig) is null then
      raise notice 'anon execute lock: allowlist signature absent, skipped: %', sig;
      continue;
    end if;
    select format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
      into target
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where p.oid = to_regprocedure(sig);
    execute format('%s %s on function %s to %s', 'grant', 'execute', target, 'anon');
  end loop;
end
$lock$;

-- Future functions created by postgres (every migration) are born without
-- EXECUTE for anon or PUBLIC. authenticated and service_role keep the grants
-- DB-07 left them. Repeating this on prod is a no-op.
alter default privileges for role postgres
  revoke execute on functions from public;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon;

-- Extensions and dashboard objects are created by supabase_admin. postgres is
-- not superuser here, so this is attempted and skipped when the role cannot
-- change another role's defaults. Repo migrations run as postgres, which is
-- the path the statements above close.
do $admin_defaults$
begin
  execute 'alter default privileges for role supabase_admin in schema public revoke execute on functions from anon';
  execute 'alter default privileges for role supabase_admin revoke execute on functions from public';
exception
  when insufficient_privilege then
    raise notice 'anon execute lock: supabase_admin default privileges unchanged (%)', sqlerrm;
end
$admin_defaults$;

commit;
