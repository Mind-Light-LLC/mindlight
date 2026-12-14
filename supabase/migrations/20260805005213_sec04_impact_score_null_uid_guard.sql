-- 20260805005213_sec04_impact_score_null_uid_guard.sql
--
-- SEC-04, found while sweeping the SEC-02 population. Allocated by:
-- npm run migrations:new -- sec04_impact_score_null_uid_guard
--
-- public.get_impact_score(uuid) is SECURITY DEFINER, executable by
-- `authenticated` and not by `anon`. It is NOT one of the ten functions SEC-02
-- flags, because its body names auth.uid() and the detector's regex therefore
-- reads it as guarded. Reading the guard rather than grepping for it shows the
-- shape SEC-04 exists to name:
--
--   IF auth.uid() IS NOT NULL
--      AND target_profile_id IS DISTINCT FROM auth.uid()
--      AND NOT public.is_admin() THEN
--       RAISE EXCEPTION 'Not authorized to view another user''s impact score';
--   END IF;
--
-- The null test is a CONJUNCT of the raise condition rather than a precondition
-- of it. When auth.uid() is null the whole condition is false, no exception is
-- raised, and the function proceeds to return any profile's giving history:
-- donation count, lifetime total, distinct organisations, events attended,
-- shares, verified deliveries and monthly-giver status. That is donor data, and
-- the guard reads as protecting it while being exactly the thing SEC-04
-- describes, "an auth guard that a null user skips entirely".
--
-- HOW EXPLOITABLE IS IT TODAY, stated honestly rather than dramatised. Not
-- exploitable by the authenticated role, and this migration should not be
-- reported as closing a live hole:
--
--   * `anon` holds no EXECUTE on it (proacl: postgres, authenticated,
--     service_role only), so the role whose JWT genuinely carries no `sub`
--     cannot call it at all;
--   * a `authenticated` JWT issued by GoTrue always carries a `sub`, so
--     auth.uid() is non-null for every real session and the guard bites.
--
-- So the exposure is latent, and it is latent behind exactly one fact: an ACL
-- entry. `.claude/rules/security-truth.md` is explicit that unreachability
-- resting wholly on the absence of a grant re-arms the moment a grant is added,
-- and a blanket `grant execute on all functions in schema public to anon` is a
-- single line that somebody writes eventually. When that line is written this
-- becomes an unauthenticated read of every donor's giving history, and nothing
-- in the function would have changed.
--
-- THE FIX, AND WHICH INPUT IT VALIDATES. One statement is split into two. The
-- session is checked first, on its own, and a null session is refused outright.
-- Then `target_profile_id` is validated against the session exactly as before:
-- you may read your own score, a platform admin may read anyone's, nobody else
-- may read anyone else's. No scoring arithmetic, no column, no return shape and
-- no signature changes.
--
-- A SECOND NULL, FOUND WHILE RE-READING THE GUARD AGAINST ITS OWN INTENT, WHICH
-- IS THE STEP THE 2026-07-31 privilege escalation PROVES NOBODY TOOK. The
-- remaining conjunct is `NOT public.is_admin()`, and that helper is
--
--   RETURN (SELECT (role = 'admin') FROM public.profiles WHERE id = auth.uid());
--
-- a scalar subquery, so it yields NULL rather than false when the caller has no
-- public.profiles row, or has one whose role is null. `NOT NULL` is NULL,
-- `true AND NULL` is NULL, and PL/pgSQL's `IF NULL THEN` does NOT take the
-- branch. So the raise is skipped and the donor data is returned, by exactly
-- the same mechanism as the auth.uid() defect above, one conjunct to the right.
-- Splitting the null-session test out would have fixed one of the two and left
-- the other, while making the guard LOOK repaired.
--
-- Reachability of that second one, stated as honestly as the first: today every
-- one of the 22 rows in auth.users has a public.profiles row and none has a
-- null role, and the trigger `on_auth_user_created -> handle_new_user` keeps it
-- that way. So it is not exploitable now, and its safety rests entirely on that
-- trigger continuing to hold. Per the composition rule, a cited layer is part
-- of the claim, so the correct move is to stop depending on it rather than to
-- document the dependency: `coalesce(public.is_admin(), false)` makes the guard
-- two-valued and removes the trigger from this function's safety argument
-- altogether.
--
-- The behaviour that DOES change: a caller with a null auth.uid() now receives
-- 28000 instead of a donor's giving history. The only such caller today is
-- service_role, which is used by Edge. Grepped: the two call sites are
-- src/api/domains/impact.ts:20 and mobile/lib/api/impact.ts:41, both browser
-- clients carrying a user JWT. No Edge function calls this RPC, so no
-- server-side path is broken by the refusal. If one is added later it must pass
-- the user's JWT through, which is the correct pattern anyway.
--
-- VERB COVERAGE: one verb, EXECUTE. Both raises precede every SELECT the
-- function performs, so no branch reaches donor data with the guard
-- unevaluated. This is the change: previously one branch did.
--
-- COMPOSITION. The old code's safety argument was "anon cannot execute this",
-- which is a claim about the ACL rather than about the function. That layer was
-- introspected and it holds today. This migration removes the dependency
-- instead of documenting it, so after apply the function is safe on its own
-- terms and the ACL is defence in depth rather than the whole defence.
--
-- Not destructive: one CREATE OR REPLACE, no signature change, no data touched,
-- no grant changed. src/types/supabase.ts is unaffected.

create or replace function public.get_impact_score(target_profile_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
    result jsonb;
    donation_count integer; total_donated numeric; unique_orgs integer;
    events_attended integer; share_count integer; verified_count integer;
    is_monthly boolean; score integer := 0;
begin
    -- Its own statement. This is the whole fix: previously this test was the
    -- first conjunct of the raise condition below, so a null session made the
    -- condition false and skipped the authorization check entirely.
    if auth.uid() is null then
        raise exception 'get_impact_score: not signed in' using errcode = '28000';
    end if;

    -- coalesce is load-bearing, not defensive habit. public.is_admin() is
    --   RETURN (SELECT (role = 'admin') FROM public.profiles WHERE id = auth.uid());
    -- a scalar subquery, so it returns NULL rather than false for a caller with
    -- no profiles row or a null role. `NOT NULL` is NULL, `true AND NULL` is
    -- NULL, and `IF NULL THEN` does not take the branch, so the raise would be
    -- skipped and the function would return the target's data. Verified against
    -- prod: the subquery does evaluate to NULL for an unknown id. Coalescing to
    -- false makes this guard true or false and never unknown.
    if target_profile_id is distinct from auth.uid()
       and not coalesce(public.is_admin(), false) then
        raise exception 'Not authorized to view another user''s impact score'
            using errcode = '42501';
    end if;

    select count(*), coalesce(sum(amount), 0), count(distinct nonprofit_id) into donation_count, total_donated, unique_orgs
    from public.donations where (donor_id = target_profile_id or profile_id = target_profile_id) and status = 'completed';
    select count(*) into events_attended from public.event_rsvps where profile_id = target_profile_id;
    select count(*) into share_count from public.impact_shares where profile_id = target_profile_id;
    select count(*) into verified_count from public.donation_impact_tracking where donor_profile_id = target_profile_id and status in ('delivered','verified');
    select exists(select 1 from public.donations where (donor_id = target_profile_id or profile_id = target_profile_id) and is_recurring = true) into is_monthly;
    score := least(250, donation_count * 15);
    score := score + least(200, (total_donated / 50)::integer);
    score := score + least(150, unique_orgs * 30);
    score := score + least(100, events_attended * 20);
    score := score + least(100, share_count * 10);
    score := score + case when is_monthly then 100 else 0 end;
    score := score + least(100, verified_count * 25);
    score := least(1000, score);
    result := jsonb_build_object('score', score, 'total_donated', total_donated, 'donation_count', donation_count, 'unique_orgs', unique_orgs, 'events_attended', events_attended, 'share_count', share_count, 'verified_deliveries', verified_count, 'is_monthly_giver', is_monthly);
    return result;
end;
$function$;

comment on function public.get_impact_score(uuid) is
  'Returns a donor impact score. Refuses a session-less caller outright, then allows only the '
  'subject themselves or a platform admin. The null check is a separate statement, not a '
  'conjunct of the authorization test. SEC-04.';

-- ── Post-apply verification (run these, do not assume) ───────────────────────
--
-- 1. BOTH nulls are closed. Either one alone leaves the guard skippable, so
--    check them together and treat a single t as a failure:
--      select pg_get_functiondef(p.oid) ~ 'auth\.uid\(\) is null' as has_precondition,
--             pg_get_functiondef(p.oid) ~* 'IS NOT NULL\s*\n?\s*AND' as still_folded,
--             pg_get_functiondef(p.oid) ~ 'coalesce\(public\.is_admin\(\), false\)' as admin_coalesced
--        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public' and p.proname = 'get_impact_score';
--    Expect t, f, t.
--
-- 2. Signature and return shape unchanged, so no types regeneration is owed:
--      select p.proname || '(' || pg_catalog.oidvectortypes(p.proargtypes) || ') -> '
--             || pg_get_function_result(p.oid)
--        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public' and p.proname = 'get_impact_score';
--    Expect get_impact_score(uuid) -> jsonb.
--
-- 3. Grants unchanged:
--      select has_function_privilege('anon','public.get_impact_score(uuid)','EXECUTE') as anon,
--             has_function_privilege('authenticated','public.get_impact_score(uuid)','EXECUTE') as authed;
--    Expect f, t.
--
-- 4. Behavioural check as a real signed-in user: your own impact score still
--    loads on web and on mobile, requesting another profile's still raises
--    42501, and a platform admin can still read anyone's. Do NOT try to verify
--    this from psql: that connection is an RLS-bypassing superuser role with a
--    null auth.uid(), so after this migration it will correctly refuse, which
--    proves the new guard works and proves nothing about the product path.
