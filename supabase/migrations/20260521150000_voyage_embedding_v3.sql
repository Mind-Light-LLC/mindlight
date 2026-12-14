-- After applying: run `npm run types:supabase` to regenerate src/types/supabase.ts.
--
-- Voyage AI 1024-dim embedding migration (v3).
--
-- Adds 1024-dim `embedding_v3` columns alongside existing 768-dim Gemini columns.
-- Old columns and their RPCs (match_nonprofits, match_nonprofits_v2,
-- match_nonprofits_v3, match_knowledge, match_knowledge_base,
-- scary_accurate_discovery, semantic_search, semantic_search_filtered,
-- match_grant_opportunities) are intentionally preserved for rollback safety.
--
-- Backfill plan (out of scope for this migration):
--   1. Re-embed every row whose source 768-dim column is non-null using the
--      Voyage adapter at `supabase/functions/_shared/voyageTextEmbedding.ts`.
--   2. Switch application callers to the `_v2` / `_v4` RPCs.
--   3. Once parity is confirmed, the 768-dim columns + their RPCs can be
--      retired in a follow-up migration.


-- ---------------------------------------------------------------------------
-- 1. New 1024-dim columns (idempotent)
-- ---------------------------------------------------------------------------

ALTER TABLE "public"."nonprofits"
  ADD COLUMN IF NOT EXISTS "embedding_v3" "extensions"."vector"(1024);

ALTER TABLE "public"."nonprofits"
  ADD COLUMN IF NOT EXISTS "mission_embedding_v3" "extensions"."vector"(1024);

ALTER TABLE "public"."nonprofit_knowledge_base"
  ADD COLUMN IF NOT EXISTS "embedding_v3" "extensions"."vector"(1024);

ALTER TABLE "public"."grant_opportunities"
  ADD COLUMN IF NOT EXISTS "embedding_v3" "extensions"."vector"(1024);

ALTER TABLE "public"."embedding_cache"
  ADD COLUMN IF NOT EXISTS "embedding_v3" "extensions"."vector"(1024);

ALTER TABLE "public"."search_queries"
  ADD COLUMN IF NOT EXISTS "query_embedding_v3" "extensions"."vector"(1024);


-- ---------------------------------------------------------------------------
-- 2. HNSW indexes for cosine similarity on new columns
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS "idx_nonprofits_embedding_v3_hnsw"
  ON "public"."nonprofits"
  USING "hnsw" ("embedding_v3" "extensions"."vector_cosine_ops")
  WITH ("m"='16', "ef_construction"='64');

CREATE INDEX IF NOT EXISTS "idx_nonprofits_mission_embedding_v3_hnsw"
  ON "public"."nonprofits"
  USING "hnsw" ("mission_embedding_v3" "extensions"."vector_cosine_ops")
  WITH ("m"='16', "ef_construction"='64');

CREATE INDEX IF NOT EXISTS "idx_nonprofit_knowledge_base_embedding_v3_hnsw"
  ON "public"."nonprofit_knowledge_base"
  USING "hnsw" ("embedding_v3" "extensions"."vector_cosine_ops")
  WITH ("m"='16', "ef_construction"='64')
  WHERE ("embedding_v3" IS NOT NULL);

CREATE INDEX IF NOT EXISTS "idx_grant_opportunities_embedding_v3_hnsw"
  ON "public"."grant_opportunities"
  USING "hnsw" ("embedding_v3" "extensions"."vector_cosine_ops")
  WITH ("m"='16', "ef_construction"='64');


-- ---------------------------------------------------------------------------
-- 3. New RPCs mirroring the existing 768-dim signatures with vector(1024) input
-- ---------------------------------------------------------------------------

-- match_nonprofits_v4: counterpart of match_nonprofits_v3.
-- Mirrors v3's signature and return shape; queries `embedding_v3` (1024-dim).
CREATE OR REPLACE FUNCTION "public"."match_nonprofits_v4"(
    "query_embedding" "extensions"."vector"(1024),
    "match_threshold" double precision DEFAULT 0.25,
    "match_count" integer DEFAULT 20,
    "popularity_boost" double precision DEFAULT 0.1,
    "geo_min_lat" double precision DEFAULT NULL::double precision,
    "geo_max_lat" double precision DEFAULT NULL::double precision,
    "geo_min_lng" double precision DEFAULT NULL::double precision,
    "geo_max_lng" double precision DEFAULT NULL::double precision,
    "location_filter" "text" DEFAULT NULL::"text",
    "category_filter" "text" DEFAULT NULL::"text"
) RETURNS TABLE(
    "id" "text",
    "name" "text",
    "description" "text",
    "location" "text",
    "category" "text",
    "latitude" double precision,
    "longitude" double precision,
    "logo_url" "text",
    "ntee_code" "text",
    "issue" "text",
    "solution" "text",
    "website_url" "text",
    "similarity" double precision,
    "popularity" double precision
)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE popularity_table_exists BOOLEAN;
BEGIN
    SELECT EXISTS (SELECT 1 FROM pg_matviews WHERE schemaname = 'public' AND matviewname = 'nonprofit_popularity')
    INTO popularity_table_exists;

    IF popularity_table_exists THEN
        RETURN QUERY
        SELECT n.id, n.name, n.description, n.location, n.category,
            n.latitude, n.longitude, n.logo_url, n.ntee_code, n.issue, n.solution, n.website_url,
            (1 - (n.embedding_v3 <=> query_embedding)) AS similarity,
            COALESCE(np.trending_score, 0.0)::FLOAT AS popularity
        FROM public.nonprofits n
        LEFT JOIN public.nonprofit_popularity np ON np.nonprofit_id = n.id
        WHERE n.embedding_v3 IS NOT NULL
            AND 1 - (n.embedding_v3 <=> query_embedding) > match_threshold
            AND (geo_min_lat IS NULL OR geo_max_lat IS NULL OR geo_min_lng IS NULL OR geo_max_lng IS NULL
                OR (n.latitude IS NOT NULL AND n.longitude IS NOT NULL
                    AND n.latitude BETWEEN geo_min_lat AND geo_max_lat
                    AND n.longitude BETWEEN geo_min_lng AND geo_max_lng))
            AND (location_filter IS NULL OR n.location ILIKE '%' || location_filter || '%')
            AND (category_filter IS NULL OR n.category ILIKE '%' || category_filter || '%')
        ORDER BY ((1.0 - popularity_boost) * (1 - (n.embedding_v3 <=> query_embedding))
            + popularity_boost * COALESCE(np.trending_score, 0.0)) DESC
        LIMIT match_count;
    ELSE
        RETURN QUERY
        SELECT n.id, n.name, n.description, n.location, n.category,
            n.latitude, n.longitude, n.logo_url, n.ntee_code, n.issue, n.solution, n.website_url,
            (1 - (n.embedding_v3 <=> query_embedding)) AS similarity,
            0.0::FLOAT AS popularity
        FROM public.nonprofits n
        WHERE n.embedding_v3 IS NOT NULL
            AND 1 - (n.embedding_v3 <=> query_embedding) > match_threshold
            AND (geo_min_lat IS NULL OR geo_max_lat IS NULL OR geo_min_lng IS NULL OR geo_max_lng IS NULL
                OR (n.latitude IS NOT NULL AND n.longitude IS NOT NULL
                    AND n.latitude BETWEEN geo_min_lat AND geo_max_lat
                    AND n.longitude BETWEEN geo_min_lng AND geo_max_lng))
            AND (location_filter IS NULL OR n.location ILIKE '%' || location_filter || '%')
            AND (category_filter IS NULL OR n.category ILIKE '%' || category_filter || '%')
        ORDER BY similarity DESC
        LIMIT match_count;
    END IF;
END;
$$;

ALTER FUNCTION "public"."match_nonprofits_v4"(
    "query_embedding" "extensions"."vector"(1024),
    "match_threshold" double precision,
    "match_count" integer,
    "popularity_boost" double precision,
    "geo_min_lat" double precision,
    "geo_max_lat" double precision,
    "geo_min_lng" double precision,
    "geo_max_lng" double precision,
    "location_filter" "text",
    "category_filter" "text"
) OWNER TO "postgres";


-- match_knowledge_v2: counterpart of match_knowledge.
-- Same signature and return shape; queries `embedding_v3` (1024-dim).
CREATE OR REPLACE FUNCTION "public"."match_knowledge_v2"(
    "query_embedding" "extensions"."vector"(1024),
    "match_threshold" double precision,
    "match_count" integer,
    "filter_nonprofit_id" "text"
) RETURNS TABLE(
    "id" "uuid",
    "label" "text",
    "type" "text",
    "category" "text",
    "content" "text",
    "metadata" "jsonb",
    "similarity" double precision
)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'extensions'
    AS $$
  SELECT kb.id, kb.label, kb.type, kb.category, kb.content, kb.metadata,
    (1 - (kb.embedding_v3 <=> query_embedding))::double precision AS similarity
  FROM public.nonprofit_knowledge_base kb
  WHERE kb.embedding_v3 IS NOT NULL
    AND kb.nonprofit_id = filter_nonprofit_id
    AND 1 - (kb.embedding_v3 <=> query_embedding) > match_threshold
  ORDER BY kb.embedding_v3 <=> query_embedding
  LIMIT match_count;
$$;

ALTER FUNCTION "public"."match_knowledge_v2"(
    "query_embedding" "extensions"."vector"(1024),
    "match_threshold" double precision,
    "match_count" integer,
    "filter_nonprofit_id" "text"
) OWNER TO "postgres";


-- match_knowledge_base_v2: counterpart of match_knowledge_base.
-- Same signature and return shape; queries `embedding_v3` (1024-dim).
CREATE OR REPLACE FUNCTION "public"."match_knowledge_base_v2"(
    "query_embedding" "extensions"."vector"(1024),
    "match_threshold" double precision,
    "match_count" integer,
    "filter_nonprofit_id" "text"
) RETURNS TABLE(
    "id" "uuid",
    "content" "text",
    "metadata" "jsonb",
    "similarity" double precision
)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public, extensions'
    AS $$
BEGIN
    RETURN QUERY
    SELECT
        public.nonprofit_knowledge_base.id,
        public.nonprofit_knowledge_base.content,
        public.nonprofit_knowledge_base.metadata,
        1 - (public.nonprofit_knowledge_base.embedding_v3 <=> query_embedding) AS similarity
    FROM public.nonprofit_knowledge_base
    WHERE public.nonprofit_knowledge_base.embedding_v3 IS NOT NULL
      AND 1 - (public.nonprofit_knowledge_base.embedding_v3 <=> query_embedding) > match_threshold
      AND public.nonprofit_knowledge_base.nonprofit_id = filter_nonprofit_id
    ORDER BY public.nonprofit_knowledge_base.embedding_v3 <=> query_embedding
    LIMIT match_count;
END;
$$;

ALTER FUNCTION "public"."match_knowledge_base_v2"(
    "query_embedding" "extensions"."vector"(1024),
    "match_threshold" double precision,
    "match_count" integer,
    "filter_nonprofit_id" "text"
) OWNER TO "postgres";
