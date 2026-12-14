-- 20260805005300_revoke_anon_execute_internal_definer_rpcs.sql
--
-- Close the two anon-reachable SECURITY DEFINER RPCs that nothing legitimate
-- calls. Neither function body is changed, so no caller that was authorized
-- before can be refused something it was previously allowed to do.
--
-- ==========================================================================
-- 1. public.public_map_items_sync_from_location(uuid)
-- ==========================================================================
-- An unauthenticated WRITE endpoint. It runs as its owner and performs INSERT,
-- UPDATE and DELETE on `public.public_map_items`, the table behind the public
-- Giving Map, taking a caller-supplied source id and no authorization check of
-- any kind.
--
-- COMPOSITION, because the safety argument here depends on a second layer.
-- `public_map_items` has RLS enabled, and its only policy is
-- `public_map_items_select_published` (SELECT, roles {anon, authenticated},
-- qual `is_published = true`). There is NO insert, update or delete policy, so
-- RLS default-denies those three verbs. But `anon` holds the INSERT, UPDATE and
-- DELETE table grants on it (verified live 2026-08-04), which is what makes the
-- policy set the only thing standing between anon and a write. A SECURITY
-- DEFINER function bypasses RLS by construction, so this function is a hole
-- straight through the layer that is doing all of the work. The denial is real
-- for a direct PostgREST write and absent for this call.
--
-- The damage is bounded rather than zero: the body derives every value from
-- `nonprofit_locations` by id, so a caller cannot choose what gets written and
-- the result converges on the truth the trigger would have written anyway. What
-- anon does get is an unauthenticated, unrated write amplifier that touches a
-- public table and bumps `updated_at` on every call.
--
-- WHO STILL NEEDS IT. Nothing in the application: it appears nowhere in `src/`,
-- `supabase/functions/`, `api/` or `scripts/` except the generated
-- `src/types/supabase.ts`. Its one real caller is the trigger function
-- `public.public_map_items_after_location_row()`, which is SECURITY DEFINER and
-- owned by `postgres`, so its `PERFORM` runs as `postgres`, which keeps its
-- explicit EXECUTE grant. The trigger path is unaffected by this revoke.
--
-- ==========================================================================
-- 2. public.scary_accurate_discovery(vector, text, float8, float8, float8, int)
-- ==========================================================================
-- Anon-reachable, definer, no authorization check, and DEAD BY CONSTRUCTION.
-- Its body selects `n.location->>'city'` and `n.location->>'state'`, but
-- `public.nonprofits.location` is `text`, not `json` or `jsonb`. There is no
-- `text ->> unknown` operator, so the statement fails at parse time on every
-- invocation regardless of data. Verified by calling it live on 2026-08-04:
--
--   ERROR: operator does not exist: text ->> unknown
--   LINE 6:   n.location->>'city' as city,
--
-- It is therefore not leaking anything today. It is revoked because it is a
-- loaded anon surface with no working consumer: the day `nonprofits.location`
-- becomes jsonb, this function silently starts returning rows to anonymous
-- callers with no filter on `status`, and nobody re-reviews a function that was
-- already exposed. `src/api/domains/intelligence/intelligenceApiPart1.ts`
-- (`collectiveDiscovery`) calls it and receives an error today; after this it
-- receives a different error. No working behaviour changes.
--
-- ==========================================================================
-- BOTH GRANT PATHS
-- ==========================================================================
-- `public_map_items_sync_from_location` holds anon EXECUTE only through PUBLIC,
-- so the line naming it in `20260725000000_revoke_definer_rpc_surface.sql`
-- ("revoke ... from anon, authenticated") removes nothing: revoking from a role
-- does not take away a privilege held through PUBLIC. That migration is also
-- still unapplied. `scary_accurate_discovery` is the mirror case, an explicit
-- anon grant and no PUBLIC entry. Naming PUBLIC, anon and authenticated
-- together is what covers both, and is the correction this file exists to make.
--
-- Idempotent: REVOKE of a privilege that is not held is a no-op, and a signature
-- that does not resolve is skipped rather than aborting the migration.

do $$
declare
  sig text;
  sigs constant text[] := array[
    'public.public_map_items_sync_from_location(uuid)',
    'public.scary_accurate_discovery(vector, text, double precision, double precision, double precision, integer)'
  ];
begin
  foreach sig in array sigs loop
    if to_regprocedure(sig) is null then
      raise notice 'skipped (absent on this database): %', sig;
      continue;
    end if;
    execute format('revoke execute on function %s from public, anon, authenticated', sig);
  end loop;
end $$;

comment on function public.public_map_items_sync_from_location(uuid) is
  'Internal map projection helper. Called only by the public_map_items_after_location_row trigger, which is SECURITY DEFINER and owned by postgres. Not granted to anon or authenticated: it writes public_map_items, a table whose RLS carries a SELECT policy only, so a definer call from the browser would bypass the default-deny that is the sole control on writes there.';
