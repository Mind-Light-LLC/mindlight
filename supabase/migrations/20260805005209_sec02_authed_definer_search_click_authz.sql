-- 20260805005209_sec02_authed_definer_search_click_authz.sql
--
-- Allocated by: npm run migrations:new -- sec02_authed_definer_search_click_authz
--
-- SEC-02. public.record_search_click(uuid, text) is SECURITY DEFINER, is
-- executable by `authenticated`, is NOT executable by `anon`, and contains no
-- authorization check. Introspected on prod 2026-08-04, acl:
-- {postgres=X, authenticated=X, service_role=X}.
--
-- The live body:
--
--   UPDATE public.search_queries
--      SET clicked_nonprofit_ids = array_append(coalesce(clicked_nonprofit_ids,'{}'),
--                                               p_nonprofit_id)
--    WHERE id = p_query_id
--      AND NOT (p_nonprofit_id = ANY(coalesce(clicked_nonprofit_ids,'{}')));
--
-- The row is selected by a caller-supplied id and nothing else. Both inputs are
-- caller-supplied and neither is checked.
--
-- WHAT THE DEFINER BYPASS BUYS AN ATTACKER. public.search_queries has RLS
-- enabled and exactly two policies:
--
--   "Service role manages search queries"  ALL    TO service_role  USING true
--   "Users can view own search history"    SELECT TO authenticated
--                                          USING (profile_id = auth.uid())
--
-- There is no INSERT or UPDATE policy for `authenticated`, so under RLS every
-- browser write to this table is denied and a browser read is confined to the
-- caller's own rows. The definer escalation is the only thing that makes the
-- write possible, and it makes it possible against ANY row, including rows
-- belonging to other users that the same caller is not even allowed to read.
--
-- The column being written is the click-through signal the search ranking
-- learns from (src/api/domains/intelligence/intelligenceApiPart2.ts:13,
-- "teaches ImpactRank what matters"). So this is a ranking-poisoning primitive:
-- append any organisation id to any user's query row, as many distinct query
-- rows as you can name, and move that organisation up the results. Discovery
-- placement is the product's differentiator, which makes the integrity of this
-- column a real target rather than a theoretical one.
--
-- THE FIX, AND WHICH INPUTS IT VALIDATES.
--
--   p_query_id  is validated by narrowing the UPDATE predicate with
--               `profile_id = auth.uid()`. The caller can now only teach the
--               ranking from their OWN searches. This is the same predicate the
--               table's existing SELECT policy uses, so the set of rows the
--               function may write is now exactly the set the caller may read,
--               which is the invariant the definer bypass had broken.
--
--   p_nonprofit_id is NOT validated as a real organisation, and that is
--               deliberate: it is already only appendable to the caller's own
--               row, an existence check would add a per-click read for no
--               authorization gain, and the column is a text array of ids with
--               no foreign key today. What it is no longer able to do is reach
--               a row belonging to somebody else.
--
-- A row with a NULL profile_id (an anonymous search) becomes unreachable
-- through this function. That is correct rather than a regression: `anon` holds
-- no EXECUTE on it, so an anonymous searcher could never have called it, and an
-- authenticated caller has no business claiming an anonymous session's clicks.
-- public.search_queries currently holds 0 rows, so no live row changes
-- behaviour on apply.
--
-- VERB COVERAGE: one verb, EXECUTE. The guard is not a separate statement that
-- could be skipped past; it is a conjunct of the UPDATE's own WHERE clause, so
-- there is no path to the write that does not evaluate it. The explicit null
-- check above it exists so a session-less caller gets a refusal rather than a
-- silent no-op.
--
-- COMPOSITION. This fix depends on public.search_queries.profile_id actually
-- carrying the searching user. Introspected: the column exists and is
-- `uuid NULL`, and the table's own SELECT policy already treats it as the
-- owner column. Rows are written by service_role (the only ALL policy), and
-- whether that writer always populates profile_id is a property of the search
-- edge path, not of this function. Recorded as a dependency rather than a fact:
-- if that writer leaves profile_id null, click learning stops for those rows.
-- It fails closed, which is the right direction, but it is a behaviour change
-- someone should see rather than discover.
--
-- Not destructive: one CREATE OR REPLACE, no signature change, no data touched,
-- no grant changed. src/types/supabase.ts is unaffected.

create or replace function public.record_search_click(
  p_query_id uuid,
  p_nonprofit_id text
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
begin
  -- Its own statement, not a conjunct. A null test folded into a larger AND is
  -- the SEC-04 shape, where a null user skips the guard entirely.
  if v_uid is null then
    raise exception 'record_search_click: not signed in' using errcode = '28000';
  end if;

  update public.search_queries
  set clicked_nonprofit_ids = array_append(coalesce(clicked_nonprofit_ids, '{}'), p_nonprofit_id)
  where id = p_query_id
    -- The whole fix. p_query_id no longer selects the row on its own.
    and profile_id = v_uid
    and not (p_nonprofit_id = any(coalesce(clicked_nonprofit_ids, '{}')));
end;
$function$;

comment on function public.record_search_click(uuid, text) is
  'Records a search result click on the CALLER''S OWN query row. p_query_id is constrained by '
  'profile_id = auth.uid(), so the writable row set matches the readable row set defined by the '
  'table''s SELECT policy. SEC-02.';

-- ── Post-apply verification (run these, do not assume) ───────────────────────
--
-- 1. It now names an authorization helper, so SEC-02 stops counting it:
--      select p.proname
--        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public' and p.proname = 'record_search_click'
--         and pg_get_functiondef(p.oid) !~* '(is_platform_admin|is_member_of_tenant|nonprofit_team_role_tier|check_nonprofit_access|auth\.uid)';
--    Expect 0 rows.
--
-- 2. The predicate really carries the owner test:
--      select pg_get_functiondef(p.oid) ~ 'profile_id = v_uid' as scoped
--        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public' and p.proname = 'record_search_click';
--    Expect t.
--
-- 3. Signature unchanged, so no types regeneration is owed:
--      select p.proname || '(' || pg_catalog.oidvectortypes(p.proargtypes) || ') -> '
--             || pg_get_function_result(p.oid)
--        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public' and p.proname = 'record_search_click';
--    Expect record_search_click(uuid, text) -> void.
--
-- 4. Behavioural check: run a search while signed in, click a result, and
--    confirm clicked_nonprofit_ids on YOUR row grows. Then call the RPC with
--    another user's query id; it must leave that row untouched.
--    (public.search_queries holds 0 rows today, so step 4 needs a search first.)
