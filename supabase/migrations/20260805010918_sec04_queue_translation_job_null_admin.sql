-- 20260805010918_sec04_queue_translation_job_null_admin.sql
--
-- SEC-04, the second instance of the defect found in 20260805005213. Allocated
-- by: npm run migrations:new -- sec04_queue_translation_job_null_admin
--
-- public.queue_translation_job(text, text, text, text, text, jsonb) is
-- SECURITY DEFINER, executable by `authenticated`, not by `anon`. It is NOT one
-- of the ten SEC-02 flags: it names auth.uid(), checks it explicitly, and then
-- checks organisation membership, so on a read it looks like one of the better
-- guarded functions in the set. The live guard:
--
--   IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
--   IF target_nonprofit_id IS NOT NULL AND NOT public.is_admin()
--      AND NOT EXISTS (SELECT 1 FROM public.nonprofit_team nt
--                      WHERE nt.nonprofit_id = target_nonprofit_id
--                        AND nt.profile_id = auth.uid()) THEN
--       RAISE EXCEPTION 'Forbidden: You do not have access to this nonprofit';
--   END IF;
--
-- The session test is already its own statement, which is why this is not the
-- same bug as get_impact_score even though it is the same class. The defect is
-- the middle conjunct. public.is_admin() is
--
--   RETURN (SELECT (role = 'admin') FROM public.profiles WHERE id = auth.uid());
--
-- a scalar subquery, so it yields NULL rather than false for a caller with no
-- public.profiles row or a null role. Then `NOT NULL` is NULL, and for a
-- non-member the whole condition is `true AND NULL AND true`, which is NULL.
-- PL/pgSQL's `IF NULL THEN` does not take the branch, so the RAISE is skipped
-- and the INSERT proceeds. A caller in that state can queue translation jobs
-- against any organisation id, with an arbitrary entity type, entity id and
-- jsonb payload, all attributed to themselves via `requested_by`.
--
-- REACHABILITY, stated as honestly as in the sibling migration. Not exploitable
-- today: all 22 rows in auth.users have a public.profiles row, none has a null
-- role, and the trigger `on_auth_user_created -> handle_new_user` keeps it that
-- way. So the function's safety rests entirely on that trigger holding, which
-- the composition rule in .claude/rules/security-truth.md says makes the
-- trigger part of this function's claim. The right response to a cited layer is
-- to stop depending on it where that is cheap, and here it is one token.
--
-- WHY THIS IS A SEPARATE MIGRATION rather than a line in 20260805005213. Same
-- class, different function, different subsystem, and separately revertible.
-- Bundling them would mean a rollback of the impact-score change also silently
-- reopened this one.
--
-- THE FIX, AND WHICH INPUT IT VALIDATES. `coalesce(public.is_admin(), false)`
-- makes the platform-admin branch two-valued, so the condition is now true or
-- false and never unknown, and `target_nonprofit_id` is once again genuinely
-- validated against the caller's membership for every caller rather than for
-- every caller who happens to have a profiles row. Nothing else changes: same
-- signature, same columns, same insert, same `requested_by = auth.uid()`.
--
-- WHAT THIS MIGRATION DELIBERATELY DOES NOT CHANGE, so that the diff stays one
-- idea. Two properties of the existing guard are preserved as they are:
--
--   * A NULL `target_nonprofit_id` skips the membership test entirely, by the
--     first conjunct. That is the "global job" path and appears deliberate.
--   * The membership test does not filter on `nonprofit_team.status`, so a
--     'pending' or 'inactive' member still passes. Every other function in this
--     cell's sweep requires 'active', so this one is now the outlier. It is a
--     tightening rather than a null-safety fix, it could refuse a flow that is
--     working today, and it wants its own cell.
--
-- VERB COVERAGE: one verb, EXECUTE. Both raises precede the single INSERT, and
-- after this change neither can be reached with its condition unknown.
--
-- COMPOSITION. After this migration the function depends on no layer it does
-- not read for itself: it queries public.nonprofit_team directly as the
-- definer, and public.is_admin() can no longer return an answer that means
-- neither yes nor no. Its one remaining external dependency is auth.uid()
-- resolving from the verified JWT.
--
-- Not destructive: one CREATE OR REPLACE, no signature change, no data touched,
-- no grant changed. src/types/supabase.ts is unaffected.

create or replace function public.queue_translation_job(
    target_nonprofit_id text,
    target_entity_type text,
    target_entity_id text,
    job_source_locale text,
    job_target_locale text,
    job_payload jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
    new_job_id uuid;
begin
    -- Left exactly as it was, bare RAISE and all. Adding `using errcode` here
    -- would change the SQLSTATE these two raises report from P0001, which is a
    -- behaviour change this migration has no reason to make.
    if auth.uid() is null then
        raise exception 'Authentication required';
    end if;

    -- coalesce is the fix. Without it public.is_admin() returns NULL for a
    -- caller with no public.profiles row, `NOT NULL` is NULL, the whole
    -- condition evaluates to NULL, and `IF NULL THEN` skips the raise.
    if target_nonprofit_id is not null
       and not coalesce(public.is_admin(), false)
       and not exists (
         select 1 from public.nonprofit_team nt
         where nt.nonprofit_id = target_nonprofit_id
           and nt.profile_id = auth.uid()
       ) then
        raise exception 'Forbidden: You do not have access to this nonprofit';
    end if;

    insert into public.translation_jobs (
        nonprofit_id, entity_type, entity_id, source_locale, target_locale, payload, requested_by
    )
    values (
        target_nonprofit_id, target_entity_type, target_entity_id,
        coalesce(job_source_locale, 'en'), job_target_locale,
        coalesce(job_payload, '{}'::jsonb), auth.uid()
    )
    returning id into new_job_id;

    return new_job_id;
end;
$function$;

comment on function public.queue_translation_job(text, text, text, text, text, jsonb) is
  'Queues a translation job for an organisation the CALLER belongs to, or for a platform admin, '
  'or with a null organisation id for a global job. The platform-admin branch is coalesced so '
  'the membership test cannot be skipped by a NULL. SEC-04.';

-- ── Post-apply verification (run these, do not assume) ───────────────────────
--
-- 1. The negation can no longer evaluate to unknown:
--      select pg_get_functiondef(p.oid) ~ 'coalesce\(public\.is_admin\(\), false\)' as coalesced,
--             pg_get_functiondef(p.oid) ~ 'not public\.is_admin\(\)' as still_bare
--        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public' and p.proname = 'queue_translation_job';
--    Expect t, f.
--
-- 2. Signature and return type unchanged, so no types regeneration is owed:
--      select p.proname || '(' || pg_catalog.oidvectortypes(p.proargtypes) || ') -> '
--             || pg_get_function_result(p.oid)
--        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public' and p.proname = 'queue_translation_job';
--    Expect queue_translation_job(text, text, text, text, text, jsonb) -> uuid.
--
-- 3. search_path is still the empty string, which is what makes every reference
--    in the body require its schema:
--      select p.proconfig
--        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public' and p.proname = 'queue_translation_job';
--    Expect {"search_path="}.
--
-- 4. The two raises still report P0001, because this migration deliberately did
--    not add errcodes to them:
--      select pg_get_functiondef(p.oid) ~ 'using errcode' as added_errcodes
--        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public' and p.proname = 'queue_translation_job';
--    Expect f.
--
-- 5. Behavioural check as a real signed-in user: queue a translation for your
--    own organisation and confirm the row lands in public.translation_jobs with
--    requested_by set to you. Then call it with another organisation's id; it
--    must raise 'Forbidden: You do not have access to this nonprofit' and
--    insert nothing.
