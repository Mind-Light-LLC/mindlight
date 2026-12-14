-- 20260805005210_sec02_authed_definer_demo_workspace_authz.sql
--
-- Allocated by: npm run migrations:new -- sec02_authed_definer_demo_workspace_authz
--
-- SEC-02. public.provision_demo_workspace(uuid) is SECURITY DEFINER, is
-- executable by `authenticated`, is NOT executable by `anon`, and contains no
-- authorization check. Introspected on prod 2026-08-04, acl:
-- {postgres=X, authenticated=X, service_role=X}.
--
-- It takes `p_user_id uuid` and, without ever consulting the session, creates a
-- whole organisation and then writes that caller-supplied uuid into two
-- authority rows:
--
--   INSERT INTO public.nonprofit_team   (..., profile_id, role, ...)
--        VALUES (v_np_id, p_user_id, 'founder', ..., 'active', ...)
--   INSERT INTO public.nonprofit_admins (..., user_id, role, status)
--        VALUES (v_np_id, p_user_id, 'owner', 'active')
--
-- WHAT THE DEFINER BYPASS BUYS AN ATTACKER. `authenticated` holds SELECT and
-- UPDATE on public.nonprofit_team and no INSERT grant at all, so the browser
-- role cannot create a team row by any other route. The definer escalation is
-- the only thing that can, and it currently writes whatever uuid it is handed.
-- So any signed-up user can:
--
--   * mint organisations attributed to OTHER people, seeding a stranger's
--     account with a founder row, an owner row, seven donations, four grant
--     rows and a chat channel they never asked for. Since role is written as
--     'founder' and status as 'active', that stranger's workspace switcher
--     genuinely gains an organisation;
--   * repeat the call without limit. Each call inserts roughly forty rows
--     across ten tables including public.nonprofits, public.donations and
--     public.nonprofit_grants.
--
-- Reachability is live: src/lib/demoWorkspace.ts:86 calls the RPC from the
-- browser with a client-supplied id.
--
-- THE FIX, AND WHICH INPUT IT VALIDATES. `p_user_id` is validated against the
-- session two ways, and neither is a silent coercion:
--
--   * a session-less caller is refused outright;
--   * a `p_user_id` naming anyone other than the caller is refused with 42501
--     rather than quietly rewritten, so a client bug surfaces as an error
--     instead of provisioning the wrong workspace;
--   * every row the function writes then uses auth.uid(), never the parameter,
--     so even if the check above were ever weakened the rows still land on the
--     session's own identity.
--
-- The parameter is kept in the signature because src/types/supabase.ts declares
-- `Args: { p_user_id: string }` and the single call site passes it. Dropping it
-- is a signature change, a types regeneration and a client change, for no
-- security gain now that it is validated.
--
-- WHAT THIS MIGRATION DELIBERATELY DOES NOT FIX. The only limit on how many
-- demo workspaces one account can create is a localStorage key with a 24 hour
-- client-side expiry (src/lib/demoWorkspace.ts, DEMO_CACHE_KEY). Clearing site
-- data resets it. After this migration an attacker can no longer create
-- organisations in anyone else's name, but can still create unbounded
-- organisations in their own, which is a storage and moderation problem rather
-- than an authorization one. It needs a product decision about the cap and a
-- reaper for expired ephemeral rows, so it is a separate unit of work and is
-- not smuggled into a security fix. Live count of is_ephemeral organisations
-- today: 0.
--
-- VERB COVERAGE: one verb, EXECUTE. Both raises sit above the first INSERT, and
-- no branch reaches a write with the guard unevaluated.
--
-- COMPOSITION. This fix rests on no layer it cannot see. It does not delegate
-- to a helper, and it does not rely on RLS on any table it writes, since it
-- runs as `postgres` for which rolbypassrls is true. Its one external
-- dependency is auth.uid() resolving from the verified JWT, the same property
-- every RLS policy on this database already rests on.
--
-- Not destructive: one CREATE OR REPLACE, no signature change, no existing row
-- touched, no grant changed. src/types/supabase.ts is unaffected.

create or replace function public.provision_demo_workspace(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
    v_np_id text;
    v_event_id uuid;
    v_channel_id uuid;
    v_uid uuid := auth.uid();
begin
    -- Its own statement, not a conjunct. A null test folded into a larger AND
    -- is the SEC-04 shape, where a null user skips the guard entirely.
    if v_uid is null then
        raise exception 'provision_demo_workspace: not signed in' using errcode = '28000';
    end if;

    -- Refuse rather than silently rewrite, so a caller asking for someone
    -- else's workspace learns that it was refused.
    if p_user_id is not null and p_user_id <> v_uid then
        raise exception 'provision_demo_workspace: you may only provision your own demo workspace'
          using errcode = '42501';
    end if;

    -- Every write below uses v_uid, never p_user_id.
    v_np_id := 'demo-' || substr(v_uid::text, 1, 8) || '-' || substr(md5(now()::text), 1, 6);

    -- ── Create the nonprofit ──────────────────────────────────────────────
    insert into public.nonprofits (
        id, name, description, mission_statement,
        city, state, address,
        focus_areas, ein,
        logo_url, website_url,
        plan_type, subscription_status,
        is_ephemeral, ephemeral_created_at,
        created_at
    ) values (
        v_np_id,
        'Horizon Youth Foundation',
        'Empowering underserved youth through education, mentorship, and creative arts programming across Los Angeles County.',
        'To break the cycle of poverty by providing every young person with the tools, mentors, and creative outlets they need to build a thriving future.',
        'Los Angeles', 'CA', '1847 W Martin Luther King Jr Blvd, Los Angeles, CA 90062',
        array['Education', 'Youth Development', 'Arts & Culture', 'Mentorship'],
        '95-' || lpad(floor(random() * 10000000)::text, 7, '0'),
        null, 'https://horizonyouthfoundation.org',
        'verified', 'active',
        true, now(),
        now()
    );

    -- ── Add the demo user as founder on the team ──────────────────────────
    insert into public.nonprofit_team (nonprofit_id, profile_id, role, job_title, status, joined_at, is_public)
    values (v_np_id, v_uid, 'founder', 'Executive Director', 'active', now(), true);

    -- ── Add the demo user as admin ────────────────────────────────────────
    insert into public.nonprofit_admins (nonprofit_id, user_id, role, status)
    values (v_np_id, v_uid, 'owner', 'active');

    -- ── Seed: Board Members ───────────────────────────────────────────────
    insert into public.nonprofit_board (nonprofit_id, name, role, email, bio, is_active) values
        (v_np_id, 'Dr. Maria Chen', 'Chair', 'mchen@example.org', 'Professor of Education Policy at UCLA. 20+ years in youth advocacy.', true),
        (v_np_id, 'James Washington', 'Vice Chair', 'jwashington@example.org', 'CEO of Washington Consulting Group. Lifelong mentor and community leader.', true),
        (v_np_id, 'Priya Sharma', 'Treasurer', 'psharma@example.org', 'CPA, Partner at Deloitte. Specialist in nonprofit financial governance.', true),
        (v_np_id, 'Carlos Rivera', 'Secretary', 'crivera@example.org', 'Attorney at Rivera & Associates. Pro bono advocate for education access.', true),
        (v_np_id, 'Amara Johnson', 'Member', 'ajohnson@example.org', 'Former program alumna. Now a software engineer at Google, giving back.', true);

    -- ── Seed: Strategy / Goals ────────────────────────────────────────────
    insert into public.nonprofit_strategy (nonprofit_id, strategy_type, title, description, target_date, status, progress, priority) values
        (v_np_id, 'goal', 'Serve 500 youth by Q3 2026', 'Expand enrollment across all three after-school sites to reach 500 active participants.', '2026-09-30', 'active', 62, 'high'),
        (v_np_id, 'initiative', 'Launch Creative Arts Lab', 'Build a dedicated media production studio for youth documentary and music projects.', '2026-06-15', 'active', 35, 'high'),
        (v_np_id, 'milestone', 'Secure $500K in grants', 'Close three major foundation grants to fund 2026-2027 programs.', '2026-12-31', 'active', 40, 'critical'),
        (v_np_id, 'okr', 'Improve program retention to 85%', 'Implement mentorship pairing and family engagement strategies.', '2026-08-31', 'active', 55, 'medium');

    -- ── Seed: Outputs / Impact Metrics ────────────────────────────────────
    insert into public.nonprofit_outputs (nonprofit_id, output_type, quantity, period_start, period_end, notes, verified) values
        (v_np_id, 'Youth served', 347, '2025-09-01', '2026-02-28', 'After-school programs at 3 sites', true),
        (v_np_id, 'Mentorship hours', 4200, '2025-09-01', '2026-02-28', '1-on-1 and group sessions', true),
        (v_np_id, 'Workshops delivered', 86, '2025-09-01', '2026-02-28', 'STEM, arts, financial literacy', true),
        (v_np_id, 'College applications supported', 42, '2025-10-01', '2026-01-31', 'Seniors placed into 4-year universities', true),
        (v_np_id, 'Meals provided', 12500, '2025-09-01', '2026-02-28', 'Free snacks and dinners at all sites', false);

    -- ── Seed: Donations ───────────────────────────────────────────────────
    insert into public.donations (nonprofit_id, amount, currency, status, donor_name, donor_email, message, created_at) values
        (v_np_id, 5000.00, 'usd', 'completed', 'The Annenberg Foundation', 'grants@annenberg.org', 'Annual program support', now() - interval '45 days'),
        (v_np_id, 2500.00, 'usd', 'completed', 'Sarah Mitchell', 'sarah.m@gmail.com', 'Keep up the incredible work!', now() - interval '30 days'),
        (v_np_id, 1000.00, 'usd', 'completed', 'David Park', 'dpark@outlook.com', 'In honor of my daughter who graduated from your program.', now() - interval '21 days'),
        (v_np_id, 250.00, 'usd', 'completed', 'Anonymous', null, null, now() - interval '14 days'),
        (v_np_id, 500.00, 'usd', 'completed', 'Maria Gonzalez', 'mgonzalez@yahoo.com', 'Monthly recurring, love your mission', now() - interval '7 days'),
        (v_np_id, 10000.00, 'usd', 'completed', 'California Community Foundation', 'grants@calfund.org', 'Youth Arts Innovation Grant', now() - interval '3 days'),
        (v_np_id, 150.00, 'usd', 'completed', 'Kevin Chen', 'kchen@gmail.com', 'Small gift, big heart', now() - interval '1 day');

    -- ── Seed: Grants Pipeline ─────────────────────────────────────────────
    insert into public.nonprofit_grants (nonprofit_id, funder_name, grant_name, amount_requested, amount_awarded, status, deadline, focus_area) values
        (v_np_id, 'The Kresge Foundation', 'Advancing Arts Education', 150000.00, 150000.00, 'awarded', '2026-01-15', 'Arts & Culture'),
        (v_np_id, 'Weingart Foundation', 'Youth Development Initiative', 200000.00, null, 'submitted', '2026-04-30', 'Youth Development'),
        (v_np_id, 'Ralph M. Parsons Foundation', 'STEM Access Program', 75000.00, null, 'drafting', '2026-06-01', 'Education'),
        (v_np_id, 'Ahmanson Foundation', 'Community Building Grant', 100000.00, null, 'researching', '2026-07-15', 'Community');

    -- ── Seed: Events ──────────────────────────────────────────────────────
    insert into public.nonprofit_events (id, nonprofit_id, title, description, event_date, location, event_type, status, is_public)
    values (
        gen_random_uuid(), v_np_id,
        'Youth Showcase 2026',
        'Annual showcase featuring student art, film screenings, spoken word, and live performances. Families, donors, and community leaders welcome.',
        now() + interval '30 days',
        '1847 W Martin Luther King Jr Blvd, Los Angeles, CA 90062',
        'showcase', 'upcoming', true
    ) returning id into v_event_id;

    insert into public.nonprofit_events (nonprofit_id, title, description, event_date, location, event_type, status, is_public) values
        (v_np_id, 'Board Meeting, Q1 Review',
         'Quarterly board meeting to review financials, program outcomes, and strategic priorities.',
         now() + interval '14 days', 'Virtual / Zoom', 'meeting', 'upcoming', false),
        (v_np_id, 'Community Volunteer Day',
         'Join us for a day of service: painting murals, organizing supplies, and prepping the new arts lab.',
         now() + interval '45 days', 'South LA Community Center', 'volunteer', 'upcoming', true);

    -- ── Seed: Chat, general channel + welcome messages ────────────────────
    insert into public.team_channels (id, nonprofit_id, name, description, created_by, is_default)
    values (gen_random_uuid(), v_np_id, 'general', 'Organization-wide updates & announcements', v_uid, true)
    returning id into v_channel_id;

    insert into public.team_messages (channel_id, nonprofit_id, user_id, content, is_system, created_at) values
        (v_channel_id, v_np_id, v_uid, '👋 Welcome to Horizon Youth Foundation! This is your team chat, for real-time coordination.', true, now() - interval '2 hours'),
        (v_channel_id, v_np_id, v_uid, '📋 Your demo workspace is pre-loaded with realistic data so you can explore every feature. Try the Grants pipeline, Team Hub, Events, and more!', true, now() - interval '1 hour');

    return v_np_id;
end;
$function$;

comment on function public.provision_demo_workspace(uuid) is
  'Provisions a seeded ephemeral demo organisation for the CALLER. p_user_id must equal '
  'auth.uid() or the call is refused; every row written uses auth.uid() rather than the '
  'parameter. SEC-02.';

-- ── Post-apply verification (run these, do not assume) ───────────────────────
--
-- 1. It now names an authorization helper, so SEC-02 stops counting it:
--      select p.proname
--        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public' and p.proname = 'provision_demo_workspace'
--         and pg_get_functiondef(p.oid) !~* '(is_platform_admin|is_member_of_tenant|nonprofit_team_role_tier|check_nonprofit_access|auth\.uid)';
--    Expect 0 rows.
--
-- 2. The parameter is nowhere in a write. This is the check that matters, since
--    the guard above it could be correct while a single stale p_user_id
--    remained in an INSERT:
--      select (regexp_count(pg_get_functiondef(p.oid), 'p_user_id', 'g')) as mentions
--        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public' and p.proname = 'provision_demo_workspace';
--    Expect 4: the signature, the comment line, and the two lines of the
--    equality guard. Any higher number means a write still reads the parameter.
--
-- 3. Signature unchanged, so no types regeneration is owed:
--      select p.proname || '(' || pg_catalog.oidvectortypes(p.proargtypes) || ') -> '
--             || pg_get_function_result(p.oid)
--        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public' and p.proname = 'provision_demo_workspace';
--    Expect provision_demo_workspace(uuid) -> text.
--
-- 4. Behavioural check: start a demo session and confirm a workspace still
--    provisions and loads. Then call the RPC with another account's uuid; it
--    must raise 42501 and create no organisation:
--      select count(*) from public.nonprofits where is_ephemeral is true;
--    (0 today, so any increase after a refused call is a failed fix.)
