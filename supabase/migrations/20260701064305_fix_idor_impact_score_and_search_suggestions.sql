-- 20260701064305_fix_idor_impact_score_and_search_suggestions.sql
-- SECURITY (Wave 2, IDOR): two SECURITY DEFINER RPCs took a profile id from the
-- caller and returned that profile's private data with no ownership check.
--
-- 1. get_impact_score(target_profile_id): returns a donor's private financials
--    (total_donated, donation_count, unique_orgs, recurring status). anon and
--    authenticated both had EXECUTE, so anyone with the public anon key could
--    iterate UUIDs and harvest every donor's lifetime giving. Fix: reject an
--    authenticated caller asking for a profile that is not their own (admins and
--    the service role are still allowed), and revoke anon EXECUTE entirely
--    (there is no logged-out use for a private impact score). Sole caller is the
--    donor's own portfolio (src/api/domains/impact.ts), which passes its own id.
--
-- 2. get_search_suggestions(prefix, p_profile_id, limit_count): the `personal`
--    branch read search_queries for the caller-supplied p_profile_id, leaking any
--    user's recent search history. Fix: scope `personal` to auth.uid() and ignore
--    the supplied id. The `popular` (aggregate) and `curated` (static) branches
--    stay public, so anon logged-out search still works and simply returns no
--    personal rows. No revoke needed here.
--
-- Both are idempotent create-or-replace; no signature change, so no frontend
-- change and no type regen.

-- 1. get_impact_score: ownership guard + revoke anon
create or replace function public.get_impact_score(target_profile_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
DECLARE
    result JSONB;
    donation_count INTEGER; total_donated NUMERIC; unique_orgs INTEGER;
    events_attended INTEGER; share_count INTEGER; verified_count INTEGER;
    is_monthly BOOLEAN; score INTEGER := 0;
BEGIN
    -- Ownership guard: an authenticated caller may only read their own score
    -- (admins may read any). Service role / migrations (auth.uid() IS NULL) are
    -- unaffected. anon is blocked outright by the revoke below.
    IF auth.uid() IS NOT NULL
       AND target_profile_id IS DISTINCT FROM auth.uid()
       AND NOT public.is_admin() THEN
        RAISE EXCEPTION 'Not authorized to view another user''s impact score'
            USING ERRCODE = '42501';
    END IF;

    SELECT COUNT(*), COALESCE(SUM(amount), 0), COUNT(DISTINCT nonprofit_id) INTO donation_count, total_donated, unique_orgs
    FROM public.donations WHERE (donor_id = target_profile_id OR profile_id = target_profile_id) AND status = 'completed';
    SELECT COUNT(*) INTO events_attended FROM public.event_rsvps WHERE profile_id = target_profile_id;
    SELECT COUNT(*) INTO share_count FROM public.impact_shares WHERE profile_id = target_profile_id;
    SELECT COUNT(*) INTO verified_count FROM public.donation_impact_tracking WHERE donor_profile_id = target_profile_id AND status IN ('delivered','verified');
    SELECT EXISTS(SELECT 1 FROM public.donations WHERE (donor_id = target_profile_id OR profile_id = target_profile_id) AND is_recurring = TRUE) INTO is_monthly;
    score := LEAST(250, donation_count * 15);
    score := score + LEAST(200, (total_donated / 50)::INTEGER);
    score := score + LEAST(150, unique_orgs * 30);
    score := score + LEAST(100, events_attended * 20);
    score := score + LEAST(100, share_count * 10);
    score := score + CASE WHEN is_monthly THEN 100 ELSE 0 END;
    score := score + LEAST(100, verified_count * 25);
    score := LEAST(1000, score);
    result := jsonb_build_object('score', score, 'total_donated', total_donated, 'donation_count', donation_count, 'unique_orgs', unique_orgs, 'events_attended', events_attended, 'share_count', share_count, 'verified_deliveries', verified_count, 'is_monthly_giver', is_monthly);
    RETURN result;
END; $function$;

revoke execute on function public.get_impact_score(uuid) from anon;

-- 2. get_search_suggestions: scope the personal branch to the authenticated caller
create or replace function public.get_search_suggestions(prefix text, p_profile_id uuid DEFAULT NULL::uuid, limit_count integer DEFAULT 8)
 returns TABLE(suggestion text, source text, search_count bigint)
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
BEGIN
    IF LENGTH(TRIM(prefix)) < 2 THEN RETURN; END IF;
    RETURN QUERY
    WITH
    popular AS (
        SELECT LOWER(TRIM(sq.query)) AS q, COUNT(*) AS cnt, 'popular'::TEXT AS src
        FROM public.search_queries sq
        WHERE LOWER(TRIM(sq.query)) ILIKE prefix || '%' AND sq.result_count > 0
          AND sq.created_at > NOW() - INTERVAL '90 days'
        GROUP BY LOWER(TRIM(sq.query)) HAVING COUNT(*) >= 2
        ORDER BY cnt DESC LIMIT limit_count
    ),
    personal AS (
        -- Scoped to the authenticated caller only (auth.uid()); the caller-supplied
        -- p_profile_id is intentionally ignored to prevent reading another user's
        -- search history. anon (auth.uid() IS NULL) gets no personal rows.
        SELECT DISTINCT ON (LOWER(TRIM(sq.query)))
            LOWER(TRIM(sq.query)) AS q, 1::BIGINT AS cnt, 'personal'::TEXT AS src
        FROM public.search_queries sq
        WHERE auth.uid() IS NOT NULL AND sq.profile_id = auth.uid()
          AND LOWER(TRIM(sq.query)) ILIKE prefix || '%' AND sq.created_at > NOW() - INTERVAL '30 days'
        ORDER BY LOWER(TRIM(sq.query)), sq.created_at DESC LIMIT 3
    ),
    curated AS (
        SELECT q, 0::BIGINT AS cnt, 'curated'::TEXT AS src
        FROM (VALUES
            ('nonprofits helping with homelessness'), ('food banks near me'),
            ('youth education programs'), ('environmental conservation organizations'),
            ('mental health services'), ('animal rescue and welfare'),
            ('community development'), ('veterans support services'),
            ('disaster relief organizations'), ('arts and culture nonprofits'),
            ('healthcare access programs'), ('immigrant and refugee services'),
            ('affordable housing nonprofits'), ('job training and workforce development'),
            ('domestic violence prevention')
        ) AS seeds(q)
        WHERE q ILIKE prefix || '%' LIMIT 3
    ),
    combined AS (
        SELECT q, cnt, src, 1 AS priority FROM personal
        UNION ALL SELECT q, cnt, src, 2 AS priority FROM popular WHERE q NOT IN (SELECT q FROM personal)
        UNION ALL SELECT q, cnt, src, 3 AS priority FROM curated
            WHERE q NOT IN (SELECT q FROM personal) AND q NOT IN (SELECT q FROM popular)
    )
    SELECT c.q AS suggestion, c.src AS source, c.cnt AS search_count
    FROM combined c ORDER BY c.priority, c.cnt DESC LIMIT limit_count;
END;
$function$;
