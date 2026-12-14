-- 20260812174424_move_nonprofit_similarity_readers_to_embedding_v3.sql
--
-- Allocated by: npm run migrations:new -- move_nonprofit_similarity_readers_to_embedding_v3
--
-- Moves the three nonprofit-to-nonprofit similarity readers off the legacy 768-dim
-- Gemini columns (nonprofits.embedding, nonprofits.mission_embedding) and onto the
-- Voyage 1024-dim nonprofits.embedding_v3. Voyage is the only embedding provider the
-- directory runs on: scout_embed writes embedding_v3 and nothing has written the
-- legacy columns since.
--
-- WHY THE SCORING CHANGES AND NOT JUST THE COLUMN NAMES.
--
-- Verified live 2026-08-12, by object, over 69 rows (68 status='active'):
--
--   embedding            vector(768)   3 rows non-null   (2 of them active)
--   mission_embedding    vector(768)   0 rows non-null   ZERO, table-wide
--   embedding_v3         vector(1024)  65 active rows non-null
--   mission_embedding_v3 vector(1024)  0 rows non-null   ZERO, table-wide
--
-- mission_embedding has never held a single value, and neither has its v3 twin. That
-- is not a coverage gap to be backfilled later; the two-vector model was never
-- populated. find_similar_nonprofits weights that empty column at 0.6 of a combined
-- score it then compares against a 0.6 default threshold, so the most any org can
-- score is 0.3*1.0 + 0.1*1.0 = 0.4 and the function returns ZERO ROWS FOR EVERY
-- CALLER TODAY. A pure column rename would move it from reading one empty column to
-- reading another and it would still return nothing.
--
-- So the dual-vector scoring collapses onto the single vector that exists.
-- scripts/agents/orchestrators/scout_embed.py::build_embedding_text embeds
-- ORGANIZATION + MISSION + DESCRIPTION + PROBLEM + APPROACH + CATEGORY + NTEE into
-- embedding_v3, deliberately excluding geography. That one vector already carries
-- what the mission and knowledge legs were separately reaching for, which is why
-- collapsing them loses no signal that was ever present.
--
-- The RETURN TABLE shapes are unchanged, and so is every argument type, so no caller
-- and no security_posture_exemptions.json identity moves.
--
-- Not destructive: no column is dropped here. Retiring the legacy columns is ledger
-- T150 and is gated on preconditions stated there.

begin;

-- ─────────────────────────────────────────────────────────────────────────────
-- find_similar_nonprofits — community matching for the org profile page.
-- Caller: src/api/domains/intelligence/intelligenceApiPart2.ts (findSimilarNonprofits).
-- Self-contained: it takes an org id, never a caller-supplied vector, so moving it to
-- a 1024-dim column needs no change on any query-embedding source.
--
-- mission_similarity and knowledge_similarity now both report the same embedding_v3
-- cosine similarity. The columns are kept rather than collapsed because the return
-- shape is the published contract; they are equal because there is now one vector.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.find_similar_nonprofits(
    target_nonprofit_id text,
    similarity_threshold double precision default 0.6,
    limit_count integer default 15,
    exclude_existing_relationships boolean default true
)
returns table(
    nonprofit_id text, name text, description text, category text, location text,
    latitude double precision, longitude double precision, logo_url text,
    mission_similarity double precision, knowledge_similarity double precision,
    combined_score double precision, geographic_proximity_miles double precision,
    match_reasons jsonb
)
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
DECLARE
    target_embedding extensions.VECTOR(1024);
    target_category TEXT;
    target_lat FLOAT;
    target_lng FLOAT;
BEGIN
    SELECT n.embedding_v3, n.category, n.latitude, n.longitude
    INTO target_embedding, target_category, target_lat, target_lng
    FROM public.nonprofits n WHERE n.id = target_nonprofit_id;

    IF target_embedding IS NULL THEN RETURN; END IF;

    RETURN QUERY
    WITH candidates AS (
        SELECT n.id, n.name, n.description, n.category, n.location,
            n.latitude, n.longitude, n.logo_url,
            (1 - (n.embedding_v3 <=> target_embedding)) AS sim,
            CASE WHEN target_lat IS NOT NULL AND target_lng IS NOT NULL
                AND n.latitude IS NOT NULL AND n.longitude IS NOT NULL
                THEN 3959.0 * ACOS(LEAST(1.0, GREATEST(-1.0,
                    COS(RADIANS(target_lat)) * COS(RADIANS(n.latitude))
                    * COS(RADIANS(n.longitude) - RADIANS(target_lng))
                    + SIN(RADIANS(target_lat)) * SIN(RADIANS(n.latitude)))))
                ELSE NULL END AS dist_miles
        FROM public.nonprofits n
        WHERE n.id != target_nonprofit_id
          AND n.embedding_v3 IS NOT NULL
          AND (1 - (n.embedding_v3 <=> target_embedding)) > similarity_threshold * 0.7
    ),
    scored AS (
        -- 0.9 semantic + 0.1 geography. The old split was 0.6 mission + 0.3 knowledge
        -- + 0.1 geography across two vectors, one of which was always empty; the
        -- semantic share of the score is unchanged at 0.9, it is simply carried by the
        -- one vector that exists.
        SELECT c.*,
            (0.9 * c.sim + 0.1 * CASE
                WHEN c.dist_miles IS NOT NULL AND c.dist_miles < 50 THEN 1.0
                WHEN c.dist_miles IS NOT NULL AND c.dist_miles < 200 THEN 0.7
                WHEN c.dist_miles IS NOT NULL AND c.dist_miles < 500 THEN 0.4
                ELSE 0.2 END) AS c_score
        FROM candidates c
    ),
    with_reasons AS (
        SELECT s.*,
            (SELECT jsonb_agg(reason) FROM (
                SELECT reason FROM (VALUES
                    (CASE WHEN s.sim > 0.85 THEN '{"type":"mission","label":"Near-identical mission alignment"}'::JSONB END),
                    (CASE WHEN s.sim BETWEEN 0.7 AND 0.85 THEN '{"type":"mission","label":"Strong mission similarity"}'::JSONB END),
                    (CASE WHEN s.sim BETWEEN 0.6 AND 0.7 THEN '{"type":"mission","label":"Related mission area"}'::JSONB END),
                    (CASE WHEN s.dist_miles IS NOT NULL AND s.dist_miles < 25 THEN '{"type":"geography","label":"Located nearby (< 25 miles)"}'::JSONB END),
                    (CASE WHEN s.dist_miles IS NOT NULL AND s.dist_miles BETWEEN 25 AND 100 THEN '{"type":"geography","label":"In the same metro area"}'::JSONB END),
                    (CASE WHEN s.category = target_category AND target_category IS NOT NULL THEN '{"type":"category","label":"Same NTEE category"}'::JSONB END)
                ) AS reasons(reason) WHERE reason IS NOT NULL
            ) filtered_reasons) AS reasons
        FROM scored s
    )
    SELECT wr.id, wr.name, wr.description, wr.category, wr.location,
        wr.latitude, wr.longitude, wr.logo_url,
        wr.sim, wr.sim, wr.c_score, wr.dist_miles,
        COALESCE(wr.reasons, '[]'::JSONB)
    FROM with_reasons wr
    WHERE wr.c_score >= similarity_threshold
      AND (NOT exclude_existing_relationships
          OR wr.id NOT IN (SELECT r.to_nonprofit_id FROM public.nonprofit_relationships r
              WHERE r.from_nonprofit_id = target_nonprofit_id AND r.relationship_type != 'semantic_neighbor'))
    ORDER BY wr.c_score DESC LIMIT limit_count;
END;
$function$;

-- Every function is born granted to PUBLIC on a fresh create (create-or-replace keeps
-- the existing ACL, but this file must be correct applied anywhere, including an
-- environment where the function does not exist yet). Revoke, then restore exactly the
-- grants introspected live on 2026-08-12 and nothing wider.
revoke all on function public.find_similar_nonprofits(text, double precision, integer, boolean) from public;
grant execute on function public.find_similar_nonprofits(text, double precision, integer, boolean) to anon;
grant execute on function public.find_similar_nonprofits(text, double precision, integer, boolean) to authenticated;
grant execute on function public.find_similar_nonprofits(text, double precision, integer, boolean) to service_role;

-- anon+authenticated EXECUTE on a SECURITY DEFINER function is SEC-02, and this
-- function is already the named exemption
-- public.find_similar_nonprofits(text, double precision, integer, boolean) in
-- scripts/audit/security_posture_exemptions.json. That exemption turns on the function
-- returning no column anon cannot already select directly, and it still holds: the
-- return shape is byte-identical to what it was, it still reads only public.nonprofits
-- and public.nonprofits_relationships-as-a-NOT-IN-filter, and it still returns no
-- embedding column. The argument types are unchanged, so the exemption identity still
-- matches live.

-- ─────────────────────────────────────────────────────────────────────────────
-- scary_accurate_discovery — Collective Network Intelligence discovery.
-- Reads mission_embedding, which has never been populated, so it returns zero rows
-- for every caller today regardless of the vector passed in. query_embedding is
-- declared dimensionless (`vector`), so the signature does not change and no caller
-- breaks on the argument type; callers must now pass a Voyage 1024 vector, which is
-- what src/api/domains/intelligence/intelligenceApiPart1.ts::getMissionEmbedding now
-- reads (moved to embedding_v3 in the same cell).
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.scary_accurate_discovery(
    query_embedding extensions.vector,
    filter_location text default null::text,
    semantic_weight double precision default 0.7,
    swarm_weight double precision default 0.3,
    match_threshold double precision default 0.1,
    limit_count integer default 20
)
returns table(
    id text, name text, mission_statement text, location_city text, location_state text,
    individual_similarity double precision, swarm_resonance double precision,
    final_score double precision, network_connections jsonb
)
language plpgsql
security definer
set search_path to 'public, extensions'
as $function$
DECLARE
    location_filter_val TEXT := filter_location;
BEGIN
    RETURN QUERY
    WITH base_matches AS (
        SELECT
            n.id,
            n.name,
            n.mission_statement,
            n.location->>'city' as city,
            n.location->>'state' as state,
            (1 - (n.embedding_v3 <=> query_embedding)) as individual_sim
        FROM public.nonprofits n
        WHERE (location_filter_val IS NULL OR n.location->>'city' ILIKE '%' || location_filter_val || '%' OR n.location->>'state' ILIKE '%' || location_filter_val || '%')
        AND n.embedding_v3 IS NOT NULL
    ),
    network_context AS (
        SELECT
            bm.id,
            AVG(neighbor_bm.individual_sim) as swarm_avg,
            jsonb_agg(jsonb_build_object(
                'name', neighbor_bm.name,
                'rel', r.relationship_type,
                'sim', neighbor_bm.individual_sim
            )) FILTER (WHERE neighbor_bm.id IS NOT NULL) as connections
        FROM base_matches bm
        LEFT JOIN public.nonprofit_relationships r ON r.from_nonprofit_id = bm.id
        LEFT JOIN base_matches neighbor_bm ON neighbor_bm.id = r.to_nonprofit_id
        GROUP BY bm.id
    )
    SELECT
        bm.id,
        bm.name,
        bm.mission_statement,
        bm.city,
        bm.state,
        bm.individual_sim as individual_similarity,
        COALESCE(nc.swarm_avg, 0) as swarm_resonance,
        ((bm.individual_sim * semantic_weight) + (COALESCE(nc.swarm_avg, bm.individual_sim) * swarm_weight)) as final_score,
        COALESCE(nc.connections, '[]'::jsonb) as network_connections
    FROM base_matches bm
    JOIN network_context nc ON nc.id = bm.id
    WHERE bm.individual_sim > match_threshold
    ORDER BY final_score DESC
    LIMIT limit_count;
END;
$function$;

-- Live ACL on 2026-08-12 was postgres + service_role only. Neither anon nor
-- authenticated holds EXECUTE, so this SECURITY DEFINER function is not a SEC-02
-- surface and needs no exemption. Keep it that way.
revoke all on function public.scary_accurate_discovery(extensions.vector, text, double precision, double precision, double precision, integer) from public;
grant execute on function public.scary_accurate_discovery(extensions.vector, text, double precision, double precision, double precision, integer) to service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- auto_discover_relationships — batch writer of 'semantic_neighbor' rows into
-- public.nonprofit_relationships. No cron job and no application code calls it
-- (verified live: cron.job holds no reference, and no live function body calls it);
-- it is invoked by hand. Moving it to embedding_v3 does not schedule it.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.auto_discover_relationships(
    sim_threshold double precision default 0.85,
    max_neighbors integer default 5,
    batch_limit integer default 100
)
returns table(processed_count integer, relationships_created integer)
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
DECLARE np_record RECORD; neighbor_record RECORD; p_count INT := 0; r_count INT := 0;
BEGIN
    FOR np_record IN
        SELECT n.id, n.embedding_v3 FROM public.nonprofits n
        WHERE n.embedding_v3 IS NOT NULL ORDER BY n.created_at DESC LIMIT batch_limit
    LOOP
        p_count := p_count + 1;
        FOR neighbor_record IN
            SELECT n2.id AS neighbor_id, (1 - (n2.embedding_v3 <=> np_record.embedding_v3)) AS sim
            FROM public.nonprofits n2
            WHERE n2.id != np_record.id AND n2.embedding_v3 IS NOT NULL
              AND (1 - (n2.embedding_v3 <=> np_record.embedding_v3)) > sim_threshold
            ORDER BY n2.embedding_v3 <=> np_record.embedding_v3 LIMIT max_neighbors
        LOOP
            INSERT INTO public.nonprofit_relationships (from_nonprofit_id, to_nonprofit_id, relationship_type, strength, metadata)
            VALUES (np_record.id, neighbor_record.neighbor_id, 'semantic_neighbor', neighbor_record.sim,
                jsonb_build_object('discovered_at', NOW(), 'similarity', neighbor_record.sim, 'method', 'auto_discover_v1'))
            ON CONFLICT (from_nonprofit_id, to_nonprofit_id, relationship_type) DO UPDATE
            SET strength = EXCLUDED.strength, metadata = EXCLUDED.metadata, updated_at = NOW();
            r_count := r_count + 1;
        END LOOP;
    END LOOP;
    RETURN QUERY SELECT p_count, r_count;
END;
$function$;

-- Live ACL on 2026-08-12 was postgres + service_role only. This one WRITES, so the
-- absence of anon and authenticated is load-bearing rather than incidental.
revoke all on function public.auto_discover_relationships(double precision, integer, integer) from public;
grant execute on function public.auto_discover_relationships(double precision, integer, integer) to service_role;

commit;
