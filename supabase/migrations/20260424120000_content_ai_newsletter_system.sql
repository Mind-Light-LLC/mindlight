-- ═══════════════════════════════════════════════════════════════════════════
-- Content AI: nonprofit brief, style, voice, generation runs, artifacts
-- nonprofit_id matches public.nonprofits.id (text)
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS "public"."nonprofit_ai_brief" (
  "nonprofit_id" "text" NOT NULL,
  "brief" "jsonb" NOT NULL DEFAULT '{}'::jsonb,
  "brief_tokens" integer NOT NULL DEFAULT 0,
  "brief_embedding" "extensions"."vector"(768),
  "tone_lattice" "jsonb" NOT NULL DEFAULT '{"warmth":3,"formality":3,"literary":3,"urgency":2}'::jsonb,
  "banned_phrases" "text"[] NOT NULL DEFAULT '{}',
  "must_use_vocab" "text"[] NOT NULL DEFAULT '{}',
  "gold_exemplars" "jsonb" NOT NULL DEFAULT '[]'::jsonb,
  "refreshed_at" timestamp with time zone NOT NULL DEFAULT "timezone"('utc'::"text", "now"()),
  "stale" boolean NOT NULL DEFAULT true,
  "version" integer NOT NULL DEFAULT 1,
  "created_at" timestamp with time zone NOT NULL DEFAULT "timezone"('utc'::"text", "now"()),
  CONSTRAINT "nonprofit_ai_brief_pkey" PRIMARY KEY ("nonprofit_id"),
  CONSTRAINT "nonprofit_ai_brief_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "public"."nonprofit_style_profile" (
  "nonprofit_id" "text" NOT NULL,
  "family" "text" NOT NULL DEFAULT 'modern' CHECK (family = ANY (ARRAY['editorial','report','modern','signal','letter']::text[])),
  "density" smallint NOT NULL DEFAULT 3 CHECK (density >= 1 AND density <= 5),
  "era" smallint NOT NULL DEFAULT 3 CHECK (era >= 1 AND era <= 5),
  "playfulness" smallint NOT NULL DEFAULT 2 CHECK (playfulness >= 1 AND playfulness <= 5),
  "chart_style" "text" NOT NULL DEFAULT 'minimal' CHECK (chart_style = ANY (ARRAY['minimal','editorial','terminal','illustrated']::text[])),
  "animation_level" "text" NOT NULL DEFAULT 'restrained' CHECK (animation_level = ANY (ARRAY['none','restrained','expressive']::text[])),
  "custom_references" "jsonb" DEFAULT '[]'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT "timezone"('utc'::"text", "now"()),
  "updated_at" timestamp with time zone NOT NULL DEFAULT "timezone"('utc'::"text", "now"()),
  CONSTRAINT "nonprofit_style_profile_pkey" PRIMARY KEY ("nonprofit_id"),
  CONSTRAINT "nonprofit_style_profile_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "public"."nonprofit_voice_corpus" (
  "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
  "nonprofit_id" "text" NOT NULL,
  "source_type" "text" NOT NULL,
  "source_id" "uuid",
  "chunk" "text" NOT NULL,
  "metadata" "jsonb" DEFAULT '{}'::jsonb,
  "embedding" "extensions"."vector"(768) NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT "timezone"('utc'::"text", "now"()),
  CONSTRAINT "nonprofit_voice_corpus_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "nonprofit_voice_corpus_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_voice_corpus_nonprofit" ON "public"."nonprofit_voice_corpus" ("nonprofit_id");
CREATE INDEX IF NOT EXISTS "idx_voice_corpus_embedding" ON "public"."nonprofit_voice_corpus" USING hnsw ("embedding" "extensions"."vector_cosine_ops") WITH (m = 16, ef_construction = 64);

CREATE TABLE IF NOT EXISTS "public"."nonprofit_hero_moments" (
  "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
  "nonprofit_id" "text" NOT NULL,
  "kind" "text" NOT NULL,
  "occurred_at" timestamp with time zone,
  "one_line" "text" NOT NULL,
  "detail" "text",
  "metrics" "jsonb",
  "embedding" "extensions"."vector"(768) NOT NULL,
  "source_table" "text",
  "source_id" "text",
  "available" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone NOT NULL DEFAULT "timezone"('utc'::"text", "now"()),
  CONSTRAINT "nonprofit_hero_moments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "nonprofit_hero_moments_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_hero_moments_nonprofit" ON "public"."nonprofit_hero_moments" ("nonprofit_id");
CREATE INDEX IF NOT EXISTS "idx_hero_moments_embedding" ON "public"."nonprofit_hero_moments" USING hnsw ("embedding" "extensions"."vector_cosine_ops") WITH (m = 16, ef_construction = 64);

CREATE TABLE IF NOT EXISTS "public"."nonprofit_brand_assets" (
  "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
  "nonprofit_id" "text" NOT NULL,
  "kind" "text" NOT NULL,
  "storage_path" "text" NOT NULL,
  "dominant_color" "text",
  "aspect_ratio" double precision,
  "tags" "text"[] DEFAULT '{}',
  "embedding" "extensions"."vector"(768),
  "created_at" timestamp with time zone NOT NULL DEFAULT "timezone"('utc'::"text", "now"()),
  CONSTRAINT "nonprofit_brand_assets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "nonprofit_brand_assets_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "public"."content_generation_runs" (
  "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
  "nonprofit_id" "text" NOT NULL,
  "user_id" "uuid",
  "prompt" "text" NOT NULL,
  "requested_formats" "text"[] NOT NULL DEFAULT ARRAY['email']::text[],
  "params" "jsonb" DEFAULT '{}'::jsonb,
  "model" "text" NOT NULL DEFAULT 'gemini-2.0-flash',
  "phase_one_input_tokens" integer,
  "phase_one_output_tokens" integer,
  "phase_two_input_tokens" integer,
  "phase_two_output_tokens" integer,
  "total_cost_usd" numeric(12,6),
  "latency_ms" integer,
  "variants" "jsonb" NOT NULL DEFAULT '[]'::jsonb,
  "selected_variant_idx" integer,
  "used_formats" "text"[],
  "quality_flags" "jsonb" DEFAULT '{}'::jsonb,
  "error" "text",
  "created_at" timestamp with time zone NOT NULL DEFAULT "timezone"('utc'::"text", "now"()),
  CONSTRAINT "content_generation_runs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "content_generation_runs_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_content_runs_nonprofit" ON "public"."content_generation_runs" ("nonprofit_id", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "public"."content_artifacts" (
  "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
  "run_id" "uuid" NOT NULL,
  "variant_idx" integer NOT NULL,
  "format" "text" NOT NULL,
  "mime_type" "text" NOT NULL,
  "storage_path" "text" NOT NULL,
  "width" integer,
  "height" integer,
  "bytes" integer,
  "artifact_kind" "text" NOT NULL DEFAULT 'static' CHECK (artifact_kind = ANY (ARRAY['static','gif','mp4','web_url']::text[])),
  "web_url" "text",
  "created_at" timestamp with time zone NOT NULL DEFAULT "timezone"('utc'::"text", "now"()),
  CONSTRAINT "content_artifacts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "content_artifacts_run_fkey" FOREIGN KEY ("run_id") REFERENCES "public"."content_generation_runs"("id") ON DELETE CASCADE,
  CONSTRAINT "content_artifacts_run_variant_format_unique" UNIQUE ("run_id", "variant_idx", "format", "artifact_kind")
);

CREATE INDEX IF NOT EXISTS "idx_content_artifacts_run" ON "public"."content_artifacts" ("run_id");

CREATE TABLE IF NOT EXISTS "public"."content_ai_rate_limits" (
  "nonprofit_id" "text" NOT NULL,
  "day" "date" NOT NULL DEFAULT (CURRENT_DATE),
  "generation_count" integer NOT NULL DEFAULT 0,
  "refine_count" integer NOT NULL DEFAULT 0,
  "updated_at" timestamp with time zone NOT NULL DEFAULT "timezone"('utc'::"text", "now"()),
  CONSTRAINT "content_ai_rate_limits_pkey" PRIMARY KEY ("nonprofit_id", "day"),
  CONSTRAINT "content_ai_rate_limits_nonprofit_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE
);

-- RLS
ALTER TABLE "public"."nonprofit_ai_brief" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."nonprofit_style_profile" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."nonprofit_voice_corpus" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."nonprofit_hero_moments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."nonprofit_brand_assets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."content_generation_runs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."content_artifacts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."content_ai_rate_limits" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "nonprofit_team_read_ai_brief" ON "public"."nonprofit_ai_brief"
  FOR SELECT TO "authenticated"
  USING (
    "nonprofit_id" IN (
      SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
      WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
    ) OR (EXISTS (SELECT 1 FROM "public"."profiles" "p" WHERE "p"."id" = "auth"."uid"() AND "p"."user_type" = 'platform_admin'))
  );

CREATE POLICY "nonprofit_team_write_ai_brief" ON "public"."nonprofit_ai_brief"
  FOR ALL TO "authenticated"
  USING (
    "nonprofit_id" IN (
      SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
      WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
    ) OR (EXISTS (SELECT 1 FROM "public"."profiles" "p" WHERE "p"."id" = "auth"."uid"() AND "p"."user_type" = 'platform_admin'))
  )
  WITH CHECK (
    "nonprofit_id" IN (
      SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
      WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
    ) OR (EXISTS (SELECT 1 FROM "public"."profiles" "p" WHERE "p"."id" = "auth"."uid"() AND "p"."user_type" = 'platform_admin'))
  );

CREATE POLICY "nonprofit_team_read_style" ON "public"."nonprofit_style_profile"
  FOR SELECT TO "authenticated"
  USING (
    "nonprofit_id" IN (
      SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
      WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
    ) OR (EXISTS (SELECT 1 FROM "public"."profiles" "p" WHERE "p"."id" = "auth"."uid"() AND "p"."user_type" = 'platform_admin'))
  );

CREATE POLICY "nonprofit_team_write_style" ON "public"."nonprofit_style_profile"
  FOR ALL TO "authenticated"
  USING (
    "nonprofit_id" IN (
      SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
      WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
    ) OR (EXISTS (SELECT 1 FROM "public"."profiles" "p" WHERE "p"."id" = "auth"."uid"() AND "p"."user_type" = 'platform_admin'))
  )
  WITH CHECK (
    "nonprofit_id" IN (
      SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
      WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
    ) OR (EXISTS (SELECT 1 FROM "public"."profiles" "p" WHERE "p"."id" = "auth"."uid"() AND "p"."user_type" = 'platform_admin'))
  );

CREATE POLICY "nonprofit_team_read_voice" ON "public"."nonprofit_voice_corpus"
  FOR SELECT TO "authenticated"
  USING (
    "nonprofit_id" IN (
      SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
      WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
    ) OR (EXISTS (SELECT 1 FROM "public"."profiles" "p" WHERE "p"."id" = "auth"."uid"() AND "p"."user_type" = 'platform_admin'))
  );

CREATE POLICY "nonprofit_team_read_hero" ON "public"."nonprofit_hero_moments"
  FOR SELECT TO "authenticated"
  USING (
    "nonprofit_id" IN (
      SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
      WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
    ) OR (EXISTS (SELECT 1 FROM "public"."profiles" "p" WHERE "p"."id" = "auth"."uid"() AND "p"."user_type" = 'platform_admin'))
  );

CREATE POLICY "nonprofit_team_read_brand" ON "public"."nonprofit_brand_assets"
  FOR SELECT TO "authenticated"
  USING (
    "nonprofit_id" IN (
      SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
      WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
    ) OR (EXISTS (SELECT 1 FROM "public"."profiles" "p" WHERE "p"."id" = "auth"."uid"() AND "p"."user_type" = 'platform_admin'))
  );

CREATE POLICY "nonprofit_team_write_brand" ON "public"."nonprofit_brand_assets"
  FOR ALL TO "authenticated"
  USING (
    "nonprofit_id" IN (
      SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
      WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
    ) OR (EXISTS (SELECT 1 FROM "public"."profiles" "p" WHERE "p"."id" = "auth"."uid"() AND "p"."user_type" = 'platform_admin'))
  )
  WITH CHECK (
    "nonprofit_id" IN (
      SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
      WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
    ) OR (EXISTS (SELECT 1 FROM "public"."profiles" "p" WHERE "p"."id" = "auth"."uid"() AND "p"."user_type" = 'platform_admin'))
  );

CREATE POLICY "nonprofit_team_read_runs" ON "public"."content_generation_runs"
  FOR SELECT TO "authenticated"
  USING (
    "nonprofit_id" IN (
      SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
      WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
    ) OR (EXISTS (SELECT 1 FROM "public"."profiles" "p" WHERE "p"."id" = "auth"."uid"() AND "p"."user_type" = 'platform_admin'))
  );

CREATE POLICY "nonprofit_team_write_runs" ON "public"."content_generation_runs"
  FOR INSERT TO "authenticated"
  WITH CHECK (
    "nonprofit_id" IN (
      SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
      WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
    ) OR (EXISTS (SELECT 1 FROM "public"."profiles" "p" WHERE "p"."id" = "auth"."uid"() AND "p"."user_type" = 'platform_admin'))
  );

CREATE POLICY "nonprofit_team_update_runs" ON "public"."content_generation_runs"
  FOR UPDATE TO "authenticated"
  USING (
    "nonprofit_id" IN (
      SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
      WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
    ) OR (EXISTS (SELECT 1 FROM "public"."profiles" "p" WHERE "p"."id" = "auth"."uid"() AND "p"."user_type" = 'platform_admin'))
  );

CREATE POLICY "nonprofit_team_read_artifacts" ON "public"."content_artifacts"
  FOR SELECT TO "authenticated"
  USING (
    "run_id" IN (
      SELECT "r"."id" FROM "public"."content_generation_runs" "r"
      WHERE "r"."nonprofit_id" IN (
        SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
        WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
      )
    ) OR (EXISTS (SELECT 1 FROM "public"."profiles" "p" WHERE "p"."id" = "auth"."uid"() AND "p"."user_type" = 'platform_admin'))
  );

CREATE POLICY "nonprofit_team_read_rate" ON "public"."content_ai_rate_limits"
  FOR SELECT TO "authenticated"
  USING (
    "nonprofit_id" IN (
      SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
      WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
    ) OR (EXISTS (SELECT 1 FROM "public"."profiles" "p" WHERE "p"."id" = "auth"."uid"() AND "p"."user_type" = 'platform_admin'))
  );

COMMENT ON TABLE "public"."nonprofit_ai_brief" IS 'Precomputed compact org context for AI content generation (newsletter, social).';
COMMENT ON TABLE "public"."content_generation_runs" IS 'AI content generation run log (newsletter + multi-format).';

-- Vector search for voice corpus (used by content-designer edge).
-- Use extensions.cosine_distance(...) instead of <=> so the planner binds pgvector on installs
-- where the cosine distance operator does not resolve inside SQL function bodies for extensions.vector.
CREATE OR REPLACE FUNCTION "public"."match_nonprofit_voice_chunks"(
  "p_nonprofit_id" "text",
  "p_query_embedding" "extensions"."vector"(768),
  "p_match_count" integer DEFAULT 5
) RETURNS TABLE ("id" "uuid", "chunk" "text", "similarity" double precision)
LANGUAGE "sql" STABLE
SET "search_path" TO 'public', 'extensions', 'pg_temp'
AS $$
  SELECT
    v.id,
    v.chunk,
    (1.0::double precision - extensions.cosine_distance(v.embedding, p_query_embedding)) AS similarity
  FROM public.nonprofit_voice_corpus v
  WHERE v.nonprofit_id = p_nonprofit_id
  ORDER BY extensions.cosine_distance(v.embedding, p_query_embedding)
  LIMIT p_match_count;
$$;

ALTER FUNCTION "public"."match_nonprofit_voice_chunks"("text", "extensions"."vector"(768), integer) OWNER TO "postgres";
GRANT EXECUTE ON FUNCTION "public"."match_nonprofit_voice_chunks"("text", "extensions"."vector"(768), integer) TO "authenticated", "service_role";

-- Whitelisted chart query: last N months of donation sums (by calendar month)
CREATE OR REPLACE FUNCTION "public"."content_ai_donations_by_month"(
  "p_nonprofit_id" "text",
  "p_months" integer DEFAULT 12
) RETURNS TABLE ("label" "text", "value" numeric)
LANGUAGE "sql" STABLE
AS $$
  WITH params AS (SELECT GREATEST(1, LEAST(24, COALESCE(p_months, 12)))::int AS n),
  agg AS (
    SELECT
      date_trunc('month', d.created_at) AS m,
      COALESCE(SUM(d.amount), 0) AS total
    FROM public.donations d, params
    WHERE d.nonprofit_id = p_nonprofit_id
      AND d.created_at >= (date_trunc('month', timezone('utc', now())) - ((params.n - 1) || ' months')::interval)
    GROUP BY 1
  )
  SELECT
    to_char(agg.m, 'Mon YYYY') AS label,
    agg.total::numeric AS value
  FROM agg
  ORDER BY agg.m;
$$;

ALTER FUNCTION "public"."content_ai_donations_by_month"("text", integer) OWNER TO "postgres";
GRANT EXECUTE ON FUNCTION "public"."content_ai_donations_by_month"("text", integer) TO "authenticated", "service_role";

-- Storage bucket for generated artifacts (public read for signed URLs from app)
INSERT INTO "storage"."buckets" ("id", "name", "public", "file_size_limit", "allowed_mime_types")
VALUES (
  'content_artifacts',
  'content_artifacts',
  true,
  52428800,
  ARRAY['image/png', 'image/gif', 'image/jpeg', 'application/pdf', 'text/html', 'text/plain']::text[]
)
ON CONFLICT ("id") DO NOTHING;

-- Storage: allow org members to upload to their path prefix
CREATE POLICY "content_artifacts_storage_insert"
  ON "storage"."objects" FOR INSERT TO "authenticated"
  WITH CHECK (
    "bucket_id" = 'content_artifacts' AND
    (storage.foldername("name"))[1] = 'org'
    AND (storage.foldername("name"))[2] IN (
      SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
      WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
    )
  );

CREATE POLICY "content_artifacts_storage_select"
  ON "storage"."objects" FOR SELECT TO "authenticated", "anon"
  USING ("bucket_id" = 'content_artifacts');

CREATE POLICY "content_artifacts_storage_delete"
  ON "storage"."objects" FOR DELETE TO "authenticated"
  USING (
    "bucket_id" = 'content_artifacts' AND
    (storage.foldername("name"))[1] = 'org' AND
    (storage.foldername("name"))[2] IN (
      SELECT "nt"."nonprofit_id" FROM "public"."nonprofit_team" "nt"
      WHERE "nt"."profile_id" = "auth"."uid"() AND "nt"."status" = 'active'
    )
  );
