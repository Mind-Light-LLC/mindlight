-- ═══════════════════════════════════════════════════════════════════════════
-- BASELINE SCHEMA — Mind Light Platform
-- Generated: 2026-04-22T19:04:39Z
-- Source: supabase db dump --linked --schema public (project zdcbqrqriawuutsbambd)
--
-- This replaces 263 legacy migration files archived to migrations_archive_20260422/.
-- All future schema changes are new migrations on top of this baseline.
--
-- To apply this baseline to a NEW database (branch / CI ephemeral / local dev):
--   supabase db push
--
-- To mark this baseline as already-applied on PRODUCTION (where all objects
-- already exist):
--   supabase migration repair --status applied 00000000000000
-- ═══════════════════════════════════════════════════════════════════════════




SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


-- pgvector: create before any column using extensions.vector or HNSW indexes.
CREATE SCHEMA IF NOT EXISTS "extensions";
CREATE EXTENSION IF NOT EXISTS "vector" WITH SCHEMA "extensions";

-- Scheduling and outbound-HTTP prerequisites.
--
-- A hosted Supabase project has these enabled from the dashboard, so no
-- migration ever created them and the chain silently assumed them. 26
-- migrations call cron.*, 19 call net.http_*, and 21 read vault.*; the first
-- of those (20260712000000_fix_grant_harvest_crons) is where a from-scratch
-- rebuild stopped, because on a fresh database the schemas do not exist.
--
-- Declaring them here makes the environment prerequisite explicit and puts it
-- before every consumer. All three are IF NOT EXISTS and this file is the
-- baseline, so this is a no-op on production, where they are already enabled.
--
-- Wrapped individually: a local image that ships any one of these unavailable
-- should fail loudly on that extension rather than take the whole rebuild
-- down with a message that names none of them.
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'pg_cron unavailable in this environment: %', SQLERRM;
END
$$;

DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA "extensions";
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'pg_net unavailable in this environment: %', SQLERRM;
END
$$;

DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS supabase_vault WITH SCHEMA "vault";
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'supabase_vault unavailable in this environment: %', SQLERRM;
END
$$;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE TYPE "public"."grant_processing_state" AS ENUM (
    'discovered',
    'fetching_docs',
    'analyzing',
    'verifying',
    'ready',
    'failed'
);


ALTER TYPE "public"."grant_processing_state" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."are_valid_locales"("locales" "text"[]) RETURNS boolean
    LANGUAGE "sql" IMMUTABLE
    AS $$
    SELECT COALESCE(cardinality(locales), 0) >= 1 AND NOT EXISTS (
        SELECT 1 FROM unnest(locales) AS locale WHERE NOT public.is_valid_locale(locale)
    );
$$;


ALTER FUNCTION "public"."are_valid_locales"("locales" "text"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."audit_dashboard_entity_created"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_action TEXT;
  v_label TEXT;
BEGIN
  v_action := CASE TG_TABLE_NAME
    WHEN 'campaigns' THEN 'campaign_created'
    WHEN 'nonprofit_programs' THEN 'program_created'
    WHEN 'nonprofit_events' THEN 'event_created'
    WHEN 'volunteer_opportunities' THEN 'opportunity_created'
    ELSE TG_TABLE_NAME || '_created'
  END;

  v_label := COALESCE(
    NULLIF(NEW.name, ''),
    NULLIF((to_jsonb(NEW)->>'title'), ''),
    NULLIF(NEW.description, ''),
    NEW.id::TEXT
  );

  INSERT INTO public.audit_logs (
    user_id,
    nonprofit_id,
    action,
    status,
    proposed_data,
    metadata
  )
  VALUES (
    COALESCE(NEW.created_by, auth.uid()),
    NEW.nonprofit_id::TEXT,
    v_action,
    'completed',
    to_jsonb(NEW),
    jsonb_build_object(
      'entity_type', TG_TABLE_NAME,
      'entity_id', NEW.id,
      'entity_label', v_label,
      'created_by', COALESCE(NEW.created_by, auth.uid()),
      'source', 'db-trigger'
    )
  );

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."audit_dashboard_entity_created"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."auto_discover_relationships"("sim_threshold" double precision DEFAULT 0.85, "max_neighbors" integer DEFAULT 5, "batch_limit" integer DEFAULT 100) RETURNS TABLE("processed_count" integer, "relationships_created" integer)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'extensions'
    AS $$
DECLARE np_record RECORD; neighbor_record RECORD; p_count INT := 0; r_count INT := 0;
BEGIN
    FOR np_record IN
        SELECT n.id, n.mission_embedding FROM public.nonprofits n
        WHERE n.mission_embedding IS NOT NULL ORDER BY n.created_at DESC LIMIT batch_limit
    LOOP
        p_count := p_count + 1;
        FOR neighbor_record IN
            SELECT n2.id AS neighbor_id, (1 - (n2.mission_embedding <=> np_record.mission_embedding)) AS sim
            FROM public.nonprofits n2
            WHERE n2.id != np_record.id AND n2.mission_embedding IS NOT NULL
              AND (1 - (n2.mission_embedding <=> np_record.mission_embedding)) > sim_threshold
            ORDER BY n2.mission_embedding <=> np_record.mission_embedding LIMIT max_neighbors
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
$$;


ALTER FUNCTION "public"."auto_discover_relationships"("sim_threshold" double precision, "max_neighbors" integer, "batch_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."auto_rsvp_on_ticket_purchase"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
    -- Only fire when a ticket payment is completed
    IF NEW.payment_status = 'completed' AND NEW.buyer_id IS NOT NULL THEN
        INSERT INTO public.event_rsvps (event_id, profile_id, status)
        VALUES (NEW.event_id, NEW.buyer_id, 'attending')
        ON CONFLICT (event_id, profile_id) DO UPDATE SET status = 'attending';
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."auto_rsvp_on_ticket_purchase"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."can_access_nonprofit_id"("_nonprofit_id" "text") RETURNS boolean
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT public.is_admin() OR EXISTS (
    SELECT 1 FROM public.nonprofit_team nt
    WHERE nt.nonprofit_id::text = _nonprofit_id AND nt.profile_id = auth.uid()
  );
$$;


ALTER FUNCTION "public"."can_access_nonprofit_id"("_nonprofit_id" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."can_manage_nonprofit_team_member"("target_nonprofit_id" "text", "target_profile_id" "uuid", "target_role" "text" DEFAULT NULL::"text") RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE existing_target_role text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  IF target_profile_id = auth.uid() THEN RETURN false; END IF;
  SELECT nt.role INTO existing_target_role
  FROM public.nonprofit_team nt
  WHERE nt.nonprofit_id = target_nonprofit_id AND nt.profile_id = target_profile_id
  ORDER BY nt.joined_at ASC NULLS LAST LIMIT 1;
  RETURN public.can_manage_nonprofit_team_role(target_nonprofit_id, COALESCE(target_role, existing_target_role));
END; $$;


ALTER FUNCTION "public"."can_manage_nonprofit_team_member"("target_nonprofit_id" "text", "target_profile_id" "uuid", "target_role" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."can_manage_nonprofit_team_role"("target_nonprofit_id" "text", "target_role" "text") RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE actor_role text; actor_capabilities text[];
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  IF public.is_admin() THEN RETURN true; END IF;
  SELECT nt.role, COALESCE(nt.capabilities, ARRAY[]::text[]) INTO actor_role, actor_capabilities
  FROM public.nonprofit_team nt
  WHERE nt.nonprofit_id = target_nonprofit_id AND nt.profile_id = auth.uid() AND nt.status = 'active'
  ORDER BY nt.joined_at ASC NULLS LAST LIMIT 1;
  IF actor_role IS NULL THEN RETURN false; END IF;
  RETURN public.nonprofit_team_role_tier(actor_role) <= 1
    AND public.nonprofit_team_role_tier(actor_role) < public.nonprofit_team_role_tier(target_role)
    AND 'feature:team_management' = ANY(actor_capabilities);
END; $$;


ALTER FUNCTION "public"."can_manage_nonprofit_team_role"("target_nonprofit_id" "text", "target_role" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_and_increment_rate_limit"("ident" "text", "ep" "text", "max_reqs" integer DEFAULT 100, "window_seconds" integer DEFAULT 60) RETURNS TABLE("allowed" boolean, "remaining" integer, "reset_at" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE now_ts TIMESTAMPTZ := timezone('utc'::text, now()); window_start_ts TIMESTAMPTZ; current_count INTEGER;
BEGIN
  window_start_ts := to_timestamp(floor(extract(epoch FROM now_ts) / GREATEST(window_seconds, 1)) * GREATEST(window_seconds, 1));
  INSERT INTO public.api_rate_limits (identifier, endpoint, window_start, request_count, updated_at)
  VALUES (ident, ep, window_start_ts, 1, now_ts)
  ON CONFLICT (identifier, endpoint, window_start)
  DO UPDATE SET request_count = public.api_rate_limits.request_count + 1, updated_at = now_ts
  RETURNING request_count INTO current_count;
  IF current_count > max_reqs THEN
    UPDATE public.api_rate_limits SET request_count = GREATEST(request_count - 1, 0), updated_at = now_ts
    WHERE identifier = ident AND endpoint = ep AND window_start = window_start_ts;
    RETURN QUERY SELECT FALSE, 0, window_start_ts + make_interval(secs => GREATEST(window_seconds, 1));
    RETURN;
  END IF;
  RETURN QUERY SELECT TRUE, GREATEST(max_reqs - current_count, 0), window_start_ts + make_interval(secs => GREATEST(window_seconds, 1));
END;$$;


ALTER FUNCTION "public"."check_and_increment_rate_limit"("ident" "text", "ep" "text", "max_reqs" integer, "window_seconds" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_event_capacity"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
DECLARE
    v_max_capacity INT;
    v_current INT;
BEGIN
    SELECT max_capacity, current_attendees 
    INTO v_max_capacity, v_current
    FROM public.nonprofit_events 
    WHERE id = NEW.event_id;
    
    IF v_max_capacity IS NOT NULL AND (COALESCE(v_current, 0) + NEW.quantity) > v_max_capacity THEN
        RAISE EXCEPTION 'Event is at capacity. Only % spots remaining.', (v_max_capacity - COALESCE(v_current, 0));
    END IF;
    
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."check_event_capacity"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_nonprofit_access"("target_nonprofit_id" "text", "min_role" "text" DEFAULT 'viewer'::"text") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
  user_role text;
  role_weight integer;
  min_weight integer;
BEGIN
  -- Fast bypass for Platform Admins
  IF public.is_platform_admin() THEN
    RETURN true;
  END IF;

  -- Get user role in nonprofit
  SELECT role INTO user_role 
  FROM public.nonprofit_team 
  WHERE nonprofit_id = target_nonprofit_id 
    AND profile_id = auth.uid() 
    AND status = 'active';

  IF user_role IS NULL THEN
    RETURN false;
  END IF;

  -- Define role weights
  -- owner: 100, admin: 80, editor: 60, viewer: 20
  role_weight := CASE user_role
    WHEN 'owner' THEN 100
    WHEN 'admin' THEN 80
    WHEN 'editor' THEN 60
    WHEN 'viewer' THEN 20
    ELSE 0
  END;

  min_weight := CASE min_role
    WHEN 'owner' THEN 100
    WHEN 'admin' THEN 80
    WHEN 'editor' THEN 60
    WHEN 'viewer' THEN 20
    ELSE 0
  END;

  RETURN role_weight >= min_weight;
END;
$$;


ALTER FUNCTION "public"."check_nonprofit_access"("target_nonprofit_id" "text", "min_role" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."claim_agent_credit"("np_id" "text", "actor_id" "uuid" DEFAULT NULL::"uuid", "action_name" "text" DEFAULT 'assist'::"text", "assistant_key" "text" DEFAULT NULL::"text") RETURNS TABLE("allowed" boolean, "remaining" integer, "reset_at" timestamp with time zone, "plan_type" "text", "economy_mode" boolean, "effective_tier" "text", "monthly_token_cap" bigint, "monthly_tokens_used" bigint, "monthly_tokens_remaining" bigint)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  current_count INTEGER; last_date DATE; max_daily INTEGER;
  v_plan_type TEXT; v_trial_ends TIMESTAMPTZ; v_policy JSONB;
  remaining_after INTEGER; next_reset TIMESTAMPTZ := date_trunc('day', timezone('utc'::text, now())) + interval '1 day';
  q RECORD; econ_run BOOLEAN;
  month_used BIGINT := 0; month_remaining BIGINT := 0; month_cap BIGINT := NULL;
BEGIN
  SELECT n.plan_type, n.trial_ends_at, COALESCE(n.ai_policy, '{}'::jsonb) INTO v_plan_type, v_trial_ends, v_policy
  FROM public.nonprofits n WHERE n.id = np_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'nonprofit not found'; END IF;
  SELECT * INTO q FROM public.resolve_nonprofit_phil_quota_params(v_plan_type, v_trial_ends, v_policy);
  max_daily := q.max_daily;
  month_cap := q.monthly_token_cap;
  SELECT COALESCE(m.total_tokens, 0) INTO month_used
  FROM public.nonprofit_ai_monthly_usage m
  WHERE m.nonprofit_id = np_id
    AND m.month_start = date_trunc('month', timezone('utc'::text, now()))::date;
  month_remaining := GREATEST(COALESCE(month_cap, 0) - COALESCE(month_used, 0), 0);
  INSERT INTO public.nonprofit_agent_usage (nonprofit_id, daily_requests_count, last_request_date)
  VALUES (np_id, 0, CURRENT_DATE) ON CONFLICT (nonprofit_id) DO NOTHING;
  SELECT u.daily_requests_count, u.last_request_date INTO current_count, last_date
  FROM public.nonprofit_agent_usage u WHERE u.nonprofit_id = np_id FOR UPDATE;
  IF last_date IS NULL OR last_date < CURRENT_DATE THEN
    current_count := 0;
    UPDATE public.nonprofit_agent_usage SET daily_requests_count = 0, last_request_date = CURRENT_DATE WHERE nonprofit_id = np_id;
  END IF;
  econ_run := q.economy_always OR (q.auto_economy_after IS NOT NULL AND current_count >= q.auto_economy_after);
  IF month_cap IS NOT NULL AND month_used >= month_cap THEN
    INSERT INTO public.nonprofit_agent_usage_events (nonprofit_id, actor_id, assistant_key, action_name, allowed, remaining_after, plan_type)
    VALUES (np_id, actor_id, assistant_key, action_name, FALSE, GREATEST(max_daily - current_count, 0), COALESCE(v_plan_type, 'free'));
    RETURN QUERY SELECT FALSE, GREATEST(max_daily - current_count, 0), next_reset, COALESCE(v_plan_type, 'free'), econ_run, q.effective_tier, month_cap, month_used, month_remaining;
    RETURN;
  END IF;
  IF current_count >= max_daily THEN
    INSERT INTO public.nonprofit_agent_usage_events (nonprofit_id, actor_id, assistant_key, action_name, allowed, remaining_after, plan_type)
    VALUES (np_id, actor_id, assistant_key, action_name, FALSE, GREATEST(max_daily - current_count, 0), COALESCE(v_plan_type, 'free'));
    RETURN QUERY SELECT FALSE, GREATEST(max_daily - current_count, 0), next_reset, COALESCE(v_plan_type, 'free'), econ_run, q.effective_tier, month_cap, month_used, month_remaining;
    RETURN;
  END IF;
  UPDATE public.nonprofit_agent_usage
  SET daily_requests_count = current_count + 1, last_request_date = CURRENT_DATE,
      total_requests_all_time = COALESCE(total_requests_all_time, 0) + 1
  WHERE nonprofit_id = np_id;
  remaining_after := GREATEST(max_daily - (current_count + 1), 0);
  INSERT INTO public.nonprofit_agent_usage_events (nonprofit_id, actor_id, assistant_key, action_name, allowed, remaining_after, plan_type)
  VALUES (np_id, actor_id, assistant_key, action_name, TRUE, remaining_after, COALESCE(v_plan_type, 'free'));
  RETURN QUERY SELECT TRUE, remaining_after, next_reset, COALESCE(v_plan_type, 'free'), econ_run, q.effective_tier, month_cap, month_used, month_remaining;
END;$$;


ALTER FUNCTION "public"."claim_agent_credit"("np_id" "text", "actor_id" "uuid", "action_name" "text", "assistant_key" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cleanup_ephemeral_workspaces"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_deleted INT;
BEGIN
    -- ON DELETE CASCADE will handle all child records
    DELETE FROM public.nonprofits
    WHERE is_ephemeral = TRUE
      AND ephemeral_created_at < NOW() - INTERVAL '48 hours';

    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$$;


ALTER FUNCTION "public"."cleanup_ephemeral_workspaces"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cleanup_ephemeral_workspaces"() IS 'Removes ephemeral demo nonprofits older than 48 hours';


SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."grant_opportunities" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "title" "text" NOT NULL,
    "funder_name" "text" NOT NULL,
    "description" "text",
    "amount_min" numeric,
    "amount_max" numeric,
    "posted_date" timestamp with time zone DEFAULT "now"(),
    "deadline" timestamp with time zone,
    "application_period_start" timestamp with time zone,
    "focus_areas" "text"[],
    "geographic_focus" "text"[],
    "eligibility_criteria" "text",
    "startup_friendly" boolean DEFAULT false,
    "application_url" "text",
    "application_requirements" "text"[],
    "required_documents" "jsonb",
    "source" "text",
    "source_id" "text",
    "last_updated" timestamp with time zone DEFAULT "now"(),
    "view_count" integer DEFAULT 0,
    "application_count" integer DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "questions" "jsonb" DEFAULT '[]'::"jsonb",
    "embedding" "extensions"."vector"(768),
    "full_text_content" "text",
    "last_verified" timestamp with time zone,
    "data_quality_score" smallint DEFAULT 0,
    "enrichment_status" "text" DEFAULT 'pending'::"text",
    "additional_info_url" "text",
    "additional_info_text" "text",
    "solicitation_pdf_url" "text",
    "solicitation_parsed" "jsonb",
    "grantor_contact" "jsonb",
    "nofo_parsed_questions" "jsonb" DEFAULT '[]'::"jsonb",
    "nofo_sections" "jsonb" DEFAULT '[]'::"jsonb",
    "post_award_reporting" "text",
    "summary" "text",
    "key_requirements" "jsonb" DEFAULT '[]'::"jsonb",
    "grant_type" "text" DEFAULT 'federal'::"text",
    "state" "text",
    "cfda_number" "text",
    "expected_awards" integer,
    "cost_sharing" boolean DEFAULT false,
    "category" "text",
    "hidden_requirements" "jsonb" DEFAULT '[]'::"jsonb",
    "ai_grant_summary" "text",
    "nofo_file_url" "text",
    "nofo_file_hash" "text",
    "reporting_deadlines" "jsonb" DEFAULT '[]'::"jsonb",
    "post_award_requirements" "jsonb" DEFAULT '[]'::"jsonb",
    "award_notification_date" timestamp with time zone,
    "project_start_date" timestamp with time zone,
    "project_end_date" timestamp with time zone,
    "grant_source_id" "uuid",
    "processing_state" "public"."grant_processing_state" DEFAULT 'discovered'::"public"."grant_processing_state",
    "verification_score" integer,
    "dead_letter_reason" "text",
    "is_forecast" boolean DEFAULT false,
    "nofo_enriched_at" timestamp with time zone,
    "opportunity_number" "text",
    "categories" "text"[] DEFAULT '{}'::"text"[],
    "funder_id" "uuid",
    "country_code" "text" DEFAULT 'US'::"text",
    "language" "text" DEFAULT 'en'::"text",
    CONSTRAINT "grant_opportunities_enrichment_status_check" CHECK (("enrichment_status" = ANY (ARRAY['pending'::"text", 'partial'::"text", 'complete'::"text", 'failed'::"text"]))),
    CONSTRAINT "grant_opportunities_verification_score_check" CHECK ((("verification_score" >= 0) AND ("verification_score" <= 10)))
);


ALTER TABLE "public"."grant_opportunities" OWNER TO "postgres";


COMMENT ON COLUMN "public"."grant_opportunities"."last_verified" IS 'When this grant was last confirmed current against its source';



COMMENT ON COLUMN "public"."grant_opportunities"."data_quality_score" IS 'Auto-computed 0-100 score based on field completeness';



COMMENT ON COLUMN "public"."grant_opportunities"."enrichment_status" IS 'Pipeline status: pending → partial → complete (or failed)';



COMMENT ON COLUMN "public"."grant_opportunities"."additional_info_url" IS 'Link to Additional Information from the grant source (e.g., NSF publication page)';



COMMENT ON COLUMN "public"."grant_opportunities"."solicitation_pdf_url" IS 'Direct download URL for the solicitation/NOFO PDF';



COMMENT ON COLUMN "public"."grant_opportunities"."solicitation_parsed" IS 'Data unique to PDF parse: {evaluation_criteria, budget_info, key_dates, program_description}. Required docs and eligibility go in their own columns.';



COMMENT ON COLUMN "public"."grant_opportunities"."grantor_contact" IS 'Agency contact: {name, email, phone}';



COMMENT ON COLUMN "public"."grant_opportunities"."nofo_parsed_questions" IS 'Questions extracted from the actual NOFO/solicitation document via AI parsing. Each has: id, text, section, type, word_limit, requirements.';



COMMENT ON COLUMN "public"."grant_opportunities"."nofo_sections" IS 'Section structure from the NOFO document. Each has: id, title, description, required, order.';



COMMENT ON COLUMN "public"."grant_opportunities"."summary" IS 'Concise 2-line human-readable summary of what this grant funds and who it is for';



COMMENT ON COLUMN "public"."grant_opportunities"."key_requirements" IS 'JSONB array of {requirement, source_context} — each requirement linked to its NOFO source paragraph';



COMMENT ON COLUMN "public"."grant_opportunities"."grant_type" IS 'Classification: federal, state, local, foundation, corporate, other';



COMMENT ON COLUMN "public"."grant_opportunities"."state" IS 'Two-letter state code for geographic filtering (e.g., CA, NY, TX)';



COMMENT ON COLUMN "public"."grant_opportunities"."cfda_number" IS 'CFDA/Assistance Listing number for federal grants';



COMMENT ON COLUMN "public"."grant_opportunities"."expected_awards" IS 'How many awards the funder plans to give';



COMMENT ON COLUMN "public"."grant_opportunities"."cost_sharing" IS 'Whether matching funds or cost sharing is required';



COMMENT ON COLUMN "public"."grant_opportunities"."category" IS 'Specific category like education, health, environment, arts, etc.';



COMMENT ON COLUMN "public"."grant_opportunities"."hidden_requirements" IS 'Unstated eligibility criteria extracted from RFP narrative by AI. Each item has: requirement, category, severity (dealbreaker/competitive_advantage/nice_to_have), source_context, recommendation.';



COMMENT ON COLUMN "public"."grant_opportunities"."ai_grant_summary" IS 'Plain-language 2-3 sentence summary of what the grant funds, who it targets, and what a winning application looks like.';



COMMENT ON COLUMN "public"."grant_opportunities"."nofo_file_url" IS 'Supabase Storage URL to the NOFO/RFP PDF';



COMMENT ON COLUMN "public"."grant_opportunities"."reporting_deadlines" IS 'Post-award reporting schedule extracted from NOFO';



COMMENT ON COLUMN "public"."grant_opportunities"."post_award_requirements" IS 'Post-award compliance requirements from NOFO';



COMMENT ON COLUMN "public"."grant_opportunities"."is_forecast" IS 'Whether this is a forecasted (upcoming) opportunity vs an open/posted one';



COMMENT ON COLUMN "public"."grant_opportunities"."categories" IS 'Text array of category tags for UI display (e.g., Education, Health, Environment)';



CREATE OR REPLACE FUNCTION "public"."compute_grant_quality_score"("grant_row" "public"."grant_opportunities") RETURNS smallint
    LANGUAGE "plpgsql" IMMUTABLE
    SET "search_path" TO 'public'
    AS $$
DECLARE
    score SMALLINT := 0;
BEGIN
    -- Core fields (40 points total)
    IF grant_row.title IS NOT NULL AND length(grant_row.title) > 10 THEN score := score + 5; END IF;
    IF grant_row.funder_name IS NOT NULL THEN score := score + 5; END IF;
    IF grant_row.deadline IS NOT NULL THEN score := score + 5; END IF;
    IF grant_row.application_url IS NOT NULL THEN score := score + 5; END IF;

    -- Description quality (15 points)
    IF grant_row.description IS NOT NULL AND length(grant_row.description) > 100 THEN score := score + 10; END IF;
    IF grant_row.description IS NOT NULL AND length(grant_row.description) > 500 THEN score := score + 5; END IF;

    -- Summary (10 points) — our new concise 2-liner
    IF grant_row.summary IS NOT NULL AND length(grant_row.summary) > 20 THEN score := score + 10; END IF;

    -- Key requirements (15 points) — the nitty-gritty
    IF grant_row.key_requirements IS NOT NULL AND jsonb_array_length(grant_row.key_requirements) > 0 THEN score := score + 10; END IF;
    IF grant_row.key_requirements IS NOT NULL AND jsonb_array_length(grant_row.key_requirements) >= 3 THEN score := score + 5; END IF;

    -- Financial info (10 points)
    IF grant_row.amount_min IS NOT NULL OR grant_row.amount_max IS NOT NULL THEN score := score + 5; END IF;
    IF grant_row.amount_min IS NOT NULL AND grant_row.amount_max IS NOT NULL THEN score := score + 5; END IF;

    -- Eligibility & requirements (10 points)
    IF grant_row.eligibility_criteria IS NOT NULL AND length(grant_row.eligibility_criteria) > 20 THEN score := score + 5; END IF;
    IF grant_row.required_documents IS NOT NULL AND jsonb_array_length(grant_row.required_documents) > 0 THEN score := score + 5; END IF;

    RETURN LEAST(score, 100);
END;
$$;


ALTER FUNCTION "public"."compute_grant_quality_score"("grant_row" "public"."grant_opportunities") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."ensure_default_channel"("p_nonprofit_id" "text", "p_user_id" "uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_channel_id UUID;
BEGIN
    -- Try to get existing general channel
    SELECT id INTO v_channel_id
    FROM team_channels
    WHERE nonprofit_id = p_nonprofit_id AND name = 'general';

    -- Create if it doesn't exist
    IF v_channel_id IS NULL THEN
        INSERT INTO team_channels (nonprofit_id, name, description, created_by, is_default)
        VALUES (p_nonprofit_id, 'general', 'Organization-wide announcements & updates', p_user_id, TRUE)
        RETURNING id INTO v_channel_id;

        -- Add a welcome system message
        INSERT INTO team_messages (channel_id, nonprofit_id, user_id, content, is_system)
        VALUES (v_channel_id, p_nonprofit_id, p_user_id,
                '👋 Welcome to your team chat! This is the #general channel — use it for org-wide updates and announcements.',
                TRUE);
    END IF;

    RETURN v_channel_id;
END;
$$;


ALTER FUNCTION "public"."ensure_default_channel"("p_nonprofit_id" "text", "p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."event_rsvps_fill_nonprofit_id"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NEW.nonprofit_id IS NULL AND NEW.event_id IS NOT NULL THEN
    SELECT e.nonprofit_id INTO NEW.nonprofit_id FROM public.nonprofit_events e WHERE e.id = NEW.event_id;
  END IF;
  RETURN NEW;
END; $$;


ALTER FUNCTION "public"."event_rsvps_fill_nonprofit_id"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."find_similar_nonprofits"("target_nonprofit_id" "text", "similarity_threshold" double precision DEFAULT 0.6, "limit_count" integer DEFAULT 15, "exclude_existing_relationships" boolean DEFAULT true) RETURNS TABLE("nonprofit_id" "text", "name" "text", "description" "text", "category" "text", "location" "text", "latitude" double precision, "longitude" double precision, "logo_url" "text", "mission_similarity" double precision, "knowledge_similarity" double precision, "combined_score" double precision, "geographic_proximity_miles" double precision, "match_reasons" "jsonb")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'extensions'
    AS $$
DECLARE
    target_embedding VECTOR(768);
    target_mission_embedding VECTOR(768);
    target_category TEXT;
    target_lat FLOAT;
    target_lng FLOAT;
BEGIN
    SELECT n.embedding, n.mission_embedding, n.category, n.latitude, n.longitude
    INTO target_embedding, target_mission_embedding, target_category, target_lat, target_lng
    FROM public.nonprofits n WHERE n.id = target_nonprofit_id;

    IF target_embedding IS NULL AND target_mission_embedding IS NULL THEN RETURN; END IF;

    RETURN QUERY
    WITH candidates AS (
        SELECT n.id, n.name, n.description, n.category, n.location,
            n.latitude, n.longitude, n.logo_url,
            CASE WHEN target_mission_embedding IS NOT NULL AND n.mission_embedding IS NOT NULL
                THEN (1 - (n.mission_embedding <=> target_mission_embedding)) ELSE 0.0 END AS m_sim,
            CASE WHEN target_embedding IS NOT NULL AND n.embedding IS NOT NULL
                THEN (1 - (n.embedding <=> target_embedding)) ELSE 0.0 END AS k_sim,
            CASE WHEN target_lat IS NOT NULL AND target_lng IS NOT NULL
                AND n.latitude IS NOT NULL AND n.longitude IS NOT NULL
                THEN 3959.0 * ACOS(LEAST(1.0, GREATEST(-1.0,
                    COS(RADIANS(target_lat)) * COS(RADIANS(n.latitude))
                    * COS(RADIANS(n.longitude) - RADIANS(target_lng))
                    + SIN(RADIANS(target_lat)) * SIN(RADIANS(n.latitude)))))
                ELSE NULL END AS dist_miles
        FROM public.nonprofits n
        WHERE n.id != target_nonprofit_id
          AND (n.embedding IS NOT NULL OR n.mission_embedding IS NOT NULL)
          AND ((target_mission_embedding IS NOT NULL AND n.mission_embedding IS NOT NULL
                AND 1 - (n.mission_embedding <=> target_mission_embedding) > similarity_threshold * 0.7)
              OR (target_embedding IS NOT NULL AND n.embedding IS NOT NULL
                AND 1 - (n.embedding <=> target_embedding) > similarity_threshold * 0.7))
    ),
    scored AS (
        SELECT c.*,
            (0.6 * c.m_sim + 0.3 * c.k_sim + 0.1 * CASE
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
                    (CASE WHEN s.m_sim > 0.85 THEN '{"type":"mission","label":"Near-identical mission alignment"}'::JSONB END),
                    (CASE WHEN s.m_sim BETWEEN 0.7 AND 0.85 THEN '{"type":"mission","label":"Strong mission similarity"}'::JSONB END),
                    (CASE WHEN s.m_sim BETWEEN 0.6 AND 0.7 THEN '{"type":"mission","label":"Related mission area"}'::JSONB END),
                    (CASE WHEN s.k_sim > 0.8 THEN '{"type":"profile","label":"Very similar organizational profile"}'::JSONB END),
                    (CASE WHEN s.k_sim BETWEEN 0.65 AND 0.8 THEN '{"type":"profile","label":"Similar organizational background"}'::JSONB END),
                    (CASE WHEN s.dist_miles IS NOT NULL AND s.dist_miles < 25 THEN '{"type":"geography","label":"Located nearby (< 25 miles)"}'::JSONB END),
                    (CASE WHEN s.dist_miles IS NOT NULL AND s.dist_miles BETWEEN 25 AND 100 THEN '{"type":"geography","label":"In the same metro area"}'::JSONB END),
                    (CASE WHEN s.category = target_category AND target_category IS NOT NULL THEN '{"type":"category","label":"Same NTEE category"}'::JSONB END)
                ) AS reasons(reason) WHERE reason IS NOT NULL
            ) filtered_reasons) AS reasons
        FROM scored s
    )
    SELECT wr.id, wr.name, wr.description, wr.category, wr.location,
        wr.latitude, wr.longitude, wr.logo_url,
        wr.m_sim, wr.k_sim, wr.c_score, wr.dist_miles,
        COALESCE(wr.reasons, '[]'::JSONB)
    FROM with_reasons wr
    WHERE wr.c_score >= similarity_threshold
      AND (NOT exclude_existing_relationships
          OR wr.id NOT IN (SELECT r.to_nonprofit_id FROM public.nonprofit_relationships r
              WHERE r.from_nonprofit_id = target_nonprofit_id AND r.relationship_type != 'semantic_neighbor'))
    ORDER BY wr.c_score DESC LIMIT limit_count;
END;
$$;


ALTER FUNCTION "public"."find_similar_nonprofits"("target_nonprofit_id" "text", "similarity_threshold" double precision, "limit_count" integer, "exclude_existing_relationships" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."fn_audit_log"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    curr_user_id uuid;
    curr_nonprofit_id text;
    action_name text;
BEGIN
    curr_user_id := (select auth.uid());
    
    -- Action naming convention: [table_name]_[op]
    action_name := TG_TABLE_NAME || '_' || LOWER(TG_OP);
    
    -- Handle nonprofit_id extraction dynamically
    BEGIN
        IF (TG_OP = 'DELETE') THEN
            curr_nonprofit_id := OLD.nonprofit_id;
        ELSE
            curr_nonprofit_id := NEW.nonprofit_id;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        -- Fallback for tables without nonprofit_id (like nonprofits where ID is the nonprofit_id)
        IF TG_TABLE_NAME = 'nonprofits' THEN
            IF TG_OP = 'DELETE' THEN curr_nonprofit_id := OLD.id; ELSE curr_nonprofit_id := NEW.id; END IF;
        ELSE
            curr_nonprofit_id := NULL;
        END IF;
    END;

    -- Special case for role/status updates
    IF TG_TABLE_NAME = 'nonprofit_admins' AND TG_OP = 'UPDATE' THEN
        IF OLD.role != NEW.role THEN
            action_name := 'role_changed';
        ELSIF OLD.status != NEW.status THEN
            action_name := 'admin_status_updated';
        END IF;
    END IF;

    -- Log to audit_logs
    INSERT INTO public.audit_logs (
        user_id,
        nonprofit_id,
        action,
        status,
        original_data,
        proposed_data,
        metadata
    )
    VALUES (
        curr_user_id,
        curr_nonprofit_id,
        action_name,
        'completed',
        CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END,
        CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END,
        jsonb_build_object(
            'table_name', TG_TABLE_NAME,
            'op', TG_OP,
            'schema', TG_TABLE_SCHEMA
        )
    );

    RETURN COALESCE(NEW, OLD);
END;
$$;


ALTER FUNCTION "public"."fn_audit_log"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."fn_prune_audit_logs"("retention_days" integer DEFAULT 3650) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
    DELETE FROM public.audit_logs
    WHERE created_at < (now() - (retention_days || ' days')::interval);
END;
$$;


ALTER FUNCTION "public"."fn_prune_audit_logs"("retention_days" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."generate_ticket_code"() RETURNS "text"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
DECLARE
    chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    result TEXT := '';
    i INT;
BEGIN
    FOR i IN 1..8 LOOP
        result := result || substr(chars, floor(random() * length(chars) + 1)::int, 1);
    END LOOP;
    RETURN 'MLF-' || result;
END;
$$;


ALTER FUNCTION "public"."generate_ticket_code"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_admin_unified_financials"("start_date" "date", "end_date" "date") RETURNS TABLE("transaction_date" "date", "entity_name" "text", "description" "text", "amount_cents" integer, "type" "text", "business_unit" "text", "category" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin') THEN
        RAISE EXCEPTION 'Access Denied: Admin Rights Required';
    END IF;
    RETURN QUERY
    SELECT er.event_date, er.name, er.notes, er.revenue::integer, 'income'::text, er.business_unit, er.type
    FROM public.event_revenue er
    WHERE er.event_date BETWEEN start_date AND end_date
    UNION ALL
    SELECT COALESCE(vi.paid_date, vi.due_date, vi.created_at::date), v.name, vi.description, (-vi.amount)::integer, 'expense'::text, vi.business_unit, vi.expense_category
    FROM public.vendor_invoices vi
    JOIN public.vendors v ON vi.vendor_id = v.id
    WHERE (vi.paid_date BETWEEN start_date AND end_date OR (vi.paid_date IS NULL AND vi.due_date BETWEEN start_date AND end_date))
    UNION ALL
    SELECT COALESCE(er.reimbursed_at::date, er.expense_date, er.created_at::date), p.full_name, er.description, (-er.amount)::integer, 'expense'::text, er.business_unit, er.category
    FROM public.expense_requests er
    JOIN public.profiles p ON er.submitted_by = p.id
    WHERE (er.reimbursed_at::date BETWEEN start_date AND end_date OR (er.reimbursed_at IS NULL AND er.expense_date BETWEEN start_date AND end_date));
END; $$;


ALTER FUNCTION "public"."get_admin_unified_financials"("start_date" "date", "end_date" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_impact_score"("target_profile_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    result JSONB;
    donation_count INTEGER; total_donated NUMERIC; unique_orgs INTEGER;
    events_attended INTEGER; share_count INTEGER; verified_count INTEGER;
    is_monthly BOOLEAN; score INTEGER := 0;
BEGIN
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
END; $$;


ALTER FUNCTION "public"."get_impact_score"("target_profile_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_nonprofit_ai_limit_context"("np_id" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  r RECORD; q RECORD; u RECORD; today_count INTEGER;
  trial_active BOOLEAN; econ_active BOOLEAN; adjusted BOOLEAN;
  month_usage RECORD; month_cap BIGINT; month_used BIGINT; month_remaining BIGINT; month_pct NUMERIC;
BEGIN
  SELECT id, plan_type, trial_ends_at, COALESCE(ai_policy, '{}'::jsonb) AS ai_policy INTO r
  FROM public.nonprofits WHERE id = np_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO q FROM public.resolve_nonprofit_phil_quota_params(r.plan_type, r.trial_ends_at, r.ai_policy);
  trial_active := COALESCE(r.plan_type, 'free') = 'free' AND r.trial_ends_at IS NOT NULL AND r.trial_ends_at > timezone('utc'::text, now());
  SELECT u0.daily_requests_count, u0.last_request_date INTO u FROM public.nonprofit_agent_usage u0 WHERE u0.nonprofit_id = np_id;
  IF u.last_request_date IS NULL OR u.last_request_date < CURRENT_DATE THEN today_count := 0;
  ELSE today_count := COALESCE(u.daily_requests_count, 0); END IF;
  econ_active := q.economy_always OR (q.auto_economy_after IS NOT NULL AND today_count >= q.auto_economy_after);
  adjusted := q.entitlement_cap_tier IS NOT NULL OR q.phil_daily_cap_override IS NOT NULL OR q.phil_monthly_token_cap_override IS NOT NULL OR q.economy_always OR q.auto_economy_after IS NOT NULL;
  SELECT m.prompt_tokens, m.completion_tokens, m.total_tokens, m.request_count, m.last_request_at INTO month_usage
  FROM public.nonprofit_ai_monthly_usage m
  WHERE m.nonprofit_id = np_id AND m.month_start = date_trunc('month', timezone('utc'::text, now()))::date;
  month_cap := q.monthly_token_cap;
  month_used := COALESCE(month_usage.total_tokens, 0);
  month_remaining := GREATEST(COALESCE(month_cap, 0) - month_used, 0);
  month_pct := CASE WHEN month_cap IS NULL OR month_cap <= 0 THEN NULL ELSE ROUND((month_remaining::numeric / month_cap::numeric) * 100, 2) END;
  RETURN jsonb_build_object(
    'raw_plan_type', r.plan_type,
    'trial_active', trial_active,
    'effective_tier', q.effective_tier,
    'phil_daily_cap', q.max_daily,
    'phil_model_route', CASE WHEN econ_active THEN 'economy' ELSE 'standard' END,
    'phil_prompts_today', today_count,
    'economy_always', q.economy_always,
    'economy_after_volume', q.auto_economy_after IS NOT NULL AND today_count >= q.auto_economy_after,
    'limits_adjusted', adjusted,
    'entitlement_cap_tier', q.entitlement_cap_tier,
    'phil_daily_cap_override', q.phil_daily_cap_override,
    'phil_monthly_token_cap', month_cap,
    'phil_monthly_token_cap_override', q.phil_monthly_token_cap_override,
    'phil_monthly_tokens_used', month_used,
    'phil_monthly_tokens_remaining', month_remaining,
    'phil_monthly_tokens_prompt', COALESCE(month_usage.prompt_tokens, 0),
    'phil_monthly_tokens_completion', COALESCE(month_usage.completion_tokens, 0),
    'phil_monthly_request_count', COALESCE(month_usage.request_count, 0),
    'phil_monthly_last_request_at', month_usage.last_request_at,
    'phil_monthly_percent_remaining', month_pct
  );
END;$$;


ALTER FUNCTION "public"."get_nonprofit_ai_limit_context"("np_id" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_nonprofit_count_in_viewport"("min_lat" double precision, "max_lat" double precision, "min_lng" double precision, "max_lng" double precision) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    total INT;
BEGIN
    SELECT COUNT(*)::INT INTO total
    FROM public.nonprofits
    WHERE status = 'active'
      AND latitude IS NOT NULL
      AND longitude IS NOT NULL
      AND website_url IS NOT NULL
      AND latitude BETWEEN min_lat AND max_lat
      AND longitude BETWEEN min_lng AND max_lng;
    RETURN total;
END;
$$;


ALTER FUNCTION "public"."get_nonprofit_count_in_viewport"("min_lat" double precision, "max_lat" double precision, "min_lng" double precision, "max_lng" double precision) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_nonprofit_count_in_viewport"("min_lat" double precision, "max_lat" double precision, "min_lng" double precision, "max_lng" double precision) IS 'Returns count of nonprofits in viewport without transferring data. Used for UI indicators.';



CREATE OR REPLACE FUNCTION "public"."get_nonprofits_in_viewport"("min_lat" double precision, "max_lat" double precision, "min_lng" double precision, "max_lng" double precision, "zoom_level" integer DEFAULT 5, "max_results" integer DEFAULT 500) RETURNS TABLE("id" "text", "name" "text", "category" "text", "description" "text", "location" "text", "latitude" double precision, "longitude" double precision, "logo_url" "text", "website_url" "text", "donation_url" "text", "video_url" "text", "instagram_url" "text", "founded_year" integer, "review" "text", "issue" "text", "solution" "text", "executive_director_name" "text", "executive_director_image_url" "text", "ntee_code" "text", "is_priority" boolean, "owner_id" "uuid", "status" "text", "quality_score" integer, "quality_tier" "text", "ai_impact_summary" "text", "discovery_tags" "text"[], "trust_score" integer, "google_rating" double precision, "google_review_count" integer, "plan_type" "text", "contact_email" "text", "ein" "text", "is_claimed" boolean, "is_verified" boolean, "verification_status" "text", "annual_revenue" numeric, "financial_grade" "text", "theme_color" "text", "tags" "text", "revenue" numeric, "staff_count" integer, "transparency_level" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    RETURN QUERY
    SELECT
        n.id,
        n.name,
        n.category,
        n.description,
        n.location,
        n.latitude,
        n.longitude,
        n.logo_url,
        n.website_url,
        n.donation_url,
        n.video_url,
        n.instagram_url,
        n.founded_year,
        n.review,
        n.issue,
        n.solution,
        n.executive_director_name,
        n.executive_director_image_url,
        n.ntee_code,
        n.is_priority,
        n.owner_id,
        n.status,
        n.quality_score,
        n.quality_tier,
        n.ai_impact_summary,
        n.discovery_tags,
        n.trust_score,
        n.google_rating,
        n.google_review_count,
        n.plan_type,
        n.contact_email,
        n.ein,
        n.is_claimed,
        n.is_verified,
        n.verification_status,
        n.annual_revenue,
        n.financial_grade,
        n.theme_color,
        n.tags,
        n.revenue,
        n.staff_count,
        n.transparency_level
    FROM public.nonprofits n
    WHERE n.status = 'active'
      AND n.latitude IS NOT NULL
      AND n.longitude IS NOT NULL
      AND n.website_url IS NOT NULL
      AND n.latitude BETWEEN min_lat AND max_lat
      AND n.longitude BETWEEN min_lng AND max_lng
    ORDER BY
        n.is_priority DESC,
        n.quality_score DESC,
        n.name ASC
    LIMIT max_results;
END;
$$;


ALTER FUNCTION "public"."get_nonprofits_in_viewport"("min_lat" double precision, "max_lat" double precision, "min_lng" double precision, "max_lng" double precision, "zoom_level" integer, "max_results" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_nonprofits_in_viewport"("min_lat" double precision, "max_lat" double precision, "min_lng" double precision, "max_lng" double precision, "zoom_level" integer, "max_results" integer) IS 'Returns nonprofits within map viewport bounds. Excludes heavy columns (embedding, outreach_notes) to minimize transfer. Used by map view for viewport-based loading.';



CREATE OR REPLACE FUNCTION "public"."get_or_create_dm_channel"("p_nonprofit_id" "text", "p_user_a" "uuid", "p_user_b" "uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_channel_id UUID;
    v_sorted_members UUID[];
BEGIN
    IF p_user_a < p_user_b THEN
        v_sorted_members := ARRAY[p_user_a, p_user_b];
    ELSE
        v_sorted_members := ARRAY[p_user_b, p_user_a];
    END IF;

    SELECT id INTO v_channel_id
    FROM team_channels
    WHERE nonprofit_id = p_nonprofit_id
      AND is_dm = TRUE
      AND dm_members = v_sorted_members;

    IF v_channel_id IS NULL THEN
        INSERT INTO team_channels (
            nonprofit_id, name, description, created_by, is_default, is_dm, dm_members
        ) VALUES (
            p_nonprofit_id,
            'dm-' || LEFT(p_user_a::text, 8) || '-' || LEFT(p_user_b::text, 8),
            'Direct message',
            p_user_a,
            FALSE,
            TRUE,
            v_sorted_members
        )
        RETURNING id INTO v_channel_id;
    END IF;

    RETURN v_channel_id;
END;
$$;


ALTER FUNCTION "public"."get_or_create_dm_channel"("p_nonprofit_id" "text", "p_user_a" "uuid", "p_user_b" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_phil_analytics"("np_id" "text", "days" integer DEFAULT 30) RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
    result JSON;
BEGIN
    SELECT json_build_object(
        'total_interactions', COUNT(*),
        'unique_users', COUNT(DISTINCT user_id),
        'avg_response_length', AVG(LENGTH(response)),
        'most_common_context', (
            SELECT context_type
            FROM public.phil_interactions
            WHERE nonprofit_id = np_id
                AND created_at > NOW() - INTERVAL '1 day' * days
            GROUP BY context_type
            ORDER BY COUNT(*) DESC
            LIMIT 1
        ),
        'satisfaction_score', AVG(helpful_rating),
        'grant_writing_sessions', COUNT(*) FILTER (WHERE context_type = 'grant_writing')
    ) INTO result
    FROM public.phil_interactions
    WHERE nonprofit_id = np_id
        AND created_at > NOW() - INTERVAL '1 day' * days;

    RETURN result;
END;
$$;


ALTER FUNCTION "public"."get_phil_analytics"("np_id" "text", "days" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_phil_analytics"("np_id" "text", "days" integer) IS 'Returns analytics summary for Phil usage by a nonprofit';



CREATE OR REPLACE FUNCTION "public"."get_search_suggestions"("prefix" "text", "p_profile_id" "uuid" DEFAULT NULL::"uuid", "limit_count" integer DEFAULT 8) RETURNS TABLE("suggestion" "text", "source" "text", "search_count" bigint)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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
        SELECT DISTINCT ON (LOWER(TRIM(sq.query)))
            LOWER(TRIM(sq.query)) AS q, 1::BIGINT AS cnt, 'personal'::TEXT AS src
        FROM public.search_queries sq
        WHERE p_profile_id IS NOT NULL AND sq.profile_id = p_profile_id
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
$$;


ALTER FUNCTION "public"."get_search_suggestions"("prefix" "text", "p_profile_id" "uuid", "limit_count" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_unread_chat_count"("p_nonprofit_id" "text", "p_user_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_count INTEGER;
BEGIN
    SELECT COUNT(*)::INTEGER INTO v_count
    FROM chat_notifications
    WHERE user_id = p_user_id
      AND nonprofit_id = p_nonprofit_id
      AND is_read = FALSE;
    RETURN v_count;
END;
$$;


ALTER FUNCTION "public"."get_unread_chat_count"("p_nonprofit_id" "text", "p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_user_capabilities"() RETURNS TABLE("nonprofit_id" "text", "capabilities" "text"[])
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    RETURN QUERY 
    SELECT 
        nt.nonprofit_id, 
        nt.capabilities
    FROM 
        public.nonprofit_team nt
    WHERE 
        nt.profile_id = auth.uid() 
        AND nt.status = 'active';
END;
$$;


ALTER FUNCTION "public"."get_user_capabilities"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  -- Create/upsert base profile
  INSERT INTO public.profiles (id, full_name, avatar_url, phone, role, user_type)
  VALUES (
    NEW.id, 
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''), 
    COALESCE(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture', ''),
    NEW.raw_user_meta_data->>'phone',
    COALESCE(NEW.raw_user_meta_data->>'role', 'community'),
    'donor' -- default, will be resolved below
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = CASE 
      WHEN profiles.full_name IS NULL OR profiles.full_name = '' THEN EXCLUDED.full_name 
      ELSE profiles.full_name 
    END,
    avatar_url = CASE 
      WHEN profiles.avatar_url IS NULL OR profiles.avatar_url = '' THEN EXCLUDED.avatar_url 
      ELSE profiles.avatar_url 
    END,
    phone = COALESCE(profiles.phone, EXCLUDED.phone);

  -- Resolve full identity (checks admin/team/volunteer tables)
  PERFORM public.resolve_user_identity(NEW.id);
  
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."increment_entity_version"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
BEGIN
  NEW.entity_version = COALESCE(OLD.entity_version, 0) + 1;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."increment_entity_version"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_admin"() RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  RETURN (
    SELECT (role = 'admin')
    FROM public.profiles
    WHERE id = auth.uid()
  );
END;
$$;


ALTER FUNCTION "public"."is_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_platform_admin"() RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() AND (role = 'admin' OR role = 'owner')
  );
END;
$$;


ALTER FUNCTION "public"."is_platform_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_teammate"("target_profile_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1
        FROM public.nonprofit_team nt1
        JOIN public.nonprofit_team nt2 ON nt1.nonprofit_id = nt2.nonprofit_id
        WHERE nt1.profile_id = auth.uid()
          AND nt2.profile_id = target_profile_id
    );
END;
$$;


ALTER FUNCTION "public"."is_teammate"("target_profile_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_valid_locale"("locale" "text") RETURNS boolean
    LANGUAGE "sql" IMMUTABLE
    AS $_$
    SELECT COALESCE(locale ~ '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$', FALSE);
$_$;


ALTER FUNCTION "public"."is_valid_locale"("locale" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."lock_grant_queue_item"() RETURNS TABLE("id" "uuid", "source_url" "text", "storage_path" "text", "type" "text", "country_code" "text", "language" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    locked_item RECORD;
BEGIN
    -- 1. Lock a single row that is 'pending' using SKIP LOCKED to prevent other workers from grabbing it
    SELECT q.id INTO locked_item
    FROM public.grant_sync_queue q
    WHERE q.status = 'pending'
    ORDER BY q.created_at ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

    -- 2. If nothing is pending, return empty
    IF NOT FOUND THEN
        RETURN;
    END IF;

    -- 3. Mark it processing immediately
    UPDATE public.grant_sync_queue
    SET status = 'processing', updated_at = now()
    WHERE public.grant_sync_queue.id = locked_item.id;

    -- 4. Return the data to the Edge Function wrapper
    RETURN QUERY 
    SELECT q.id, q.source_url, q.storage_path, q.type, q.country_code, q.language
    FROM public.grant_sync_queue q
    WHERE q.id = locked_item.id;
END;
$$;


ALTER FUNCTION "public"."lock_grant_queue_item"() OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_enrichment_jobs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "status" "text" DEFAULT 'queued'::"text" NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "max_attempts" integer DEFAULT 3 NOT NULL,
    "locked_at" timestamp with time zone,
    "locked_by" "text",
    "error_message" "text",
    "result_summary" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "nonprofit_enrichment_jobs_status_check" CHECK (("status" = ANY (ARRAY['queued'::"text", 'processing'::"text", 'completed'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."nonprofit_enrichment_jobs" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."lock_nonprofit_enrichment_job"() RETURNS SETOF "public"."nonprofit_enrichment_jobs"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  RETURN QUERY
  WITH picked AS (
    SELECT j.id FROM public.nonprofit_enrichment_jobs j
    WHERE j.status = 'queued' AND j.attempts < j.max_attempts
    ORDER BY j.created_at ASC FOR UPDATE SKIP LOCKED LIMIT 1
  )
  UPDATE public.nonprofit_enrichment_jobs u
  SET status = 'processing', locked_at = timezone('utc'::text, now()), updated_at = timezone('utc'::text, now())
  FROM picked WHERE u.id = picked.id RETURNING u.*;
END; $$;


ALTER FUNCTION "public"."lock_nonprofit_enrichment_job"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."log_admin_action"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
    IF (public.is_admin()) THEN
        INSERT INTO public.audit_logs (actor_id, action, target_table, target_id, payload)
        VALUES (auth.uid(), TG_OP, TG_TABLE_NAME, (CASE WHEN TG_OP = 'DELETE' THEN OLD.id::text ELSE NEW.id::text END), row_to_json(NEW)::jsonb);
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."log_admin_action"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."mark_channel_notifications_read"("p_channel_id" "uuid", "p_user_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    UPDATE chat_notifications
    SET is_read = TRUE
    WHERE channel_id = p_channel_id
      AND user_id = p_user_id
      AND is_read = FALSE;
END;
$$;


ALTER FUNCTION "public"."mark_channel_notifications_read"("p_channel_id" "uuid", "p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."match_grant_opportunities"("query_embedding" "extensions"."vector", "match_threshold" double precision DEFAULT 0.1, "match_count" integer DEFAULT 100) RETURNS TABLE("id" "uuid", "title" "text", "funder_name" "text", "description" "text", "amount_min" numeric, "amount_max" numeric, "deadline" timestamp with time zone, "posted_date" timestamp with time zone, "focus_areas" "text"[], "geographic_focus" "text"[], "questions" "jsonb", "source" "text", "eligibility_criteria" "text", "application_url" "text", "startup_friendly" boolean, "similarity" double precision)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'extensions'
    AS $$
BEGIN
    RETURN QUERY
    SELECT
        go.id,
        go.title,
        go.funder_name,
        go.description,
        go.amount_min,
        go.amount_max,
        go.deadline,
        go.posted_date,
        go.focus_areas,
        go.geographic_focus,
        go.questions,
        go.source,
        go.eligibility_criteria,
        go.application_url,
        go.startup_friendly,
        1 - (go.embedding <=> query_embedding) AS similarity
    FROM public.grant_opportunities go
    WHERE
        go.embedding IS NOT NULL
        AND go.processing_state = 'ready'
        AND (go.deadline IS NULL OR go.deadline > NOW())
        AND 1 - (go.embedding <=> query_embedding) > match_threshold
    ORDER BY go.embedding <=> query_embedding
    LIMIT match_count;
END;
$$;


ALTER FUNCTION "public"."match_grant_opportunities"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."match_knowledge"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "filter_nonprofit_id" "text") RETURNS TABLE("id" "uuid", "label" "text", "type" "text", "category" "text", "content" "text", "metadata" "jsonb", "similarity" double precision)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'extensions'
    AS $$
  SELECT kb.id, kb.label, kb.type, kb.category, kb.content, kb.metadata,
    (1 - (kb.embedding <=> query_embedding))::double precision AS similarity
  FROM public.nonprofit_knowledge_base kb
  WHERE kb.embedding IS NOT NULL
    AND kb.nonprofit_id = filter_nonprofit_id
    AND 1 - (kb.embedding <=> query_embedding) > match_threshold
  ORDER BY kb.embedding <=> query_embedding
  LIMIT match_count;
$$;


ALTER FUNCTION "public"."match_knowledge"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "filter_nonprofit_id" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."match_knowledge_base"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "filter_nonprofit_id" "text") RETURNS TABLE("id" "uuid", "content" "text", "metadata" "jsonb", "similarity" double precision)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public, extensions'
    AS $$
BEGIN
    RETURN QUERY
    SELECT
        public.nonprofit_knowledge_base.id,
        public.nonprofit_knowledge_base.content,
        public.nonprofit_knowledge_base.metadata,
        1 - (public.nonprofit_knowledge_base.embedding <=> query_embedding) AS similarity
    FROM public.nonprofit_knowledge_base
    WHERE 1 - (public.nonprofit_knowledge_base.embedding <=> query_embedding) > match_threshold
    AND public.nonprofit_knowledge_base.nonprofit_id = filter_nonprofit_id
    ORDER BY public.nonprofit_knowledge_base.embedding <=> query_embedding
    LIMIT match_count;
END;
$$;


ALTER FUNCTION "public"."match_knowledge_base"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "filter_nonprofit_id" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."match_nonprofits"("query_embedding" "extensions"."vector", "match_threshold" double precision DEFAULT 0.5, "match_count" integer DEFAULT 10) RETURNS TABLE("id" "text", "name" "text", "similarity" double precision)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'extensions'
    AS $$
BEGIN
    RETURN QUERY
    SELECT
        n.id,
        n.name,
        1 - (n.embedding <=> query_embedding) AS similarity
    FROM public.nonprofits n
    WHERE
        n.embedding IS NOT NULL
        AND 1 - (n.embedding <=> query_embedding) > match_threshold
    ORDER BY similarity DESC
    LIMIT match_count;
END;
$$;


ALTER FUNCTION "public"."match_nonprofits"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."match_nonprofits_v2"("query_embedding" "extensions"."vector", "match_threshold" double precision DEFAULT 0.25, "match_count" integer DEFAULT 20, "geo_min_lat" double precision DEFAULT NULL::double precision, "geo_max_lat" double precision DEFAULT NULL::double precision, "geo_min_lng" double precision DEFAULT NULL::double precision, "geo_max_lng" double precision DEFAULT NULL::double precision, "location_filter" "text" DEFAULT NULL::"text", "category_filter" "text" DEFAULT NULL::"text") RETURNS TABLE("id" "text", "name" "text", "description" "text", "location" "text", "category" "text", "latitude" double precision, "longitude" double precision, "logo_url" "text", "ntee_code" "text", "issue" "text", "solution" "text", "website_url" "text", "similarity" double precision)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'extensions'
    AS $$
BEGIN
    RETURN QUERY
    SELECT
        n.id,
        n.name,
        n.description,
        n.location,
        n.category,
        n.latitude,
        n.longitude,
        n.logo_url,
        n.ntee_code,
        n.issue,
        n.solution,
        n.website_url,
        1 - (n.embedding <=> query_embedding) AS similarity
    FROM public.nonprofits n
    WHERE
        n.embedding IS NOT NULL
        AND 1 - (n.embedding <=> query_embedding) > match_threshold
        AND (
            geo_min_lat IS NULL 
            OR geo_max_lat IS NULL 
            OR geo_min_lng IS NULL 
            OR geo_max_lng IS NULL
            OR (
                n.latitude IS NOT NULL 
                AND n.longitude IS NOT NULL
                AND n.latitude BETWEEN geo_min_lat AND geo_max_lat
                AND n.longitude BETWEEN geo_min_lng AND geo_max_lng
            )
        )
        AND (
            location_filter IS NULL
            OR n.location ILIKE '%' || location_filter || '%'
        )
        AND (
            category_filter IS NULL
            OR n.category ILIKE '%' || category_filter || '%'
        )
    ORDER BY similarity DESC
    LIMIT match_count;
END;
$$;


ALTER FUNCTION "public"."match_nonprofits_v2"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "geo_min_lat" double precision, "geo_max_lat" double precision, "geo_min_lng" double precision, "geo_max_lng" double precision, "location_filter" "text", "category_filter" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."match_nonprofits_v3"("query_embedding" "extensions"."vector", "match_threshold" double precision DEFAULT 0.25, "match_count" integer DEFAULT 20, "popularity_boost" double precision DEFAULT 0.1, "geo_min_lat" double precision DEFAULT NULL::double precision, "geo_max_lat" double precision DEFAULT NULL::double precision, "geo_min_lng" double precision DEFAULT NULL::double precision, "geo_max_lng" double precision DEFAULT NULL::double precision, "location_filter" "text" DEFAULT NULL::"text", "category_filter" "text" DEFAULT NULL::"text") RETURNS TABLE("id" "text", "name" "text", "description" "text", "location" "text", "category" "text", "latitude" double precision, "longitude" double precision, "logo_url" "text", "ntee_code" "text", "issue" "text", "solution" "text", "website_url" "text", "similarity" double precision, "popularity" double precision)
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
            (1 - (n.embedding <=> query_embedding)) AS similarity,
            COALESCE(np.trending_score, 0.0)::FLOAT AS popularity
        FROM public.nonprofits n
        LEFT JOIN public.nonprofit_popularity np ON np.nonprofit_id = n.id
        WHERE n.embedding IS NOT NULL
            AND 1 - (n.embedding <=> query_embedding) > match_threshold
            AND (geo_min_lat IS NULL OR geo_max_lat IS NULL OR geo_min_lng IS NULL OR geo_max_lng IS NULL
                OR (n.latitude IS NOT NULL AND n.longitude IS NOT NULL
                    AND n.latitude BETWEEN geo_min_lat AND geo_max_lat
                    AND n.longitude BETWEEN geo_min_lng AND geo_max_lng))
            AND (location_filter IS NULL OR n.location ILIKE '%' || location_filter || '%')
            AND (category_filter IS NULL OR n.category ILIKE '%' || category_filter || '%')
        ORDER BY ((1.0 - popularity_boost) * (1 - (n.embedding <=> query_embedding))
            + popularity_boost * COALESCE(np.trending_score, 0.0)) DESC
        LIMIT match_count;
    ELSE
        RETURN QUERY
        SELECT n.id, n.name, n.description, n.location, n.category,
            n.latitude, n.longitude, n.logo_url, n.ntee_code, n.issue, n.solution, n.website_url,
            (1 - (n.embedding <=> query_embedding)) AS similarity,
            0.0::FLOAT AS popularity
        FROM public.nonprofits n
        WHERE n.embedding IS NOT NULL
            AND 1 - (n.embedding <=> query_embedding) > match_threshold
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


ALTER FUNCTION "public"."match_nonprofits_v3"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "popularity_boost" double precision, "geo_min_lat" double precision, "geo_max_lat" double precision, "geo_min_lng" double precision, "geo_max_lng" double precision, "location_filter" "text", "category_filter" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."nonprofit_team_role_tier"("input_role" "text") RETURNS integer
    LANGUAGE "sql" IMMUTABLE
    AS $$
  SELECT CASE lower(coalesce(input_role, ''))
    WHEN 'founder' THEN 0 WHEN 'owner' THEN 0 WHEN 'executive_director' THEN 0 WHEN 'board_chair' THEN 0
    WHEN 'admin' THEN 1
    WHEN 'director' THEN 2 WHEN 'development_director' THEN 2 WHEN 'program_director' THEN 2 WHEN 'finance' THEN 2 WHEN 'operations' THEN 2
    WHEN 'manager' THEN 3
    WHEN 'staff' THEN 4 WHEN 'member' THEN 4
    WHEN 'volunteer' THEN 5
    WHEN 'intern' THEN 6
    ELSE 1 END;
$$;


ALTER FUNCTION "public"."nonprofit_team_role_tier"("input_role" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_donation_received"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  np_plan TEXT;
  v_url TEXT;
  v_key TEXT;
BEGIN
  SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'supabase_url';
  SELECT decrypted_secret INTO v_key FROM vault.decrypted_secrets WHERE name = 'service_role_key';
  IF v_url IS NULL OR v_key IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT plan_type INTO np_plan FROM public.nonprofits WHERE id = NEW.nonprofit_id;
  IF np_plan IN ('pro', 'verified') THEN
    BEGIN
      PERFORM net.http_post(
        url := v_url || '/functions/v1/alert-dispatcher',
        headers := jsonb_build_object('Authorization', 'Bearer ' || v_key, 'Content-Type', 'application/json'),
        body := jsonb_build_object('action', 'donation-alert', 'nonprofitId', NEW.nonprofit_id,
          'donorName', COALESCE(NEW.donor_name, 'A supporter'), 'amount', NEW.amount)
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'donation alert dispatch failed: %', SQLERRM;
    END;
  END IF;
  RETURN NEW;
END; $$;


ALTER FUNCTION "public"."notify_donation_received"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_team_on_message"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    INSERT INTO chat_notifications (user_id, nonprofit_id, channel_id, message_id, is_read)
    SELECT 
        nt.profile_id,
        NEW.nonprofit_id,
        NEW.channel_id,
        NEW.id,
        FALSE
    FROM nonprofit_team nt
    WHERE nt.nonprofit_id = NEW.nonprofit_id
      AND nt.profile_id != NEW.user_id
      AND nt.status = 'active';
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."notify_team_on_message"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."on_donation_update_fund"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
BEGIN
    IF TG_OP = 'INSERT' AND NEW.status = 'completed' AND NEW.fund_id IS NOT NULL THEN
        UPDATE public.nonprofit_funds SET balance = balance + NEW.amount, updated_at = NOW() WHERE id = NEW.fund_id;
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' THEN
        IF OLD.fund_id IS DISTINCT FROM NEW.fund_id THEN
            IF OLD.fund_id IS NOT NULL AND OLD.status = 'completed' THEN
                UPDATE public.nonprofit_funds SET balance = balance - OLD.amount, updated_at = NOW() WHERE id = OLD.fund_id;
            END IF;
            IF NEW.fund_id IS NOT NULL AND NEW.status = 'completed' THEN
                UPDATE public.nonprofit_funds SET balance = balance + NEW.amount, updated_at = NOW() WHERE id = NEW.fund_id;
            END IF;
        ELSIF NEW.fund_id IS NOT NULL AND NEW.status = 'completed' AND OLD.amount IS DISTINCT FROM NEW.amount THEN
            UPDATE public.nonprofit_funds SET balance = balance + (NEW.amount - OLD.amount), updated_at = NOW() WHERE id = NEW.fund_id;
        ELSIF NEW.fund_id IS NOT NULL AND OLD.status = 'completed' AND NEW.status != 'completed' THEN
            UPDATE public.nonprofit_funds SET balance = balance - OLD.amount, updated_at = NOW() WHERE id = NEW.fund_id;
        ELSIF NEW.fund_id IS NOT NULL AND OLD.status != 'completed' AND NEW.status = 'completed' THEN
            UPDATE public.nonprofit_funds SET balance = balance + NEW.amount, updated_at = NOW() WHERE id = NEW.fund_id;
        END IF;
    END IF;
    IF TG_OP = 'DELETE' AND OLD.fund_id IS NOT NULL AND OLD.status = 'completed' THEN
        UPDATE public.nonprofit_funds SET balance = balance - OLD.amount, updated_at = NOW() WHERE id = OLD.fund_id;
        RETURN OLD;
    END IF;
    RETURN COALESCE(NEW, OLD);
END;
$$;


ALTER FUNCTION "public"."on_donation_update_fund"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."on_grant_status_change"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
DECLARE v_funder_name TEXT;
BEGIN
    IF NEW.status = 'awarded' AND (OLD.status IS NULL OR OLD.status != 'awarded') AND COALESCE(NEW.amount_awarded, 0) > 0 THEN
        SELECT name INTO v_funder_name FROM public.nonprofit_grants WHERE id = NEW.grant_opportunity_id LIMIT 1;
        INSERT INTO public.financial_transactions (nonprofit_id, source, transaction_type, transaction_date, amount, description, category, grant_application_id, program_id, status)
        VALUES (NEW.nonprofit_id, 'grant', 'income', CURRENT_DATE, NEW.amount_awarded, 'Grant awarded: ' || COALESCE(v_funder_name, 'Unknown Foundation'), 'grant_revenue', NEW.id, NEW.program_id, 'approved');
        IF NEW.fund_id IS NOT NULL THEN
            UPDATE public.nonprofit_funds SET balance = balance + NEW.amount_awarded, updated_at = NOW() WHERE id = NEW.fund_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."on_grant_status_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."phil_memory_decay"("p_nonprofit_id" "text" DEFAULT NULL::"text", "p_decay_factor" numeric DEFAULT 0.9, "p_min_confidence" numeric DEFAULT 0.2, "p_stale_days" integer DEFAULT 14) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_count INTEGER;
    v_cutoff TIMESTAMPTZ := timezone('utc'::text, now()) - make_interval(days => p_stale_days);
BEGIN
    UPDATE public.phil_memory_entries
       SET confidence = GREATEST(confidence * p_decay_factor, p_min_confidence)::NUMERIC(4,2),
           updated_at = timezone('utc'::text, now())
     WHERE status IN ('active', 'candidate')
       AND pinned = FALSE
       AND memory_type IN ('short_term', 'working', 'episodic', 'semantic')
       AND (last_accessed_at IS NULL OR last_accessed_at < v_cutoff)
       AND confidence > p_min_confidence
       AND (p_nonprofit_id IS NULL OR nonprofit_id = p_nonprofit_id);

    UPDATE public.phil_memory_entries
       SET status = 'forgotten',
           updated_at = timezone('utc'::text, now())
     WHERE status IN ('active', 'candidate')
       AND pinned = FALSE
       AND memory_type IN ('short_term', 'working', 'episodic', 'semantic')
       AND confidence <= p_min_confidence
       AND (p_nonprofit_id IS NULL OR nonprofit_id = p_nonprofit_id);

    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;


ALTER FUNCTION "public"."phil_memory_decay"("p_nonprofit_id" "text", "p_decay_factor" numeric, "p_min_confidence" numeric, "p_stale_days" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."phil_memory_decay"("p_nonprofit_id" "text", "p_decay_factor" numeric, "p_min_confidence" numeric, "p_stale_days" integer) IS 'Applies confidence decay to stale, unpinned Phil memory entries. Entries below min_confidence are forgotten.';



CREATE OR REPLACE FUNCTION "public"."phil_memory_forgotten_purge"("p_before" timestamp with time zone DEFAULT ("timezone"('utc'::"text", "now"()) - '180 days'::interval)) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_count INTEGER;
BEGIN
    DELETE FROM public.phil_memory_entries
     WHERE status = 'forgotten'
       AND pinned = FALSE
       AND updated_at < p_before;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;


ALTER FUNCTION "public"."phil_memory_forgotten_purge"("p_before" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."phil_memory_forgotten_purge"("p_before" timestamp with time zone) IS 'Hard-deletes memory entries that have been forgotten for longer than the retention window.';



CREATE OR REPLACE FUNCTION "public"."phil_memory_sweep_expired"("p_nonprofit_id" "text" DEFAULT NULL::"text", "p_before" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"())) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_count INTEGER;
BEGIN
    UPDATE public.phil_memory_entries
       SET status = 'forgotten',
           updated_at = timezone('utc'::text, now())
     WHERE status IN ('active', 'candidate')
       AND pinned = FALSE
       AND expires_at IS NOT NULL
       AND expires_at <= p_before
       AND (p_nonprofit_id IS NULL OR nonprofit_id = p_nonprofit_id);

    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;


ALTER FUNCTION "public"."phil_memory_sweep_expired"("p_nonprofit_id" "text", "p_before" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."phil_memory_sweep_expired"("p_nonprofit_id" "text", "p_before" timestamp with time zone) IS 'Marks expired Phil memory entries as forgotten (never hard-deletes). Pinned rows are always preserved.';



CREATE OR REPLACE FUNCTION "public"."prevent_mass_delete"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
DECLARE
    row_count INTEGER;
BEGIN
    EXECUTE format('SELECT count(*) FROM %I.%I', TG_TABLE_SCHEMA, TG_TABLE_NAME) INTO row_count;
    IF row_count > 10 AND TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'SAFEGUARD: Mass deletion blocked on %.%. Would affect % rows. To override, disable the trigger first.',
            TG_TABLE_SCHEMA, TG_TABLE_NAME, row_count;
    END IF;
    RETURN OLD;
END;
$$;


ALTER FUNCTION "public"."prevent_mass_delete"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."provision_demo_workspace"("p_user_id" "uuid") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $_$
DECLARE
    v_np_id TEXT;
    v_event_id UUID;
    v_channel_id UUID;
BEGIN
    -- Generate unique demo nonprofit ID
    v_np_id := 'demo-' || substr(p_user_id::text, 1, 8) || '-' || substr(md5(now()::text), 1, 6);

    -- ── Create the nonprofit ──────────────────────────────────────────────
    INSERT INTO public.nonprofits (
        id, name, description, mission_statement,
        city, state, address,
        focus_areas, ein,
        logo_url, website_url,
        plan_type, subscription_status,
        is_ephemeral, ephemeral_created_at,
        created_at
    ) VALUES (
        v_np_id,
        'Horizon Youth Foundation',
        'Empowering underserved youth through education, mentorship, and creative arts programming across Los Angeles County.',
        'To break the cycle of poverty by providing every young person with the tools, mentors, and creative outlets they need to build a thriving future.',
        'Los Angeles', 'CA', '1847 W Martin Luther King Jr Blvd, Los Angeles, CA 90062',
        ARRAY['Education', 'Youth Development', 'Arts & Culture', 'Mentorship'],
        '95-' || lpad(floor(random() * 10000000)::text, 7, '0'),
        NULL, 'https://horizonyouthfoundation.org',
        'verified', 'active',
        TRUE, NOW(),
        NOW()
    );

    -- ── Add the demo user as founder on the team ──────────────────────────
    INSERT INTO public.nonprofit_team (nonprofit_id, profile_id, role, job_title, status, joined_at, is_public)
    VALUES (v_np_id, p_user_id, 'founder', 'Executive Director', 'active', NOW(), TRUE);

    -- ── Add the demo user as admin ────────────────────────────────────────
    INSERT INTO public.nonprofit_admins (nonprofit_id, user_id, role, status)
    VALUES (v_np_id, p_user_id, 'owner', 'active');

    -- ── Seed: Board Members ───────────────────────────────────────────────
    INSERT INTO public.nonprofit_board (nonprofit_id, name, role, email, bio, is_active) VALUES
        (v_np_id, 'Dr. Maria Chen', 'Chair', 'mchen@example.org', 'Professor of Education Policy at UCLA. 20+ years in youth advocacy.', TRUE),
        (v_np_id, 'James Washington', 'Vice Chair', 'jwashington@example.org', 'CEO of Washington Consulting Group. Lifelong mentor and community leader.', TRUE),
        (v_np_id, 'Priya Sharma', 'Treasurer', 'psharma@example.org', 'CPA, Partner at Deloitte. Specialist in nonprofit financial governance.', TRUE),
        (v_np_id, 'Carlos Rivera', 'Secretary', 'crivera@example.org', 'Attorney at Rivera & Associates. Pro bono advocate for education access.', TRUE),
        (v_np_id, 'Amara Johnson', 'Member', 'ajohnson@example.org', 'Former program alumna. Now a software engineer at Google, giving back.', TRUE);

    -- ── Seed: Strategy / Goals ────────────────────────────────────────────
    INSERT INTO public.nonprofit_strategy (nonprofit_id, strategy_type, title, description, target_date, status, progress, priority) VALUES
        (v_np_id, 'goal', 'Serve 500 youth by Q3 2026', 'Expand enrollment across all three after-school sites to reach 500 active participants.', '2026-09-30', 'active', 62, 'high'),
        (v_np_id, 'initiative', 'Launch Creative Arts Lab', 'Build a dedicated media production studio for youth documentary and music projects.', '2026-06-15', 'active', 35, 'high'),
        (v_np_id, 'milestone', 'Secure $500K in grants', 'Close three major foundation grants to fund 2026–2027 programs.', '2026-12-31', 'active', 40, 'critical'),
        (v_np_id, 'okr', 'Improve program retention to 85%', 'Implement mentorship pairing and family engagement strategies.', '2026-08-31', 'active', 55, 'medium');

    -- ── Seed: Outputs / Impact Metrics ────────────────────────────────────
    INSERT INTO public.nonprofit_outputs (nonprofit_id, output_type, quantity, period_start, period_end, notes, verified) VALUES
        (v_np_id, 'Youth served', 347, '2025-09-01', '2026-02-28', 'After-school programs at 3 sites', TRUE),
        (v_np_id, 'Mentorship hours', 4200, '2025-09-01', '2026-02-28', '1-on-1 and group sessions', TRUE),
        (v_np_id, 'Workshops delivered', 86, '2025-09-01', '2026-02-28', 'STEM, arts, financial literacy', TRUE),
        (v_np_id, 'College applications supported', 42, '2025-10-01', '2026-01-31', 'Seniors placed into 4-year universities', TRUE),
        (v_np_id, 'Meals provided', 12500, '2025-09-01', '2026-02-28', 'Free snacks and dinners at all sites', FALSE);

    -- ── Seed: Donations ───────────────────────────────────────────────────
    INSERT INTO public.donations (nonprofit_id, amount, currency, status, donor_name, donor_email, message, created_at) VALUES
        (v_np_id, 5000.00, 'usd', 'completed', 'The Annenberg Foundation', 'grants@annenberg.org', 'Annual program support', NOW() - INTERVAL '45 days'),
        (v_np_id, 2500.00, 'usd', 'completed', 'Sarah Mitchell', 'sarah.m@gmail.com', 'Keep up the incredible work!', NOW() - INTERVAL '30 days'),
        (v_np_id, 1000.00, 'usd', 'completed', 'David Park', 'dpark@outlook.com', 'In honor of my daughter who graduated from your program.', NOW() - INTERVAL '21 days'),
        (v_np_id, 250.00, 'usd', 'completed', 'Anonymous', NULL, NULL, NOW() - INTERVAL '14 days'),
        (v_np_id, 500.00, 'usd', 'completed', 'Maria Gonzalez', 'mgonzalez@yahoo.com', 'Monthly recurring — love your mission', NOW() - INTERVAL '7 days'),
        (v_np_id, 10000.00, 'usd', 'completed', 'California Community Foundation', 'grants@calfund.org', 'Youth Arts Innovation Grant', NOW() - INTERVAL '3 days'),
        (v_np_id, 150.00, 'usd', 'completed', 'Kevin Chen', 'kchen@gmail.com', 'Small gift, big heart', NOW() - INTERVAL '1 day');

    -- ── Seed: Grants Pipeline ─────────────────────────────────────────────
    INSERT INTO public.nonprofit_grants (nonprofit_id, funder_name, grant_name, amount_requested, amount_awarded, status, deadline, focus_area) VALUES
        (v_np_id, 'The Kresge Foundation', 'Advancing Arts Education', 150000.00, 150000.00, 'awarded', '2026-01-15', 'Arts & Culture'),
        (v_np_id, 'Weingart Foundation', 'Youth Development Initiative', 200000.00, NULL, 'submitted', '2026-04-30', 'Youth Development'),
        (v_np_id, 'Ralph M. Parsons Foundation', 'STEM Access Program', 75000.00, NULL, 'drafting', '2026-06-01', 'Education'),
        (v_np_id, 'Ahmanson Foundation', 'Community Building Grant', 100000.00, NULL, 'researching', '2026-07-15', 'Community');

    -- ── Seed: Events ──────────────────────────────────────────────────────
    INSERT INTO public.nonprofit_events (id, nonprofit_id, title, description, event_date, location, event_type, status, is_public)
    VALUES (
        gen_random_uuid(), v_np_id,
        'Youth Showcase 2026',
        'Annual showcase featuring student art, film screenings, spoken word, and live performances. Families, donors, and community leaders welcome.',
        NOW() + INTERVAL '30 days',
        '1847 W Martin Luther King Jr Blvd, Los Angeles, CA 90062',
        'showcase', 'upcoming', TRUE
    ) RETURNING id INTO v_event_id;

    INSERT INTO public.nonprofit_events (nonprofit_id, title, description, event_date, location, event_type, status, is_public) VALUES
        (v_np_id, 'Board Meeting — Q1 Review',
         'Quarterly board meeting to review financials, program outcomes, and strategic priorities.',
         NOW() + INTERVAL '14 days', 'Virtual / Zoom', 'meeting', 'upcoming', FALSE),
        (v_np_id, 'Community Volunteer Day',
         'Join us for a day of service — painting murals, organizing supplies, and prepping the new arts lab.',
         NOW() + INTERVAL '45 days', 'South LA Community Center', 'volunteer', 'upcoming', TRUE);

    -- ── Seed: Chat — General channel + welcome messages ───────────────────
    INSERT INTO public.team_channels (id, nonprofit_id, name, description, created_by, is_default)
    VALUES (gen_random_uuid(), v_np_id, 'general', 'Organization-wide updates & announcements', p_user_id, TRUE)
    RETURNING id INTO v_channel_id;

    INSERT INTO public.team_messages (channel_id, nonprofit_id, user_id, content, is_system, created_at) VALUES
        (v_channel_id, v_np_id, p_user_id, '👋 Welcome to Horizon Youth Foundation! This is your team chat — use it for real-time coordination.', TRUE, NOW() - INTERVAL '2 hours'),
        (v_channel_id, v_np_id, p_user_id, '📋 Your demo workspace is pre-loaded with realistic data so you can explore every feature. Try the Grants pipeline, Team Hub, Events, and more!', TRUE, NOW() - INTERVAL '1 hour');

    RETURN v_np_id;
END;
$_$;


ALTER FUNCTION "public"."provision_demo_workspace"("p_user_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."provision_demo_workspace"("p_user_id" "uuid") IS 'Creates an isolated, seed-data-filled demo nonprofit for a given user';



CREATE OR REPLACE FUNCTION "public"."queue_translation_job"("target_nonprofit_id" "text", "target_entity_type" "text", "target_entity_id" "text", "job_source_locale" "text", "job_target_locale" "text", "job_payload" "jsonb" DEFAULT '{}'::"jsonb") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE new_job_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
    IF target_nonprofit_id IS NOT NULL AND NOT public.is_admin()
       AND NOT EXISTS (SELECT 1 FROM public.nonprofit_team nt WHERE nt.nonprofit_id = target_nonprofit_id AND nt.profile_id = auth.uid()) THEN
        RAISE EXCEPTION 'Forbidden: You do not have access to this nonprofit';
    END IF;
    INSERT INTO public.translation_jobs (nonprofit_id, entity_type, entity_id, source_locale, target_locale, payload, requested_by)
    VALUES (target_nonprofit_id, target_entity_type, target_entity_id, COALESCE(job_source_locale, 'en'), job_target_locale, COALESCE(job_payload, '{}'::JSONB), auth.uid())
    RETURNING id INTO new_job_id;
    RETURN new_job_id;
END;$$;


ALTER FUNCTION "public"."queue_translation_job"("target_nonprofit_id" "text", "target_entity_type" "text", "target_entity_id" "text", "job_source_locale" "text", "job_target_locale" "text", "job_payload" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rebalance_community_weights"("target_community_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
    total_efficiency_weighted_score DECIMAL(18, 4) := 0;
BEGIN
    WITH stats AS (
        SELECT
            cp.id,
            (random() * 10.0) as efficiency_factor
        FROM public.community_participation cp
        WHERE cp.community_id = target_community_id AND cp.status = 'active'
    ),
    totals AS (
        SELECT SUM(efficiency_factor) as total_score FROM stats
    )
    UPDATE public.community_participation cp
    SET impact_weight = (s.efficiency_factor / t.total_score)
    FROM stats s, totals t
    WHERE cp.id = s.id;
END;
$$;


ALTER FUNCTION "public"."rebalance_community_weights"("target_community_id" "uuid") OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_ai_monthly_usage" (
    "nonprofit_id" "text" NOT NULL,
    "month_start" "date" NOT NULL,
    "prompt_tokens" bigint DEFAULT 0 NOT NULL,
    "completion_tokens" bigint DEFAULT 0 NOT NULL,
    "total_tokens" bigint DEFAULT 0 NOT NULL,
    "request_count" integer DEFAULT 0 NOT NULL,
    "last_request_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);


ALTER TABLE "public"."nonprofit_ai_monthly_usage" OWNER TO "postgres";


COMMENT ON TABLE "public"."nonprofit_ai_monthly_usage" IS 'Monthly org-wide Phil token usage ledger used for billing and capacity reporting.';



CREATE OR REPLACE FUNCTION "public"."record_nonprofit_ai_token_usage"("np_id" "text", "prompt_token_delta" bigint DEFAULT 0, "completion_token_delta" bigint DEFAULT 0, "total_token_delta" bigint DEFAULT NULL::bigint, "request_delta" integer DEFAULT 1, "happened_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"())) RETURNS "public"."nonprofit_ai_monthly_usage"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_prompt BIGINT := GREATEST(COALESCE(prompt_token_delta, 0), 0);
  v_completion BIGINT := GREATEST(COALESCE(completion_token_delta, 0), 0);
  v_total BIGINT := GREATEST(COALESCE(total_token_delta, v_prompt + v_completion), 0);
  v_requests INTEGER := GREATEST(COALESCE(request_delta, 0), 0);
  v_month DATE := date_trunc('month', timezone('utc'::text, COALESCE(happened_at, now())))::date;
  v_row public.nonprofit_ai_monthly_usage%ROWTYPE;
BEGIN
  INSERT INTO public.nonprofit_ai_monthly_usage (nonprofit_id, month_start, prompt_tokens, completion_tokens, total_tokens, request_count, last_request_at)
  VALUES (np_id, v_month, v_prompt, v_completion, v_total, v_requests, happened_at)
  ON CONFLICT (nonprofit_id, month_start) DO UPDATE SET
    prompt_tokens = public.nonprofit_ai_monthly_usage.prompt_tokens + EXCLUDED.prompt_tokens,
    completion_tokens = public.nonprofit_ai_monthly_usage.completion_tokens + EXCLUDED.completion_tokens,
    total_tokens = public.nonprofit_ai_monthly_usage.total_tokens + EXCLUDED.total_tokens,
    request_count = public.nonprofit_ai_monthly_usage.request_count + EXCLUDED.request_count,
    last_request_at = GREATEST(COALESCE(public.nonprofit_ai_monthly_usage.last_request_at, EXCLUDED.last_request_at), EXCLUDED.last_request_at),
    updated_at = timezone('utc'::text, now())
  RETURNING * INTO v_row;
  RETURN v_row;
END;$$;


ALTER FUNCTION "public"."record_nonprofit_ai_token_usage"("np_id" "text", "prompt_token_delta" bigint, "completion_token_delta" bigint, "total_token_delta" bigint, "request_delta" integer, "happened_at" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."record_search_click"("p_query_id" "uuid", "p_nonprofit_id" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    UPDATE public.search_queries
    SET clicked_nonprofit_ids = array_append(COALESCE(clicked_nonprofit_ids, '{}'), p_nonprofit_id)
    WHERE id = p_query_id AND NOT (p_nonprofit_id = ANY(COALESCE(clicked_nonprofit_ids, '{}')));
END;
$$;


ALTER FUNCTION "public"."record_search_click"("p_query_id" "uuid", "p_nonprofit_id" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."refresh_my_identity"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  RETURN resolve_user_identity(auth.uid());
END;
$$;


ALTER FUNCTION "public"."refresh_my_identity"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."refresh_nonprofit_popularity"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN REFRESH MATERIALIZED VIEW CONCURRENTLY public.nonprofit_popularity; END;
$$;


ALTER FUNCTION "public"."refresh_nonprofit_popularity"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."resolve_nonprofit_phil_quota_params"("p_plan" "text", "p_trial_ends" timestamp with time zone, "p_policy" "jsonb") RETURNS TABLE("max_daily" integer, "effective_tier" "text", "economy_always" boolean, "auto_economy_after" integer, "entitlement_cap_tier" "text", "phil_daily_cap_override" integer, "monthly_token_cap" bigint, "phil_monthly_token_cap_override" bigint)
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO ''
    AS $$
DECLARE
  trial_active boolean; base_tier text; cap_t text;
  cap_rank integer; base_rank integer; final_rank integer;
  cap_direct integer; cap_auto integer; econ_flag boolean; monthly_cap_direct bigint;
BEGIN
  trial_active := COALESCE(p_plan, 'free') = 'free' AND p_trial_ends IS NOT NULL AND p_trial_ends > timezone('utc'::text, now());
  IF trial_active THEN base_tier := 'pro';
  ELSIF p_plan IS NULL OR trim(both from p_plan) = '' OR lower(p_plan) = 'free' THEN base_tier := 'free';
  ELSIF lower(p_plan) = 'pro' THEN base_tier := 'pro';
  ELSE base_tier := 'verified'; END IF;
  base_rank := CASE base_tier WHEN 'free' THEN 0 WHEN 'pro' THEN 1 ELSE 2 END;
  cap_t := lower(trim(both from COALESCE(p_policy->>'entitlement_cap_tier', '')));
  IF cap_t IN ('free','discovery','pro','verified','verified_partner','enterprise','os') THEN
    cap_rank := CASE WHEN cap_t IN ('free','discovery') THEN 0 WHEN cap_t = 'pro' THEN 1 ELSE 2 END;
    final_rank := LEAST(base_rank, cap_rank);
  ELSE final_rank := base_rank; cap_t := NULL; END IF;
  effective_tier := CASE final_rank WHEN 0 THEN 'free' WHEN 1 THEN 'pro' ELSE 'verified' END;
  max_daily := CASE final_rank WHEN 0 THEN 3 WHEN 1 THEN 50 ELSE 999999 END;
  monthly_token_cap := CASE final_rank WHEN 0 THEN 300000 WHEN 1 THEN 12000000 ELSE 60000000 END;
  cap_direct := NULL;
  IF p_policy ? 'phil_daily_prompt_cap' AND jsonb_typeof(p_policy->'phil_daily_prompt_cap') = 'number' THEN
    cap_direct := (p_policy->>'phil_daily_prompt_cap')::integer;
    IF cap_direct IS NOT NULL AND cap_direct >= 0 THEN max_daily := LEAST(max_daily, cap_direct); END IF;
  END IF;
  monthly_cap_direct := NULL;
  IF p_policy ? 'phil_monthly_token_cap' AND jsonb_typeof(p_policy->'phil_monthly_token_cap') = 'number' THEN
    monthly_cap_direct := (p_policy->>'phil_monthly_token_cap')::bigint;
    IF monthly_cap_direct IS NOT NULL AND monthly_cap_direct >= 0 THEN monthly_token_cap := LEAST(monthly_token_cap, monthly_cap_direct); END IF;
  END IF;
  cap_auto := NULL;
  IF p_policy ? 'auto_economy_after_prompts' AND jsonb_typeof(p_policy->'auto_economy_after_prompts') = 'number' THEN
    cap_auto := (p_policy->>'auto_economy_after_prompts')::integer;
    IF cap_auto IS NOT NULL AND cap_auto < 0 THEN cap_auto := NULL; END IF;
  END IF;
  econ_flag := lower(trim(both from COALESCE(p_policy->>'phil_model_route', 'standard'))) = 'economy';
  entitlement_cap_tier := cap_t;
  phil_daily_cap_override := cap_direct;
  phil_monthly_token_cap_override := monthly_cap_direct;
  economy_always := econ_flag;
  auto_economy_after := cap_auto;
  RETURN NEXT;
END;$$;


ALTER FUNCTION "public"."resolve_nonprofit_phil_quota_params"("p_plan" "text", "p_trial_ends" timestamp with time zone, "p_policy" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."resolve_user_identity"("target_user_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
  result JSONB;
  current_role TEXT;
  admin_np_id TEXT;
  team_np_id TEXT;
  vol_np_id TEXT;
  resolved_type TEXT := 'donor';
  resolved_np_id TEXT := NULL;
BEGIN
  -- Priority 1: Platform admin (profiles.role = 'admin')
  SELECT role INTO current_role FROM public.profiles WHERE id = target_user_id;
  
  IF current_role = 'admin' THEN
    resolved_type := 'platform_admin';
  ELSE
    -- Priority 2: Nonprofit admin
    SELECT nonprofit_id INTO admin_np_id 
      FROM public.nonprofit_admins 
      WHERE user_id = target_user_id AND status = 'active' 
      LIMIT 1;
    
    IF admin_np_id IS NOT NULL THEN
      resolved_type := 'nonprofit_admin';
      resolved_np_id := admin_np_id;
    ELSE
      -- Priority 3: Nonprofit team member
      SELECT nonprofit_id INTO team_np_id 
        FROM public.nonprofit_team 
        WHERE profile_id = target_user_id AND status = 'active' 
        LIMIT 1;
      
      IF team_np_id IS NOT NULL THEN
        resolved_type := 'nonprofit_admin';
        resolved_np_id := team_np_id;
      ELSE
        -- Priority 4: Volunteer
        SELECT nonprofit_id INTO vol_np_id 
          FROM public.nonprofit_volunteers 
          WHERE user_id = target_user_id AND status = 'active' 
          LIMIT 1;
        
        IF vol_np_id IS NOT NULL THEN
          resolved_type := 'volunteer';
          resolved_np_id := vol_np_id;
        END IF;
      END IF;
    END IF;
  END IF;
  
  -- Update profiles with resolved identity
  UPDATE public.profiles SET 
    user_type = resolved_type,
    nonprofit_id = resolved_np_id,
    updated_at = NOW()
  WHERE id = target_user_id;
  
  -- Ensure donor_profiles row exists for donor-type users
  IF resolved_type = 'donor' THEN
    INSERT INTO public.donor_profiles (user_id)
    VALUES (target_user_id)
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  
  result := jsonb_build_object(
    'user_type', resolved_type,
    'nonprofit_id', resolved_np_id
  );
  RETURN result;
END;
$$;


ALTER FUNCTION "public"."resolve_user_identity"("target_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."reveal_hidden_nonprofit"("code" "text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  result_id UUID;
BEGIN
  SELECT id INTO result_id
  FROM public.nonprofits
  WHERE search_code = code
    AND is_hidden = TRUE
  LIMIT 1;

  RETURN result_id;
END;
$$;


ALTER FUNCTION "public"."reveal_hidden_nonprofit"("code" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."run_scheduled_cleanup"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
    _policy RECORD;
    _cutoff TIMESTAMPTZ;
    _deleted_count INTEGER;
    _total_deleted INTEGER := 0;
BEGIN
    RAISE NOTICE '[CLEANUP] Starting scheduled cleanup at %', now();

    -- Clean up old analytics events
    FOR _policy IN
        SELECT rp.plan_type, rp.retention_days
        FROM public.retention_policies rp
        WHERE rp.data_type = 'analytics_events'
          AND rp.is_active = true
    LOOP
        _cutoff := now() - (_policy.retention_days || ' days')::INTERVAL;
        WITH deleted AS (
            DELETE FROM public.analytics_events ae
            WHERE ae.created_at < _cutoff
              AND EXISTS (
                  SELECT 1 FROM public.nonprofits n
                  WHERE n.id = ae.nonprofit_id
                    AND COALESCE(n.plan_type, 'free') = _policy.plan_type
              )
            RETURNING ae.id
        )
        SELECT count(*) INTO _deleted_count FROM deleted;
        IF _deleted_count > 0 THEN
            _total_deleted := _total_deleted + _deleted_count;
            INSERT INTO public.cleanup_audit_log (cleanup_type, records_affected, details)
            VALUES ('analytics_events', _deleted_count, jsonb_build_object(
                'plan_type', _policy.plan_type,
                'cutoff_date', _cutoff,
                'retention_days', _policy.retention_days
            ));
        END IF;
    END LOOP;

    -- Clean up expired phil_interactions
    FOR _policy IN
        SELECT rp.plan_type, rp.retention_days
        FROM public.retention_policies rp
        WHERE rp.data_type = 'chat_attachments'
          AND rp.is_active = true
    LOOP
        _cutoff := now() - (_policy.retention_days || ' days')::INTERVAL;
        WITH deleted AS (
            DELETE FROM public.phil_interactions pi
            WHERE pi.created_at < _cutoff
              AND EXISTS (
                  SELECT 1 FROM public.nonprofits n
                  WHERE n.id = pi.nonprofit_id
                    AND COALESCE(n.plan_type, 'free') = _policy.plan_type
              )
            RETURNING pi.id
        )
        SELECT count(*) INTO _deleted_count FROM deleted;
        IF _deleted_count > 0 THEN
            _total_deleted := _total_deleted + _deleted_count;
            INSERT INTO public.cleanup_audit_log (cleanup_type, records_affected, details)
            VALUES ('phil_interactions', _deleted_count, jsonb_build_object(
                'plan_type', _policy.plan_type,
                'cutoff_date', _cutoff,
                'retention_days', _policy.retention_days
            ));
        END IF;
    END LOOP;

    -- Clean up resolved contact submissions older than 1 year
    _cutoff := now() - INTERVAL '365 days';
    WITH deleted AS (
        DELETE FROM public.contact_submissions
        WHERE created_at < _cutoff
          AND status = 'resolved'
        RETURNING id
    )
    SELECT count(*) INTO _deleted_count FROM deleted;
    IF _deleted_count > 0 THEN
        _total_deleted := _total_deleted + _deleted_count;
        INSERT INTO public.cleanup_audit_log (cleanup_type, records_affected, details)
        VALUES ('contact_submissions', _deleted_count, jsonb_build_object(
            'cutoff_date', _cutoff,
            'status_filter', 'resolved'
        ));
    END IF;

    IF _total_deleted > 0 THEN
        RAISE NOTICE '[CLEANUP] Completed. Total records cleaned: %', _total_deleted;
    ELSE
        RAISE NOTICE '[CLEANUP] Completed. No records to clean.';
    END IF;
END;
$$;


ALTER FUNCTION "public"."run_scheduled_cleanup"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."run_scheduled_cleanup"() IS 'Automated data retention cleanup. Runs weekly via pg_cron.
Removes expired analytics events, old AI chat logs, and resolved contact submissions
based on per-tier retention policies. All deletions are logged to cleanup_audit_log.';



CREATE OR REPLACE FUNCTION "public"."scary_accurate_discovery"("query_embedding" "extensions"."vector", "filter_location" "text" DEFAULT NULL::"text", "semantic_weight" double precision DEFAULT 0.7, "swarm_weight" double precision DEFAULT 0.3, "match_threshold" double precision DEFAULT 0.1, "limit_count" integer DEFAULT 20) RETURNS TABLE("id" "text", "name" "text", "mission_statement" "text", "location_city" "text", "location_state" "text", "individual_similarity" double precision, "swarm_resonance" double precision, "final_score" double precision, "network_connections" "jsonb")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public, extensions'
    AS $$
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
            (1 - (n.mission_embedding <=> query_embedding)) as individual_sim
        FROM public.nonprofits n
        WHERE (location_filter_val IS NULL OR n.location->>'city' ILIKE '%' || location_filter_val || '%' OR n.location->>'state' ILIKE '%' || location_filter_val || '%')
        AND n.mission_embedding IS NOT NULL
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
$$;


ALTER FUNCTION "public"."scary_accurate_discovery"("query_embedding" "extensions"."vector", "filter_location" "text", "semantic_weight" double precision, "swarm_weight" double precision, "match_threshold" double precision, "limit_count" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."semantic_search"("query_embedding" "extensions"."vector", "match_count" integer DEFAULT 10, "similarity_threshold" double precision DEFAULT 0.5) RETURNS TABLE("id" "uuid", "name" "text", "description" "text", "category" "text", "location" "text", "latitude" double precision, "longitude" double precision, "logo_url" "text", "similarity" double precision)
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
BEGIN
    RETURN QUERY
    SELECT 
        n.id,
        n.name,
        n.description,
        n.category,
        COALESCE(n.location, n.address) as location,
        n.latitude::float,
        n.longitude::float,
        n.logo_url,
        1 - (n.embedding <=> query_embedding) as similarity
    FROM public.nonprofits n
    WHERE n.embedding IS NOT NULL
      AND 1 - (n.embedding <=> query_embedding) > similarity_threshold
    ORDER BY n.embedding <=> query_embedding
    LIMIT match_count;
END;
$$;


ALTER FUNCTION "public"."semantic_search"("query_embedding" "extensions"."vector", "match_count" integer, "similarity_threshold" double precision) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."semantic_search_filtered"("query_embedding" "extensions"."vector", "match_count" integer DEFAULT 10, "similarity_threshold" double precision DEFAULT 0.3, "location_filter" "text" DEFAULT NULL::"text") RETURNS TABLE("id" "uuid", "name" "text", "description" "text", "category" "text", "location" "text", "latitude" double precision, "longitude" double precision, "logo_url" "text", "similarity" double precision)
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
BEGIN
    RETURN QUERY
    SELECT 
        n.id,
        n.name,
        n.description,
        n.category,
        COALESCE(n.location, n.address) as location,
        n.latitude::float,
        n.longitude::float,
        n.logo_url,
        1 - (n.embedding <=> query_embedding) as similarity
    FROM public.nonprofits n
    WHERE n.embedding IS NOT NULL
      AND 1 - (n.embedding <=> query_embedding) > similarity_threshold
      AND (
          location_filter IS NULL 
          OR LOWER(COALESCE(n.location, n.address, '')) LIKE '%' || LOWER(location_filter) || '%'
      )
    ORDER BY n.embedding <=> query_embedding
    LIMIT match_count;
END;
$$;


ALTER FUNCTION "public"."semantic_search_filtered"("query_embedding" "extensions"."vector", "match_count" integer, "similarity_threshold" double precision, "location_filter" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_dashboard_entity_creator"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    IF NEW.created_by IS NULL THEN
        NEW.created_by := auth.uid();
    END IF;

    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_dashboard_entity_creator"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_profile_email_from_auth"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  UPDATE public.profiles
  SET email = NEW.email
  WHERE id = NEW.id
    AND (email IS DISTINCT FROM NEW.email);
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."sync_profile_email_from_auth"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."track_file_upload"("np_id" "uuid", "file_bytes" bigint DEFAULT 0) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
    INSERT INTO public.nonprofit_agent_usage (nonprofit_id, file_uploads_count, storage_bytes)
    VALUES (np_id, 1, file_bytes)
    ON CONFLICT (nonprofit_id)
    DO UPDATE SET
        file_uploads_count = nonprofit_agent_usage.file_uploads_count + 1,
        storage_bytes = nonprofit_agent_usage.storage_bytes + file_bytes,
        updated_at = now();
END;
$$;


ALTER FUNCTION "public"."track_file_upload"("np_id" "uuid", "file_bytes" bigint) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."track_grant_write"("np_id" "text") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
    reset_date DATE;
BEGIN
    -- Ensure a row exists
    INSERT INTO public.nonprofit_agent_usage (nonprofit_id, daily_requests_count, last_request_date, total_requests_all_time, grant_writes_count, grant_writes_monthly, grant_writes_reset_date)
    VALUES (np_id, 0, CURRENT_DATE, 0, 0, 0, CURRENT_DATE)
    ON CONFLICT (nonprofit_id) DO NOTHING;

    SELECT grant_writes_reset_date INTO reset_date
    FROM public.nonprofit_agent_usage
    WHERE nonprofit_id = np_id;

    -- Reset monthly count if new month
    IF reset_date IS NULL OR (EXTRACT(MONTH FROM reset_date) != EXTRACT(MONTH FROM CURRENT_DATE) OR EXTRACT(YEAR FROM reset_date) != EXTRACT(YEAR FROM CURRENT_DATE)) THEN
        UPDATE public.nonprofit_agent_usage
        SET grant_writes_count = COALESCE(grant_writes_count, 0) + 1,
            grant_writes_monthly = 1,
            grant_writes_reset_date = CURRENT_DATE,
            updated_at = NOW()
        WHERE nonprofit_id = np_id;
    ELSE
        UPDATE public.nonprofit_agent_usage
        SET grant_writes_count = COALESCE(grant_writes_count, 0) + 1,
            grant_writes_monthly = COALESCE(grant_writes_monthly, 0) + 1,
            updated_at = NOW()
        WHERE nonprofit_id = np_id;
    END IF;

    RETURN TRUE;
END;
$$;


ALTER FUNCTION "public"."track_grant_write"("np_id" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."track_pdf_export"("np_id" "uuid", "pdf_type" "text" DEFAULT 'unknown'::"text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
    INSERT INTO public.nonprofit_agent_usage (nonprofit_id, pdf_exports_count, pdf_exports_monthly, pdf_exports_reset_date, last_pdf_type)
    VALUES (np_id, 1, 1, date_trunc('month', CURRENT_DATE)::date, pdf_type)
    ON CONFLICT (nonprofit_id)
    DO UPDATE SET
        pdf_exports_count = nonprofit_agent_usage.pdf_exports_count + 1,
        pdf_exports_monthly = CASE
            WHEN nonprofit_agent_usage.pdf_exports_reset_date < date_trunc('month', CURRENT_DATE)::date
            THEN 1
            ELSE nonprofit_agent_usage.pdf_exports_monthly + 1
        END,
        pdf_exports_reset_date = CASE
            WHEN nonprofit_agent_usage.pdf_exports_reset_date < date_trunc('month', CURRENT_DATE)::date
            THEN date_trunc('month', CURRENT_DATE)::date
            ELSE nonprofit_agent_usage.pdf_exports_reset_date
        END,
        last_pdf_type = pdf_type,
        updated_at = now();
END;
$$;


ALTER FUNCTION "public"."track_pdf_export"("np_id" "uuid", "pdf_type" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."trigger_grant_worker"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
    PERFORM net.http_post(
        url:='https://zdcbqrqriawuutsbambd.supabase.co/functions/v1/grant-worker',
        headers:='{"Content-Type": "application/json", "Authorization": "Bearer ' || current_setting('request.jwt.claim.role', true) || '"}',
        body:='{"action": "process-next"}'
    );
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."trigger_grant_worker"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_assistant_conversation_timestamp"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
    NEW.updated_at = NOW();
    NEW.message_count = jsonb_array_length(NEW.messages);
    NEW.last_message_at = NOW();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_assistant_conversation_timestamp"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_campaign_need_funded"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    IF NEW.campaign_need_id IS NOT NULL THEN
        UPDATE public.campaign_needs SET quantity_funded = COALESCE((SELECT SUM(units_funded)::INTEGER FROM public.donation_impact_tracking WHERE campaign_need_id = NEW.campaign_need_id AND status IN ('allocated','in_progress','delivered','verified')), 0), updated_at = NOW() WHERE id = NEW.campaign_need_id;
    END IF;
    RETURN NEW;
END; $$;


ALTER FUNCTION "public"."update_campaign_need_funded"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_campaign_needs_timestamp"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $$;


ALTER FUNCTION "public"."update_campaign_needs_timestamp"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_campaigns_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_campaigns_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_event_attendee_count"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
BEGIN
    IF TG_OP = 'INSERT' AND NEW.payment_status = 'completed' THEN
        UPDATE public.nonprofit_events 
        SET current_attendees = COALESCE(current_attendees, 0) + NEW.quantity
        WHERE id = NEW.event_id;
    ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.payment_status != 'completed' AND NEW.payment_status = 'completed' THEN
            UPDATE public.nonprofit_events 
            SET current_attendees = COALESCE(current_attendees, 0) + NEW.quantity
            WHERE id = NEW.event_id;
        ELSIF OLD.payment_status = 'completed' AND NEW.payment_status IN ('refunded', 'cancelled') THEN
            UPDATE public.nonprofit_events 
            SET current_attendees = GREATEST(COALESCE(current_attendees, 0) - NEW.quantity, 0)
            WHERE id = NEW.event_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_event_attendee_count"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_grant_quality_score"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
BEGIN
    NEW.data_quality_score := public.compute_grant_quality_score(NEW);
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_grant_quality_score"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_nonprofit_active_campaigns"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_np_id TEXT;
  v_campaigns jsonb;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_np_id := OLD.nonprofit_id::TEXT;
  ELSE
    v_np_id := NEW.nonprofit_id::TEXT;
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', id,
      'name', name,
      'goal', goal,
      'raised', raised,
      'donor_count', donor_count,
      'status', status
    )
  ), '[]'::jsonb) INTO v_campaigns
  FROM public.campaigns
  WHERE nonprofit_id = v_np_id AND status = 'active';

  UPDATE public.nonprofits
  SET active_campaigns = v_campaigns
  WHERE id = v_np_id;

  RETURN NULL;
END;
$$;


ALTER FUNCTION "public"."update_nonprofit_active_campaigns"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_nonprofit_donation_stats"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_np_id text;
    v_total numeric;
    v_count integer;
BEGIN
    IF TG_OP = 'DELETE' THEN
        v_np_id := OLD.nonprofit_id;
    ELSE
        v_np_id := NEW.nonprofit_id;
    END IF;

    SELECT COALESCE(SUM(amount), 0), COUNT(*)
    INTO v_total, v_count
    FROM donations
    WHERE nonprofit_id = v_np_id AND status = 'completed';

    UPDATE nonprofits
    SET total_donations_received = v_total,
        donation_count = v_count
    WHERE id::text = v_np_id;

    RETURN NULL;
END;
$$;


ALTER FUNCTION "public"."update_nonprofit_donation_stats"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_nonprofit_staff_tier"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_staff_count integer;
    v_tier text;
    v_np_id text;  -- Fix: was uuid, but nonprofit_team.nonprofit_id is text
BEGIN
    IF TG_OP = 'DELETE' THEN
        v_np_id := OLD.nonprofit_id;
    ELSE
        v_np_id := NEW.nonprofit_id;
    END IF;

    SELECT count(*) INTO v_staff_count
    FROM nonprofit_team
    WHERE nonprofit_id = v_np_id AND status = 'active';

    IF v_staff_count = 0 THEN
        v_tier := 'volunteer';
    ELSIF v_staff_count <= 10 THEN
        v_tier := 'small';
    ELSIF v_staff_count <= 50 THEN
        v_tier := 'medium';
    ELSE
        v_tier := 'large';
    END IF;

    UPDATE nonprofits
    SET estimated_staff_tier = v_tier
    WHERE id = v_np_id;

    RETURN NULL;
END;
$$;


ALTER FUNCTION "public"."update_nonprofit_staff_tier"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_onboarding_leads_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_onboarding_leads_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_social_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_social_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_storage_usage"("np_id" "text", "bytes_used" bigint) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
    INSERT INTO public.nonprofit_agent_usage (nonprofit_id, daily_requests_count, last_request_date, total_requests_all_time, storage_bytes)
    VALUES (np_id, 0, CURRENT_DATE, 0, bytes_used)
    ON CONFLICT (nonprofit_id) DO UPDATE
    SET storage_bytes = bytes_used, updated_at = NOW();
END;
$$;


ALTER FUNCTION "public"."update_storage_usage"("np_id" "text", "bytes_used" bigint) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_team_assignments_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_team_assignments_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_team_message_timestamp"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_team_message_timestamp"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_tracking_timestamp"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_at = NOW();
    IF NEW.status = 'allocated' AND OLD.status <> 'allocated' THEN NEW.allocated_at = NOW(); END IF;
    IF NEW.status = 'in_progress' AND OLD.status <> 'in_progress' THEN NEW.in_progress_at = NOW(); END IF;
    IF NEW.status = 'delivered' AND OLD.status <> 'delivered' THEN NEW.delivered_at = NOW(); END IF;
    IF NEW.status = 'verified' AND OLD.status <> 'verified' THEN NEW.verified_at = NOW(); END IF;
    RETURN NEW;
END; $$;


ALTER FUNCTION "public"."update_tracking_timestamp"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_translation_jobs_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN NEW.updated_at = timezone('utc'::text, now()); RETURN NEW; END;
$$;


ALTER FUNCTION "public"."update_translation_jobs_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_updated_at_column"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_volunteer_people_timestamp"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_volunteer_people_timestamp"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_volunteer_timestamp"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_volunteer_timestamp"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."use_agent_credit"("np_id" "text") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE result_record RECORD;
BEGIN
  SELECT * INTO result_record FROM public.claim_agent_credit(np_id, NULL, 'legacy_use_agent_credit', NULL);
  RETURN COALESCE(result_record.allowed, FALSE);
END;$$;


ALTER FUNCTION "public"."use_agent_credit"("np_id" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."user_has_capability"("target_nonprofit_id" "text", "required_cap" "text") RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    user_email text;
    cap_exists boolean;
BEGIN
    -- Extract email directly from JWT for fast bypass evaluation
    user_email := current_setting('request.jwt.claims', true)::json->>'email';
    
    -- If jwt.claims aren't set correctly, fallback to auth.jwt()
    IF user_email IS NULL THEN
        user_email := (auth.jwt()->>'email');
    END IF;
    
    -- Fast bypass for admins and test accounts
    IF user_email LIKE '%test%' OR user_email LIKE '%example%' OR user_email = 'dishant@mindlightfilms.net' THEN
        RETURN true;
    END IF;

    -- Check if user's profile has 'admin' role (Platform Admin)
    IF EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE id = auth.uid() AND role = 'admin'
    ) THEN
        RETURN true;
    END IF;

    -- Check capabilities AND role-based god-tier access
    -- We allow founder, executive_director, owner, and admin to bypass specific capability checks
    -- as they are legally/operationally responsible for the entire org.
    SELECT EXISTS (
        SELECT 1 
        FROM public.nonprofit_team 
        WHERE nonprofit_id = target_nonprofit_id 
          AND profile_id = auth.uid() 
          AND status = 'active'
          AND (
            required_cap = ANY(capabilities)
            OR role IN ('founder', 'executive_director', 'owner', 'admin', 'director')
          )
    ) INTO cap_exists;

    RETURN cap_exists;
END;
$$;


ALTER FUNCTION "public"."user_has_capability"("target_nonprofit_id" "text", "required_cap" "text") OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."admin_financial_runway" AS
 SELECT "business_unit",
    "sum"(
        CASE
            WHEN ("amount_cents" > 0) THEN "amount_cents"
            ELSE 0
        END) AS "total_income",
    "sum"(
        CASE
            WHEN ("amount_cents" < 0) THEN "abs"("amount_cents")
            ELSE 0
        END) AS "total_expense",
    "sum"("amount_cents") AS "net_profit"
   FROM "public"."get_admin_unified_financials"(("date_trunc"('month'::"text", "now"()))::"date", (("date_trunc"('month'::"text", "now"()) + '1 mon -1 days'::interval))::"date") "get_admin_unified_financials"("transaction_date", "entity_name", "description", "amount_cents", "type", "business_unit", "category")
  GROUP BY "business_unit";


ALTER VIEW "public"."admin_financial_runway" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."ai_nonprofit_feedback" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text",
    "name" "text" NOT NULL,
    "email" "text" NOT NULL,
    "feedback_text" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);


ALTER TABLE "public"."ai_nonprofit_feedback" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."analytics_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "event_name" "text" NOT NULL,
    "profile_id" "uuid",
    "nonprofit_id" "text",
    "event_id" "uuid",
    "properties" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL
);


ALTER TABLE "public"."analytics_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."api_rate_limits" (
    "identifier" "text" NOT NULL,
    "endpoint" "text" NOT NULL,
    "window_start" timestamp with time zone NOT NULL,
    "request_count" integer DEFAULT 0 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);


ALTER TABLE "public"."api_rate_limits" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."assistant_action_log" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "user_email" "text",
    "user_name" "text",
    "assistant_key" "text" NOT NULL,
    "assistant_name" "text",
    "action_name" "text" NOT NULL,
    "action_label" "text",
    "payload" "jsonb" DEFAULT '{}'::"jsonb",
    "result" "jsonb" DEFAULT '{}'::"jsonb",
    "reversible" boolean DEFAULT false,
    "reversed_at" timestamp with time zone,
    "reversed_by" "uuid",
    "reversal_note" "text",
    "conversation_id" "uuid",
    "session_date" "date" DEFAULT CURRENT_DATE
);


ALTER TABLE "public"."assistant_action_log" OWNER TO "postgres";


COMMENT ON TABLE "public"."assistant_action_log" IS 'Immutable audit log of every action taken through AI assistants. Supports action reversal by admins.';



CREATE OR REPLACE VIEW "public"."assistant_action_summary" WITH ("security_invoker"='true') AS
 SELECT "nonprofit_id",
    "session_date",
    "user_id",
    "user_name",
    "user_email",
    "assistant_name",
    "count"(*) AS "action_count",
    "count"(*) FILTER (WHERE ("reversible" AND ("reversed_at" IS NULL))) AS "reversible_count",
    "count"(*) FILTER (WHERE ("reversed_at" IS NOT NULL)) AS "reversed_count",
    "jsonb_agg"("jsonb_build_object"('id', "id", 'action', "action_name", 'label', "action_label", 'time', "created_at", 'reversible', "reversible", 'reversed', ("reversed_at" IS NOT NULL)) ORDER BY "created_at" DESC) AS "actions"
   FROM "public"."assistant_action_log"
  GROUP BY "nonprofit_id", "session_date", "user_id", "user_name", "user_email", "assistant_name"
  ORDER BY "session_date" DESC, ("max"("created_at")) DESC;


ALTER VIEW "public"."assistant_action_summary" OWNER TO "postgres";


COMMENT ON VIEW "public"."assistant_action_summary" IS 'Summarized action log grouped by date, user, and assistant (Security Invoker).';



CREATE TABLE IF NOT EXISTS "public"."assistant_conversations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "assistant_key" "text" NOT NULL,
    "messages" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "memory_summary" "text",
    "message_count" integer DEFAULT 0 NOT NULL,
    "last_message_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()),
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "title" "text"
);


ALTER TABLE "public"."assistant_conversations" OWNER TO "postgres";


COMMENT ON TABLE "public"."assistant_conversations" IS 'Persistent conversation threads for each tab-specific AI assistant per nonprofit user';



COMMENT ON COLUMN "public"."assistant_conversations"."memory_summary" IS 'AI-generated summary of the conversation for long-term recall without loading full history';



CREATE TABLE IF NOT EXISTS "public"."audit_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "user_id" "uuid",
    "nonprofit_id" "text",
    "action" "text" NOT NULL,
    "status" "text" NOT NULL,
    "original_data" "jsonb",
    "proposed_data" "jsonb",
    "audit_decision" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb"
);


ALTER TABLE "public"."audit_logs" OWNER TO "postgres";


COMMENT ON TABLE "public"."audit_logs" IS 'Comprehensive audit trail for all sensitive operations';



COMMENT ON COLUMN "public"."audit_logs"."action" IS 'Type of action attempted (UPDATE_BRAND_ASSETS, CHANGE_MISSION, etc.)';



COMMENT ON COLUMN "public"."audit_logs"."status" IS 'Audit result: CLEARED (allowed), VETOED (blocked), FLAGGED (manual review)';



CREATE TABLE IF NOT EXISTS "public"."campaign_communications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "campaign_id" "uuid" NOT NULL,
    "audience" "text" NOT NULL,
    "subject" "text",
    "content_draft" "text" NOT NULL,
    "approval_status" "text" DEFAULT 'pending'::"text",
    "approved_by" "uuid",
    "approved_at" timestamp with time zone,
    "created_by_agent" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "campaign_communications_approval_status_check" CHECK (("approval_status" = ANY (ARRAY['pending'::"text", 'approved'::"text", 'rejected'::"text", 'revision_requested'::"text"]))),
    CONSTRAINT "campaign_communications_audience_check" CHECK (("audience" = ANY (ARRAY['internal_staff'::"text", 'external_community'::"text", 'board'::"text", 'major_donors'::"text", 'social_media'::"text"])))
);


ALTER TABLE "public"."campaign_communications" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."campaign_entities" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "campaign_id" "uuid" NOT NULL,
    "entity_type" "text" NOT NULL,
    "entity_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "campaign_entities_entity_type_check" CHECK (("entity_type" = ANY (ARRAY['program'::"text", 'event'::"text", 'grant'::"text", 'custom'::"text"])))
);


ALTER TABLE "public"."campaign_entities" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."campaign_needs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "campaign_id" "uuid" NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "item_name" "text" NOT NULL,
    "item_unit_cost" numeric(10,2) NOT NULL,
    "quantity_needed" integer NOT NULL,
    "quantity_funded" integer DEFAULT 0,
    "overhead_percent" numeric(5,2) DEFAULT 0,
    "transparency_level" "text" DEFAULT 'standard'::"text",
    "description" "text",
    "cover_image_url" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "category" "text" DEFAULT 'other'::"text",
    "category_other" "text",
    "priority" "text" DEFAULT 'normal'::"text",
    "sort_order" integer DEFAULT 0,
    CONSTRAINT "campaign_needs_transparency_level_check" CHECK (("transparency_level" = ANY (ARRAY['minimal'::"text", 'standard'::"text", 'full'::"text"])))
);


ALTER TABLE "public"."campaign_needs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."campaign_tasks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "campaign_id" "uuid" NOT NULL,
    "owner_id" "uuid",
    "title" "text" NOT NULL,
    "description" "text",
    "status" "text" DEFAULT 'pending'::"text",
    "deadline" timestamp with time zone,
    "priority" "text" DEFAULT 'medium'::"text",
    "created_by_agent" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "campaign_tasks_priority_check" CHECK (("priority" = ANY (ARRAY['low'::"text", 'medium'::"text", 'high'::"text", 'urgent'::"text"]))),
    CONSTRAINT "campaign_tasks_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'in_progress'::"text", 'completed'::"text"])))
);


ALTER TABLE "public"."campaign_tasks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."campaigns" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "goal" numeric(12,2) DEFAULT 0,
    "raised" numeric(12,2) DEFAULT 0,
    "donor_count" integer DEFAULT 0,
    "status" "text" DEFAULT 'draft'::"text",
    "start_date" "date",
    "end_date" "date",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "campaign_type" "text" DEFAULT 'annual-fund'::"text",
    "target_audience" "text",
    "impact_statement" "text",
    "donation_tiers" "jsonb" DEFAULT '[]'::"jsonb",
    "show_on_map" boolean DEFAULT false,
    "map_description" "text",
    "linked_program_id" "uuid",
    "document_content" "jsonb" DEFAULT '{}'::"jsonb",
    "case_builder_content" "jsonb" DEFAULT '{}'::"jsonb",
    "campaign_manager_id" "uuid",
    "team_assignments" "jsonb" DEFAULT '[]'::"jsonb",
    "checklist" "jsonb" DEFAULT '[]'::"jsonb",
    "reporting_frequency" "text" DEFAULT 'monthly'::"text",
    "reporting_recipients" "jsonb" DEFAULT '[]'::"jsonb",
    "milestone_reports" "jsonb" DEFAULT '[]'::"jsonb",
    "ready_to_launch" boolean DEFAULT false,
    "checklist_progress" numeric(5,2) DEFAULT 0,
    "created_by" "uuid",
    "transparency_level" "text" DEFAULT 'standard'::"text",
    "impact_summary" "text",
    "total_units_goal" integer,
    "total_units_delivered" integer DEFAULT 0,
    "unit_name" "text",
    "program_id" "uuid",
    CONSTRAINT "campaigns_transparency_level_check" CHECK (("transparency_level" = ANY (ARRAY['minimal'::"text", 'standard'::"text", 'full'::"text"])))
);


ALTER TABLE "public"."campaigns" OWNER TO "postgres";


COMMENT ON TABLE "public"."campaigns" IS 'Mind Light Campaigns — expanded to support high-fidelity wizard state persistence';



COMMENT ON COLUMN "public"."campaigns"."nonprofit_id" IS 'Nonprofit key (TEXT), matching public.nonprofits.id (slug or legacy id).';



COMMENT ON COLUMN "public"."campaigns"."campaign_type" IS 'Campaign type: annual-fund, program, capital, emergency, event, endowment, equipment, matching, scholarship, multi-year';



COMMENT ON COLUMN "public"."campaigns"."target_audience" IS 'Who this campaign targets: individuals, foundations, corporations, etc.';



COMMENT ON COLUMN "public"."campaigns"."impact_statement" IS 'What this money will accomplish — the core case statement';



COMMENT ON COLUMN "public"."campaigns"."donation_tiers" IS 'JSON array of giving levels [{name, amount, description, perks}]';



COMMENT ON COLUMN "public"."campaigns"."show_on_map" IS 'Whether this campaign appears on the discovery map';



COMMENT ON COLUMN "public"."campaigns"."map_description" IS 'Short description shown on the map pin overlay';



COMMENT ON COLUMN "public"."campaigns"."linked_program_id" IS 'Optional link to a program this campaign funds';



COMMENT ON COLUMN "public"."campaigns"."document_content" IS 'Rich-text TipTap content for campaign overview/newsletter documents. Stored as HTML string keyed by document type.';



COMMENT ON COLUMN "public"."campaigns"."case_builder_content" IS 'Section-based case builder content. Keys are section IDs, values are text content.';



CREATE TABLE IF NOT EXISTS "public"."chat_notifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "channel_id" "uuid" NOT NULL,
    "message_id" "uuid" NOT NULL,
    "is_read" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."chat_notifications" OWNER TO "postgres";


COMMENT ON TABLE "public"."chat_notifications" IS 'Per-user notification rows for unread chat badges';



CREATE TABLE IF NOT EXISTS "public"."cleanup_audit_log" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "cleanup_type" "text" NOT NULL,
    "records_affected" integer DEFAULT 0,
    "bytes_freed" bigint DEFAULT 0,
    "details" "jsonb" DEFAULT '{}'::"jsonb",
    "executed_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."cleanup_audit_log" OWNER TO "postgres";


COMMENT ON TABLE "public"."cleanup_audit_log" IS 'Immutable audit trail for automated cleanup operations. Each run logs what was deleted,
when, and why for compliance and debugging.';



CREATE TABLE IF NOT EXISTS "public"."communities" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "description" "text",
    "cause_area" "text" NOT NULL,
    "min_recurring_donation" numeric(10,2) DEFAULT 25.00,
    "index_fund_stripe_id" "text",
    "total_index_fund_value" numeric(12,2) DEFAULT 0.00,
    "member_count" integer DEFAULT 0,
    "participation_threshold" integer DEFAULT 3,
    "max_participation" integer DEFAULT 10,
    "governance_style" "text" DEFAULT 'quadratic_voting'::"text",
    "community_charter" "text",
    "charter_version" integer DEFAULT 1,
    CONSTRAINT "communities_governance_style_check" CHECK (("governance_style" = ANY (ARRAY['democratic'::"text", 'quadratic_voting'::"text", 'meritocratic_weighted'::"text"]))),
    CONSTRAINT "communities_participation_threshold_check" CHECK (("participation_threshold" >= 3))
);


ALTER TABLE "public"."communities" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."community_members" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "community_id" "uuid",
    "profile_id" "uuid",
    "subscription_id" "text",
    "monthly_contribution" numeric(10,2) NOT NULL,
    "joined_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()),
    "is_active" boolean DEFAULT true,
    "agreed_to_charter_at" timestamp with time zone,
    "charter_version_agreed" integer
);


ALTER TABLE "public"."community_members" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."community_participation" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "community_id" "uuid",
    "nonprofit_id" "text",
    "joined_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()),
    "status" "text" DEFAULT 'invited'::"text",
    "impact_weight" numeric(5,4) DEFAULT 1.0000,
    "agreed_to_charter_at" timestamp with time zone,
    "charter_version_agreed" integer,
    CONSTRAINT "community_participation_status_check" CHECK (("status" = ANY (ARRAY['invited'::"text", 'active'::"text", 'suspended'::"text", 'withdrawn'::"text"])))
);


ALTER TABLE "public"."community_participation" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."community_proposals" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "community_id" "uuid",
    "proposer_id" "uuid",
    "title" "text" NOT NULL,
    "description" "text",
    "suggested_fund_allocation" numeric(10,2),
    "status" "text" DEFAULT 'draft'::"text",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()),
    "expires_at" timestamp with time zone,
    CONSTRAINT "community_proposals_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'active'::"text", 'passed'::"text", 'failed'::"text", 'implemented'::"text"])))
);


ALTER TABLE "public"."community_proposals" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."community_votes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "proposal_id" "uuid",
    "voter_id" "uuid",
    "vote_weight" integer DEFAULT 1,
    "choice" "text",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()),
    CONSTRAINT "community_votes_choice_check" CHECK (("choice" = ANY (ARRAY['for'::"text", 'against'::"text", 'abstain'::"text"])))
);


ALTER TABLE "public"."community_votes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."compliance_reports" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "fiscal_year" integer DEFAULT (EXTRACT(year FROM "now"()))::integer NOT NULL,
    "compliance_score" integer,
    "score_label" "text",
    "audit_risk_level" "text",
    "audit_risk_explanation" "text",
    "risk_flags" "jsonb" DEFAULT '[]'::"jsonb",
    "functional_expense_analysis" "jsonb",
    "part_iii_narrative" "text" DEFAULT ''::"text",
    "part_iii_drafts" "jsonb" DEFAULT '[]'::"jsonb",
    "line_commentary" "jsonb" DEFAULT '[]'::"jsonb",
    "recommendations" "jsonb" DEFAULT '[]'::"jsonb",
    "schedule_requirements" "jsonb" DEFAULT '[]'::"jsonb",
    "raw_data_snapshot" "jsonb",
    "show_commentary" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."compliance_reports" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."contact_submissions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "organization" "text",
    "email" "text" NOT NULL,
    "message" "text" NOT NULL,
    "status" "text" DEFAULT 'new'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    CONSTRAINT "contact_submissions_status_check" CHECK (("status" = ANY (ARRAY['new'::"text", 'in_progress'::"text", 'resolved'::"text", 'archived'::"text"])))
);


ALTER TABLE "public"."contact_submissions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."county_centroids" (
    "fips" "text" NOT NULL,
    "state_fips" "text" NOT NULL,
    "county_name" "text" NOT NULL,
    "state_name" "text" NOT NULL,
    "latitude" double precision NOT NULL,
    "longitude" double precision NOT NULL,
    "population" integer DEFAULT 0
);


ALTER TABLE "public"."county_centroids" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."crm_contact_identities" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "crm_contact_id" "uuid" NOT NULL,
    "connector_id" "uuid" NOT NULL,
    "provider" "text" NOT NULL,
    "external_id" "text" NOT NULL,
    "external_type" "text" DEFAULT 'contact'::"text" NOT NULL,
    "is_primary_identity" boolean DEFAULT false NOT NULL,
    "source_updated_at" timestamp with time zone,
    "mapping_version" "text" DEFAULT 'canonical-v1'::"text" NOT NULL,
    "last_sync_run_id" "uuid",
    "raw_data" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."crm_contact_identities" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."crm_contacts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "first_name" "text",
    "last_name" "text",
    "email" "text",
    "phone" "text",
    "address_line1" "text",
    "address_city" "text",
    "address_state" "text",
    "address_zip" "text",
    "stripe_customer_id" "text",
    "salesforce_contact_id" "text",
    "quickbooks_vendor_id" "text",
    "quickbooks_customer_id" "text",
    "total_given" numeric(12,2) DEFAULT 0.00,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "raw_data" "jsonb" DEFAULT '{}'::"jsonb",
    "lgl_constituent_id" "text",
    "donor_type" "text" DEFAULT 'individual'::"text",
    "org_name" "text",
    "first_gift_date" "date",
    "last_gift_date" "date",
    "gift_count" integer DEFAULT 0,
    "address_line2" "text",
    "address_country" "text",
    "donor_ssn_encrypted" "text",
    "bank_account_number_encrypted" "text",
    "entity_type" "text" DEFAULT 'person'::"text" NOT NULL,
    "tags" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "notes_summary" "text",
    "source_updated_at" timestamp with time zone,
    "connector_id" "uuid",
    "mapping_version" "text" DEFAULT 'canonical-v1'::"text" NOT NULL,
    "last_sync_run_id" "uuid",
    CONSTRAINT "crm_contacts_entity_type_check" CHECK (("entity_type" = ANY (ARRAY['person'::"text", 'organization'::"text", 'household'::"text", 'unknown'::"text"])))
);


ALTER TABLE "public"."crm_contacts" OWNER TO "postgres";


COMMENT ON COLUMN "public"."crm_contacts"."donor_type" IS 'individual or organization';



COMMENT ON COLUMN "public"."crm_contacts"."org_name" IS 'Organization name for org-type donors';



COMMENT ON COLUMN "public"."crm_contacts"."gift_count" IS 'Total number of gifts from this donor';



COMMENT ON COLUMN "public"."crm_contacts"."donor_ssn_encrypted" IS 'Encrypted using AES-256-GCM via encryption.ts utility';



COMMENT ON COLUMN "public"."crm_contacts"."bank_account_number_encrypted" IS 'Encrypted using AES-256-GCM via encryption.ts utility';



CREATE TABLE IF NOT EXISTS "public"."donation_impact_tracking" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "donation_id" "uuid" NOT NULL,
    "campaign_need_id" "uuid",
    "campaign_id" "uuid",
    "nonprofit_id" "text" NOT NULL,
    "donor_profile_id" "uuid",
    "status" "text" DEFAULT 'received'::"text",
    "units_funded" numeric(10,2) DEFAULT 0,
    "unit_name" "text",
    "amount_allocated" numeric(10,2) NOT NULL,
    "received_at" timestamp with time zone DEFAULT "now"(),
    "allocated_at" timestamp with time zone,
    "in_progress_at" timestamp with time zone,
    "delivered_at" timestamp with time zone,
    "verified_at" timestamp with time zone,
    "estimated_delivery" "date",
    "updates" "jsonb" DEFAULT '[]'::"jsonb",
    "transparency_level" "text" DEFAULT 'standard'::"text",
    "is_visible_to_donor" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "donation_impact_tracking_status_check" CHECK (("status" = ANY (ARRAY['received'::"text", 'processing'::"text", 'allocated'::"text", 'in_progress'::"text", 'delivered'::"text", 'verified'::"text"])))
);


ALTER TABLE "public"."donation_impact_tracking" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."donations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "donor_id" "uuid",
    "amount" numeric(10,2) NOT NULL,
    "currency" "text" DEFAULT 'usd'::"text",
    "status" "text" DEFAULT 'completed'::"text",
    "stripe_payment_intent_id" "text",
    "stripe_charge_id" "text",
    "donor_email" "text",
    "donor_name" "text",
    "is_anonymous" boolean DEFAULT false,
    "message" "text",
    "is_recurring" boolean DEFAULT false,
    "recurring_interval" "text",
    "profile_id" "uuid",
    "payment_method" "text",
    "impact_message" "text",
    "salesforce_contact_id" "text",
    "salesforce_opportunity_id" "text",
    "source" "text" DEFAULT 'platform'::"text",
    "campaign" "text",
    "event_id" "uuid",
    "fund_id" "uuid",
    "program_id" "uuid",
    "lgl_gift_id" "text",
    "lgl_constituent_id" "text",
    "gift_type" "text",
    "fund" "text",
    "crm_contact_id" "uuid",
    "integration_source" "text" DEFAULT 'manual'::"text",
    "external_id" "text",
    "raw_data" "jsonb" DEFAULT '{}'::"jsonb",
    "appeal" "text",
    "gift_category" "text",
    "deductible_amount" numeric,
    "deposited_amount" numeric,
    "deposit_date" "date",
    "check_number" "text",
    "note" "text",
    "is_tribute" boolean DEFAULT false,
    "tribute_name" "text",
    "received_date" "date",
    "connector_id" "uuid",
    "source_updated_at" timestamp with time zone,
    "recurring_series_id" "uuid",
    "reconciliation_meta" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "mapping_version" "text" DEFAULT 'canonical-v1'::"text" NOT NULL,
    "last_sync_run_id" "uuid",
    CONSTRAINT "donations_recurring_interval_check" CHECK (("recurring_interval" = ANY (ARRAY['monthly'::"text", 'yearly'::"text", NULL::"text"]))),
    CONSTRAINT "donations_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'completed'::"text", 'refunded'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."donations" OWNER TO "postgres";


COMMENT ON COLUMN "public"."donations"."appeal" IS 'LGL appeal name associated with this gift';



COMMENT ON COLUMN "public"."donations"."gift_category" IS 'LGL gift category (e.g. Individual, Corporate, Foundation)';



COMMENT ON COLUMN "public"."donations"."deductible_amount" IS 'Tax-deductible portion of the gift';



COMMENT ON COLUMN "public"."donations"."deposited_amount" IS 'Actual deposited amount (may differ from received_amount due to fees)';



COMMENT ON COLUMN "public"."donations"."is_tribute" IS 'Whether this gift is a tribute/memorial gift';



COMMENT ON COLUMN "public"."donations"."tribute_name" IS 'Name of the person being honored/memorialized';



CREATE TABLE IF NOT EXISTS "public"."donor_profiles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "impact_style" "text",
    "region_preference" "text",
    "core_values" "text"[],
    "interest_sectors" "text"[],
    "interaction_history" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "donor_profiles_impact_style_check" CHECK (("impact_style" = ANY (ARRAY['direct'::"text", 'systemic'::"text", 'innovative'::"text", 'community'::"text"]))),
    CONSTRAINT "donor_profiles_region_preference_check" CHECK (("region_preference" = ANY (ARRAY['local'::"text", 'global'::"text", 'mixed'::"text"])))
);


ALTER TABLE "public"."donor_profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."embedding_cache" (
    "query_hash" "text" NOT NULL,
    "query_text" "text" NOT NULL,
    "embedding" "extensions"."vector"(768) NOT NULL,
    "decomposed_intent" "jsonb",
    "hit_count" integer DEFAULT 1,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "last_used_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."embedding_cache" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."event_promo_codes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "event_id" "uuid",
    "nonprofit_id" "text",
    "code" "text" NOT NULL,
    "discount_type" "text" DEFAULT 'percent'::"text",
    "discount_value" numeric(10,2) NOT NULL,
    "max_uses" integer,
    "current_uses" integer DEFAULT 0,
    "valid_from" timestamp with time zone DEFAULT "now"(),
    "valid_until" timestamp with time zone,
    "is_active" boolean DEFAULT true,
    CONSTRAINT "event_promo_codes_discount_type_check" CHECK (("discount_type" = ANY (ARRAY['percent'::"text", 'fixed'::"text"])))
);


ALTER TABLE "public"."event_promo_codes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."event_revenue" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "type" "text" DEFAULT 'gala'::"text",
    "revenue" integer DEFAULT 0 NOT NULL,
    "attendees" integer DEFAULT 0,
    "event_date" "date",
    "event_id" "uuid",
    "notes" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "business_unit" "text" DEFAULT 'platform'::"text",
    CONSTRAINT "event_revenue_business_unit_check" CHECK (("business_unit" = ANY (ARRAY['video'::"text", 'platform'::"text", 'general'::"text"])))
);


ALTER TABLE "public"."event_revenue" OWNER TO "postgres";


COMMENT ON TABLE "public"."event_revenue" IS 'Earned income from events, programs, merchandise. Amounts in cents.';



CREATE TABLE IF NOT EXISTS "public"."event_rsvps" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "event_id" "uuid" NOT NULL,
    "profile_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'committed'::"text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    "nonprofit_id" "text",
    CONSTRAINT "event_rsvps_status_check" CHECK (("status" = ANY (ARRAY['committed'::"text", 'attending'::"text", 'checked_in'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."event_rsvps" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."event_tickets" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "event_id" "uuid" NOT NULL,
    "buyer_id" "uuid",
    "nonprofit_id" "text" NOT NULL,
    "quantity" integer DEFAULT 1 NOT NULL,
    "unit_price" numeric(10,2) NOT NULL,
    "subtotal" numeric(10,2) GENERATED ALWAYS AS ((("quantity")::numeric * "unit_price")) STORED,
    "platform_fee_percent" numeric(5,4) DEFAULT 0.02 NOT NULL,
    "platform_fee" numeric(10,2) GENERATED ALWAYS AS (((("quantity")::numeric * "unit_price") * 0.02)) STORED,
    "stripe_fee" numeric(10,2) DEFAULT 0,
    "total_charged" numeric(10,2) NOT NULL,
    "nonprofit_payout" numeric(10,2) GENERATED ALWAYS AS (((("quantity")::numeric * "unit_price") * 0.98)) STORED,
    "stripe_payment_intent_id" "text",
    "stripe_transfer_id" "text",
    "payment_status" "text" DEFAULT 'pending'::"text",
    "ticket_code" "text" NOT NULL,
    "attendee_name" "text",
    "attendee_email" "text" NOT NULL,
    "attendee_phone" "text",
    "check_in_status" "text" DEFAULT 'not_checked_in'::"text",
    "checked_in_at" timestamp with time zone,
    "checked_in_by" "uuid",
    "notes" "text",
    "is_comp" boolean DEFAULT false,
    "promo_code" "text",
    "host_payout" numeric(10,2) DEFAULT 0,
    "nonprofit_split_pct" numeric(5,2),
    "host_split_pct" numeric(5,2),
    "platform_split_pct_ticket" numeric(5,2),
    CONSTRAINT "event_tickets_check_in_status_check" CHECK (("check_in_status" = ANY (ARRAY['not_checked_in'::"text", 'checked_in'::"text", 'no_show'::"text"]))),
    CONSTRAINT "event_tickets_payment_status_check" CHECK (("payment_status" = ANY (ARRAY['pending'::"text", 'processing'::"text", 'completed'::"text", 'failed'::"text", 'refunded'::"text", 'cancelled'::"text"]))),
    CONSTRAINT "event_tickets_quantity_check" CHECK (("quantity" > 0))
);


ALTER TABLE "public"."event_tickets" OWNER TO "postgres";


COMMENT ON TABLE "public"."event_tickets" IS 'Ticket purchases with 2% platform fee. Platform fee is automatically calculated.';



COMMENT ON COLUMN "public"."event_tickets"."host_payout" IS 'Amount paid to the community event host.';



CREATE TABLE IF NOT EXISTS "public"."nonprofit_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "event_date" timestamp with time zone NOT NULL,
    "location" "text",
    "image_url" "text",
    "external_link" "text",
    "header_image_url" "text",
    "max_capacity" integer,
    "current_attendees" integer DEFAULT 0,
    "event_type" "text" DEFAULT 'free'::"text",
    "ticket_price" numeric(10,2),
    "early_bird_price" numeric(10,2),
    "early_bird_deadline" timestamp with time zone,
    "registration_deadline" timestamp with time zone,
    "allow_donations" boolean DEFAULT true,
    "waitlist_enabled" boolean DEFAULT false,
    "refund_policy" "text" DEFAULT 'No refunds within 48 hours of event'::"text",
    "is_published" boolean DEFAULT true,
    "tags" "text"[],
    "end_time" timestamp with time zone,
    "virtual_link" "text",
    "is_virtual" boolean DEFAULT false,
    "background_theme" "text" DEFAULT 'standard'::"text",
    "is_public" boolean DEFAULT true,
    "event_metadata" "jsonb" DEFAULT '{}'::"jsonb",
    "gallery_images" "text"[] DEFAULT '{}'::"text"[],
    "campaign_id" "uuid",
    "budget" numeric(12,2) DEFAULT 0,
    "actual_revenue" numeric(12,2) DEFAULT 0,
    "actual_expense" numeric(12,2) DEFAULT 0,
    "host_id" "uuid",
    "beneficiary_nonprofit_id" "text",
    "is_community_hosted" boolean DEFAULT false,
    "nonprofit_split_pct" numeric(5,2) DEFAULT 60.00,
    "host_split_pct" numeric(5,2) DEFAULT 20.00,
    "platform_split_pct" numeric(5,2) DEFAULT 20.00,
    "latitude" double precision,
    "longitude" double precision,
    "status" "text" DEFAULT 'upcoming'::"text",
    "venue" "text",
    "created_by" "uuid",
    "program_id" "uuid",
    CONSTRAINT "event_split_sum_100" CHECK (((("nonprofit_split_pct" + "host_split_pct") + "platform_split_pct") = 100.00)),
    CONSTRAINT "nonprofit_events_event_type_check" CHECK (("event_type" = ANY (ARRAY['free'::"text", 'paid'::"text", 'donation_suggested'::"text"]))),
    CONSTRAINT "nonprofit_split_minimum_60" CHECK (("nonprofit_split_pct" >= 60.00)),
    CONSTRAINT "platform_split_minimum_2" CHECK (("platform_split_pct" >= 2.00))
);


ALTER TABLE "public"."nonprofit_events" OWNER TO "postgres";


COMMENT ON COLUMN "public"."nonprofit_events"."max_capacity" IS 'NULL means unlimited capacity';



COMMENT ON COLUMN "public"."nonprofit_events"."event_type" IS 'free = no charge, paid = ticket required, donation_suggested = optional contribution';



COMMENT ON COLUMN "public"."nonprofit_events"."background_theme" IS 'The identifier for the live background theme (e.g., fireworks, holiday, stars)';



COMMENT ON COLUMN "public"."nonprofit_events"."event_metadata" IS 'Extended event data like font styles, quick-add features, raffle items, fundraiser goals, and co-hosts';



COMMENT ON COLUMN "public"."nonprofit_events"."gallery_images" IS 'Array of URLs for photos related to the event';



COMMENT ON COLUMN "public"."nonprofit_events"."campaign_id" IS 'Fundraising campaign this event is part of.';



COMMENT ON COLUMN "public"."nonprofit_events"."nonprofit_split_pct" IS 'Percentage of ticket revenue going to the nonprofit. Minimum 60% enforced.';



COMMENT ON COLUMN "public"."nonprofit_events"."host_split_pct" IS 'Percentage of ticket revenue going to the event host (community events only).';



COMMENT ON COLUMN "public"."nonprofit_events"."platform_split_pct" IS 'Percentage of ticket revenue going to Mind Light.';



COMMENT ON COLUMN "public"."nonprofit_events"."program_id" IS 'Direct link to a nonprofit program this event supports.';



CREATE OR REPLACE VIEW "public"."event_ticket_stats" WITH ("security_invoker"='true') AS
 SELECT "e"."id" AS "event_id",
    "e"."title",
    "e"."nonprofit_id",
    "e"."max_capacity",
    "e"."current_attendees",
        CASE
            WHEN ("e"."max_capacity" IS NOT NULL) THEN "round"((((COALESCE("e"."current_attendees", 0))::numeric / ("e"."max_capacity")::numeric) * (100)::numeric), 1)
            ELSE NULL::numeric
        END AS "capacity_percentage",
    "count"("t"."id") AS "total_tickets",
    "sum"(
        CASE
            WHEN ("t"."payment_status" = 'completed'::"text") THEN "t"."quantity"
            ELSE 0
        END) AS "confirmed_attendees",
    "sum"(
        CASE
            WHEN ("t"."payment_status" = 'completed'::"text") THEN "t"."subtotal"
            ELSE (0)::numeric
        END) AS "gross_revenue",
    "sum"(
        CASE
            WHEN ("t"."payment_status" = 'completed'::"text") THEN "t"."platform_fee"
            ELSE (0)::numeric
        END) AS "platform_revenue",
    "sum"(
        CASE
            WHEN ("t"."payment_status" = 'completed'::"text") THEN "t"."nonprofit_payout"
            ELSE (0)::numeric
        END) AS "nonprofit_revenue"
   FROM ("public"."nonprofit_events" "e"
     LEFT JOIN "public"."event_tickets" "t" ON (("e"."id" = "t"."event_id")))
  GROUP BY "e"."id", "e"."title", "e"."nonprofit_id", "e"."max_capacity", "e"."current_attendees";


ALTER VIEW "public"."event_ticket_stats" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."event_waitlist" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "event_id" "uuid" NOT NULL,
    "profile_id" "uuid",
    "email" "text" NOT NULL,
    "name" "text",
    "quantity_requested" integer DEFAULT 1,
    "notified_at" timestamp with time zone,
    "converted_to_ticket" boolean DEFAULT false,
    "position" integer
);


ALTER TABLE "public"."event_waitlist" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."expense_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "submitted_by" "uuid" NOT NULL,
    "description" "text" NOT NULL,
    "amount" integer DEFAULT 0 NOT NULL,
    "category" "text" DEFAULT 'other'::"text",
    "expense_date" "date",
    "receipt_url" "text",
    "notes" "text",
    "status" "text" DEFAULT 'submitted'::"text" NOT NULL,
    "reviewed_by" "uuid",
    "reviewed_at" timestamp with time zone,
    "review_notes" "text",
    "reimbursed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "business_unit" "text" DEFAULT 'platform'::"text",
    CONSTRAINT "expense_requests_business_unit_check" CHECK (("business_unit" = ANY (ARRAY['video'::"text", 'platform'::"text", 'general'::"text"])))
);


ALTER TABLE "public"."expense_requests" OWNER TO "postgres";


COMMENT ON TABLE "public"."expense_requests" IS 'Staff expense reimbursement requests. Amounts in cents.';



CREATE TABLE IF NOT EXISTS "public"."financial_transactions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "source" "text" DEFAULT 'manual'::"text" NOT NULL,
    "external_id" "text",
    "external_type" "text",
    "transaction_type" "text" NOT NULL,
    "transaction_date" "date" NOT NULL,
    "amount" numeric(12,2) NOT NULL,
    "description" "text",
    "category" "text",
    "account_name" "text",
    "account_id" "text",
    "vendor_name" "text",
    "vendor_id" "text",
    "customer_name" "text",
    "customer_id" "text",
    "fund_type" "text" DEFAULT 'unrestricted'::"text",
    "grant_id" "uuid",
    "campaign_id" "uuid",
    "program_area" "text",
    "receipt_url" "text",
    "memo" "text",
    "status" "text" DEFAULT 'pending'::"text",
    "approved_by" "uuid",
    "approved_at" timestamp with time zone,
    "reconciled_at" timestamp with time zone,
    "synced_from_qb_at" timestamp with time zone,
    "qb_sync_version" integer DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "crm_contact_id" "uuid",
    "connector_id" "uuid",
    "source_updated_at" timestamp with time zone,
    "reconciliation_meta" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "raw_data" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "mapping_version" "text" DEFAULT 'canonical-v1'::"text" NOT NULL,
    "last_sync_run_id" "uuid"
);


ALTER TABLE "public"."financial_transactions" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."financial_ledger" WITH ("security_invoker"='true') AS
 SELECT 'donation'::"text" AS "entry_type",
    "d"."id" AS "entry_id",
    "d"."nonprofit_id",
    "d"."amount",
    "d"."currency",
    "d"."status",
    "d"."created_at" AS "occurred_at",
    "d"."created_at",
    "d"."crm_contact_id",
    "d"."donor_id" AS "profile_id",
    NULL::"uuid" AS "fund_id",
    NULL::"uuid" AS "event_id",
    NULL::"uuid" AS "program_id",
    NULL::"uuid" AS "grant_application_id",
    NULL::"uuid" AS "campaign_id",
    "d"."integration_source" AS "source",
    "d"."external_id",
    "d"."message" AS "memo"
   FROM "public"."donations" "d"
UNION ALL
 SELECT 'transaction'::"text" AS "entry_type",
    "ft"."id" AS "entry_id",
    "ft"."nonprofit_id",
    "ft"."amount",
    NULL::"text" AS "currency",
    "ft"."status",
    ("ft"."transaction_date")::timestamp with time zone AS "occurred_at",
    "ft"."created_at",
    "ft"."crm_contact_id",
    NULL::"uuid" AS "profile_id",
    NULL::"uuid" AS "fund_id",
    NULL::"uuid" AS "event_id",
    NULL::"uuid" AS "program_id",
    "ft"."grant_id" AS "grant_application_id",
    "ft"."campaign_id",
    "ft"."source",
    "ft"."external_id",
    "ft"."memo"
   FROM "public"."financial_transactions" "ft";


ALTER VIEW "public"."financial_ledger" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."form_responses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "form_id" "uuid" NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "respondent_email" "text",
    "respondent_name" "text",
    "answers" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "submitted_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."form_responses" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."foundation_grants_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "foundation_ein" "text" NOT NULL,
    "recipient_name" "text" NOT NULL,
    "recipient_ein" "text",
    "recipient_address" "text",
    "recipient_city" "text",
    "recipient_state" "text",
    "recipient_zip" "text",
    "grant_amount" bigint NOT NULL,
    "grant_purpose" "text",
    "fiscal_year" integer NOT NULL,
    "data_source" "text" DEFAULT 'irs_990pf'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "matched_nonprofit_id" "text",
    "match_confidence" double precision,
    "matched_at" timestamp with time zone
);


ALTER TABLE "public"."foundation_grants_history" OWNER TO "postgres";


COMMENT ON TABLE "public"."foundation_grants_history" IS 'Historical grants given by foundations (from 990-PF Part XV)';



COMMENT ON COLUMN "public"."foundation_grants_history"."grant_purpose" IS 'Purpose of grant as stated in 990-PF';



CREATE TABLE IF NOT EXISTS "public"."foundation_nonprofit_matches" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "foundation_ein" "text" NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "match_score" double precision NOT NULL,
    "match_reasons" "jsonb",
    "similar_grantees_count" integer DEFAULT 0,
    "similar_grantees_examples" "text"[],
    "recommended_grant_size_min" bigint,
    "recommended_grant_size_max" bigint,
    "recommended_approach" "text",
    "calculated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."foundation_nonprofit_matches" OWNER TO "postgres";


COMMENT ON TABLE "public"."foundation_nonprofit_matches" IS 'Pre-computed match scores between foundations and nonprofits';



COMMENT ON COLUMN "public"."foundation_nonprofit_matches"."match_score" IS 'Calculated match score (0-100) based on similarity';



CREATE TABLE IF NOT EXISTS "public"."foundation_profiles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "ein" "text" NOT NULL,
    "name" "text" NOT NULL,
    "total_assets" bigint,
    "total_giving" bigint,
    "fiscal_year" integer,
    "officers" "jsonb",
    "investment_income" bigint,
    "grant_count" integer DEFAULT 0,
    "avg_grant_amount" bigint,
    "median_grant_amount" bigint,
    "min_grant_amount" bigint,
    "max_grant_amount" bigint,
    "geographic_focus" "text"[],
    "topic_areas" "text"[],
    "grantee_budget_range" "text",
    "address" "text",
    "city" "text",
    "state" "text",
    "zip" "text",
    "website_url" "text",
    "contact_email" "text",
    "phone" "text",
    "last_990_filed" "date",
    "data_source" "text" DEFAULT 'propublica_990pf'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."foundation_profiles" OWNER TO "postgres";


COMMENT ON TABLE "public"."foundation_profiles" IS 'Private foundation profiles extracted from IRS Form 990-PF';



COMMENT ON COLUMN "public"."foundation_profiles"."total_giving" IS 'Total grants distributed in fiscal year (990-PF Part I)';



COMMENT ON COLUMN "public"."foundation_profiles"."geographic_focus" IS 'Calculated from grant history - where they primarily fund';



CREATE TABLE IF NOT EXISTS "public"."fundraising_dimensions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "connector_id" "uuid",
    "dimension_type" "text" NOT NULL,
    "name" "text" NOT NULL,
    "external_id" "text",
    "external_type" "text",
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "source_updated_at" timestamp with time zone,
    "mapping_version" "text" DEFAULT 'canonical-v1'::"text" NOT NULL,
    "last_sync_run_id" "uuid",
    "raw_data" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "fundraising_dimensions_dimension_type_check" CHECK (("dimension_type" = ANY (ARRAY['campaign'::"text", 'appeal'::"text", 'fund'::"text"])))
);


ALTER TABLE "public"."fundraising_dimensions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."google_form_syncs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "form_id" "text" NOT NULL,
    "form_title" "text",
    "responder_uri" "text",
    "target_table" "text" DEFAULT 'volunteer_people'::"text" NOT NULL,
    "field_mapping" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "sync_mode" "text" DEFAULT 'manual'::"text",
    "watch_id" "text",
    "watch_expires_at" timestamp with time zone,
    "last_sync_at" timestamp with time zone,
    "total_synced" integer DEFAULT 0,
    "status" "text" DEFAULT 'active'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "google_form_syncs_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'paused'::"text", 'disconnected'::"text"]))),
    CONSTRAINT "google_form_syncs_sync_mode_check" CHECK (("sync_mode" = ANY (ARRAY['manual'::"text", 'watch'::"text"])))
);


ALTER TABLE "public"."google_form_syncs" OWNER TO "postgres";


COMMENT ON TABLE "public"."google_form_syncs" IS 'Tracks which Google Forms are linked to the platform, field mappings, and sync status.';



CREATE TABLE IF NOT EXISTS "public"."google_workspace_connections" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "user_id" "uuid",
    "access_token" "text" NOT NULL,
    "refresh_token" "text" NOT NULL,
    "token_expires_at" timestamp with time zone,
    "granted_scopes" "text"[],
    "google_email" "text",
    "connected_at" timestamp with time zone DEFAULT "now"(),
    "last_used_at" timestamp with time zone
);


ALTER TABLE "public"."google_workspace_connections" OWNER TO "postgres";


COMMENT ON TABLE "public"."google_workspace_connections" IS 'Stores Google OAuth tokens for Workspace integration. One connection per user per nonprofit.';



CREATE TABLE IF NOT EXISTS "public"."grant_sources" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "country" "text" DEFAULT 'US'::"text" NOT NULL,
    "region" "text",
    "source_type" "text" NOT NULL,
    "adapter" "text" NOT NULL,
    "base_url" "text" NOT NULL,
    "schedule" "text" DEFAULT 'daily'::"text",
    "enabled" boolean DEFAULT true,
    "last_run_at" timestamp with time zone,
    "last_run_status" "text",
    "last_run_stats" "jsonb",
    "grants_count" integer DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "key" "text",
    "mode" "text" DEFAULT 'api'::"text",
    "seed_urls" "jsonb" DEFAULT '[]'::"jsonb",
    "allowed_domains" "jsonb" DEFAULT '[]'::"jsonb",
    CONSTRAINT "grant_sources_source_type_check" CHECK (("source_type" = ANY (ARRAY['federal'::"text", 'state'::"text", 'local'::"text", 'foundation'::"text", 'corporate'::"text", 'international'::"text"])))
);


ALTER TABLE "public"."grant_sources" OWNER TO "postgres";


COMMENT ON TABLE "public"."grant_sources" IS 'Registry of all grant sources the ingestor can pull from';



CREATE TABLE IF NOT EXISTS "public"."grant_sync_queue" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "source_url" "text",
    "storage_path" "text",
    "type" "text" NOT NULL,
    "uploaded_by" "uuid",
    "status" "text" DEFAULT 'pending'::"text",
    "error_message" "text",
    "country_code" "text" DEFAULT 'US'::"text",
    "language" "text" DEFAULT 'en'::"text",
    "processed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."grant_sync_queue" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."grants_needing_attention" WITH ("security_invoker"='true') AS
 SELECT "id",
    "source_id",
    "title",
    "source",
    "data_quality_score",
    "enrichment_status",
    "last_verified",
    "last_updated",
        CASE
            WHEN ("last_verified" IS NULL) THEN 'never_verified'::"text"
            WHEN ("last_verified" < ("now"() - '7 days'::interval)) THEN 'stale'::"text"
            WHEN ("last_verified" < ("now"() - '3 days'::interval)) THEN 'aging'::"text"
            ELSE 'fresh'::"text"
        END AS "freshness",
        CASE
            WHEN ("data_quality_score" < 30) THEN 'critical'::"text"
            WHEN ("data_quality_score" < 60) THEN 'needs_enrichment'::"text"
            WHEN ("data_quality_score" < 80) THEN 'acceptable'::"text"
            ELSE 'excellent'::"text"
        END AS "quality_tier"
   FROM "public"."grant_opportunities"
  WHERE ("enrichment_status" <> 'failed'::"text")
  ORDER BY "data_quality_score", "last_verified" NULLS FIRST;


ALTER VIEW "public"."grants_needing_attention" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."impact_badges" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "profile_id" "uuid" NOT NULL,
    "badge_type" "text" NOT NULL,
    "badge_label" "text" NOT NULL,
    "description" "text",
    "earned_at" timestamp with time zone DEFAULT "now"(),
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    CONSTRAINT "impact_badges_badge_type_check" CHECK (("badge_type" = ANY (ARRAY['first_donation'::"text", 'repeat_donor'::"text", 'impact_champion'::"text", 'event_attendee'::"text", 'social_amplifier'::"text", 'community_builder'::"text", 'cause_champion'::"text", 'monthly_giver'::"text", 'impact_verified'::"text", 'globe_trotter'::"text", 'top_donor'::"text"])))
);


ALTER TABLE "public"."impact_badges" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."impact_shares" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "profile_id" "uuid" NOT NULL,
    "share_type" "text" NOT NULL,
    "platform" "text",
    "reference_id" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    "shared_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "impact_shares_platform_check" CHECK (("platform" = ANY (ARRAY['twitter'::"text", 'facebook'::"text", 'linkedin'::"text", 'instagram'::"text", 'copy_link'::"text", 'email'::"text"]))),
    CONSTRAINT "impact_shares_share_type_check" CHECK (("share_type" = ANY (ARRAY['donation'::"text", 'event'::"text", 'nonprofit'::"text", 'badge'::"text", 'impact_summary'::"text"])))
);


ALTER TABLE "public"."impact_shares" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."integration_connectors" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "provider" "text" NOT NULL,
    "category" "text" DEFAULT 'crm'::"text" NOT NULL,
    "auth_type" "text" DEFAULT 'oauth'::"text" NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "certification_status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "certification_notes" "text",
    "is_primary" boolean DEFAULT false NOT NULL,
    "is_enabled" boolean DEFAULT true NOT NULL,
    "capabilities" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "cursor" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "settings" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "account_metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "latest_reconciliation" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "latest_drift_signals" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "latest_warning_count" integer DEFAULT 0 NOT NULL,
    "latest_error_count" integer DEFAULT 0 NOT NULL,
    "latest_sync_run_id" "uuid",
    "last_synced_at" timestamp with time zone,
    "error_message" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    CONSTRAINT "integration_connectors_certification_status_check" CHECK (("certification_status" = ANY (ARRAY['draft'::"text", 'internal_verified'::"text", 'pilot_verified'::"text", 'production_verified'::"text", 'degraded'::"text"]))),
    CONSTRAINT "integration_connectors_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'connected'::"text", 'syncing'::"text", 'disconnected'::"text", 'degraded'::"text", 'error'::"text"])))
);


ALTER TABLE "public"."integration_connectors" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."integration_field_mappings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "connector_id" "uuid" NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "provider" "text" NOT NULL,
    "source_object" "text" NOT NULL,
    "source_field" "text" NOT NULL,
    "canonical_object" "text" NOT NULL,
    "canonical_field" "text" NOT NULL,
    "transform_kind" "text" DEFAULT 'direct'::"text" NOT NULL,
    "confidence" numeric(5,4),
    "mapping_config" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."integration_field_mappings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."integration_sync_runs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "connector_id" "uuid" NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "provider" "text" NOT NULL,
    "mode" "text" DEFAULT 'incremental'::"text" NOT NULL,
    "status" "text" DEFAULT 'running'::"text" NOT NULL,
    "mapping_version" "text" DEFAULT 'canonical-v1'::"text" NOT NULL,
    "source_totals" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "synced_totals" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "canonical_totals" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "source_fields" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "mapped_fields" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "reconciliation" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "drift_signals" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "warnings" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "errors" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "sample_records" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "cursor_after" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "finished_at" timestamp with time zone,
    "duration_ms" integer,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "integration_sync_runs_mode_check" CHECK (("mode" = ANY (ARRAY['full'::"text", 'incremental'::"text", 'webhook'::"text", 'dry_run'::"text"]))),
    CONSTRAINT "integration_sync_runs_status_check" CHECK (("status" = ANY (ARRAY['running'::"text", 'success'::"text", 'degraded'::"text", 'failed'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."integration_sync_runs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."lgl_connections" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "api_key" "text" NOT NULL,
    "account_name" "text",
    "is_active" boolean DEFAULT true,
    "last_synced_at" timestamp with time zone,
    "sync_error" "text",
    "sync_constituents" boolean DEFAULT true,
    "sync_gifts" boolean DEFAULT true,
    "sync_campaigns" boolean DEFAULT true,
    "total_constituents_synced" integer DEFAULT 0,
    "total_gifts_synced" integer DEFAULT 0,
    "total_campaigns_synced" integer DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "created_by" "uuid",
    "sync_offset" integer DEFAULT 0
);


ALTER TABLE "public"."lgl_connections" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_admins" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "text" DEFAULT 'admin'::"text" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "approved_by" "uuid",
    "approved_at" timestamp with time zone,
    "permissions" "jsonb" DEFAULT '{"can_approve_users": false, "can_manage_billing": false, "can_edit_org_profile": false, "can_manage_campaigns": true, "can_access_financials": true}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "title" "text",
    "personal_statement" "text",
    CONSTRAINT "nonprofit_admins_role_check" CHECK (("role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'member'::"text"]))),
    CONSTRAINT "nonprofit_admins_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'pending'::"text", 'revoked'::"text"])))
);


ALTER TABLE "public"."nonprofit_admins" OWNER TO "postgres";


COMMENT ON TABLE "public"."nonprofit_admins" IS 'Manages admin/member relationships for nonprofits with role-based permissions';



COMMENT ON COLUMN "public"."nonprofit_admins"."title" IS 'Staff member''s job title / position at this organization';



COMMENT ON COLUMN "public"."nonprofit_admins"."personal_statement" IS 'Staff member''s personal statement about their connection to this organization';



CREATE TABLE IF NOT EXISTS "public"."nonprofit_agent_usage" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "daily_requests_count" integer DEFAULT 0,
    "last_request_date" "date",
    "total_requests_all_time" integer DEFAULT 0,
    "grant_writes_count" integer DEFAULT 0,
    "grant_writes_monthly" integer DEFAULT 0,
    "grant_writes_reset_date" "date" DEFAULT CURRENT_DATE,
    "storage_bytes" bigint DEFAULT 0,
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "pdf_exports_count" integer DEFAULT 0,
    "pdf_exports_monthly" integer DEFAULT 0,
    "pdf_exports_reset_date" "date" DEFAULT CURRENT_DATE,
    "file_uploads_count" integer DEFAULT 0,
    "last_pdf_type" "text"
);


ALTER TABLE "public"."nonprofit_agent_usage" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_agent_usage_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "actor_id" "uuid",
    "assistant_key" "text",
    "action_name" "text" NOT NULL,
    "allowed" boolean DEFAULT true NOT NULL,
    "remaining_after" integer,
    "plan_type" "text",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);


ALTER TABLE "public"."nonprofit_agent_usage_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_board" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "role" "text" NOT NULL,
    "email" "text",
    "phone" "text",
    "bio" "text",
    "image_url" "text",
    "linkedin_url" "text",
    "start_date" "date",
    "end_date" "date",
    "is_active" boolean DEFAULT true
);


ALTER TABLE "public"."nonprofit_board" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_claims" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "nonprofit_id" "text",
    "organization_name" "text" NOT NULL,
    "ein" "text",
    "website_url" "text",
    "address" "text",
    "city" "text",
    "state" "text",
    "category" "text",
    "description" "text",
    "claimant_email" "text" NOT NULL,
    "claimant_name" "text" NOT NULL,
    "claimant_role" "text" NOT NULL,
    "claimant_phone" "text",
    "email_verified" boolean DEFAULT false,
    "email_domain_matches" boolean DEFAULT false,
    "ein_verified" boolean DEFAULT false,
    "ein_verification_data" "jsonb",
    "reviewed_by" "uuid",
    "reviewed_at" timestamp with time zone,
    "review_notes" "text",
    "rejection_reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "is_new_organization" boolean DEFAULT false,
    "requested_changes" "text",
    "meta_signals" "jsonb" DEFAULT '{}'::"jsonb",
    CONSTRAINT "nonprofit_claims_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'approved'::"text", 'rejected'::"text", 'under_review'::"text"])))
);


ALTER TABLE "public"."nonprofit_claims" OWNER TO "postgres";


COMMENT ON TABLE "public"."nonprofit_claims" IS 'Stores pending nonprofit claims awaiting verification and approval';



COMMENT ON COLUMN "public"."nonprofit_claims"."meta_signals" IS 'Rich metadata including identity signals and onboarding preferences';



CREATE TABLE IF NOT EXISTS "public"."nonprofit_collaborations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "initiator_id" "text" NOT NULL,
    "partner_id" "text" NOT NULL,
    "status" "text" DEFAULT 'proposed'::"text",
    "collaboration_type" "text",
    "title" "text",
    "description" "text",
    "start_date" "date",
    "end_date" "date",
    CONSTRAINT "different_orgs" CHECK (("initiator_id" <> "partner_id")),
    CONSTRAINT "nonprofit_collaborations_collaboration_type_check" CHECK (("collaboration_type" = ANY (ARRAY['event'::"text", 'campaign'::"text", 'resource_share'::"text", 'joint_program'::"text", 'other'::"text"]))),
    CONSTRAINT "nonprofit_collaborations_status_check" CHECK (("status" = ANY (ARRAY['proposed'::"text", 'active'::"text", 'completed'::"text", 'declined'::"text"])))
);


ALTER TABLE "public"."nonprofit_collaborations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_dashboard_provisioning" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text",
    "claim_id" "uuid",
    "claimant_id" "uuid",
    "claimant_email" "text",
    "organization_name" "text" NOT NULL,
    "flow_mode" "text" NOT NULL,
    "launch_gate_state" "text" DEFAULT 'in_progress'::"text" NOT NULL,
    "active_category" "text",
    "blocking_reason" "text",
    "ready_for_dashboard_at" timestamp with time zone,
    "dashboard_path" "text",
    "categories" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "active_work" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "nonprofit_dashboard_provisioning_active_category_check" CHECK (("active_category" = ANY (ARRAY['identity'::"text", 'website'::"text", 'discovery'::"text", 'story'::"text", 'activation'::"text"]))),
    CONSTRAINT "nonprofit_dashboard_provisioning_flow_mode_check" CHECK (("flow_mode" = ANY (ARRAY['claim'::"text", 'join_request'::"text", 'join_invite'::"text"]))),
    CONSTRAINT "nonprofit_dashboard_provisioning_launch_gate_state_check" CHECK (("launch_gate_state" = ANY (ARRAY['in_progress'::"text", 'blocked'::"text", 'ready'::"text"])))
);


ALTER TABLE "public"."nonprofit_dashboard_provisioning" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_eligibility_responses" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "nonprofit_id" "uuid",
    "grant_id" "uuid",
    "requirement_id" "text",
    "category" "text",
    "status" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."nonprofit_eligibility_responses" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_forms" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "title" "text" DEFAULT 'Untitled Form'::"text" NOT NULL,
    "description" "text",
    "form_type" "text" DEFAULT 'custom'::"text" NOT NULL,
    "google_form_url" "text",
    "questions" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "is_active" boolean DEFAULT true,
    "allow_anonymous" boolean DEFAULT false,
    "collect_email" boolean DEFAULT true,
    "confirmation_message" "text" DEFAULT 'Thank you for your response!'::"text",
    "response_count" integer DEFAULT 0,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "nonprofit_forms_form_type_check" CHECK (("form_type" = ANY (ARRAY['custom'::"text", 'google'::"text"])))
);


ALTER TABLE "public"."nonprofit_forms" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_grant_applications" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "nonprofit_id" "text",
    "grant_opportunity_id" "uuid",
    "status" "text" DEFAULT 'discovered'::"text",
    "match_score" integer,
    "match_reasons" "text"[],
    "draft_content" "text",
    "final_content" "text",
    "submitted_date" timestamp with time zone,
    "decision_date" timestamp with time zone,
    "amount_requested" numeric,
    "amount_awarded" numeric,
    "notes" "text",
    "reminder_date" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "assignee_id" "uuid",
    "answers" "jsonb" DEFAULT '{}'::"jsonb",
    "question_answers" "jsonb" DEFAULT '{}'::"jsonb",
    "document_checklist" "jsonb" DEFAULT '[]'::"jsonb",
    "writing_progress" "jsonb" DEFAULT '{}'::"jsonb",
    "program_id" "uuid",
    "fund_id" "uuid",
    "campaign_id" "uuid"
);


ALTER TABLE "public"."nonprofit_grant_applications" OWNER TO "postgres";


COMMENT ON COLUMN "public"."nonprofit_grant_applications"."question_answers" IS 'User answers keyed by question ID. Each value: { content, word_count, ai_assisted, last_saved }.';



COMMENT ON COLUMN "public"."nonprofit_grant_applications"."document_checklist" IS 'Required document tracking. Each: { document_name, required, status, file_url, notes }.';



COMMENT ON COLUMN "public"."nonprofit_grant_applications"."writing_progress" IS 'Per-section completion tracking. Each: { percent_complete, questions_answered, total_questions }.';



CREATE TABLE IF NOT EXISTS "public"."nonprofit_grant_profiles" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "nonprofit_id" "text",
    "preferred_focus_areas" "text"[],
    "preferred_locations" "text"[],
    "min_grant_amount" numeric,
    "max_grant_amount" numeric,
    "annual_budget" numeric,
    "year_founded" integer,
    "staff_count" integer,
    "is_startup" boolean DEFAULT false,
    "notify_new_matches" boolean DEFAULT true,
    "notify_deadline_approaching" boolean DEFAULT true,
    "notification_email" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "neural_brain" "jsonb"
);


ALTER TABLE "public"."nonprofit_grant_profiles" OWNER TO "postgres";


COMMENT ON COLUMN "public"."nonprofit_grant_profiles"."neural_brain" IS 'Stores the serialized weights (w1, b1, w2, b2) for the personalized MLP matching model.';



CREATE TABLE IF NOT EXISTS "public"."nonprofit_grants" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "nonprofit_id" "text",
    "funder_name" "text" NOT NULL,
    "amount_requested" numeric DEFAULT 0,
    "deadline" timestamp with time zone,
    "status" "text" DEFAULT 'draft'::"text",
    "title" "text",
    "content" "text",
    "notes" "text",
    "grant_name" "text",
    "focus_area" "text",
    "extracted_data" "jsonb" DEFAULT '{}'::"jsonb",
    "folder_id" "uuid",
    CONSTRAINT "nonprofit_grants_status_check" CHECK (("status" = ANY (ARRAY['researching'::"text", 'drafting'::"text", 'submitted'::"text", 'pending'::"text", 'awarded'::"text", 'declined'::"text", 'reporting'::"text", 'processing'::"text", 'extracted'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."nonprofit_grants" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_invitations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "email" "text" NOT NULL,
    "invited_by" "uuid" NOT NULL,
    "role" "text" DEFAULT 'member'::"text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "token" "text" NOT NULL,
    "expires_at" timestamp with time zone DEFAULT ("now"() + '7 days'::interval) NOT NULL,
    "accepted_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "proposed_position" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    "proposed_salary" numeric,
    CONSTRAINT "nonprofit_invitations_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'accepted'::"text", 'expired'::"text", 'revoked'::"text"])))
);


ALTER TABLE "public"."nonprofit_invitations" OWNER TO "postgres";


COMMENT ON TABLE "public"."nonprofit_invitations" IS 'Handles user invitations to join nonprofit organizations';



CREATE TABLE IF NOT EXISTS "public"."nonprofit_join_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "requester_email" "text" NOT NULL,
    "requester_name" "text",
    "requester_role" "text",
    "requester_phone" "text",
    "requester_linkedin_url" "text",
    "requester_id" "uuid",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "reviewed_by" "uuid",
    "reviewed_at" timestamp with time zone,
    "review_notes" "text",
    "meta_signals" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "nonprofit_join_requests_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'approved'::"text", 'rejected'::"text"])))
);


ALTER TABLE "public"."nonprofit_join_requests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_knowledge_base" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text",
    "type" "text" NOT NULL,
    "category" "text",
    "label" "text" NOT NULL,
    "content" "text" NOT NULL,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    "is_verified" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "embedding" "extensions"."vector"(768),
    "folder_id" "uuid"
);


ALTER TABLE "public"."nonprofit_knowledge_base" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_knowledge_folders" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "nonprofit_id" "text" NOT NULL,
    "parent_id" "uuid",
    "name" "text" NOT NULL,
    "description" "text",
    "folder_type" "text" DEFAULT 'context'::"text",
    "icon" "text",
    "color" "text",
    CONSTRAINT "nonprofit_knowledge_folders_folder_type_check" CHECK (("folder_type" = ANY (ARRAY['context'::"text", 'boilerplate'::"text", 'general'::"text"])))
);


ALTER TABLE "public"."nonprofit_knowledge_folders" OWNER TO "postgres";


COMMENT ON TABLE "public"."nonprofit_knowledge_folders" IS 'Hierarchical folder structure for Phil''s knowledge base documents.';



CREATE TABLE IF NOT EXISTS "public"."nonprofit_media_center" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "title" "text" NOT NULL,
    "media_type" "text" NOT NULL,
    "file_url" "text" NOT NULL,
    "thumbnail_url" "text",
    "description" "text",
    "is_public" boolean DEFAULT true,
    "file_size_bytes" bigint,
    "mime_type" "text",
    CONSTRAINT "nonprofit_media_center_media_type_check" CHECK (("media_type" = ANY (ARRAY['image'::"text", 'video'::"text", 'document'::"text", 'press_release'::"text", 'logo'::"text", 'brand_asset'::"text"])))
);


ALTER TABLE "public"."nonprofit_media_center" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_outputs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "output_type" "text" NOT NULL,
    "quantity" integer NOT NULL,
    "period_start" "date" NOT NULL,
    "period_end" "date" NOT NULL,
    "notes" "text",
    "verified" boolean DEFAULT false
);


ALTER TABLE "public"."nonprofit_outputs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_phil_api_keys" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "key_prefix" "text" NOT NULL,
    "key_hash" "text" NOT NULL,
    "name" "text",
    "scopes" "text"[] DEFAULT ARRAY['context:read'::"text"] NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "revoked_at" timestamp with time zone,
    "last_used_at" timestamp with time zone
);


ALTER TABLE "public"."nonprofit_phil_api_keys" OWNER TO "postgres";


COMMENT ON TABLE "public"."nonprofit_phil_api_keys" IS 'Hashed API keys for Phil HTTP/MCP; Edge verifies Bearer token.';



CREATE TABLE IF NOT EXISTS "public"."nonprofits" (
    "id" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "name" "text" NOT NULL,
    "category" "text",
    "description" "text",
    "location" "text",
    "latitude" double precision,
    "longitude" double precision,
    "logo_url" "text",
    "website_url" "text",
    "donation_url" "text",
    "video_url" "text",
    "instagram_url" "text",
    "founded_year" integer,
    "review" "text",
    "issue" "text",
    "solution" "text",
    "executive_director_name" "text",
    "executive_director_image_url" "text",
    "ein" "text",
    "ntee_code" "text",
    "is_priority" boolean DEFAULT false,
    "random_weight" double precision DEFAULT 0.0,
    "owner_id" "uuid",
    "status" "text" DEFAULT 'active'::"text",
    "quality_score" integer DEFAULT 0,
    "quality_tier" "text" DEFAULT 'low'::"text",
    "google_rating" numeric,
    "google_review_count" integer DEFAULT 0,
    "embedding" "extensions"."vector"(768),
    "contact_email" "text",
    "contact_phone" "text",
    "outreach_status" "text" DEFAULT 'cold'::"text",
    "outreach_step" integer DEFAULT 0,
    "last_contacted_at" timestamp with time zone,
    "next_action_at" timestamp with time zone,
    "outreach_notes" "text",
    "discovery_tags" "text"[],
    "ai_impact_summary" "text",
    "trust_score" integer DEFAULT 0,
    "last_enriched_at" timestamp with time zone,
    "revenue" bigint,
    "expenses" bigint,
    "assets" bigint,
    "county" "text",
    "subsection" "text",
    "liabilities" bigint,
    "source" "text" DEFAULT 'manual'::"text",
    "guidestar_url" "text",
    "nccs_url" "text",
    "theme_color" "text" DEFAULT 'gold'::"text",
    "average_donation" numeric(10,2) DEFAULT 15,
    "is_pending_claim" boolean DEFAULT false,
    "pending_owner_id" "uuid",
    "claim_details" "jsonb",
    "view_count" integer DEFAULT 0,
    "hero_image_url" "text",
    "impact_item_name" "text",
    "impact_item_cost" numeric(10,2) DEFAULT 10,
    "plan_type" "text" DEFAULT 'free'::"text",
    "subscription_status" "text" DEFAULT 'inactive'::"text",
    "annual_report_url" "text",
    "google_drive_url" "text",
    "media_kit_url" "text",
    "brand_guidelines_url" "text",
    "secondary_videos" "jsonb" DEFAULT '[]'::"jsonb",
    "tagline" "text",
    "mission_statement" "text",
    "facebook_url" "text",
    "twitter_url" "text",
    "linkedin_url" "text",
    "youtube_url" "text",
    "blog_url" "text",
    "annual_revenue" bigint,
    "annual_expenses" bigint,
    "program_expense_percent" double precision,
    "admin_expense_percent" double precision,
    "fundraising_expense_percent" double precision,
    "total_assets" bigint,
    "total_liabilities" bigint,
    "net_assets" bigint,
    "revenue_growth_percent" double precision,
    "tax_form_990_url" "text",
    "fiscal_year" integer,
    "irs_subsection" "text",
    "irs_classification" "text",
    "people_served_annually" integer,
    "service_area" "text",
    "team_size" integer,
    "volunteer_count" integer,
    "mailing_address" "text",
    "verification_status" "text" DEFAULT 'unverified'::"text",
    "verification_date" timestamp with time zone,
    "financial_grade" "text",
    "profile_views" integer DEFAULT 0,
    "donation_clicks" integer DEFAULT 0,
    "website_clicks" integer DEFAULT 0,
    "last_profile_update" timestamp with time zone,
    "data_sources" "jsonb" DEFAULT '{}'::"jsonb",
    "enrichment_version" integer DEFAULT 1,
    "stripe_customer_id" "text",
    "stripe_account_id" "text",
    "charges_enabled" boolean DEFAULT false,
    "charges_submitted" boolean DEFAULT false,
    "email" "text",
    "phone" "text",
    "gallery_images" "jsonb" DEFAULT '[]'::"jsonb",
    "mission_images" "jsonb" DEFAULT '[]'::"jsonb",
    "executive_director_quote" "text",
    "executive_director_email" "text",
    "intake_data" "jsonb" DEFAULT '{}'::"jsonb",
    "social_accounts" "jsonb" DEFAULT '{}'::"jsonb",
    "embedding_metadata" "jsonb",
    "alternative_tags" "text"[] DEFAULT '{}'::"text"[],
    "org_chart" "jsonb" DEFAULT '{"nodes": [], "layout": "hierarchical", "connections": []}'::"jsonb",
    "team_settings" "jsonb" DEFAULT '{"slackSync": false, "dataExport": false, "emailNotifs": true, "selfRegister": true, "requireApproval": true, "volunteerPortal": true}'::"jsonb",
    "agent_memory" "jsonb",
    "is_ephemeral" boolean DEFAULT false,
    "ephemeral_created_at" timestamp with time zone,
    "operating_scale" "text",
    "operating_scale_rationale" "text",
    "primary_beneficiaries" "text"[] DEFAULT '{}'::"text"[],
    "is_direct_service" boolean,
    "startup_stage" "text",
    "ai_enriched_at" timestamp with time zone,
    "compliance_501c3_url" "text",
    "compliance_fein_url" "text",
    "compliance_articles_url" "text",
    "compliance_990_url" "text",
    "estimated_budget_tier" "text",
    "estimated_staff_tier" "text",
    "estimated_founding_decade" "text",
    "tax_classification" "text",
    "transparency_tier" "text",
    "module_config" "jsonb" DEFAULT '{}'::"jsonb",
    "active_campaigns" "jsonb" DEFAULT '[]'::"jsonb",
    "total_donations_received" numeric DEFAULT 0,
    "donation_count" integer DEFAULT 0,
    "is_hidden" boolean DEFAULT false,
    "search_code" "text",
    "mission_embedding" "extensions"."vector"(768),
    "trial_ends_at" timestamp with time zone,
    "ai_policy" "jsonb" DEFAULT '{}'::"jsonb",
    "default_locale" "text" DEFAULT 'en'::"text" NOT NULL,
    "supported_locales" "text"[] DEFAULT ARRAY['en'::"text"] NOT NULL,
    CONSTRAINT "nonprofits_default_locale_format_check" CHECK ("public"."is_valid_locale"("default_locale")),
    CONSTRAINT "nonprofits_estimated_budget_tier_check" CHECK (("estimated_budget_tier" = ANY (ARRAY['micro'::"text", 'small'::"text", 'medium'::"text", 'large'::"text", 'major'::"text"]))),
    CONSTRAINT "nonprofits_estimated_staff_tier_check" CHECK (("estimated_staff_tier" = ANY (ARRAY['volunteer'::"text", 'small'::"text", 'medium'::"text", 'large'::"text"]))),
    CONSTRAINT "nonprofits_operating_scale_check" CHECK (("operating_scale" = ANY (ARRAY['local'::"text", 'regional'::"text", 'national'::"text", 'global'::"text"]))),
    CONSTRAINT "nonprofits_startup_stage_check" CHECK (("startup_stage" = ANY (ARRAY['nascent'::"text", 'growth'::"text", 'established'::"text"]))),
    CONSTRAINT "nonprofits_supported_locales_format_check" CHECK ("public"."are_valid_locales"("supported_locales")),
    CONSTRAINT "nonprofits_tax_classification_check" CHECK (("tax_classification" = ANY (ARRAY['501c3'::"text", '501c4'::"text", 'fiscal_sponsor'::"text", 'other'::"text"]))),
    CONSTRAINT "nonprofits_theme_color_check" CHECK (("theme_color" = ANY (ARRAY['gold'::"text", 'sage'::"text", 'ocean'::"text", 'coral'::"text", 'lavender'::"text"]))),
    CONSTRAINT "nonprofits_transparency_tier_check" CHECK (("transparency_tier" = ANY (ARRAY['platinum'::"text", 'gold'::"text", 'silver'::"text", 'bronze'::"text", 'unknown'::"text"]))),
    CONSTRAINT "nonprofits_verification_status_check" CHECK (("verification_status" = ANY (ARRAY['unverified'::"text", 'email_verified'::"text", 'phone_verified'::"text", 'document_verified'::"text", 'fully_verified'::"text"])))
);


ALTER TABLE "public"."nonprofits" OWNER TO "postgres";


COMMENT ON COLUMN "public"."nonprofits"."video_url" IS 'Primary marketing video URL (YouTube/Vimeo) shown on map and profile';



COMMENT ON COLUMN "public"."nonprofits"."ein" IS 'Employer Identification Number (Format: XX-XXXXXXX)';



COMMENT ON COLUMN "public"."nonprofits"."revenue" IS 'Total revenue from latest Form 990';



COMMENT ON COLUMN "public"."nonprofits"."expenses" IS 'Total functional expenses from latest Form 990';



COMMENT ON COLUMN "public"."nonprofits"."assets" IS 'Total assets at end of year from latest Form 990';



COMMENT ON COLUMN "public"."nonprofits"."liabilities" IS 'Total liabilities at end of year from latest Form 990';



COMMENT ON COLUMN "public"."nonprofits"."source" IS 'Data source (e.g., propublica, manual, scraper)';



COMMENT ON COLUMN "public"."nonprofits"."theme_color" IS 'Nonprofit-chosen accent color theme: gold, sage, ocean, coral, or lavender';



COMMENT ON COLUMN "public"."nonprofits"."average_donation" IS 'Average donation amount, used to set minimum donation slider value';



COMMENT ON COLUMN "public"."nonprofits"."impact_item_name" IS 'Name of impact unit (e.g., "meals", "books", "shelter nights")';



COMMENT ON COLUMN "public"."nonprofits"."impact_item_cost" IS 'Cost per impact unit for donation impact calculation';



COMMENT ON COLUMN "public"."nonprofits"."annual_report_url" IS 'External URL to the organization''s annual report (PDF or webpage)';



COMMENT ON COLUMN "public"."nonprofits"."google_drive_url" IS 'Google Drive folder URL for event photos and media storage';



COMMENT ON COLUMN "public"."nonprofits"."media_kit_url" IS 'URL to downloadable media kit with press materials and logos';



COMMENT ON COLUMN "public"."nonprofits"."brand_guidelines_url" IS 'URL to brand style guide with colors, fonts, and usage rules';



COMMENT ON COLUMN "public"."nonprofits"."secondary_videos" IS 'JSON array of additional videos: [{url: string, title: string}]';



COMMENT ON COLUMN "public"."nonprofits"."tagline" IS 'AI-generated one-line description for search results';



COMMENT ON COLUMN "public"."nonprofits"."financial_grade" IS 'Auto-calculated grade based on expense ratios (A+ to F)';



COMMENT ON COLUMN "public"."nonprofits"."data_sources" IS 'JSON object tracking source of each enriched field';



COMMENT ON COLUMN "public"."nonprofits"."social_accounts" IS 'JSON object with social platform handles: {instagram: string, facebook: string, twitter: string, linkedin: string, tiktok: string, youtube: string, threads: string}';



COMMENT ON COLUMN "public"."nonprofits"."embedding_metadata" IS 'Structured metadata for the embedding vector. Contains model name, source text, dimensions, generation timestamp, and version for API consumption.';



COMMENT ON COLUMN "public"."nonprofits"."alternative_tags" IS 'User-provided alternative search tags for Discovery Map discoverability';



COMMENT ON COLUMN "public"."nonprofits"."org_chart" IS 'Visual org chart state: nodes (positions with member assignments), connections (reporting lines), and layout mode';



COMMENT ON COLUMN "public"."nonprofits"."team_settings" IS 'Team governance settings: volunteer onboarding toggles, notification preferences, data export controls';



COMMENT ON COLUMN "public"."nonprofits"."agent_memory" IS 'Cross-agent consolidated memory. Contains summary, consolidated_at timestamp, source_assistants array, and action_count. Updated by memory-consolidation edge function.';



COMMENT ON COLUMN "public"."nonprofits"."operating_scale" IS 'Operating scale tier: local | regional | national | global. Used by the discovery map to gate marker visibility by zoom level and to prioritize local community orgs when zoomed into a neighborhood.';



COMMENT ON COLUMN "public"."nonprofits"."operating_scale_rationale" IS 'AI-generated explanation of why a specific operating scale (local/regional/national/global) was chosen.';



COMMENT ON COLUMN "public"."nonprofits"."primary_beneficiaries" IS 'Array of target populations (e.g. unhoused, students) derived via AI text analysis.';



COMMENT ON COLUMN "public"."nonprofits"."is_direct_service" IS 'True if AI determines they provide direct community services rather than being an intermediary/advocacy group.';



COMMENT ON COLUMN "public"."nonprofits"."startup_stage" IS 'Growth stage of the nonprofit: nascent, growth, or established.';



COMMENT ON COLUMN "public"."nonprofits"."estimated_budget_tier" IS 'AI-estimated annual budget tier: micro(<100k), small(100k-500k), medium(500k-2M), large(2M-10M), major(10M+)';



COMMENT ON COLUMN "public"."nonprofits"."estimated_staff_tier" IS 'AI-estimated staff size: volunteer(0), small(1-10), medium(11-50), large(50+)';



COMMENT ON COLUMN "public"."nonprofits"."estimated_founding_decade" IS 'AI-estimated founding decade: 2020s, 2010s, 2000s, 1990s, pre-1990';



COMMENT ON COLUMN "public"."nonprofits"."tax_classification" IS 'Tax-exempt classification: 501c3, 501c4, fiscal_sponsor, other';



COMMENT ON COLUMN "public"."nonprofits"."transparency_tier" IS 'AI-estimated transparency level: platinum, gold, silver, bronze, unknown';



COMMENT ON COLUMN "public"."nonprofits"."module_config" IS 'JSON object storing active modules and limits based on the organization billing state.';



COMMENT ON COLUMN "public"."nonprofits"."trial_ends_at" IS 'Timestamp when the 14-day Pro trial expires.';



COMMENT ON COLUMN "public"."nonprofits"."ai_policy" IS 'Optional overrides: entitlement_cap_tier (free|pro|verified|…), phil_daily_prompt_cap (int), phil_monthly_token_cap (bigint), phil_model_route (standard|economy), auto_economy_after_prompts (int, uses today''s count before increment).';



CREATE TABLE IF NOT EXISTS "public"."search_queries" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "profile_id" "uuid",
    "query" "text" NOT NULL,
    "semantic_query" "text",
    "query_embedding" "extensions"."vector"(768),
    "intent" "jsonb",
    "result_count" integer DEFAULT 0,
    "result_nonprofit_ids" "text"[],
    "clicked_nonprofit_ids" "text"[] DEFAULT '{}'::"text"[],
    "search_duration_ms" integer,
    "cache_hit" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."search_queries" OWNER TO "postgres";


CREATE MATERIALIZED VIEW "public"."nonprofit_popularity" AS
 WITH "click_stats" AS (
         SELECT "unnest"("search_queries"."clicked_nonprofit_ids") AS "nonprofit_id",
            "search_queries"."created_at",
            1.0 AS "click_weight"
           FROM "public"."search_queries"
          WHERE (("search_queries"."clicked_nonprofit_ids" IS NOT NULL) AND ("array_length"("search_queries"."clicked_nonprofit_ids", 1) > 0) AND ("search_queries"."created_at" > ("now"() - '90 days'::interval)))
        ), "appearance_stats" AS (
         SELECT "unnest"("search_queries"."result_nonprofit_ids") AS "nonprofit_id",
            1.0 AS "appearance_weight"
           FROM "public"."search_queries"
          WHERE (("search_queries"."result_nonprofit_ids" IS NOT NULL) AND ("array_length"("search_queries"."result_nonprofit_ids", 1) > 0) AND ("search_queries"."created_at" > ("now"() - '90 days'::interval)))
        ), "aggregated" AS (
         SELECT "n"."id" AS "nonprofit_id",
            (COALESCE("a"."appearances", (0)::bigint))::integer AS "search_appearances",
            (COALESCE("c"."clicks", (0)::bigint))::integer AS "search_clicks",
                CASE
                    WHEN (COALESCE("a"."appearances", (0)::bigint) > 0) THEN ((COALESCE("c"."clicks", (0)::bigint))::double precision / ("a"."appearances")::double precision)
                    ELSE (0.0)::double precision
                END AS "click_through_rate",
            COALESCE("c"."recent_weighted_clicks", 0.0) AS "trending_score"
           FROM (("public"."nonprofits" "n"
             LEFT JOIN ( SELECT "appearance_stats"."nonprofit_id",
                    "count"(*) AS "appearances"
                   FROM "appearance_stats"
                  GROUP BY "appearance_stats"."nonprofit_id") "a" ON (("a"."nonprofit_id" = "n"."id")))
             LEFT JOIN ( SELECT "click_stats"."nonprofit_id",
                    "count"(*) AS "clicks",
                    "sum"("exp"(((- EXTRACT(epoch FROM ("now"() - "click_stats"."created_at"))) / (30.0 * 86400.0)))) AS "recent_weighted_clicks"
                   FROM "click_stats"
                  GROUP BY "click_stats"."nonprofit_id") "c" ON (("c"."nonprofit_id" = "n"."id")))
        )
 SELECT "nonprofit_id",
    "search_appearances",
    "search_clicks",
    "click_through_rate",
        CASE
            WHEN (( SELECT "max"("aggregated_1"."trending_score") AS "max"
               FROM "aggregated" "aggregated_1") > (0)::numeric) THEN ("trending_score" / ( SELECT "max"("aggregated_1"."trending_score") AS "max"
               FROM "aggregated" "aggregated_1"))
            ELSE 0.0
        END AS "trending_score"
   FROM "aggregated"
  WITH NO DATA;


ALTER MATERIALIZED VIEW "public"."nonprofit_popularity" OWNER TO "postgres";


COMMENT ON MATERIALIZED VIEW "public"."nonprofit_popularity" IS 'Internal ranking data. Access via API revoked for security.';



CREATE TABLE IF NOT EXISTS "public"."nonprofit_programs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "status" "text" DEFAULT 'active'::"text",
    "budget" numeric(12,2) DEFAULT 0,
    "beneficiaries_served" integer DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "campaign_id" "uuid",
    "category" "text",
    "location" "text",
    "frequency" "text",
    "start_date" "date",
    "cover_image_url" "text",
    "color" "text",
    "staff_count" integer DEFAULT 0,
    "kpis" "jsonb" DEFAULT '[]'::"jsonb",
    "assigned_staff" "jsonb" DEFAULT '[]'::"jsonb",
    "created_by" "uuid"
);


ALTER TABLE "public"."nonprofit_programs" OWNER TO "postgres";


COMMENT ON COLUMN "public"."nonprofit_programs"."nonprofit_id" IS 'Nonprofit key (TEXT), matching public.nonprofits.id.';



CREATE TABLE IF NOT EXISTS "public"."nonprofit_relationships" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "from_nonprofit_id" "text" NOT NULL,
    "to_nonprofit_id" "text" NOT NULL,
    "relationship_type" "text" DEFAULT 'semantic_neighbor'::"text" NOT NULL,
    "strength" double precision DEFAULT 0.0,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."nonprofit_relationships" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_team" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text",
    "profile_id" "uuid",
    "role" "text" DEFAULT 'staff'::"text",
    "job_title" "text",
    "joined_at" timestamp with time zone DEFAULT "now"(),
    "status" "text" DEFAULT 'active'::"text",
    "department" "text",
    "bio" "text",
    "phone" "text",
    "linkedin_url" "text",
    "is_public" boolean DEFAULT true,
    "order_index" integer DEFAULT 999,
    "capabilities" "text"[] DEFAULT '{}'::"text"[],
    "proposed_position" "text",
    "salary" numeric,
    "operator_role" "text" DEFAULT 'operator'::"text",
    "sms_opt_in" boolean DEFAULT false,
    "alert_preferences" "jsonb" DEFAULT '{"donations": true, "weekly_digest": true, "payment_alerts": true, "grant_deadlines": true, "quiet_hours_end": 8, "quiet_hours_start": 22}'::"jsonb",
    CONSTRAINT "nonprofit_team_operator_role_check" CHECK (("operator_role" = ANY (ARRAY['viewer'::"text", 'operator'::"text", 'approver'::"text", 'admin'::"text", 'owner'::"text"]))),
    CONSTRAINT "nonprofit_team_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'active'::"text", 'inactive'::"text"])))
);


ALTER TABLE "public"."nonprofit_team" OWNER TO "postgres";


COMMENT ON COLUMN "public"."nonprofit_team"."capabilities" IS 'Array of explicit capabilities granted to this user for this organization (e.g. "feature:finance_write", "feature:grants_read").';



CREATE OR REPLACE VIEW "public"."nonprofit_snapshot" WITH ("security_invoker"='true') AS
 SELECT "id" AS "nonprofit_id",
    "name",
    "plan_type",
    COALESCE(( SELECT "sum"("donations"."amount") AS "sum"
           FROM "public"."donations"
          WHERE (("donations"."nonprofit_id" = "n"."id") AND ("donations"."status" = 'completed'::"text"))), (0)::numeric) AS "total_donations",
    COALESCE(( SELECT "count"(*) AS "count"
           FROM "public"."nonprofit_grant_applications"
          WHERE (("nonprofit_grant_applications"."nonprofit_id" = "n"."id") AND ("nonprofit_grant_applications"."status" = 'awarded'::"text"))), (0)::bigint) AS "grants_awarded_count",
    COALESCE(( SELECT "sum"("nonprofit_grant_applications"."amount_awarded") AS "sum"
           FROM "public"."nonprofit_grant_applications"
          WHERE (("nonprofit_grant_applications"."nonprofit_id" = "n"."id") AND ("nonprofit_grant_applications"."status" = 'awarded'::"text"))), (0)::numeric) AS "total_grants_awarded",
    COALESCE(( SELECT "count"(*) AS "count"
           FROM "public"."nonprofit_team"
          WHERE (("nonprofit_team"."nonprofit_id" = "n"."id") AND ("nonprofit_team"."status" = 'active'::"text"))), (0)::bigint) AS "team_size"
   FROM "public"."nonprofits" "n";


ALTER VIEW "public"."nonprofit_snapshot" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_social_outreach" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "platform" "text" NOT NULL,
    "post_type" "text" DEFAULT 'update'::"text",
    "content" "text",
    "scheduled_at" timestamp with time zone,
    "published_at" timestamp with time zone,
    "status" "text" DEFAULT 'draft'::"text",
    "engagement_likes" integer DEFAULT 0,
    "engagement_shares" integer DEFAULT 0,
    "engagement_comments" integer DEFAULT 0,
    "external_url" "text",
    CONSTRAINT "nonprofit_social_outreach_platform_check" CHECK (("platform" = ANY (ARRAY['instagram'::"text", 'twitter'::"text", 'facebook'::"text", 'linkedin'::"text", 'tiktok'::"text", 'other'::"text"]))),
    CONSTRAINT "nonprofit_social_outreach_post_type_check" CHECK (("post_type" = ANY (ARRAY['update'::"text", 'campaign'::"text", 'event'::"text", 'fundraiser'::"text", 'story'::"text"]))),
    CONSTRAINT "nonprofit_social_outreach_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'scheduled'::"text", 'published'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."nonprofit_social_outreach" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_strategy" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "strategy_type" "text" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "target_date" "date",
    "status" "text" DEFAULT 'active'::"text",
    "progress" integer DEFAULT 0,
    "priority" "text" DEFAULT 'medium'::"text",
    CONSTRAINT "nonprofit_strategy_priority_check" CHECK (("priority" = ANY (ARRAY['low'::"text", 'medium'::"text", 'high'::"text", 'critical'::"text"]))),
    CONSTRAINT "nonprofit_strategy_progress_check" CHECK ((("progress" >= 0) AND ("progress" <= 100))),
    CONSTRAINT "nonprofit_strategy_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'active'::"text", 'completed'::"text", 'paused'::"text", 'cancelled'::"text"]))),
    CONSTRAINT "nonprofit_strategy_strategy_type_check" CHECK (("strategy_type" = ANY (ARRAY['goal'::"text", 'initiative'::"text", 'milestone'::"text", 'okr'::"text"])))
);


ALTER TABLE "public"."nonprofit_strategy" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()),
    "username" "text",
    "full_name" "text",
    "avatar_url" "text",
    "website" "text",
    "phone" "text",
    "date_of_birth" "date",
    "causes" "text"[],
    "role" "text" DEFAULT 'client'::"text",
    "job_title" "text",
    "stripe_customer_id" "text",
    "zip_code" "text",
    "donation_range" "text",
    "engagement_styles" "text"[],
    "first_name" "text",
    "last_name" "text",
    "user_type" "text" DEFAULT 'donor'::"text",
    "nonprofit_id" "text",
    "email" "text",
    "preferred_locale" "text" DEFAULT 'en'::"text" NOT NULL,
    "fallback_locales" "text"[] DEFAULT ARRAY['en'::"text"] NOT NULL,
    CONSTRAINT "profiles_fallback_locales_format_check" CHECK ("public"."are_valid_locales"("fallback_locales")),
    CONSTRAINT "profiles_preferred_locale_format_check" CHECK ("public"."is_valid_locale"("preferred_locale")),
    CONSTRAINT "profiles_role_check" CHECK (("role" = ANY (ARRAY['client'::"text", 'community'::"text", 'admin'::"text", 'nonprofit_admin'::"text", 'nonprofit'::"text", 'volunteer'::"text"]))),
    CONSTRAINT "profiles_user_type_check" CHECK (("user_type" = ANY (ARRAY['donor'::"text", 'nonprofit_admin'::"text", 'volunteer'::"text", 'platform_admin'::"text"]))),
    CONSTRAINT "username_length" CHECK (("char_length"("username") >= 3))
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


COMMENT ON COLUMN "public"."profiles"."role" IS 'User role: community (donors/map users), nonprofit_admin (CRM dashboard), admin (platform admin), volunteer';



COMMENT ON COLUMN "public"."profiles"."stripe_customer_id" IS 'Stripe Customer ID for donors to manage saved payment methods and subscription/donation history.';



CREATE OR REPLACE VIEW "public"."nonprofit_team_view" WITH ("security_invoker"='true') AS
 SELECT "nt"."id",
    "nt"."nonprofit_id",
    "nt"."profile_id",
    "nt"."role",
    "nt"."job_title",
    "nt"."department",
    "nt"."bio",
    "nt"."phone",
    "nt"."linkedin_url",
    "nt"."is_public",
    "nt"."order_index",
    "nt"."status",
    "nt"."joined_at",
    "p"."full_name",
    "p"."avatar_url",
    "p"."username"
   FROM ("public"."nonprofit_team" "nt"
     LEFT JOIN "public"."profiles" "p" ON (("nt"."profile_id" = "p"."id")));


ALTER VIEW "public"."nonprofit_team_view" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nonprofit_volunteers" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "email" "text",
    "invited_by" "uuid",
    "allowed_tabs" "text"[] DEFAULT '{}'::"text"[],
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "nonprofit_volunteers_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'active'::"text", 'revoked'::"text", 'requested'::"text"])))
);


ALTER TABLE "public"."nonprofit_volunteers" OWNER TO "postgres";


COMMENT ON TABLE "public"."nonprofit_volunteers" IS 'Volunteer access control: maps users to nonprofits with tab-level scoping. Status: pending (invited), active (accepted), revoked (removed), requested (volunteer initiated from map).';



CREATE TABLE IF NOT EXISTS "public"."nonprofit_webhook_subscriptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "url" "text" NOT NULL,
    "signing_secret" "text" NOT NULL,
    "event_types" "text"[] DEFAULT ARRAY['phil.assistant.run.completed'::"text", 'phil.assistant.run.failed'::"text"] NOT NULL,
    "enabled" boolean DEFAULT true NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);


ALTER TABLE "public"."nonprofit_webhook_subscriptions" OWNER TO "postgres";


COMMENT ON TABLE "public"."nonprofit_webhook_subscriptions" IS 'Outbound webhooks; secret used to sign request bodies.';



CREATE TABLE IF NOT EXISTS "public"."onboarding_leads" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "first_name" "text",
    "last_name" "text",
    "email" "text",
    "job_title" "text",
    "linkedin_url" "text",
    "generic_email_reason" "text",
    "cause_preferences" "text"[],
    "position" "text",
    "other_position" "text",
    "status" "text" DEFAULT 'pending'::"text",
    "claim_id" "uuid",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    "department" "text",
    "attribution_source" "text",
    "attribution_other" "text",
    "attribution_referral" "text",
    "is_org_admin" boolean,
    CONSTRAINT "onboarding_leads_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'completed'::"text", 'converted'::"text", 'abandoned'::"text"])))
);


ALTER TABLE "public"."onboarding_leads" OWNER TO "postgres";


COMMENT ON TABLE "public"."onboarding_leads" IS 'Stores leads captured during the multi-step onboarding flow before full account creation';



CREATE TABLE IF NOT EXISTS "public"."org_capability_routes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "capability_key" "text" NOT NULL,
    "owner_position_id" "text",
    "approver_position_id" "text",
    "escalation_position_id" "text",
    "backup_position_id" "text",
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "org_capability_routes_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'inactive'::"text"])))
);


ALTER TABLE "public"."org_capability_routes" OWNER TO "postgres";


COMMENT ON TABLE "public"."org_capability_routes" IS 'Ownership, approval, and escalation routing for nonprofit capabilities.';



CREATE TABLE IF NOT EXISTS "public"."org_position_assignments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "position_id" "text" NOT NULL,
    "team_member_id" "uuid",
    "profile_id" "uuid",
    "is_primary" boolean DEFAULT true NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "assigned_by" "uuid",
    "assigned_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "ended_at" timestamp with time zone,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    CONSTRAINT "org_position_assignments_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'inactive'::"text", 'acting'::"text"])))
);


ALTER TABLE "public"."org_position_assignments" OWNER TO "postgres";


COMMENT ON TABLE "public"."org_position_assignments" IS 'Current and historical assignments of team members into operational org positions.';



CREATE TABLE IF NOT EXISTS "public"."org_positions" (
    "id" "text" NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "canvas_node_id" "text" NOT NULL,
    "title" "text" DEFAULT 'New Position'::"text" NOT NULL,
    "function_key" "text",
    "seniority_level" "text" DEFAULT 'staff'::"text" NOT NULL,
    "seat_status" "text" DEFAULT 'planned'::"text" NOT NULL,
    "decision_scope" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "capability_keys" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "backup_position_id" "text",
    "approver_position_id" "text",
    "visual_metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "source" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "org_positions_seat_status_check" CHECK (("seat_status" = ANY (ARRAY['filled'::"text", 'vacant'::"text", 'planned'::"text", 'inactive'::"text"])))
);


ALTER TABLE "public"."org_positions" OWNER TO "postgres";


COMMENT ON TABLE "public"."org_positions" IS 'Operational org positions linked to the visual org chart canvas.';



CREATE TABLE IF NOT EXISTS "public"."org_reporting_lines" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "parent_position_id" "text" NOT NULL,
    "child_position_id" "text" NOT NULL,
    "line_type" "text" DEFAULT 'reports_to'::"text" NOT NULL,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "org_reporting_lines_line_type_check" CHECK (("line_type" = ANY (ARRAY['reports_to'::"text", 'supports'::"text", 'advises'::"text"])))
);


ALTER TABLE "public"."org_reporting_lines" OWNER TO "postgres";


COMMENT ON TABLE "public"."org_reporting_lines" IS 'Queryable reporting and support relationships between org positions.';



CREATE OR REPLACE VIEW "public"."outreach_queue" WITH ("security_invoker"='true') AS
 SELECT "id",
    "name",
    "contact_email",
    "contact_phone",
    "outreach_status",
    "outreach_step",
    "next_action_at",
    ("next_action_at" <= "now"()) AS "action_due"
   FROM "public"."nonprofits"
  WHERE (("outreach_status" <> 'closed_won'::"text") AND ("outreach_status" <> 'closed_lost'::"text"))
  ORDER BY "next_action_at" NULLS FIRST;


ALTER VIEW "public"."outreach_queue" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."phil_assistant_runs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "assistant_key" "text" DEFAULT 'phil'::"text" NOT NULL,
    "conversation_id" "uuid",
    "task_id" "text",
    "profile_id" "uuid",
    "capability_key" "text",
    "prompt" "text" NOT NULL,
    "response_preview" "text",
    "primary_capability" "text",
    "supporting_domains" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "intent_classification" "text" DEFAULT 'answer'::"text" NOT NULL,
    "approval_mode" "text" DEFAULT 'answer_only'::"text" NOT NULL,
    "workflow_trace" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "calculation_results" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "memory_promotions" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "missing_data" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "data_sources" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "run_status" "text" DEFAULT 'completed'::"text" NOT NULL,
    "error_message" "text",
    "latency_ms" integer DEFAULT 0 NOT NULL,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "phil_assistant_runs_run_status_check" CHECK (("run_status" = ANY (ARRAY['completed'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."phil_assistant_runs" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."phil_assistant_run_analytics_v1" AS
 SELECT "id",
    "nonprofit_id",
    "assistant_key",
    "run_status",
    "latency_ms",
    ("metadata" ->> 'routingKind'::"text") AS "routing_kind",
    ("metadata" ->> 'resolvedJobId'::"text") AS "resolved_job_id",
    ("metadata" ->> 'policyVersion'::"text") AS "policy_version",
    ("metadata" -> 'llm'::"text") AS "llm",
    (NULLIF(("metadata" ->> 'contextPackVersion'::"text"), ''::"text"))::integer AS "context_pack_version",
    (NULLIF(("metadata" ->> 'operatorPipelineVersion'::"text"), ''::"text"))::integer AS "operator_pipeline_version",
    ("metadata" -> 'phaseSummary'::"text") AS "phase_summary",
    "created_at"
   FROM "public"."phil_assistant_runs";


ALTER VIEW "public"."phil_assistant_run_analytics_v1" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."phil_audit_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "actor_type" "text" NOT NULL,
    "actor_id" "text",
    "action_type" "text" NOT NULL,
    "resource_type" "text" NOT NULL,
    "resource_id" "text",
    "changes" "jsonb",
    "reasoning" "text"
);


ALTER TABLE "public"."phil_audit_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."phil_candid_partner_cache" (
    "cache_key" "text" NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "payload" "jsonb" NOT NULL,
    "expires_at" timestamp with time zone NOT NULL
);


ALTER TABLE "public"."phil_candid_partner_cache" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."phil_circuit_breakers" (
    "breaker_key" "text" NOT NULL,
    "state" "text" DEFAULT 'closed'::"text" NOT NULL,
    "failure_count" integer DEFAULT 0 NOT NULL,
    "failure_window_started_at" timestamp with time zone,
    "opened_at" timestamp with time zone,
    "cooldown_until" timestamp with time zone,
    "last_failure_at" timestamp with time zone,
    "last_error_code" "text",
    "half_open_probe_count" integer DEFAULT 0 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "phil_circuit_breakers_state_check" CHECK (("state" = ANY (ARRAY['closed'::"text", 'open'::"text", 'half_open'::"text"])))
);


ALTER TABLE "public"."phil_circuit_breakers" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."phil_context_assets" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "assistant_key" "text" NOT NULL,
    "task_id" "text",
    "uploaded_by" "uuid",
    "storage_bucket" "text" DEFAULT 'nonprofit-assets'::"text" NOT NULL,
    "storage_path" "text" NOT NULL,
    "public_url" "text",
    "file_name" "text" NOT NULL,
    "mime_type" "text",
    "file_kind" "text" DEFAULT 'document'::"text" NOT NULL,
    "status" "text" DEFAULT 'uploaded'::"text" NOT NULL,
    "domain_tags" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "summary" "text",
    "structured_context" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "phil_context_assets_file_kind_check" CHECK (("file_kind" = ANY (ARRAY['pdf'::"text", 'image'::"text", 'document'::"text", 'spreadsheet'::"text", 'text'::"text", 'other'::"text"]))),
    CONSTRAINT "phil_context_assets_status_check" CHECK (("status" = ANY (ARRAY['uploaded'::"text", 'processing'::"text", 'indexed'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."phil_context_assets" OWNER TO "postgres";


COMMENT ON TABLE "public"."phil_context_assets" IS 'Reusable file context uploaded into Phil for assistant retrieval and citation.';



CREATE TABLE IF NOT EXISTS "public"."phil_conversations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "user_id" "uuid",
    "session_title" "text",
    "messages" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "status" "text" DEFAULT 'active'::"text",
    "assistant_key" "text" DEFAULT 'phil'::"text",
    "current_task_id" "text",
    "working_summary" "jsonb" DEFAULT '{}'::"jsonb",
    "mode_key" "text" DEFAULT 'phil'::"text",
    "last_job_status" "text",
    "branched_from_conversation_id" "uuid",
    "branched_from_message_index" integer,
    "branch_label" "text",
    "archived_at" timestamp with time zone,
    "pinned_at" timestamp with time zone,
    "workspace_label" "text",
    "shared_with_org_at" timestamp with time zone
);


ALTER TABLE "public"."phil_conversations" OWNER TO "postgres";


COMMENT ON COLUMN "public"."phil_conversations"."workspace_label" IS 'User-defined workspace bucket for sidebar grouping (e.g. campaign or event name).';



COMMENT ON COLUMN "public"."phil_conversations"."shared_with_org_at" IS 'When set, other nonprofit users with feature:phil_ai may SELECT this row (read-only; UPDATE/DELETE still owner-only).';



CREATE TABLE IF NOT EXISTS "public"."phil_feedback" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "profile_id" "uuid",
    "assistant_run_id" "uuid",
    "conversation_id" "uuid",
    "message_id" "text",
    "rating" smallint DEFAULT 0 NOT NULL,
    "tag" "text",
    "note" "text",
    "edit_applied_text" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "phil_feedback_linkage_present" CHECK ((("assistant_run_id" IS NOT NULL) OR ("conversation_id" IS NOT NULL) OR ("message_id" IS NOT NULL))),
    CONSTRAINT "phil_feedback_rating_check" CHECK (("rating" = ANY (ARRAY['-1'::integer, 0, 1]))),
    CONSTRAINT "phil_feedback_tag_check" CHECK ((("tag" IS NULL) OR ("tag" = ANY (ARRAY['tone'::"text", 'correctness'::"text", 'hallucination'::"text", 'action_ok'::"text", 'safety'::"text", 'other'::"text"]))))
);


ALTER TABLE "public"."phil_feedback" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."phil_governance_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "assistant_key" "text" DEFAULT 'phil'::"text" NOT NULL,
    "actor_id" "uuid",
    "actor_team_member_id" "uuid",
    "actor_role" "text",
    "action_name" "text" NOT NULL,
    "target_type" "text" NOT NULL,
    "target_id" "text" NOT NULL,
    "runtime_version" "text",
    "route_snapshot" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "payload" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);


ALTER TABLE "public"."phil_governance_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."phil_interactions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "nonprofit_id" "text",
    "user_id" "uuid",
    "message" "text" NOT NULL,
    "response" "text" NOT NULL,
    "context_type" "text" DEFAULT 'general'::"text",
    "grant_id" "uuid",
    "campaign_id" "uuid",
    "section_id" "text",
    "response_time_ms" integer,
    "helpful_rating" integer,
    "user_feedback" "text",
    CONSTRAINT "phil_interactions_context_type_check" CHECK (("context_type" = ANY (ARRAY['general'::"text", 'grant_writing'::"text", 'strategy'::"text", 'impact'::"text", 'fundraising'::"text"]))),
    CONSTRAINT "phil_interactions_helpful_rating_check" CHECK ((("helpful_rating" >= 1) AND ("helpful_rating" <= 5)))
);


ALTER TABLE "public"."phil_interactions" OWNER TO "postgres";


COMMENT ON TABLE "public"."phil_interactions" IS 'Logs all conversations with Phil AI assistant for analytics and improvement';



CREATE TABLE IF NOT EXISTS "public"."phil_jobs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "job_type" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "payload" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "result" "jsonb",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "phil_jobs_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'processing'::"text", 'completed'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."phil_jobs" OWNER TO "postgres";


COMMENT ON TABLE "public"."phil_jobs" IS 'Server-orchestrated Phil jobs (LLM / imports); clients INSERT and listen on Realtime; phil-job-runner writes result.';



CREATE TABLE IF NOT EXISTS "public"."phil_long_term_memory" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "topic" "text" NOT NULL,
    "content" "text" NOT NULL,
    "source_conversation_ids" "uuid"[]
);


ALTER TABLE "public"."phil_long_term_memory" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."phil_member_contexts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "profile_id" "uuid" NOT NULL,
    "team_member_id" "uuid",
    "role_summary" "text",
    "responsibilities" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "typical_tasks" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "support_preferences" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "interaction_summary" "text",
    "last_daily_greeting_on" "date",
    "last_greeting_variant_key" "text",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);


ALTER TABLE "public"."phil_member_contexts" OWNER TO "postgres";


COMMENT ON TABLE "public"."phil_member_contexts" IS 'Nonprofit-specific user overlay for Phil, including role context and greeting cadence.';



CREATE TABLE IF NOT EXISTS "public"."phil_memory_entries" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "assistant_key" "text",
    "conversation_id" "uuid",
    "task_id" "text",
    "memory_type" "text" NOT NULL,
    "scope" "text" NOT NULL,
    "status" "text" DEFAULT 'candidate'::"text" NOT NULL,
    "content" "text" NOT NULL,
    "structured_payload" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "confidence" numeric(4,2) DEFAULT 0.50 NOT NULL,
    "pinned" boolean DEFAULT false NOT NULL,
    "source_refs" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "approved_by" "uuid",
    "supersedes_id" "uuid",
    "expires_at" timestamp with time zone,
    "last_accessed_at" timestamp with time zone,
    "access_count" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "profile_id" "uuid",
    "team_member_id" "uuid",
    "visibility" "text" DEFAULT 'team'::"text" NOT NULL,
    "domain_tags" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "source_asset_id" "uuid",
    "fingerprint" "text" GENERATED ALWAYS AS ("lower"("btrim"("regexp_replace"("content", '\s+'::"text", ' '::"text", 'g'::"text")))) STORED,
    "entity_version" bigint DEFAULT 1 NOT NULL,
    CONSTRAINT "phil_memory_entries_memory_type_check" CHECK (("memory_type" = ANY (ARRAY['short_term'::"text", 'working'::"text", 'episodic'::"text", 'semantic'::"text", 'procedural'::"text", 'org'::"text"]))),
    CONSTRAINT "phil_memory_entries_scope_check" CHECK (("scope" = ANY (ARRAY['assistant'::"text", 'nonprofit'::"text", 'user'::"text", 'task'::"text"]))),
    CONSTRAINT "phil_memory_entries_status_check" CHECK (("status" = ANY (ARRAY['candidate'::"text", 'active'::"text", 'approved'::"text", 'forgotten'::"text", 'superseded'::"text"]))),
    CONSTRAINT "phil_memory_entries_visibility_check" CHECK (("visibility" = ANY (ARRAY['private'::"text", 'team'::"text", 'admins'::"text"])))
);


ALTER TABLE "public"."phil_memory_entries" OWNER TO "postgres";


COMMENT ON TABLE "public"."phil_memory_entries" IS 'Canonical layered memory entries for Phil and all tab assistants.';



CREATE TABLE IF NOT EXISTS "public"."phil_online_grades" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "assistant_run_id" "uuid" NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "skill_key" "text",
    "grader_model" "text" NOT NULL,
    "criteria_hash" "text" NOT NULL,
    "criteria_scores" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "overall" numeric(4,3) NOT NULL,
    "passed" boolean NOT NULL,
    "notes" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "phil_online_grades_overall_check" CHECK ((("overall" >= (0)::numeric) AND ("overall" <= (1)::numeric)))
);


ALTER TABLE "public"."phil_online_grades" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."phil_phase_artifacts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "run_id" "uuid" NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "conversation_id" "uuid",
    "task_id" "text",
    "profile_id" "uuid",
    "phase" "text" NOT NULL,
    "schema_version" integer DEFAULT 1 NOT NULL,
    "parent_artifact_id" "uuid",
    "supersedes_artifact_id" "uuid",
    "payload" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "sources" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "model_confidence" numeric(4,3) DEFAULT 0 NOT NULL,
    "heuristic_score" numeric(4,3) DEFAULT 0 NOT NULL,
    "confidence" numeric(4,3) DEFAULT 0 NOT NULL,
    "contract_passed" boolean DEFAULT false NOT NULL,
    "contract_reject_reasons" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "breaker_key" "text",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "phil_phase_artifacts_phase_check" CHECK (("phase" = ANY (ARRAY['understand'::"text", 'plan'::"text", 'materialize'::"text"])))
);


ALTER TABLE "public"."phil_phase_artifacts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."phil_preferences" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "profile_id" "uuid",
    "assistant_run_id" "uuid",
    "conversation_id" "uuid",
    "skill_key" "text",
    "context_hash" "text" NOT NULL,
    "prompt" "text" NOT NULL,
    "chosen" "text" NOT NULL,
    "rejected" "text" NOT NULL,
    "chosen_metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "rejected_metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "source" "text" NOT NULL,
    "grade" numeric(4,3),
    "notes" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "phil_preferences_grade_check" CHECK ((("grade" IS NULL) OR (("grade" >= (0)::numeric) AND ("grade" <= (1)::numeric)))),
    CONSTRAINT "phil_preferences_linkage_present" CHECK ((("assistant_run_id" IS NOT NULL) OR ("conversation_id" IS NOT NULL) OR ("context_hash" IS NOT NULL))),
    CONSTRAINT "phil_preferences_source_check" CHECK (("source" = ANY (ARRAY['human_edit'::"text", 'retry_rewind'::"text", 'critic_pick_of_N'::"text", 'seed'::"text"])))
);


ALTER TABLE "public"."phil_preferences" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."phil_tasks" (
    "id" "text" DEFAULT ("gen_random_uuid"())::"text" NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "conversation_id" "uuid",
    "profile_id" "uuid",
    "assistant_key" "text" NOT NULL,
    "capability_key" "text",
    "title" "text" DEFAULT 'Active task'::"text" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "goal" "text",
    "latest_summary" "text",
    "draft_state" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "phil_tasks_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'draft'::"text", 'pending_approval'::"text", 'approved'::"text", 'executing'::"text", 'executed'::"text", 'completed'::"text", 'rejected'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."phil_tasks" OWNER TO "postgres";


COMMENT ON TABLE "public"."phil_tasks" IS 'Canonical task state for each Phil conversation and assistant tab.';



CREATE TABLE IF NOT EXISTS "public"."phil_token_meter_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "phil_assistant_run_id" "uuid" NOT NULL,
    "profile_id" "uuid",
    "entry_kind" "text" DEFAULT 'meter_run'::"text" NOT NULL,
    "billing_period_utc" "date" NOT NULL,
    "raw_prompt_tokens" integer DEFAULT 0 NOT NULL,
    "raw_completion_tokens" integer DEFAULT 0 NOT NULL,
    "raw_total_tokens" integer DEFAULT 0 NOT NULL,
    "weight_multiplier" numeric(12,6) DEFAULT 1 NOT NULL,
    "weighted_total_tokens" numeric(20,6) DEFAULT 0 NOT NULL,
    "billable_overage_weighted" numeric(20,6) DEFAULT 0 NOT NULL,
    "overage_rate_usd_per_million" numeric(14,6),
    "metering_version" "text" DEFAULT 'v1'::"text" NOT NULL,
    "routing_tier" "text",
    "routing_path_kind" "text",
    "model_id" "text",
    "assistant_run_status" "text" DEFAULT 'completed'::"text" NOT NULL,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "phil_token_meter_events_assistant_run_status_check" CHECK (("assistant_run_status" = ANY (ARRAY['completed'::"text", 'failed'::"text"]))),
    CONSTRAINT "phil_token_meter_events_entry_kind_check" CHECK (("entry_kind" = ANY (ARRAY['meter_run'::"text", 'overage_accrual'::"text", 'credit_adjustment'::"text", 'reversal'::"text"])))
);


ALTER TABLE "public"."phil_token_meter_events" OWNER TO "postgres";


COMMENT ON TABLE "public"."phil_token_meter_events" IS 'Per-run token metering for governance UI and future overage billing; billable_overage_weighted reserved for policy-driven accrual.';



CREATE OR REPLACE VIEW "public"."phil_token_meter_monthly_v1" AS
 SELECT "nonprofit_id",
    "billing_period_utc",
    ("sum"("weighted_total_tokens"))::numeric(24,6) AS "weighted_total_tokens",
    "sum"("raw_total_tokens") AS "raw_total_tokens",
    ("sum"("billable_overage_weighted"))::numeric(24,6) AS "billable_overage_weighted",
    "count"(*) AS "metered_run_count"
   FROM "public"."phil_token_meter_events"
  WHERE ("entry_kind" = 'meter_run'::"text")
  GROUP BY "nonprofit_id", "billing_period_utc";


ALTER VIEW "public"."phil_token_meter_monthly_v1" OWNER TO "postgres";


COMMENT ON VIEW "public"."phil_token_meter_monthly_v1" IS 'Monthly rollup of weighted tokens per nonprofit (UTC calendar month).';



CREATE TABLE IF NOT EXISTS "public"."phil_user_profiles" (
    "profile_id" "uuid" NOT NULL,
    "display_name" "text",
    "communication_preferences" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "tone_profile" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "response_shape" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "accessibility_prefs" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "interaction_summary" "text",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);


ALTER TABLE "public"."phil_user_profiles" OWNER TO "postgres";


COMMENT ON TABLE "public"."phil_user_profiles" IS 'Account-wide user understanding for Phil, including tone and response preferences.';



CREATE TABLE IF NOT EXISTS "public"."phil_work_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "assistant_key" "text" NOT NULL,
    "conversation_id" "uuid",
    "task_id" "text",
    "capability_key" "text",
    "title" "text" NOT NULL,
    "description" "text",
    "status" "text" DEFAULT 'pending_approval'::"text" NOT NULL,
    "priority" "text" DEFAULT 'normal'::"text" NOT NULL,
    "draft_action" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "approval_route" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "trace" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "requested_by" "uuid",
    "assigned_to" "uuid",
    "approved_by" "uuid",
    "approved_at" timestamp with time zone,
    "executed_at" timestamp with time zone,
    "rejected_at" timestamp with time zone,
    "resolution_note" "text",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "entity_version" bigint DEFAULT 1 NOT NULL,
    CONSTRAINT "phil_work_items_priority_check" CHECK (("priority" = ANY (ARRAY['low'::"text", 'normal'::"text", 'high'::"text", 'urgent'::"text"]))),
    CONSTRAINT "phil_work_items_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'pending_approval'::"text", 'approved'::"text", 'executing'::"text", 'executed'::"text", 'rejected'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."phil_work_items" OWNER TO "postgres";


COMMENT ON TABLE "public"."phil_work_items" IS 'Approval-gated assistant draft actions and routed operational work items.';



CREATE TABLE IF NOT EXISTS "public"."phil_workflow_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "profile_id" "uuid",
    "conversation_id" "uuid",
    "prompt_hash" "text" NOT NULL,
    "prompt_excerpt" "text" NOT NULL,
    "suggested_label" "text",
    "status" "text" DEFAULT 'new'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "phil_workflow_requests_status_check" CHECK (("status" = ANY (ARRAY['new'::"text", 'reviewed'::"text", 'closed'::"text"])))
);


ALTER TABLE "public"."phil_workflow_requests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."plaid_accounts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "plaid_connection_id" "uuid" NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "account_id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "official_name" "text",
    "type" "text",
    "subtype" "text",
    "mask" "text",
    "balance_available" numeric(15,2),
    "balance_current" numeric(15,2),
    "balance_limit" numeric(15,2),
    "iso_currency_code" "text" DEFAULT 'USD'::"text",
    "is_hidden" boolean DEFAULT false,
    "display_order" integer DEFAULT 0,
    "last_balance_update" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."plaid_accounts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."plaid_connections" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "access_token" "text" NOT NULL,
    "item_id" "text" NOT NULL,
    "institution_id" "text",
    "institution_name" "text",
    "status" "text" DEFAULT 'active'::"text",
    "error_code" "text",
    "error_message" "text",
    "consent_expiration" timestamp with time zone,
    "last_sync_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "sync_cursor" "text",
    "transactions_last_synced_at" timestamp with time zone
);


ALTER TABLE "public"."plaid_connections" OWNER TO "postgres";


COMMENT ON COLUMN "public"."plaid_connections"."sync_cursor" IS 'Plaid /transactions/sync cursor for incremental fetching';



COMMENT ON COLUMN "public"."plaid_connections"."transactions_last_synced_at" IS 'Last time transactions were successfully synced from this connection';



CREATE TABLE IF NOT EXISTS "public"."platform_revenue" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "ticket_id" "uuid",
    "event_id" "uuid",
    "nonprofit_id" "text",
    "revenue_type" "text" DEFAULT 'ticket_fee'::"text",
    "amount" numeric(10,2) NOT NULL,
    "stripe_transfer_id" "text",
    "settled" boolean DEFAULT false,
    "settled_at" timestamp with time zone,
    CONSTRAINT "platform_revenue_revenue_type_check" CHECK (("revenue_type" = ANY (ARRAY['ticket_fee'::"text", 'subscription'::"text", 'premium_feature'::"text"])))
);


ALTER TABLE "public"."platform_revenue" OWNER TO "postgres";


COMMENT ON TABLE "public"."platform_revenue" IS 'Tracks all platform revenue for accounting and dashboards.';



CREATE OR REPLACE VIEW "public"."platform_revenue_summary" WITH ("security_invoker"='true') AS
 SELECT "date_trunc"('month'::"text", "created_at") AS "month",
    "count"(*) AS "ticket_count",
    "sum"("platform_fee") AS "total_platform_revenue",
    "sum"("nonprofit_payout") AS "total_nonprofit_payouts"
   FROM "public"."event_tickets"
  WHERE ("payment_status" = 'completed'::"text")
  GROUP BY ("date_trunc"('month'::"text", "created_at"));


ALTER VIEW "public"."platform_revenue_summary" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."profiles_public" WITH ("security_invoker"='true') AS
 SELECT "id",
    "full_name",
    "first_name",
    "avatar_url",
    "role"
   FROM "public"."profiles";


ALTER VIEW "public"."profiles_public" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."protocol_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "nonprofit_id" "text",
    "profile_id" "uuid",
    "title" "text" NOT NULL,
    "description" "text",
    "status" "text" DEFAULT 'new'::"text",
    "priority" "text" DEFAULT 'normal'::"text",
    CONSTRAINT "protocol_requests_priority_check" CHECK (("priority" = ANY (ARRAY['low'::"text", 'normal'::"text", 'high'::"text", 'urgent'::"text"]))),
    CONSTRAINT "protocol_requests_status_check" CHECK (("status" = ANY (ARRAY['new'::"text", 'reviewing'::"text", 'planned'::"text", 'in_progress'::"text", 'completed'::"text", 'declined'::"text"])))
);


ALTER TABLE "public"."protocol_requests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."qb_connections" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "realm_id" "text" NOT NULL,
    "company_name" "text",
    "access_token" "text" NOT NULL,
    "refresh_token" "text" NOT NULL,
    "token_expires_at" timestamp with time zone NOT NULL,
    "environment" "text" DEFAULT 'sandbox'::"text",
    "is_active" boolean DEFAULT true,
    "last_synced_at" timestamp with time zone,
    "sync_error" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "created_by" "uuid"
);


ALTER TABLE "public"."qb_connections" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."rate_limit_usage" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "identifier" "text" NOT NULL,
    "endpoint" "text" NOT NULL,
    "request_count" integer DEFAULT 1,
    "window_start" timestamp with time zone DEFAULT "now"(),
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."rate_limit_usage" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."recurring_expenses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "amount" integer DEFAULT 0 NOT NULL,
    "frequency" "text" DEFAULT 'monthly'::"text",
    "category" "text" DEFAULT 'rent'::"text",
    "due_day" integer DEFAULT 1,
    "notes" "text",
    "status" "text" DEFAULT 'active'::"text",
    "next_due" "date",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "business_unit" "text" DEFAULT 'platform'::"text",
    CONSTRAINT "recurring_expenses_business_unit_check" CHECK (("business_unit" = ANY (ARRAY['video'::"text", 'platform'::"text", 'general'::"text"])))
);


ALTER TABLE "public"."recurring_expenses" OWNER TO "postgres";


COMMENT ON TABLE "public"."recurring_expenses" IS 'Recurring overhead: rent, utilities, insurance, subscriptions. Amounts in cents.';



CREATE TABLE IF NOT EXISTS "public"."recurring_giving_series" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "connector_id" "uuid",
    "crm_contact_id" "uuid",
    "external_id" "text",
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "amount" numeric(12,2),
    "currency" "text" DEFAULT 'usd'::"text",
    "frequency" "text",
    "interval_count" integer DEFAULT 1,
    "start_date" "date",
    "end_date" "date",
    "source_updated_at" timestamp with time zone,
    "mapping_version" "text" DEFAULT 'canonical-v1'::"text" NOT NULL,
    "last_sync_run_id" "uuid",
    "raw_data" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."recurring_giving_series" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."retention_policies" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "plan_type" "text" NOT NULL,
    "data_type" "text" NOT NULL,
    "retention_days" integer NOT NULL,
    "max_storage_mb" integer,
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."retention_policies" OWNER TO "postgres";


COMMENT ON TABLE "public"."retention_policies" IS 'Configurable per-tier data retention policies. Controls how long different data types
are kept for free, pro, and enterprise plans.';



CREATE TABLE IF NOT EXISTS "public"."saved_nonprofits" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "profile_id" "uuid" NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "saved_at" timestamp with time zone DEFAULT "now"(),
    "notes" "text"
);


ALTER TABLE "public"."saved_nonprofits" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."sf_connections" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "instance_url" "text" NOT NULL,
    "org_id" "text" NOT NULL,
    "org_name" "text",
    "access_token" "text" NOT NULL,
    "refresh_token" "text" NOT NULL,
    "token_expires_at" timestamp with time zone NOT NULL,
    "environment" "text" DEFAULT 'production'::"text",
    "is_active" boolean DEFAULT true,
    "api_version" "text" DEFAULT 'v60.0'::"text",
    "last_synced_at" timestamp with time zone,
    "sync_error" "text",
    "sync_contacts" boolean DEFAULT true,
    "sync_opportunities" boolean DEFAULT true,
    "sync_campaigns" boolean DEFAULT true,
    "total_contacts_synced" integer DEFAULT 0,
    "total_donations_synced" integer DEFAULT 0,
    "total_campaigns_synced" integer DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "created_by" "uuid"
);


ALTER TABLE "public"."sf_connections" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."sms_alert_log" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "phone" "text" NOT NULL,
    "channel" "text" DEFAULT 'sms'::"text" NOT NULL,
    "alert_type" "text" NOT NULL,
    "message_body" "text" NOT NULL,
    "sent_at" timestamp with time zone DEFAULT "now"(),
    "delivered" boolean,
    "error" "text",
    CONSTRAINT "sms_alert_log_alert_type_check" CHECK (("alert_type" = ANY (ARRAY['donation_received'::"text", 'grant_deadline'::"text", 'weekly_digest'::"text", 'payment_failed'::"text", 'milestone'::"text", 'system'::"text"])))
);


ALTER TABLE "public"."sms_alert_log" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."sms_conversations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "profile_id" "uuid",
    "phone" "text" NOT NULL,
    "channel" "text" DEFAULT 'sms'::"text" NOT NULL,
    "messages" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "message_count" integer DEFAULT 0 NOT NULL,
    "last_message_at" timestamp with time zone DEFAULT "now"(),
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "sms_conversations_channel_check" CHECK (("channel" = ANY (ARRAY['sms'::"text", 'whatsapp'::"text"])))
);


ALTER TABLE "public"."sms_conversations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."social_connections" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "connected_by" "uuid",
    "platform" "text" NOT NULL,
    "platform_user_id" "text",
    "platform_username" "text",
    "platform_display_name" "text",
    "platform_avatar_url" "text",
    "access_token" "text",
    "refresh_token" "text",
    "token_expires_at" timestamp with time zone,
    "scopes" "text"[] DEFAULT '{}'::"text"[],
    "page_id" "text",
    "page_name" "text",
    "is_active" boolean DEFAULT true,
    "connection_status" "text" DEFAULT 'pending'::"text",
    "last_posted_at" timestamp with time zone,
    "last_error" "text",
    "connected_at" timestamp with time zone DEFAULT "now"(),
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "social_connections_connection_status_check" CHECK (("connection_status" = ANY (ARRAY['pending'::"text", 'connected'::"text", 'expired'::"text", 'revoked'::"text", 'error'::"text"]))),
    CONSTRAINT "social_connections_platform_check" CHECK (("platform" = ANY (ARRAY['instagram'::"text", 'facebook'::"text", 'twitter'::"text", 'linkedin'::"text", 'tiktok'::"text", 'youtube'::"text", 'threads'::"text"])))
);


ALTER TABLE "public"."social_connections" OWNER TO "postgres";


COMMENT ON TABLE "public"."social_connections" IS 'OAuth connections to social media platforms for nonprofits. Stores tokens for posting on their behalf.';



CREATE TABLE IF NOT EXISTS "public"."social_indicators" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "fips" "text" NOT NULL,
    "indicator" "text" NOT NULL,
    "value" double precision NOT NULL,
    "period" "text" NOT NULL,
    "year" integer NOT NULL,
    "month" integer,
    "source" "text" DEFAULT 'BLS_LAUS'::"text" NOT NULL,
    "fetched_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."social_indicators" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."social_indicators_latest" WITH ("security_invoker"='true') AS
 SELECT DISTINCT ON ("si"."fips", "si"."indicator") "si"."fips",
    "si"."indicator",
    "si"."value",
    "si"."period",
    "si"."year",
    "si"."month",
    "si"."source",
    "si"."fetched_at",
    "cc"."latitude",
    "cc"."longitude",
    "cc"."county_name",
    "cc"."state_name",
    "cc"."population"
   FROM ("public"."social_indicators" "si"
     JOIN "public"."county_centroids" "cc" ON (("si"."fips" = "cc"."fips")))
  ORDER BY "si"."fips", "si"."indicator", "si"."year" DESC, "si"."month" DESC NULLS LAST;


ALTER VIEW "public"."social_indicators_latest" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."social_post_drafts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "created_by" "uuid",
    "platform" "text" NOT NULL,
    "content" "text" NOT NULL,
    "media_urls" "text"[] DEFAULT '{}'::"text"[],
    "hashtags" "text"[] DEFAULT '{}'::"text"[],
    "status" "text" DEFAULT 'draft'::"text",
    "scheduled_for" timestamp with time zone,
    "posted_at" timestamp with time zone,
    "source" "text" DEFAULT 'manual'::"text",
    "source_context" "jsonb" DEFAULT '{}'::"jsonb",
    "platform_post_id" "text",
    "platform_response" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "social_post_drafts_platform_check" CHECK (("platform" = ANY (ARRAY['instagram'::"text", 'facebook'::"text", 'twitter'::"text", 'linkedin'::"text", 'tiktok'::"text", 'youtube'::"text", 'threads'::"text", 'all'::"text"]))),
    CONSTRAINT "social_post_drafts_source_check" CHECK (("source" = ANY (ARRAY['manual'::"text", 'phil_storyteller'::"text", 'campaign_auto'::"text", 'event_auto'::"text", 'impact_auto'::"text"]))),
    CONSTRAINT "social_post_drafts_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'approved'::"text", 'scheduled'::"text", 'posted'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."social_post_drafts" OWNER TO "postgres";


COMMENT ON TABLE "public"."social_post_drafts" IS 'Queued social media posts — generated by Phil AI or created manually. Can be approved, scheduled, and posted.';



CREATE TABLE IF NOT EXISTS "public"."stripe_webhook_events" (
    "event_id" "text" NOT NULL,
    "event_type" "text" NOT NULL,
    "processed_at" timestamp with time zone DEFAULT "now"(),
    "payload" "jsonb"
);


ALTER TABLE "public"."stripe_webhook_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."team_assignments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "profile_id" "uuid" NOT NULL,
    "program_id" "uuid",
    "event_id" "uuid",
    "campaign_id" "uuid",
    "grant_application_id" "uuid",
    "role" "text" DEFAULT 'member'::"text",
    "status" "text" DEFAULT 'active'::"text",
    "hours_allocated" numeric(6,1),
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "chk_assignment_target" CHECK ((((((("program_id" IS NOT NULL))::integer + (("event_id" IS NOT NULL))::integer) + (("campaign_id" IS NOT NULL))::integer) + (("grant_application_id" IS NOT NULL))::integer) = 1)),
    CONSTRAINT "team_assignments_role_check" CHECK (("role" = ANY (ARRAY['lead'::"text", 'member'::"text", 'volunteer'::"text", 'coordinator'::"text", 'advisor'::"text"]))),
    CONSTRAINT "team_assignments_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'completed'::"text", 'removed'::"text"])))
);


ALTER TABLE "public"."team_assignments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."team_channel_reads" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "channel_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "last_read_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."team_channel_reads" OWNER TO "postgres";


COMMENT ON TABLE "public"."team_channel_reads" IS 'Per-user read receipt tracking for unread badges';



CREATE TABLE IF NOT EXISTS "public"."team_channels" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text" DEFAULT ''::"text",
    "created_by" "uuid",
    "is_default" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "is_dm" boolean DEFAULT false,
    "dm_members" "uuid"[] DEFAULT '{}'::"uuid"[]
);


ALTER TABLE "public"."team_channels" OWNER TO "postgres";


COMMENT ON TABLE "public"."team_channels" IS 'Chat channels scoped per nonprofit organization';



CREATE TABLE IF NOT EXISTS "public"."team_messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "channel_id" "uuid" NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "content" "text" NOT NULL,
    "is_system" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "file_metadata" "jsonb"
);


ALTER TABLE "public"."team_messages" OWNER TO "postgres";


COMMENT ON TABLE "public"."team_messages" IS 'Real-time messages within team channels';



CREATE TABLE IF NOT EXISTS "public"."translation_jobs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text",
    "entity_type" "text" NOT NULL,
    "entity_id" "text",
    "source_locale" "text" DEFAULT 'en'::"text" NOT NULL,
    "target_locale" "text" NOT NULL,
    "status" "text" DEFAULT 'queued'::"text" NOT NULL,
    "payload" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "translated_payload" "jsonb",
    "requested_by" "uuid",
    "error_message" "text",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "completed_at" timestamp with time zone,
    CONSTRAINT "translation_jobs_source_locale_format_check" CHECK ("public"."is_valid_locale"("source_locale")),
    CONSTRAINT "translation_jobs_status_check" CHECK (("status" = ANY (ARRAY['queued'::"text", 'processing'::"text", 'completed'::"text", 'failed'::"text", 'cancelled'::"text"]))),
    CONSTRAINT "translation_jobs_target_locale_format_check" CHECK ("public"."is_valid_locale"("target_locale"))
);


ALTER TABLE "public"."translation_jobs" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."user_stats" WITH ("security_invoker"='true') AS
 SELECT "count"(*) AS "total_users"
   FROM "public"."profiles";


ALTER VIEW "public"."user_stats" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."vendor_invoices" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "vendor_id" "uuid" NOT NULL,
    "invoice_number" "text",
    "description" "text",
    "amount" integer DEFAULT 0 NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "due_date" "date",
    "paid_date" "date",
    "expense_category" "text" DEFAULT 'program_services'::"text",
    "fund_id" "uuid",
    "grant_id" "uuid",
    "notes" "text",
    "attachment_url" "text",
    "approved_by" "uuid",
    "approved_at" timestamp with time zone,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "business_unit" "text" DEFAULT 'platform'::"text",
    CONSTRAINT "vendor_invoices_business_unit_check" CHECK (("business_unit" = ANY (ARRAY['video'::"text", 'platform'::"text", 'general'::"text"])))
);


ALTER TABLE "public"."vendor_invoices" OWNER TO "postgres";


COMMENT ON TABLE "public"."vendor_invoices" IS 'Invoice lifecycle tracking: draft → pending → approved → paid. Amounts in cents.';



CREATE TABLE IF NOT EXISTS "public"."vendors" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "category" "text" DEFAULT 'other'::"text" NOT NULL,
    "contact_name" "text",
    "contact_email" "text",
    "contact_phone" "text",
    "payment_terms" "text" DEFAULT 'net_30'::"text",
    "w9_status" "text" DEFAULT 'not_requested'::"text",
    "notes" "text",
    "is_active" boolean DEFAULT true,
    "total_spent" integer DEFAULT 0,
    "invoice_count" integer DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."vendors" OWNER TO "postgres";


COMMENT ON TABLE "public"."vendors" IS 'Vendor directory for nonprofits. Service providers, contractors, suppliers.';



CREATE TABLE IF NOT EXISTS "public"."volunteer_engagements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "profile_id" "uuid" NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "status" "text" DEFAULT 'interested'::"text",
    "notes" "text",
    CONSTRAINT "volunteer_engagements_status_check" CHECK (("status" = ANY (ARRAY['interested'::"text", 'applied'::"text", 'active'::"text", 'inactive'::"text"])))
);


ALTER TABLE "public"."volunteer_engagements" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."volunteer_hours" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "profile_id" "uuid" NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "hours" double precision NOT NULL,
    "date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "description" "text",
    "status" "text" DEFAULT 'pending'::"text",
    "verified_by" "uuid",
    "verified_at" timestamp with time zone,
    CONSTRAINT "volunteer_hours_hours_check" CHECK (("hours" > (0)::double precision)),
    CONSTRAINT "volunteer_hours_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'approved'::"text", 'rejected'::"text"])))
);


ALTER TABLE "public"."volunteer_hours" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."volunteer_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "profile_id" "uuid",
    "hours" numeric(5,2) NOT NULL,
    "activity_date" "date" NOT NULL,
    "description" "text",
    "status" "text" DEFAULT 'pending'::"text",
    "verified_by" "uuid",
    "verified_at" timestamp with time zone,
    CONSTRAINT "volunteer_logs_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'verified'::"text", 'rejected'::"text"])))
);


ALTER TABLE "public"."volunteer_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."volunteer_opportunities" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "category" "text" DEFAULT 'general'::"text",
    "icon" "text" DEFAULT '🤝'::"text",
    "location" "text",
    "address" "text",
    "city" "text",
    "state" "text",
    "zip" "text",
    "is_virtual" boolean DEFAULT false,
    "start_date" timestamp with time zone,
    "end_date" timestamp with time zone,
    "recurrence" "text" DEFAULT 'one_time'::"text",
    "recurrence_details" "jsonb" DEFAULT '{}'::"jsonb",
    "volunteers_needed" integer DEFAULT 1,
    "volunteers_filled" integer DEFAULT 0,
    "skills_needed" "text"[] DEFAULT '{}'::"text"[],
    "requirements" "text",
    "status" "text" DEFAULT 'active'::"text",
    "contact_name" "text",
    "contact_email" "text",
    "social_share_url" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "latitude" double precision,
    "longitude" double precision,
    "place_id" "text"
);


ALTER TABLE "public"."volunteer_opportunities" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."volunteer_people" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "first_name" "text" NOT NULL,
    "last_name" "text",
    "email" "text",
    "phone" "text",
    "address" "text",
    "city" "text",
    "state" "text",
    "zip" "text",
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "role" "text",
    "skills" "text"[],
    "availability" "text",
    "start_date" "date",
    "total_hours" double precision DEFAULT 0,
    "total_events" integer DEFAULT 0,
    "source" "text" DEFAULT 'manual'::"text",
    "source_id" "text",
    "notes" "text",
    "tags" "text"[],
    "custom_fields" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "volunteer_people_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'inactive'::"text", 'pending'::"text", 'archived'::"text"])))
);


ALTER TABLE "public"."volunteer_people" OWNER TO "postgres";


COMMENT ON TABLE "public"."volunteer_people" IS 'Volunteer directory: stores contact info, skills, availability, and import metadata for each nonprofit volunteer. Supports bulk imports from CSV, XLSX, and Google Sheets.';



CREATE TABLE IF NOT EXISTS "public"."volunteer_value_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "calculation_method" "text" DEFAULT 'national'::"text",
    "national_rate" numeric(10,2) DEFAULT 31.80,
    "state_rate" numeric(10,2),
    "custom_rate" numeric(10,2),
    "state_code" "text" DEFAULT 'CA'::"text",
    "role_rates" "jsonb" DEFAULT '{}'::"jsonb",
    "notes" "text",
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "updated_by" "uuid"
);


ALTER TABLE "public"."volunteer_value_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."webhook_outbox" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "nonprofit_id" "text" NOT NULL,
    "subscription_id" "uuid",
    "event_type" "text" NOT NULL,
    "idempotency_key" "text" NOT NULL,
    "payload" "jsonb" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "last_error" "text",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "next_retry_at" timestamp with time zone,
    CONSTRAINT "webhook_outbox_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'delivered'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."webhook_outbox" OWNER TO "postgres";


COMMENT ON TABLE "public"."webhook_outbox" IS 'Failed or async webhook deliveries; service role.';



ALTER TABLE ONLY "public"."ai_nonprofit_feedback"
    ADD CONSTRAINT "ai_nonprofit_feedback_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."analytics_events"
    ADD CONSTRAINT "analytics_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."api_rate_limits"
    ADD CONSTRAINT "api_rate_limits_pkey" PRIMARY KEY ("identifier", "endpoint", "window_start");



ALTER TABLE ONLY "public"."assistant_action_log"
    ADD CONSTRAINT "assistant_action_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."assistant_conversations"
    ADD CONSTRAINT "assistant_conversations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."audit_logs"
    ADD CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."campaign_communications"
    ADD CONSTRAINT "campaign_communications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."campaign_entities"
    ADD CONSTRAINT "campaign_entities_campaign_id_entity_type_entity_id_key" UNIQUE ("campaign_id", "entity_type", "entity_id");



ALTER TABLE ONLY "public"."campaign_entities"
    ADD CONSTRAINT "campaign_entities_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."campaign_needs"
    ADD CONSTRAINT "campaign_needs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."campaign_tasks"
    ADD CONSTRAINT "campaign_tasks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."campaigns"
    ADD CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."chat_notifications"
    ADD CONSTRAINT "chat_notifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."chat_notifications"
    ADD CONSTRAINT "chat_notifications_user_id_message_id_key" UNIQUE ("user_id", "message_id");



ALTER TABLE ONLY "public"."cleanup_audit_log"
    ADD CONSTRAINT "cleanup_audit_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."communities"
    ADD CONSTRAINT "communities_name_key" UNIQUE ("name");



ALTER TABLE ONLY "public"."communities"
    ADD CONSTRAINT "communities_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."communities"
    ADD CONSTRAINT "communities_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."community_members"
    ADD CONSTRAINT "community_members_community_id_profile_id_key" UNIQUE ("community_id", "profile_id");



ALTER TABLE ONLY "public"."community_members"
    ADD CONSTRAINT "community_members_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."community_participation"
    ADD CONSTRAINT "community_participation_community_id_nonprofit_id_key" UNIQUE ("community_id", "nonprofit_id");



ALTER TABLE ONLY "public"."community_participation"
    ADD CONSTRAINT "community_participation_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."community_proposals"
    ADD CONSTRAINT "community_proposals_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."community_votes"
    ADD CONSTRAINT "community_votes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."community_votes"
    ADD CONSTRAINT "community_votes_proposal_id_voter_id_key" UNIQUE ("proposal_id", "voter_id");



ALTER TABLE ONLY "public"."compliance_reports"
    ADD CONSTRAINT "compliance_reports_nonprofit_id_fiscal_year_key" UNIQUE ("nonprofit_id", "fiscal_year");



ALTER TABLE ONLY "public"."compliance_reports"
    ADD CONSTRAINT "compliance_reports_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contact_submissions"
    ADD CONSTRAINT "contact_submissions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."county_centroids"
    ADD CONSTRAINT "county_centroids_pkey" PRIMARY KEY ("fips");



ALTER TABLE ONLY "public"."crm_contact_identities"
    ADD CONSTRAINT "crm_contact_identities_connector_id_external_type_external__key" UNIQUE ("connector_id", "external_type", "external_id");



ALTER TABLE ONLY "public"."crm_contact_identities"
    ADD CONSTRAINT "crm_contact_identities_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."crm_contacts"
    ADD CONSTRAINT "crm_contacts_nonprofit_id_email_key" UNIQUE ("nonprofit_id", "email");



ALTER TABLE ONLY "public"."crm_contacts"
    ADD CONSTRAINT "crm_contacts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."donation_impact_tracking"
    ADD CONSTRAINT "donation_impact_tracking_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."donations"
    ADD CONSTRAINT "donations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."donor_profiles"
    ADD CONSTRAINT "donor_profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."donor_profiles"
    ADD CONSTRAINT "donor_profiles_user_id_key" UNIQUE ("user_id");



ALTER TABLE ONLY "public"."embedding_cache"
    ADD CONSTRAINT "embedding_cache_pkey" PRIMARY KEY ("query_hash");



ALTER TABLE ONLY "public"."event_promo_codes"
    ADD CONSTRAINT "event_promo_codes_event_id_code_key" UNIQUE ("event_id", "code");



ALTER TABLE ONLY "public"."event_promo_codes"
    ADD CONSTRAINT "event_promo_codes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."event_revenue"
    ADD CONSTRAINT "event_revenue_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."event_rsvps"
    ADD CONSTRAINT "event_rsvps_event_id_profile_id_key" UNIQUE ("event_id", "profile_id");



ALTER TABLE ONLY "public"."event_rsvps"
    ADD CONSTRAINT "event_rsvps_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."event_tickets"
    ADD CONSTRAINT "event_tickets_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."event_tickets"
    ADD CONSTRAINT "event_tickets_ticket_code_key" UNIQUE ("ticket_code");



ALTER TABLE ONLY "public"."event_waitlist"
    ADD CONSTRAINT "event_waitlist_event_id_email_key" UNIQUE ("event_id", "email");



ALTER TABLE ONLY "public"."event_waitlist"
    ADD CONSTRAINT "event_waitlist_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."expense_requests"
    ADD CONSTRAINT "expense_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."financial_transactions"
    ADD CONSTRAINT "financial_transactions_nonprofit_id_source_external_id_key" UNIQUE ("nonprofit_id", "source", "external_id");



ALTER TABLE ONLY "public"."financial_transactions"
    ADD CONSTRAINT "financial_transactions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."form_responses"
    ADD CONSTRAINT "form_responses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."foundation_grants_history"
    ADD CONSTRAINT "foundation_grants_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."foundation_nonprofit_matches"
    ADD CONSTRAINT "foundation_nonprofit_matches_foundation_ein_nonprofit_id_key" UNIQUE ("foundation_ein", "nonprofit_id");



ALTER TABLE ONLY "public"."foundation_nonprofit_matches"
    ADD CONSTRAINT "foundation_nonprofit_matches_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."foundation_profiles"
    ADD CONSTRAINT "foundation_profiles_ein_key" UNIQUE ("ein");



ALTER TABLE ONLY "public"."foundation_profiles"
    ADD CONSTRAINT "foundation_profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."fundraising_dimensions"
    ADD CONSTRAINT "fundraising_dimensions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."google_form_syncs"
    ADD CONSTRAINT "google_form_syncs_nonprofit_id_form_id_key" UNIQUE ("nonprofit_id", "form_id");



ALTER TABLE ONLY "public"."google_form_syncs"
    ADD CONSTRAINT "google_form_syncs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."google_workspace_connections"
    ADD CONSTRAINT "google_workspace_connections_nonprofit_id_user_id_key" UNIQUE ("nonprofit_id", "user_id");



ALTER TABLE ONLY "public"."google_workspace_connections"
    ADD CONSTRAINT "google_workspace_connections_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."grant_opportunities"
    ADD CONSTRAINT "grant_opportunities_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."grant_sources"
    ADD CONSTRAINT "grant_sources_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."grant_sync_queue"
    ADD CONSTRAINT "grant_sync_queue_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."impact_badges"
    ADD CONSTRAINT "impact_badges_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."impact_badges"
    ADD CONSTRAINT "impact_badges_profile_id_badge_type_key" UNIQUE ("profile_id", "badge_type");



ALTER TABLE ONLY "public"."impact_shares"
    ADD CONSTRAINT "impact_shares_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."integration_connectors"
    ADD CONSTRAINT "integration_connectors_nonprofit_id_provider_key" UNIQUE ("nonprofit_id", "provider");



ALTER TABLE ONLY "public"."integration_connectors"
    ADD CONSTRAINT "integration_connectors_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."integration_field_mappings"
    ADD CONSTRAINT "integration_field_mappings_connector_id_source_object_sourc_key" UNIQUE ("connector_id", "source_object", "source_field", "canonical_object", "canonical_field");



ALTER TABLE ONLY "public"."integration_field_mappings"
    ADD CONSTRAINT "integration_field_mappings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."integration_sync_runs"
    ADD CONSTRAINT "integration_sync_runs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."lgl_connections"
    ADD CONSTRAINT "lgl_connections_nonprofit_id_key" UNIQUE ("nonprofit_id");



ALTER TABLE ONLY "public"."lgl_connections"
    ADD CONSTRAINT "lgl_connections_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_admins"
    ADD CONSTRAINT "nonprofit_admins_nonprofit_id_user_id_key" UNIQUE ("nonprofit_id", "user_id");



ALTER TABLE ONLY "public"."nonprofit_admins"
    ADD CONSTRAINT "nonprofit_admins_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_agent_usage_events"
    ADD CONSTRAINT "nonprofit_agent_usage_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_agent_usage"
    ADD CONSTRAINT "nonprofit_agent_usage_nonprofit_id_key" UNIQUE ("nonprofit_id");



ALTER TABLE ONLY "public"."nonprofit_agent_usage"
    ADD CONSTRAINT "nonprofit_agent_usage_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_ai_monthly_usage"
    ADD CONSTRAINT "nonprofit_ai_monthly_usage_pkey" PRIMARY KEY ("nonprofit_id", "month_start");



ALTER TABLE ONLY "public"."nonprofit_board"
    ADD CONSTRAINT "nonprofit_board_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_claims"
    ADD CONSTRAINT "nonprofit_claims_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_collaborations"
    ADD CONSTRAINT "nonprofit_collaborations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_dashboard_provisioning"
    ADD CONSTRAINT "nonprofit_dashboard_provisioning_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_eligibility_responses"
    ADD CONSTRAINT "nonprofit_eligibility_respons_nonprofit_id_grant_id_require_key" UNIQUE ("nonprofit_id", "grant_id", "requirement_id");



ALTER TABLE ONLY "public"."nonprofit_eligibility_responses"
    ADD CONSTRAINT "nonprofit_eligibility_responses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_enrichment_jobs"
    ADD CONSTRAINT "nonprofit_enrichment_jobs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_events"
    ADD CONSTRAINT "nonprofit_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_forms"
    ADD CONSTRAINT "nonprofit_forms_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_grant_applications"
    ADD CONSTRAINT "nonprofit_grant_applications_nonprofit_id_grant_opportunity_key" UNIQUE ("nonprofit_id", "grant_opportunity_id");



ALTER TABLE ONLY "public"."nonprofit_grant_applications"
    ADD CONSTRAINT "nonprofit_grant_applications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_grant_profiles"
    ADD CONSTRAINT "nonprofit_grant_profiles_nonprofit_id_key" UNIQUE ("nonprofit_id");



ALTER TABLE ONLY "public"."nonprofit_grant_profiles"
    ADD CONSTRAINT "nonprofit_grant_profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_grants"
    ADD CONSTRAINT "nonprofit_grants_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_invitations"
    ADD CONSTRAINT "nonprofit_invitations_nonprofit_id_email_key" UNIQUE ("nonprofit_id", "email");



ALTER TABLE ONLY "public"."nonprofit_invitations"
    ADD CONSTRAINT "nonprofit_invitations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_invitations"
    ADD CONSTRAINT "nonprofit_invitations_token_key" UNIQUE ("token");



ALTER TABLE ONLY "public"."nonprofit_join_requests"
    ADD CONSTRAINT "nonprofit_join_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_knowledge_base"
    ADD CONSTRAINT "nonprofit_knowledge_base_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_knowledge_folders"
    ADD CONSTRAINT "nonprofit_knowledge_folders_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_media_center"
    ADD CONSTRAINT "nonprofit_media_center_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_outputs"
    ADD CONSTRAINT "nonprofit_outputs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_phil_api_keys"
    ADD CONSTRAINT "nonprofit_phil_api_keys_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_programs"
    ADD CONSTRAINT "nonprofit_programs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_relationships"
    ADD CONSTRAINT "nonprofit_relationships_from_nonprofit_id_to_nonprofit_id_r_key" UNIQUE ("from_nonprofit_id", "to_nonprofit_id", "relationship_type");



ALTER TABLE ONLY "public"."nonprofit_relationships"
    ADD CONSTRAINT "nonprofit_relationships_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_social_outreach"
    ADD CONSTRAINT "nonprofit_social_outreach_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_strategy"
    ADD CONSTRAINT "nonprofit_strategy_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_team"
    ADD CONSTRAINT "nonprofit_team_nonprofit_id_profile_id_key" UNIQUE ("nonprofit_id", "profile_id");



ALTER TABLE ONLY "public"."nonprofit_team"
    ADD CONSTRAINT "nonprofit_team_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_volunteers"
    ADD CONSTRAINT "nonprofit_volunteers_nonprofit_id_user_id_key" UNIQUE ("nonprofit_id", "user_id");



ALTER TABLE ONLY "public"."nonprofit_volunteers"
    ADD CONSTRAINT "nonprofit_volunteers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofit_webhook_subscriptions"
    ADD CONSTRAINT "nonprofit_webhook_subscriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nonprofits"
    ADD CONSTRAINT "nonprofits_ein_unique" UNIQUE ("ein");



ALTER TABLE ONLY "public"."nonprofits"
    ADD CONSTRAINT "nonprofits_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."onboarding_leads"
    ADD CONSTRAINT "onboarding_leads_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."org_capability_routes"
    ADD CONSTRAINT "org_capability_routes_nonprofit_id_capability_key_key" UNIQUE ("nonprofit_id", "capability_key");



ALTER TABLE ONLY "public"."org_capability_routes"
    ADD CONSTRAINT "org_capability_routes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."org_position_assignments"
    ADD CONSTRAINT "org_position_assignments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."org_positions"
    ADD CONSTRAINT "org_positions_nonprofit_id_canvas_node_id_key" UNIQUE ("nonprofit_id", "canvas_node_id");



ALTER TABLE ONLY "public"."org_positions"
    ADD CONSTRAINT "org_positions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."org_reporting_lines"
    ADD CONSTRAINT "org_reporting_lines_nonprofit_id_parent_position_id_child_p_key" UNIQUE ("nonprofit_id", "parent_position_id", "child_position_id", "line_type");



ALTER TABLE ONLY "public"."org_reporting_lines"
    ADD CONSTRAINT "org_reporting_lines_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_assistant_runs"
    ADD CONSTRAINT "phil_assistant_runs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_audit_logs"
    ADD CONSTRAINT "phil_audit_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_candid_partner_cache"
    ADD CONSTRAINT "phil_candid_partner_cache_pkey" PRIMARY KEY ("cache_key");



ALTER TABLE ONLY "public"."phil_circuit_breakers"
    ADD CONSTRAINT "phil_circuit_breakers_pkey" PRIMARY KEY ("breaker_key");



ALTER TABLE ONLY "public"."phil_context_assets"
    ADD CONSTRAINT "phil_context_assets_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_conversations"
    ADD CONSTRAINT "phil_conversations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_feedback"
    ADD CONSTRAINT "phil_feedback_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_governance_events"
    ADD CONSTRAINT "phil_governance_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_interactions"
    ADD CONSTRAINT "phil_interactions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_jobs"
    ADD CONSTRAINT "phil_jobs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_long_term_memory"
    ADD CONSTRAINT "phil_long_term_memory_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_member_contexts"
    ADD CONSTRAINT "phil_member_contexts_nonprofit_id_profile_id_key" UNIQUE ("nonprofit_id", "profile_id");



ALTER TABLE ONLY "public"."phil_member_contexts"
    ADD CONSTRAINT "phil_member_contexts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_memory_entries"
    ADD CONSTRAINT "phil_memory_entries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_online_grades"
    ADD CONSTRAINT "phil_online_grades_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_phase_artifacts"
    ADD CONSTRAINT "phil_phase_artifacts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_preferences"
    ADD CONSTRAINT "phil_preferences_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_tasks"
    ADD CONSTRAINT "phil_tasks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_token_meter_events"
    ADD CONSTRAINT "phil_token_meter_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_user_profiles"
    ADD CONSTRAINT "phil_user_profiles_pkey" PRIMARY KEY ("profile_id");



ALTER TABLE ONLY "public"."phil_work_items"
    ADD CONSTRAINT "phil_work_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."phil_workflow_requests"
    ADD CONSTRAINT "phil_workflow_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."plaid_accounts"
    ADD CONSTRAINT "plaid_accounts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."plaid_accounts"
    ADD CONSTRAINT "plaid_accounts_plaid_connection_id_account_id_key" UNIQUE ("plaid_connection_id", "account_id");



ALTER TABLE ONLY "public"."plaid_connections"
    ADD CONSTRAINT "plaid_connections_item_id_key" UNIQUE ("item_id");



ALTER TABLE ONLY "public"."plaid_connections"
    ADD CONSTRAINT "plaid_connections_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."platform_revenue"
    ADD CONSTRAINT "platform_revenue_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_username_key" UNIQUE ("username");



ALTER TABLE ONLY "public"."protocol_requests"
    ADD CONSTRAINT "protocol_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."qb_connections"
    ADD CONSTRAINT "qb_connections_nonprofit_id_realm_id_key" UNIQUE ("nonprofit_id", "realm_id");



ALTER TABLE ONLY "public"."qb_connections"
    ADD CONSTRAINT "qb_connections_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."rate_limit_usage"
    ADD CONSTRAINT "rate_limit_usage_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."recurring_expenses"
    ADD CONSTRAINT "recurring_expenses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."recurring_giving_series"
    ADD CONSTRAINT "recurring_giving_series_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."retention_policies"
    ADD CONSTRAINT "retention_policies_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."retention_policies"
    ADD CONSTRAINT "retention_policies_plan_type_data_type_key" UNIQUE ("plan_type", "data_type");



ALTER TABLE ONLY "public"."saved_nonprofits"
    ADD CONSTRAINT "saved_nonprofits_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."saved_nonprofits"
    ADD CONSTRAINT "saved_nonprofits_profile_id_nonprofit_id_key" UNIQUE ("profile_id", "nonprofit_id");



ALTER TABLE ONLY "public"."search_queries"
    ADD CONSTRAINT "search_queries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."sf_connections"
    ADD CONSTRAINT "sf_connections_nonprofit_id_org_id_key" UNIQUE ("nonprofit_id", "org_id");



ALTER TABLE ONLY "public"."sf_connections"
    ADD CONSTRAINT "sf_connections_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."sms_alert_log"
    ADD CONSTRAINT "sms_alert_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."sms_conversations"
    ADD CONSTRAINT "sms_conversations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."social_connections"
    ADD CONSTRAINT "social_connections_nonprofit_id_platform_key" UNIQUE ("nonprofit_id", "platform");



ALTER TABLE ONLY "public"."social_connections"
    ADD CONSTRAINT "social_connections_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."social_indicators"
    ADD CONSTRAINT "social_indicators_fips_indicator_period_source_key" UNIQUE ("fips", "indicator", "period", "source");



ALTER TABLE ONLY "public"."social_indicators"
    ADD CONSTRAINT "social_indicators_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."social_post_drafts"
    ADD CONSTRAINT "social_post_drafts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."stripe_webhook_events"
    ADD CONSTRAINT "stripe_webhook_events_pkey" PRIMARY KEY ("event_id");



ALTER TABLE ONLY "public"."team_assignments"
    ADD CONSTRAINT "team_assignments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."team_channel_reads"
    ADD CONSTRAINT "team_channel_reads_channel_id_user_id_key" UNIQUE ("channel_id", "user_id");



ALTER TABLE ONLY "public"."team_channel_reads"
    ADD CONSTRAINT "team_channel_reads_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."team_channels"
    ADD CONSTRAINT "team_channels_nonprofit_id_name_key" UNIQUE ("nonprofit_id", "name");



ALTER TABLE ONLY "public"."team_channels"
    ADD CONSTRAINT "team_channels_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."team_messages"
    ADD CONSTRAINT "team_messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."translation_jobs"
    ADD CONSTRAINT "translation_jobs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."vendor_invoices"
    ADD CONSTRAINT "vendor_invoices_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."vendors"
    ADD CONSTRAINT "vendors_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."volunteer_engagements"
    ADD CONSTRAINT "volunteer_engagements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."volunteer_engagements"
    ADD CONSTRAINT "volunteer_engagements_profile_id_nonprofit_id_key" UNIQUE ("profile_id", "nonprofit_id");



ALTER TABLE ONLY "public"."volunteer_hours"
    ADD CONSTRAINT "volunteer_hours_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."volunteer_logs"
    ADD CONSTRAINT "volunteer_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."volunteer_opportunities"
    ADD CONSTRAINT "volunteer_opportunities_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."volunteer_people"
    ADD CONSTRAINT "volunteer_people_nonprofit_id_email_key" UNIQUE ("nonprofit_id", "email");



ALTER TABLE ONLY "public"."volunteer_people"
    ADD CONSTRAINT "volunteer_people_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."volunteer_value_settings"
    ADD CONSTRAINT "volunteer_value_settings_nonprofit_id_key" UNIQUE ("nonprofit_id");



ALTER TABLE ONLY "public"."volunteer_value_settings"
    ADD CONSTRAINT "volunteer_value_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."webhook_outbox"
    ADD CONSTRAINT "webhook_outbox_pkey" PRIMARY KEY ("id");



CREATE UNIQUE INDEX "crm_contacts_nonprofit_lgl_constituent_unique" ON "public"."crm_contacts" USING "btree" ("nonprofit_id", "lgl_constituent_id") WHERE ("lgl_constituent_id" IS NOT NULL);



CREATE INDEX "event_rsvps_nonprofit_id_idx" ON "public"."event_rsvps" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_aal_action" ON "public"."assistant_action_log" USING "btree" ("action_name");



CREATE INDEX "idx_aal_nonprofit_date" ON "public"."assistant_action_log" USING "btree" ("nonprofit_id", "created_at" DESC);



CREATE INDEX "idx_aal_reversible" ON "public"."assistant_action_log" USING "btree" ("nonprofit_id", "reversible") WHERE ("reversed_at" IS NULL);



CREATE INDEX "idx_aal_session" ON "public"."assistant_action_log" USING "btree" ("nonprofit_id", "session_date" DESC);



CREATE INDEX "idx_aal_user" ON "public"."assistant_action_log" USING "btree" ("user_id", "created_at" DESC);



CREATE INDEX "idx_ac_nonprofit_assistant" ON "public"."assistant_conversations" USING "btree" ("nonprofit_id", "assistant_key", "updated_at" DESC);



CREATE INDEX "idx_ac_user" ON "public"."assistant_conversations" USING "btree" ("user_id", "updated_at" DESC);



CREATE INDEX "idx_ai_nonprofit_feedback_nonprofit_id" ON "public"."ai_nonprofit_feedback" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_analytics_events_event_id" ON "public"."analytics_events" USING "btree" ("event_id");



CREATE INDEX "idx_analytics_events_profile_id" ON "public"."analytics_events" USING "btree" ("profile_id");



CREATE INDEX "idx_assistant_action_log_reversed_by" ON "public"."assistant_action_log" USING "btree" ("reversed_by");



CREATE INDEX "idx_audit_logs_created_at" ON "public"."audit_logs" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_audit_logs_nonprofit_id" ON "public"."audit_logs" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_audit_logs_status" ON "public"."audit_logs" USING "btree" ("status");



CREATE INDEX "idx_audit_logs_user_id" ON "public"."audit_logs" USING "btree" ("user_id");



CREATE INDEX "idx_badges_profile" ON "public"."impact_badges" USING "btree" ("profile_id");



CREATE INDEX "idx_campaign_comms_campaign_id" ON "public"."campaign_communications" USING "btree" ("campaign_id");



CREATE INDEX "idx_campaign_entities_campaign_id" ON "public"."campaign_entities" USING "btree" ("campaign_id");



CREATE INDEX "idx_campaign_needs_campaign" ON "public"."campaign_needs" USING "btree" ("campaign_id");



CREATE INDEX "idx_campaign_needs_nonprofit" ON "public"."campaign_needs" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_campaign_tasks_campaign_id" ON "public"."campaign_tasks" USING "btree" ("campaign_id");



CREATE INDEX "idx_campaign_tasks_owner_id" ON "public"."campaign_tasks" USING "btree" ("owner_id");



CREATE INDEX "idx_campaigns_created_by" ON "public"."campaigns" USING "btree" ("created_by");



CREATE INDEX "idx_campaigns_program_id" ON "public"."campaigns" USING "btree" ("program_id") WHERE ("program_id" IS NOT NULL);



CREATE INDEX "idx_cc_geo" ON "public"."county_centroids" USING "btree" ("latitude", "longitude");



CREATE INDEX "idx_cc_pop" ON "public"."county_centroids" USING "btree" ("population" DESC);



CREATE INDEX "idx_cc_state" ON "public"."county_centroids" USING "btree" ("state_fips");



CREATE INDEX "idx_cn_channel" ON "public"."chat_notifications" USING "btree" ("channel_id", "user_id");



CREATE INDEX "idx_cn_user_unread" ON "public"."chat_notifications" USING "btree" ("user_id", "nonprofit_id", "is_read") WHERE ("is_read" = false);



CREATE INDEX "idx_communities_slug" ON "public"."communities" USING "btree" ("slug");



CREATE INDEX "idx_community_proposals_community_id" ON "public"."community_proposals" USING "btree" ("community_id");



CREATE INDEX "idx_community_proposals_proposer_id" ON "public"."community_proposals" USING "btree" ("proposer_id");



CREATE INDEX "idx_compliance_reports_nonprofit" ON "public"."compliance_reports" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_compliance_reports_nonprofit_year" ON "public"."compliance_reports" USING "btree" ("nonprofit_id", "fiscal_year" DESC);



CREATE INDEX "idx_contact_submissions_created_at" ON "public"."contact_submissions" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_contact_submissions_email" ON "public"."contact_submissions" USING "btree" ("email");



CREATE INDEX "idx_contact_submissions_status" ON "public"."contact_submissions" USING "btree" ("status");



CREATE INDEX "idx_crm_contact_identities_contact" ON "public"."crm_contact_identities" USING "btree" ("crm_contact_id");



CREATE INDEX "idx_crm_contact_identities_nonprofit" ON "public"."crm_contact_identities" USING "btree" ("nonprofit_id", "provider");



CREATE INDEX "idx_crm_contacts_connector_id" ON "public"."crm_contacts" USING "btree" ("connector_id");



CREATE INDEX "idx_dit_campaign" ON "public"."donation_impact_tracking" USING "btree" ("campaign_id");



CREATE INDEX "idx_dit_donation" ON "public"."donation_impact_tracking" USING "btree" ("donation_id");



CREATE INDEX "idx_dit_donor" ON "public"."donation_impact_tracking" USING "btree" ("donor_profile_id");



CREATE INDEX "idx_dit_nonprofit" ON "public"."donation_impact_tracking" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_dit_status" ON "public"."donation_impact_tracking" USING "btree" ("status");



CREATE UNIQUE INDEX "idx_donations_connector_external_unique" ON "public"."donations" USING "btree" ("nonprofit_id", "connector_id", "external_id") WHERE (("connector_id" IS NOT NULL) AND ("external_id" IS NOT NULL));



CREATE INDEX "idx_donations_connector_id" ON "public"."donations" USING "btree" ("connector_id");



CREATE INDEX "idx_donations_created" ON "public"."donations" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_donations_crm_contact_id" ON "public"."donations" USING "btree" ("crm_contact_id");



CREATE INDEX "idx_donations_donor_id" ON "public"."donations" USING "btree" ("donor_id");



CREATE INDEX "idx_donations_event" ON "public"."donations" USING "btree" ("event_id") WHERE ("event_id" IS NOT NULL);



CREATE INDEX "idx_donations_fund" ON "public"."donations" USING "btree" ("fund_id") WHERE ("fund_id" IS NOT NULL);



CREATE INDEX "idx_donations_lgl_constituent" ON "public"."donations" USING "btree" ("lgl_constituent_id") WHERE ("lgl_constituent_id" IS NOT NULL);



CREATE INDEX "idx_donations_lgl_gift" ON "public"."donations" USING "btree" ("lgl_gift_id") WHERE ("lgl_gift_id" IS NOT NULL);



CREATE INDEX "idx_donations_nonprofit" ON "public"."donations" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_donations_profile_id" ON "public"."donations" USING "btree" ("profile_id");



CREATE INDEX "idx_donations_program" ON "public"."donations" USING "btree" ("program_id") WHERE ("program_id" IS NOT NULL);



CREATE INDEX "idx_donations_recurring_series_id" ON "public"."donations" USING "btree" ("recurring_series_id");



CREATE INDEX "idx_donations_sf_contact" ON "public"."donations" USING "btree" ("salesforce_contact_id") WHERE ("salesforce_contact_id" IS NOT NULL);



CREATE INDEX "idx_donations_sf_opportunity" ON "public"."donations" USING "btree" ("salesforce_opportunity_id") WHERE ("salesforce_opportunity_id" IS NOT NULL);



CREATE INDEX "idx_donations_source" ON "public"."donations" USING "btree" ("source");



CREATE INDEX "idx_donations_stripe_charge_id" ON "public"."donations" USING "btree" ("stripe_charge_id") WHERE ("stripe_charge_id" IS NOT NULL);



CREATE UNIQUE INDEX "idx_donations_stripe_payment_intent_unique" ON "public"."donations" USING "btree" ("stripe_payment_intent_id") WHERE ("stripe_payment_intent_id" IS NOT NULL);



CREATE INDEX "idx_embedding_cache_lru" ON "public"."embedding_cache" USING "btree" ("last_used_at");



CREATE INDEX "idx_event_promo_codes_nonprofit_id" ON "public"."event_promo_codes" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_event_revenue_nonprofit" ON "public"."event_revenue" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_event_tickets_checked_in_by" ON "public"."event_tickets" USING "btree" ("checked_in_by");



CREATE INDEX "idx_event_waitlist_profile_id" ON "public"."event_waitlist" USING "btree" ("profile_id");



CREATE INDEX "idx_events_beneficiary" ON "public"."nonprofit_events" USING "btree" ("beneficiary_nonprofit_id");



CREATE INDEX "idx_events_campaign" ON "public"."nonprofit_events" USING "btree" ("campaign_id") WHERE ("campaign_id" IS NOT NULL);



CREATE INDEX "idx_events_community" ON "public"."nonprofit_events" USING "btree" ("is_community_hosted") WHERE ("is_community_hosted" = true);



CREATE INDEX "idx_events_host" ON "public"."nonprofit_events" USING "btree" ("host_id");



CREATE INDEX "idx_expense_requests_nonprofit" ON "public"."expense_requests" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_expense_requests_status" ON "public"."expense_requests" USING "btree" ("status");



CREATE INDEX "idx_expense_requests_submitted_by" ON "public"."expense_requests" USING "btree" ("submitted_by");



CREATE INDEX "idx_financial_transactions_connector_id" ON "public"."financial_transactions" USING "btree" ("connector_id");



CREATE INDEX "idx_financial_transactions_crm_contact_id" ON "public"."financial_transactions" USING "btree" ("crm_contact_id");



CREATE INDEX "idx_form_responses_form" ON "public"."form_responses" USING "btree" ("form_id");



CREATE INDEX "idx_form_responses_nonprofit_id" ON "public"."form_responses" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_foundation_grants_fiscal_year" ON "public"."foundation_grants_history" USING "btree" ("fiscal_year" DESC);



CREATE INDEX "idx_foundation_grants_foundation_ein" ON "public"."foundation_grants_history" USING "btree" ("foundation_ein");



CREATE INDEX "idx_foundation_grants_matched_nonprofit" ON "public"."foundation_grants_history" USING "btree" ("matched_nonprofit_id");



CREATE INDEX "idx_foundation_grants_recipient_ein" ON "public"."foundation_grants_history" USING "btree" ("recipient_ein");



CREATE INDEX "idx_foundation_matches_nonprofit" ON "public"."foundation_nonprofit_matches" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_foundation_matches_score" ON "public"."foundation_nonprofit_matches" USING "btree" ("match_score" DESC);



CREATE INDEX "idx_foundation_profiles_assets" ON "public"."foundation_profiles" USING "btree" ("total_assets" DESC NULLS LAST);



CREATE INDEX "idx_foundation_profiles_giving" ON "public"."foundation_profiles" USING "btree" ("total_giving" DESC NULLS LAST);



CREATE INDEX "idx_foundation_profiles_state" ON "public"."foundation_profiles" USING "btree" ("state");



CREATE UNIQUE INDEX "idx_fundraising_dimensions_external_unique" ON "public"."fundraising_dimensions" USING "btree" ("nonprofit_id", "connector_id", "dimension_type", "external_id") WHERE ("external_id" IS NOT NULL);



CREATE INDEX "idx_fundraising_dimensions_nonprofit" ON "public"."fundraising_dimensions" USING "btree" ("nonprofit_id", "dimension_type");



CREATE INDEX "idx_google_connections_nonprofit" ON "public"."google_workspace_connections" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_google_form_syncs_nonprofit" ON "public"."google_form_syncs" USING "btree" ("nonprofit_id", "status");



CREATE INDEX "idx_google_workspace_connections_user_id" ON "public"."google_workspace_connections" USING "btree" ("user_id");



CREATE INDEX "idx_grant_app_status_progress" ON "public"."nonprofit_grant_applications" USING "btree" ("status", "nonprofit_id") WHERE ("status" = ANY (ARRAY['in_progress'::"text", 'discovered'::"text", 'saved'::"text"]));



CREATE INDEX "idx_grant_applications_match_score" ON "public"."nonprofit_grant_applications" USING "btree" ("match_score" DESC);



CREATE INDEX "idx_grant_applications_nonprofit" ON "public"."nonprofit_grant_applications" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_grant_applications_status" ON "public"."nonprofit_grant_applications" USING "btree" ("status");



CREATE INDEX "idx_grant_apps_fund" ON "public"."nonprofit_grant_applications" USING "btree" ("fund_id") WHERE ("fund_id" IS NOT NULL);



CREATE INDEX "idx_grant_apps_program" ON "public"."nonprofit_grant_applications" USING "btree" ("program_id") WHERE ("program_id" IS NOT NULL);



CREATE INDEX "idx_grant_opp_category" ON "public"."grant_opportunities" USING "btree" ("category");



CREATE INDEX "idx_grant_opp_grant_type" ON "public"."grant_opportunities" USING "btree" ("grant_type");



CREATE INDEX "idx_grant_opp_has_additional_info" ON "public"."grant_opportunities" USING "btree" ("id") WHERE ("additional_info_url" IS NOT NULL);



CREATE INDEX "idx_grant_opp_has_solicitation" ON "public"."grant_opportunities" USING "btree" ("id") WHERE ("solicitation_pdf_url" IS NOT NULL);



CREATE INDEX "idx_grant_opp_low_quality" ON "public"."grant_opportunities" USING "btree" ("data_quality_score") WHERE ("data_quality_score" < 60);



CREATE INDEX "idx_grant_opp_stale" ON "public"."grant_opportunities" USING "btree" ("last_verified" NULLS FIRST) WHERE ("enrichment_status" <> 'failed'::"text");



CREATE INDEX "idx_grant_opp_state" ON "public"."grant_opportunities" USING "btree" ("state");



CREATE INDEX "idx_grant_opportunities_categories" ON "public"."grant_opportunities" USING "gin" ("categories");



CREATE INDEX "idx_grant_opportunities_deadline" ON "public"."grant_opportunities" USING "btree" ("deadline") WHERE ("deadline" IS NOT NULL);



CREATE INDEX "idx_grant_opportunities_embedding_hnsw" ON "public"."grant_opportunities" USING "hnsw" ("embedding" "extensions"."vector_cosine_ops") WITH ("m"='16', "ef_construction"='64');



CREATE INDEX "idx_grant_opportunities_focus_areas" ON "public"."grant_opportunities" USING "gin" ("focus_areas");



CREATE INDEX "idx_grant_opportunities_grant_source_id" ON "public"."grant_opportunities" USING "btree" ("grant_source_id");



CREATE INDEX "idx_grant_opportunities_nofo_enriched" ON "public"."grant_opportunities" USING "btree" ("nofo_enriched_at") WHERE ("nofo_enriched_at" IS NULL);



CREATE INDEX "idx_grant_opportunities_posted_date" ON "public"."grant_opportunities" USING "btree" ("posted_date" DESC);



CREATE INDEX "idx_grant_opportunities_processing_state" ON "public"."grant_opportunities" USING "btree" ("processing_state") WHERE ("processing_state" <> 'ready'::"public"."grant_processing_state");



CREATE UNIQUE INDEX "idx_grant_opportunities_source_identity" ON "public"."grant_opportunities" USING "btree" ("grant_source_id", "source_id") WHERE (("grant_source_id" IS NOT NULL) AND ("source_id" IS NOT NULL));



CREATE INDEX "idx_grant_opportunities_startup_friendly" ON "public"."grant_opportunities" USING "btree" ("startup_friendly") WHERE ("startup_friendly" = true);



CREATE INDEX "idx_grant_opps_country" ON "public"."grant_opportunities" USING "btree" ("country_code");



CREATE INDEX "idx_grant_opps_funder_id" ON "public"."grant_opportunities" USING "btree" ("funder_id");



CREATE UNIQUE INDEX "idx_grant_sources_key" ON "public"."grant_sources" USING "btree" ("key") WHERE ("key" IS NOT NULL);



CREATE INDEX "idx_grant_sync_queue_status" ON "public"."grant_sync_queue" USING "btree" ("status") WHERE ("status" = 'pending'::"text");



CREATE INDEX "idx_grants_enrichment_status" ON "public"."grant_opportunities" USING "btree" ("enrichment_status") WHERE ("enrichment_status" = ANY (ARRAY['pending'::"text", 'partial'::"text"]));



CREATE INDEX "idx_grants_hidden_requirements" ON "public"."grant_opportunities" USING "gin" ("hidden_requirements");



CREATE INDEX "idx_grants_is_forecast" ON "public"."grant_opportunities" USING "btree" ("is_forecast") WHERE ("is_forecast" = true);



CREATE INDEX "idx_grants_nonprofit" ON "public"."nonprofit_grants" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_grants_status" ON "public"."nonprofit_grants" USING "btree" ("status");



CREATE INDEX "idx_integration_connectors_nonprofit" ON "public"."integration_connectors" USING "btree" ("nonprofit_id");



CREATE UNIQUE INDEX "idx_integration_connectors_primary_crm" ON "public"."integration_connectors" USING "btree" ("nonprofit_id") WHERE (("category" = 'crm'::"text") AND ("is_primary" = true) AND ("is_enabled" = true));



CREATE INDEX "idx_integration_connectors_provider" ON "public"."integration_connectors" USING "btree" ("provider");



CREATE INDEX "idx_integration_connectors_status" ON "public"."integration_connectors" USING "btree" ("status");



CREATE INDEX "idx_integration_field_mappings_connector" ON "public"."integration_field_mappings" USING "btree" ("connector_id");



CREATE INDEX "idx_integration_sync_runs_connector" ON "public"."integration_sync_runs" USING "btree" ("connector_id", "started_at" DESC);



CREATE INDEX "idx_integration_sync_runs_nonprofit" ON "public"."integration_sync_runs" USING "btree" ("nonprofit_id", "started_at" DESC);



CREATE INDEX "idx_integration_sync_runs_provider" ON "public"."integration_sync_runs" USING "btree" ("provider", "started_at" DESC);



CREATE INDEX "idx_join_requests_nonprofit" ON "public"."nonprofit_join_requests" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_join_requests_status" ON "public"."nonprofit_join_requests" USING "btree" ("status");



CREATE INDEX "idx_kb_folders_nonprofit" ON "public"."nonprofit_knowledge_folders" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_kb_folders_parent" ON "public"."nonprofit_knowledge_folders" USING "btree" ("parent_id");



CREATE INDEX "idx_lgl_connections_active" ON "public"."lgl_connections" USING "btree" ("nonprofit_id", "is_active") WHERE ("is_active" = true);



CREATE INDEX "idx_lgl_connections_created_by" ON "public"."lgl_connections" USING "btree" ("created_by");



CREATE INDEX "idx_lgl_connections_nonprofit" ON "public"."lgl_connections" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_members_profile" ON "public"."community_members" USING "btree" ("profile_id");



CREATE INDEX "idx_nonprofit_admins_approved_by" ON "public"."nonprofit_admins" USING "btree" ("approved_by");



CREATE INDEX "idx_nonprofit_admins_nonprofit_id" ON "public"."nonprofit_admins" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_nonprofit_admins_nonprofit_status" ON "public"."nonprofit_admins" USING "btree" ("nonprofit_id", "status") WHERE ("status" = 'active'::"text");



COMMENT ON INDEX "public"."idx_nonprofit_admins_nonprofit_status" IS 'Optimizes team queries when loading dashboard';



CREATE INDEX "idx_nonprofit_admins_status" ON "public"."nonprofit_admins" USING "btree" ("status");



CREATE INDEX "idx_nonprofit_admins_user_id" ON "public"."nonprofit_admins" USING "btree" ("user_id");



CREATE INDEX "idx_nonprofit_admins_user_status" ON "public"."nonprofit_admins" USING "btree" ("user_id", "status") WHERE ("status" = 'active'::"text");



COMMENT ON INDEX "public"."idx_nonprofit_admins_user_status" IS 'Optimizes login flow by enabling instant user→nonprofit lookup';



CREATE INDEX "idx_nonprofit_agent_usage_events_actor" ON "public"."nonprofit_agent_usage_events" USING "btree" ("actor_id", "created_at" DESC);



CREATE INDEX "idx_nonprofit_agent_usage_events_nonprofit" ON "public"."nonprofit_agent_usage_events" USING "btree" ("nonprofit_id", "created_at" DESC);



CREATE INDEX "idx_nonprofit_ai_monthly_usage_month" ON "public"."nonprofit_ai_monthly_usage" USING "btree" ("month_start" DESC, "nonprofit_id");



CREATE INDEX "idx_nonprofit_board_nonprofit_id" ON "public"."nonprofit_board" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_nonprofit_claims_claimant_email" ON "public"."nonprofit_claims" USING "btree" ("claimant_email");



CREATE INDEX "idx_nonprofit_claims_created_at" ON "public"."nonprofit_claims" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_nonprofit_claims_nonprofit_id" ON "public"."nonprofit_claims" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_nonprofit_claims_reviewed_by" ON "public"."nonprofit_claims" USING "btree" ("reviewed_by");



CREATE INDEX "idx_nonprofit_claims_status" ON "public"."nonprofit_claims" USING "btree" ("status");



CREATE INDEX "idx_nonprofit_collaborations_initiator_id" ON "public"."nonprofit_collaborations" USING "btree" ("initiator_id");



CREATE INDEX "idx_nonprofit_collaborations_partner_id" ON "public"."nonprofit_collaborations" USING "btree" ("partner_id");



CREATE INDEX "idx_nonprofit_dashboard_provisioning_claim_id" ON "public"."nonprofit_dashboard_provisioning" USING "btree" ("claim_id");



CREATE INDEX "idx_nonprofit_dashboard_provisioning_claimant_email" ON "public"."nonprofit_dashboard_provisioning" USING "btree" ("claimant_email");



CREATE INDEX "idx_nonprofit_dashboard_provisioning_claimant_id" ON "public"."nonprofit_dashboard_provisioning" USING "btree" ("claimant_id");



CREATE INDEX "idx_nonprofit_dashboard_provisioning_flow_mode" ON "public"."nonprofit_dashboard_provisioning" USING "btree" ("flow_mode");



CREATE INDEX "idx_nonprofit_dashboard_provisioning_nonprofit_id" ON "public"."nonprofit_dashboard_provisioning" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_nonprofit_enrichment_jobs_nonprofit" ON "public"."nonprofit_enrichment_jobs" USING "btree" ("nonprofit_id", "created_at" DESC);



CREATE INDEX "idx_nonprofit_enrichment_jobs_status_created" ON "public"."nonprofit_enrichment_jobs" USING "btree" ("status", "created_at");



CREATE INDEX "idx_nonprofit_events_campaign_id" ON "public"."nonprofit_events" USING "btree" ("campaign_id");



CREATE INDEX "idx_nonprofit_events_created_by" ON "public"."nonprofit_events" USING "btree" ("created_by");



CREATE INDEX "idx_nonprofit_events_nonprofit_id" ON "public"."nonprofit_events" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_nonprofit_events_program_id" ON "public"."nonprofit_events" USING "btree" ("program_id");



CREATE INDEX "idx_nonprofit_forms_created_by" ON "public"."nonprofit_forms" USING "btree" ("created_by");



CREATE INDEX "idx_nonprofit_forms_nonprofit" ON "public"."nonprofit_forms" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_nonprofit_grant_apps_assignee_id" ON "public"."nonprofit_grant_applications" USING "btree" ("assignee_id");



CREATE INDEX "idx_nonprofit_grant_apps_campaign_id" ON "public"."nonprofit_grant_applications" USING "btree" ("campaign_id");



CREATE INDEX "idx_nonprofit_grants_folder_id" ON "public"."nonprofit_grants" USING "btree" ("folder_id");



CREATE INDEX "idx_nonprofit_invitations_email" ON "public"."nonprofit_invitations" USING "btree" ("email");



CREATE INDEX "idx_nonprofit_invitations_invited_by" ON "public"."nonprofit_invitations" USING "btree" ("invited_by");



CREATE INDEX "idx_nonprofit_invitations_nonprofit_id" ON "public"."nonprofit_invitations" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_nonprofit_invitations_status" ON "public"."nonprofit_invitations" USING "btree" ("status");



CREATE INDEX "idx_nonprofit_invitations_token" ON "public"."nonprofit_invitations" USING "btree" ("token");



CREATE INDEX "idx_nonprofit_join_requests_requester_id" ON "public"."nonprofit_join_requests" USING "btree" ("requester_id");



CREATE INDEX "idx_nonprofit_join_requests_reviewed_by" ON "public"."nonprofit_join_requests" USING "btree" ("reviewed_by");



CREATE INDEX "idx_nonprofit_knowledge_base_folder_id" ON "public"."nonprofit_knowledge_base" USING "btree" ("folder_id");



CREATE INDEX "idx_nonprofit_knowledge_base_nonprofit_id" ON "public"."nonprofit_knowledge_base" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_nonprofit_media_center_nonprofit_id" ON "public"."nonprofit_media_center" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_nonprofit_outputs_nonprofit_id" ON "public"."nonprofit_outputs" USING "btree" ("nonprofit_id");



CREATE UNIQUE INDEX "idx_nonprofit_phil_api_keys_key_hash" ON "public"."nonprofit_phil_api_keys" USING "btree" ("key_hash");



CREATE INDEX "idx_nonprofit_phil_api_keys_nonprofit" ON "public"."nonprofit_phil_api_keys" USING "btree" ("nonprofit_id", "created_at" DESC);



CREATE UNIQUE INDEX "idx_nonprofit_popularity_id" ON "public"."nonprofit_popularity" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_nonprofit_programs_created_by" ON "public"."nonprofit_programs" USING "btree" ("created_by");



CREATE INDEX "idx_nonprofit_social_outreach_nonprofit_id" ON "public"."nonprofit_social_outreach" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_nonprofit_strategy_nonprofit_id" ON "public"."nonprofit_strategy" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_nonprofit_team_nonprofit_id" ON "public"."nonprofit_team" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_nonprofit_team_operator_role" ON "public"."nonprofit_team" USING "btree" ("nonprofit_id", "profile_id", "operator_role");



CREATE INDEX "idx_nonprofit_team_phone" ON "public"."nonprofit_team" USING "btree" ("phone") WHERE ("phone" IS NOT NULL);



CREATE INDEX "idx_nonprofit_team_profile_id" ON "public"."nonprofit_team" USING "btree" ("profile_id");



CREATE INDEX "idx_nonprofit_volunteers_invited_by" ON "public"."nonprofit_volunteers" USING "btree" ("invited_by");



CREATE INDEX "idx_nonprofit_volunteers_nonprofit" ON "public"."nonprofit_volunteers" USING "btree" ("nonprofit_id", "status");



CREATE INDEX "idx_nonprofit_volunteers_user" ON "public"."nonprofit_volunteers" USING "btree" ("user_id", "status");



CREATE INDEX "idx_nonprofit_webhook_subs_np" ON "public"."nonprofit_webhook_subscriptions" USING "btree" ("nonprofit_id", "created_at" DESC);



CREATE INDEX "idx_nonprofits_agent_memory" ON "public"."nonprofits" USING "btree" ((("agent_memory" IS NULL)));



CREATE INDEX "idx_nonprofits_annual_revenue" ON "public"."nonprofits" USING "btree" ("annual_revenue" DESC);



CREATE INDEX "idx_nonprofits_ein" ON "public"."nonprofits" USING "btree" ("ein");



CREATE INDEX "idx_nonprofits_embedding" ON "public"."nonprofits" USING "hnsw" ("embedding" "extensions"."vector_cosine_ops");



CREATE INDEX "idx_nonprofits_embedding_hnsw" ON "public"."nonprofits" USING "hnsw" ("embedding" "extensions"."vector_cosine_ops") WITH ("m"='16', "ef_construction"='64');



CREATE INDEX "idx_nonprofits_ephemeral" ON "public"."nonprofits" USING "btree" ("is_ephemeral") WHERE ("is_ephemeral" = true);



CREATE INDEX "idx_nonprofits_financial_grade" ON "public"."nonprofits" USING "btree" ("financial_grade");



CREATE INDEX "idx_nonprofits_is_direct_service" ON "public"."nonprofits" USING "btree" ("is_direct_service");



CREATE INDEX "idx_nonprofits_mission_embedding_hnsw" ON "public"."nonprofits" USING "hnsw" ("mission_embedding" "extensions"."vector_cosine_ops") WITH ("m"='16', "ef_construction"='64');



CREATE INDEX "idx_nonprofits_operating_scale" ON "public"."nonprofits" USING "btree" ("operating_scale");



CREATE INDEX "idx_nonprofits_owner_id" ON "public"."nonprofits" USING "btree" ("owner_id");



CREATE INDEX "idx_nonprofits_pending_owner_id" ON "public"."nonprofits" USING "btree" ("pending_owner_id");



CREATE INDEX "idx_nonprofits_quality" ON "public"."nonprofits" USING "btree" ("quality_score") WHERE ("status" = 'active'::"text");



CREATE INDEX "idx_nonprofits_quality_priority" ON "public"."nonprofits" USING "btree" ("is_priority" DESC, "quality_score" DESC, "name") WHERE ("status" = 'active'::"text");



CREATE INDEX "idx_nonprofits_service_area" ON "public"."nonprofits" USING "btree" ("service_area");



CREATE INDEX "idx_nonprofits_spatial_bbox" ON "public"."nonprofits" USING "btree" ("latitude", "longitude") WHERE (("status" = 'active'::"text") AND ("latitude" IS NOT NULL) AND ("longitude" IS NOT NULL) AND ("website_url" IS NOT NULL));



COMMENT ON INDEX "public"."idx_nonprofits_spatial_bbox" IS 'Composite index for efficient bounding-box viewport queries on the map.';



CREATE INDEX "idx_nonprofits_startup_stage" ON "public"."nonprofits" USING "btree" ("startup_stage");



CREATE INDEX "idx_nonprofits_theme_color" ON "public"."nonprofits" USING "btree" ("theme_color");



CREATE INDEX "idx_nonprofits_verification_status" ON "public"."nonprofits" USING "btree" ("verification_status");



CREATE INDEX "idx_np_budget_tier" ON "public"."nonprofits" USING "btree" ("estimated_budget_tier");



CREATE INDEX "idx_np_founding_decade" ON "public"."nonprofits" USING "btree" ("estimated_founding_decade");



CREATE INDEX "idx_np_rel_from" ON "public"."nonprofit_relationships" USING "btree" ("from_nonprofit_id");



CREATE INDEX "idx_np_rel_to" ON "public"."nonprofit_relationships" USING "btree" ("to_nonprofit_id");



CREATE INDEX "idx_np_rel_type" ON "public"."nonprofit_relationships" USING "btree" ("relationship_type");



CREATE INDEX "idx_np_staff_tier" ON "public"."nonprofits" USING "btree" ("estimated_staff_tier");



CREATE INDEX "idx_np_tax_class" ON "public"."nonprofits" USING "btree" ("tax_classification");



CREATE INDEX "idx_np_transparency" ON "public"."nonprofits" USING "btree" ("transparency_tier");



CREATE UNIQUE INDEX "idx_org_active_assignment_per_position" ON "public"."org_position_assignments" USING "btree" ("position_id") WHERE (("ended_at" IS NULL) AND ("status" = 'active'::"text"));



CREATE INDEX "idx_org_assignments_nonprofit" ON "public"."org_position_assignments" USING "btree" ("nonprofit_id", "position_id");



CREATE INDEX "idx_org_positions_nonprofit" ON "public"."org_positions" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_org_reporting_nonprofit" ON "public"."org_reporting_lines" USING "btree" ("nonprofit_id", "parent_position_id", "child_position_id");



CREATE INDEX "idx_org_routes_nonprofit" ON "public"."org_capability_routes" USING "btree" ("nonprofit_id", "capability_key");



CREATE INDEX "idx_participation_nonprofit" ON "public"."community_participation" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_phil_assistant_runs_assistant" ON "public"."phil_assistant_runs" USING "btree" ("nonprofit_id", "assistant_key", "created_at" DESC);



CREATE INDEX "idx_phil_assistant_runs_conversation" ON "public"."phil_assistant_runs" USING "btree" ("conversation_id", "created_at" DESC);



CREATE INDEX "idx_phil_assistant_runs_nonprofit" ON "public"."phil_assistant_runs" USING "btree" ("nonprofit_id", "created_at" DESC);



CREATE INDEX "idx_phil_assistant_runs_status_created" ON "public"."phil_assistant_runs" USING "btree" ("nonprofit_id", "assistant_key", "run_status", "created_at" DESC);



CREATE INDEX "idx_phil_audit_logs_nonprofit_id" ON "public"."phil_audit_logs" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_phil_candid_partner_cache_expires" ON "public"."phil_candid_partner_cache" USING "btree" ("expires_at");



CREATE INDEX "idx_phil_candid_partner_cache_nonprofit" ON "public"."phil_candid_partner_cache" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_phil_circuit_breakers_state" ON "public"."phil_circuit_breakers" USING "btree" ("state", "updated_at" DESC);



CREATE INDEX "idx_phil_context_assets_nonprofit_assistant" ON "public"."phil_context_assets" USING "btree" ("nonprofit_id", "assistant_key", "created_at" DESC);



CREATE INDEX "idx_phil_context_assets_task" ON "public"."phil_context_assets" USING "btree" ("task_id", "created_at" DESC);



CREATE INDEX "idx_phil_context_type" ON "public"."phil_interactions" USING "btree" ("context_type");



CREATE INDEX "idx_phil_conversations_archived" ON "public"."phil_conversations" USING "btree" ("nonprofit_id", "user_id", "archived_at", "updated_at" DESC);



CREATE INDEX "idx_phil_conversations_mode_key" ON "public"."phil_conversations" USING "btree" ("nonprofit_id", "user_id", "mode_key", "updated_at" DESC);



CREATE INDEX "idx_phil_conversations_nonprofit_id" ON "public"."phil_conversations" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_phil_conversations_pinned" ON "public"."phil_conversations" USING "btree" ("nonprofit_id", "user_id", "pinned_at" DESC, "updated_at" DESC);



CREATE INDEX "idx_phil_conversations_user_id" ON "public"."phil_conversations" USING "btree" ("user_id");



CREATE INDEX "idx_phil_feedback_assistant_run" ON "public"."phil_feedback" USING "btree" ("assistant_run_id") WHERE ("assistant_run_id" IS NOT NULL);



CREATE INDEX "idx_phil_feedback_conversation" ON "public"."phil_feedback" USING "btree" ("conversation_id") WHERE ("conversation_id" IS NOT NULL);



CREATE INDEX "idx_phil_feedback_nonprofit_created" ON "public"."phil_feedback" USING "btree" ("nonprofit_id", "created_at" DESC);



CREATE INDEX "idx_phil_governance_events_nonprofit" ON "public"."phil_governance_events" USING "btree" ("nonprofit_id", "created_at" DESC);



CREATE INDEX "idx_phil_governance_events_target" ON "public"."phil_governance_events" USING "btree" ("target_type", "target_id", "created_at" DESC);



CREATE INDEX "idx_phil_jobs_nonprofit_created" ON "public"."phil_jobs" USING "btree" ("nonprofit_id", "created_at" DESC);



CREATE INDEX "idx_phil_jobs_user_created" ON "public"."phil_jobs" USING "btree" ("user_id", "created_at" DESC);



CREATE INDEX "idx_phil_long_term_memory_nonprofit_id" ON "public"."phil_long_term_memory" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_phil_member_contexts_nonprofit_profile" ON "public"."phil_member_contexts" USING "btree" ("nonprofit_id", "profile_id");



CREATE INDEX "idx_phil_memory_active_scope" ON "public"."phil_memory_entries" USING "btree" ("nonprofit_id", "assistant_key", "memory_type", "updated_at" DESC) WHERE ("status" = ANY (ARRAY['active'::"text", 'approved'::"text", 'candidate'::"text"]));



CREATE INDEX "idx_phil_memory_entries_expires_at" ON "public"."phil_memory_entries" USING "btree" ("nonprofit_id", "expires_at") WHERE (("expires_at" IS NOT NULL) AND ("status" = ANY (ARRAY['active'::"text", 'candidate'::"text"])));



CREATE UNIQUE INDEX "idx_phil_memory_entries_fingerprint_live" ON "public"."phil_memory_entries" USING "btree" ("nonprofit_id", COALESCE("assistant_key", ''::"text"), "memory_type", "fingerprint") WHERE ("status" = ANY (ARRAY['candidate'::"text", 'active'::"text", 'approved'::"text"]));



CREATE INDEX "idx_phil_memory_entries_last_accessed" ON "public"."phil_memory_entries" USING "btree" ("nonprofit_id", "last_accessed_at" NULLS FIRST) WHERE (("status" = ANY (ARRAY['active'::"text", 'candidate'::"text"])) AND ("pinned" = false));



CREATE INDEX "idx_phil_memory_entries_profile_scope" ON "public"."phil_memory_entries" USING "btree" ("profile_id", "nonprofit_id", "memory_type", "updated_at" DESC);



CREATE INDEX "idx_phil_memory_entries_source_asset" ON "public"."phil_memory_entries" USING "btree" ("source_asset_id");



CREATE INDEX "idx_phil_memory_nonprofit" ON "public"."phil_memory_entries" USING "btree" ("nonprofit_id", "assistant_key", "memory_type", "status", "created_at" DESC);



CREATE INDEX "idx_phil_memory_nonprofit_updated" ON "public"."phil_memory_entries" USING "btree" ("nonprofit_id", "assistant_key", "updated_at" DESC);



CREATE INDEX "idx_phil_memory_task_updated" ON "public"."phil_memory_entries" USING "btree" ("nonprofit_id", "task_id", "updated_at" DESC);



CREATE INDEX "idx_phil_nonprofit" ON "public"."phil_interactions" USING "btree" ("nonprofit_id", "created_at" DESC);



CREATE INDEX "idx_phil_online_grades_nonprofit_created" ON "public"."phil_online_grades" USING "btree" ("nonprofit_id", "created_at" DESC);



CREATE INDEX "idx_phil_online_grades_skill_created" ON "public"."phil_online_grades" USING "btree" ("skill_key", "created_at" DESC) WHERE ("skill_key" IS NOT NULL);



CREATE INDEX "idx_phil_phase_artifacts_nonprofit" ON "public"."phil_phase_artifacts" USING "btree" ("nonprofit_id", "created_at" DESC);



CREATE INDEX "idx_phil_phase_artifacts_run" ON "public"."phil_phase_artifacts" USING "btree" ("run_id", "created_at");



CREATE INDEX "idx_phil_preferences_context_hash" ON "public"."phil_preferences" USING "btree" ("context_hash");



CREATE INDEX "idx_phil_preferences_nonprofit_created" ON "public"."phil_preferences" USING "btree" ("nonprofit_id", "created_at" DESC);



CREATE INDEX "idx_phil_preferences_skill" ON "public"."phil_preferences" USING "btree" ("skill_key", "created_at" DESC) WHERE ("skill_key" IS NOT NULL);



CREATE INDEX "idx_phil_tasks_conversation" ON "public"."phil_tasks" USING "btree" ("conversation_id", "updated_at" DESC);



CREATE INDEX "idx_phil_tasks_nonprofit_assistant" ON "public"."phil_tasks" USING "btree" ("nonprofit_id", "assistant_key", "updated_at" DESC);



CREATE INDEX "idx_phil_token_meter_events_nonprofit_period" ON "public"."phil_token_meter_events" USING "btree" ("nonprofit_id", "billing_period_utc" DESC);



CREATE INDEX "idx_phil_token_meter_events_profile_period" ON "public"."phil_token_meter_events" USING "btree" ("nonprofit_id", "profile_id", "billing_period_utc" DESC);



CREATE INDEX "idx_phil_user" ON "public"."phil_interactions" USING "btree" ("user_id", "created_at" DESC);



CREATE INDEX "idx_phil_user_profiles_updated_at" ON "public"."phil_user_profiles" USING "btree" ("updated_at" DESC);



CREATE INDEX "idx_phil_work_items_nonprofit" ON "public"."phil_work_items" USING "btree" ("nonprofit_id", "status", "created_at" DESC);



CREATE INDEX "idx_phil_work_items_status_created" ON "public"."phil_work_items" USING "btree" ("nonprofit_id", "status", "created_at" DESC);



CREATE INDEX "idx_phil_workflow_requests_nonprofit_created" ON "public"."phil_workflow_requests" USING "btree" ("nonprofit_id", "created_at" DESC);



CREATE INDEX "idx_plaid_accounts_connection" ON "public"."plaid_accounts" USING "btree" ("plaid_connection_id");



CREATE INDEX "idx_plaid_accounts_nonprofit" ON "public"."plaid_accounts" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_plaid_connections_nonprofit" ON "public"."plaid_connections" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_plaid_connections_status" ON "public"."plaid_connections" USING "btree" ("status") WHERE ("status" = 'active'::"text");



CREATE INDEX "idx_platform_revenue_event_id" ON "public"."platform_revenue" USING "btree" ("event_id");



CREATE INDEX "idx_platform_revenue_nonprofit_id" ON "public"."platform_revenue" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_platform_revenue_ticket_id" ON "public"."platform_revenue" USING "btree" ("ticket_id");



CREATE INDEX "idx_profiles_email" ON "public"."profiles" USING "btree" ("email");



CREATE INDEX "idx_programs_campaign" ON "public"."nonprofit_programs" USING "btree" ("campaign_id") WHERE ("campaign_id" IS NOT NULL);



CREATE INDEX "idx_protocol_requests_nonprofit_id" ON "public"."protocol_requests" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_protocol_requests_profile_id" ON "public"."protocol_requests" USING "btree" ("profile_id");



CREATE INDEX "idx_qb_connections_active" ON "public"."qb_connections" USING "btree" ("nonprofit_id", "is_active");



CREATE INDEX "idx_qb_connections_created_by" ON "public"."qb_connections" USING "btree" ("created_by");



CREATE INDEX "idx_qb_connections_nonprofit" ON "public"."qb_connections" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_rate_limit_usage_identifier_endpoint" ON "public"."rate_limit_usage" USING "btree" ("identifier", "endpoint");



CREATE INDEX "idx_recurring_expenses_nonprofit" ON "public"."recurring_expenses" USING "btree" ("nonprofit_id");



CREATE UNIQUE INDEX "idx_recurring_giving_series_external_unique" ON "public"."recurring_giving_series" USING "btree" ("nonprofit_id", "connector_id", "external_id") WHERE ("external_id" IS NOT NULL);



CREATE INDEX "idx_recurring_giving_series_nonprofit" ON "public"."recurring_giving_series" USING "btree" ("nonprofit_id", "status");



CREATE INDEX "idx_saved_profile" ON "public"."saved_nonprofits" USING "btree" ("profile_id");



CREATE INDEX "idx_search_queries_profile" ON "public"."search_queries" USING "btree" ("profile_id", "created_at" DESC) WHERE ("profile_id" IS NOT NULL);



CREATE INDEX "idx_search_queries_recent" ON "public"."search_queries" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_sf_connections_active" ON "public"."sf_connections" USING "btree" ("nonprofit_id", "is_active") WHERE ("is_active" = true);



CREATE INDEX "idx_sf_connections_created_by" ON "public"."sf_connections" USING "btree" ("created_by");



CREATE INDEX "idx_sf_connections_nonprofit" ON "public"."sf_connections" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_shares_profile" ON "public"."impact_shares" USING "btree" ("profile_id");



CREATE INDEX "idx_si_fips" ON "public"."social_indicators" USING "btree" ("fips");



CREATE INDEX "idx_si_indicator" ON "public"."social_indicators" USING "btree" ("indicator");



CREATE INDEX "idx_si_period" ON "public"."social_indicators" USING "btree" ("year" DESC, "month" DESC);



CREATE INDEX "idx_sms_alert_log_nonprofit" ON "public"."sms_alert_log" USING "btree" ("nonprofit_id", "sent_at" DESC);



CREATE INDEX "idx_sms_conversations_nonprofit" ON "public"."sms_conversations" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_sms_conversations_phone" ON "public"."sms_conversations" USING "btree" ("phone");



CREATE INDEX "idx_social_connections_connected_by" ON "public"."social_connections" USING "btree" ("connected_by");



CREATE INDEX "idx_social_connections_nonprofit" ON "public"."social_connections" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_social_connections_platform" ON "public"."social_connections" USING "btree" ("nonprofit_id", "platform");



CREATE INDEX "idx_social_post_drafts_created_by" ON "public"."social_post_drafts" USING "btree" ("created_by");



CREATE INDEX "idx_social_post_drafts_nonprofit" ON "public"."social_post_drafts" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_social_post_drafts_scheduled" ON "public"."social_post_drafts" USING "btree" ("scheduled_for") WHERE ("status" = 'scheduled'::"text");



CREATE INDEX "idx_social_post_drafts_status" ON "public"."social_post_drafts" USING "btree" ("nonprofit_id", "status");



CREATE INDEX "idx_tc_dm_members" ON "public"."team_channels" USING "gin" ("dm_members") WHERE ("is_dm" = true);



CREATE INDEX "idx_tc_nonprofit" ON "public"."team_channels" USING "btree" ("nonprofit_id", "created_at");



CREATE INDEX "idx_tcr_user" ON "public"."team_channel_reads" USING "btree" ("user_id");



CREATE INDEX "idx_team_assign_campaign" ON "public"."team_assignments" USING "btree" ("campaign_id") WHERE ("campaign_id" IS NOT NULL);



CREATE INDEX "idx_team_assign_event" ON "public"."team_assignments" USING "btree" ("event_id") WHERE ("event_id" IS NOT NULL);



CREATE INDEX "idx_team_assign_grant" ON "public"."team_assignments" USING "btree" ("grant_application_id") WHERE ("grant_application_id" IS NOT NULL);



CREATE INDEX "idx_team_assign_nonprofit" ON "public"."team_assignments" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_team_assign_profile" ON "public"."team_assignments" USING "btree" ("profile_id");



CREATE INDEX "idx_team_assign_program" ON "public"."team_assignments" USING "btree" ("program_id") WHERE ("program_id" IS NOT NULL);



CREATE INDEX "idx_team_channels_created_by" ON "public"."team_channels" USING "btree" ("created_by");



CREATE INDEX "idx_team_messages_user_id" ON "public"."team_messages" USING "btree" ("user_id");



CREATE INDEX "idx_tickets_buyer" ON "public"."event_tickets" USING "btree" ("buyer_id");



CREATE INDEX "idx_tickets_code" ON "public"."event_tickets" USING "btree" ("ticket_code");



CREATE INDEX "idx_tickets_event" ON "public"."event_tickets" USING "btree" ("event_id");



CREATE INDEX "idx_tickets_nonprofit" ON "public"."event_tickets" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_tickets_status" ON "public"."event_tickets" USING "btree" ("payment_status");



CREATE INDEX "idx_tm_channel" ON "public"."team_messages" USING "btree" ("channel_id", "created_at");



CREATE INDEX "idx_tm_nonprofit" ON "public"."team_messages" USING "btree" ("nonprofit_id", "created_at" DESC);



CREATE INDEX "idx_translation_jobs_nonprofit_id" ON "public"."translation_jobs" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_translation_jobs_requested_by" ON "public"."translation_jobs" USING "btree" ("requested_by");



CREATE INDEX "idx_translation_jobs_status_created_at" ON "public"."translation_jobs" USING "btree" ("status", "created_at" DESC);



CREATE INDEX "idx_vendor_invoices_nonprofit" ON "public"."vendor_invoices" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_vendor_invoices_status" ON "public"."vendor_invoices" USING "btree" ("status");



CREATE INDEX "idx_vendor_invoices_vendor" ON "public"."vendor_invoices" USING "btree" ("vendor_id");



CREATE INDEX "idx_vendors_nonprofit" ON "public"."vendors" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_vol_opps_lat_lng" ON "public"."volunteer_opportunities" USING "btree" ("latitude", "longitude") WHERE (("latitude" IS NOT NULL) AND ("longitude" IS NOT NULL));



CREATE INDEX "idx_vol_opps_nonprofit" ON "public"."volunteer_opportunities" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_vol_opps_start_date" ON "public"."volunteer_opportunities" USING "btree" ("start_date");



CREATE INDEX "idx_vol_opps_status" ON "public"."volunteer_opportunities" USING "btree" ("status");



CREATE INDEX "idx_volunteer_hours_nonprofit_id" ON "public"."volunteer_hours" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_volunteer_hours_profile_id" ON "public"."volunteer_hours" USING "btree" ("profile_id");



CREATE INDEX "idx_volunteer_hours_verified_by" ON "public"."volunteer_hours" USING "btree" ("verified_by");



CREATE INDEX "idx_volunteer_logs_nonprofit" ON "public"."volunteer_logs" USING "btree" ("nonprofit_id");



CREATE INDEX "idx_volunteer_logs_profile_id" ON "public"."volunteer_logs" USING "btree" ("profile_id");



CREATE INDEX "idx_volunteer_logs_verified_by" ON "public"."volunteer_logs" USING "btree" ("verified_by");



CREATE INDEX "idx_volunteer_opportunities_created_by" ON "public"."volunteer_opportunities" USING "btree" ("created_by");



CREATE INDEX "idx_volunteer_people_email" ON "public"."volunteer_people" USING "btree" ("nonprofit_id", "email");



CREATE INDEX "idx_volunteer_people_name" ON "public"."volunteer_people" USING "btree" ("nonprofit_id", "last_name", "first_name");



CREATE INDEX "idx_volunteer_people_nonprofit" ON "public"."volunteer_people" USING "btree" ("nonprofit_id", "status");



CREATE INDEX "idx_volunteer_value_settings_updated_by" ON "public"."volunteer_value_settings" USING "btree" ("updated_by");



CREATE UNIQUE INDEX "idx_webhook_outbox_idempotency" ON "public"."webhook_outbox" USING "btree" ("idempotency_key");



CREATE INDEX "idx_webhook_outbox_pending" ON "public"."webhook_outbox" USING "btree" ("status", "next_retry_at", "created_at");



CREATE UNIQUE INDEX "nonprofit_enrichment_jobs_one_active" ON "public"."nonprofit_enrichment_jobs" USING "btree" ("nonprofit_id") WHERE ("status" = ANY (ARRAY['queued'::"text", 'processing'::"text"]));



CREATE INDEX "nonprofit_knowledge_base_embedding_hnsw_idx" ON "public"."nonprofit_knowledge_base" USING "hnsw" ("embedding" "extensions"."vector_cosine_ops") WHERE ("embedding" IS NOT NULL);



CREATE INDEX "nonprofits_embedding_idx" ON "public"."nonprofits" USING "ivfflat" ("embedding" "extensions"."vector_cosine_ops") WITH ("lists"='100');



CREATE UNIQUE INDEX "phil_token_meter_events_run_unique" ON "public"."phil_token_meter_events" USING "btree" ("phil_assistant_run_id");



CREATE UNIQUE INDEX "uniq_phil_online_grades_run_model_rubric" ON "public"."phil_online_grades" USING "btree" ("assistant_run_id", "grader_model", "criteria_hash");



CREATE UNIQUE INDEX "uniq_phil_preferences_run_chosen_rejected" ON "public"."phil_preferences" USING "btree" ("assistant_run_id", "md5"("chosen"), "md5"("rejected")) WHERE ("assistant_run_id" IS NOT NULL);



CREATE UNIQUE INDEX "uq_donations_lgl_gift_id" ON "public"."donations" USING "btree" ("lgl_gift_id") WHERE ("lgl_gift_id" IS NOT NULL);



CREATE OR REPLACE TRIGGER "audit_campaign_created_after_insert" AFTER INSERT ON "public"."campaigns" FOR EACH ROW EXECUTE FUNCTION "public"."audit_dashboard_entity_created"();



CREATE OR REPLACE TRIGGER "audit_event_created_after_insert" AFTER INSERT ON "public"."nonprofit_events" FOR EACH ROW EXECUTE FUNCTION "public"."audit_dashboard_entity_created"();



CREATE OR REPLACE TRIGGER "audit_program_created_after_insert" AFTER INSERT ON "public"."nonprofit_programs" FOR EACH ROW EXECUTE FUNCTION "public"."audit_dashboard_entity_created"();



CREATE OR REPLACE TRIGGER "audit_volunteer_opportunity_created_after_insert" AFTER INSERT ON "public"."volunteer_opportunities" FOR EACH ROW EXECUTE FUNCTION "public"."audit_dashboard_entity_created"();



CREATE OR REPLACE TRIGGER "event_rsvps_fill_nonprofit_id_trg" BEFORE INSERT ON "public"."event_rsvps" FOR EACH ROW EXECUTE FUNCTION "public"."event_rsvps_fill_nonprofit_id"();



CREATE OR REPLACE TRIGGER "on_campaign_change_update_nonprofit" AFTER INSERT OR DELETE OR UPDATE ON "public"."campaigns" FOR EACH ROW EXECUTE FUNCTION "public"."update_nonprofit_active_campaigns"();



CREATE OR REPLACE TRIGGER "on_donation_update_nonprofit_stats" AFTER INSERT OR DELETE OR UPDATE ON "public"."donations" FOR EACH ROW EXECUTE FUNCTION "public"."update_nonprofit_donation_stats"();



CREATE OR REPLACE TRIGGER "on_grant_sync_queue_insert" AFTER INSERT ON "public"."grant_sync_queue" FOR EACH ROW WHEN (("new"."status" = 'pending'::"text")) EXECUTE FUNCTION "public"."trigger_grant_worker"();



CREATE OR REPLACE TRIGGER "on_team_change_update_tier" AFTER INSERT OR DELETE OR UPDATE ON "public"."nonprofit_team" FOR EACH ROW EXECUTE FUNCTION "public"."update_nonprofit_staff_tier"();



CREATE OR REPLACE TRIGGER "onboarding_leads_updated_at" BEFORE UPDATE ON "public"."onboarding_leads" FOR EACH ROW EXECUTE FUNCTION "public"."update_onboarding_leads_updated_at"();



CREATE OR REPLACE TRIGGER "prevent_mass_delete_grants" BEFORE DELETE ON "public"."nonprofit_grants" FOR EACH STATEMENT EXECUTE FUNCTION "public"."prevent_mass_delete"();



CREATE OR REPLACE TRIGGER "prevent_mass_delete_nonprofits" BEFORE DELETE ON "public"."nonprofits" FOR EACH STATEMENT EXECUTE FUNCTION "public"."prevent_mass_delete"();



CREATE OR REPLACE TRIGGER "set_campaign_creator_before_insert" BEFORE INSERT ON "public"."campaigns" FOR EACH ROW EXECUTE FUNCTION "public"."set_dashboard_entity_creator"();



CREATE OR REPLACE TRIGGER "set_event_creator_before_insert" BEFORE INSERT ON "public"."nonprofit_events" FOR EACH ROW EXECUTE FUNCTION "public"."set_dashboard_entity_creator"();



CREATE OR REPLACE TRIGGER "set_program_creator_before_insert" BEFORE INSERT ON "public"."nonprofit_programs" FOR EACH ROW EXECUTE FUNCTION "public"."set_dashboard_entity_creator"();



CREATE OR REPLACE TRIGGER "set_social_connections_updated_at" BEFORE UPDATE ON "public"."social_connections" FOR EACH ROW EXECUTE FUNCTION "public"."update_social_updated_at"();



CREATE OR REPLACE TRIGGER "set_social_post_drafts_updated_at" BEFORE UPDATE ON "public"."social_post_drafts" FOR EACH ROW EXECUTE FUNCTION "public"."update_social_updated_at"();



CREATE OR REPLACE TRIGGER "set_volunteer_opportunity_creator_before_insert" BEFORE INSERT ON "public"."volunteer_opportunities" FOR EACH ROW EXECUTE FUNCTION "public"."set_dashboard_entity_creator"();



CREATE OR REPLACE TRIGGER "tr_audit_crm_contacts" AFTER INSERT OR DELETE OR UPDATE ON "public"."crm_contacts" FOR EACH ROW EXECUTE FUNCTION "public"."fn_audit_log"();



CREATE OR REPLACE TRIGGER "tr_audit_donations" AFTER INSERT OR DELETE OR UPDATE ON "public"."donations" FOR EACH ROW EXECUTE FUNCTION "public"."fn_audit_log"();



CREATE OR REPLACE TRIGGER "tr_audit_events" AFTER INSERT OR DELETE OR UPDATE ON "public"."nonprofit_events" FOR EACH ROW EXECUTE FUNCTION "public"."log_admin_action"();



CREATE OR REPLACE TRIGGER "tr_audit_grant_opportunities" AFTER INSERT OR DELETE OR UPDATE ON "public"."grant_opportunities" FOR EACH ROW EXECUTE FUNCTION "public"."fn_audit_log"();



CREATE OR REPLACE TRIGGER "tr_audit_nonprofit_admins" AFTER INSERT OR DELETE OR UPDATE ON "public"."nonprofit_admins" FOR EACH ROW EXECUTE FUNCTION "public"."fn_audit_log"();



CREATE OR REPLACE TRIGGER "tr_audit_nonprofit_invitations" AFTER INSERT OR DELETE OR UPDATE ON "public"."nonprofit_invitations" FOR EACH ROW EXECUTE FUNCTION "public"."fn_audit_log"();



CREATE OR REPLACE TRIGGER "tr_audit_nonprofits" AFTER INSERT OR DELETE OR UPDATE ON "public"."nonprofits" FOR EACH ROW EXECUTE FUNCTION "public"."fn_audit_log"();



CREATE OR REPLACE TRIGGER "tr_audit_profiles" AFTER INSERT OR DELETE OR UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."log_admin_action"();



CREATE OR REPLACE TRIGGER "tr_auto_rsvp_on_ticket" AFTER INSERT OR UPDATE ON "public"."event_tickets" FOR EACH ROW EXECUTE FUNCTION "public"."auto_rsvp_on_ticket_purchase"();



CREATE OR REPLACE TRIGGER "tr_check_capacity" BEFORE INSERT ON "public"."event_tickets" FOR EACH ROW EXECUTE FUNCTION "public"."check_event_capacity"();



CREATE OR REPLACE TRIGGER "tr_update_attendee_count" AFTER INSERT OR UPDATE ON "public"."event_tickets" FOR EACH ROW EXECUTE FUNCTION "public"."update_event_attendee_count"();



CREATE OR REPLACE TRIGGER "translation_jobs_updated_at" BEFORE UPDATE ON "public"."translation_jobs" FOR EACH ROW EXECUTE FUNCTION "public"."update_translation_jobs_updated_at"();



CREATE OR REPLACE TRIGGER "trg_assistant_conversation_updated" BEFORE UPDATE ON "public"."assistant_conversations" FOR EACH ROW EXECUTE FUNCTION "public"."update_assistant_conversation_timestamp"();



CREATE OR REPLACE TRIGGER "trg_donation_sms_alert" AFTER INSERT ON "public"."donations" FOR EACH ROW EXECUTE FUNCTION "public"."notify_donation_received"();



CREATE OR REPLACE TRIGGER "trg_grant_quality_score" BEFORE INSERT OR UPDATE ON "public"."grant_opportunities" FOR EACH ROW EXECUTE FUNCTION "public"."update_grant_quality_score"();



CREATE OR REPLACE TRIGGER "trg_notify_team_on_message" AFTER INSERT ON "public"."team_messages" FOR EACH ROW EXECUTE FUNCTION "public"."notify_team_on_message"();



CREATE OR REPLACE TRIGGER "trg_team_message_updated" BEFORE UPDATE ON "public"."team_messages" FOR EACH ROW EXECUTE FUNCTION "public"."update_team_message_timestamp"();



CREATE OR REPLACE TRIGGER "trigger_campaign_comms_updated_at" BEFORE UPDATE ON "public"."campaign_communications" FOR EACH ROW EXECUTE FUNCTION "public"."update_campaigns_updated_at"();



CREATE OR REPLACE TRIGGER "trigger_campaign_needs_updated" BEFORE UPDATE ON "public"."campaign_needs" FOR EACH ROW EXECUTE FUNCTION "public"."update_campaign_needs_timestamp"();



CREATE OR REPLACE TRIGGER "trigger_campaign_tasks_updated_at" BEFORE UPDATE ON "public"."campaign_tasks" FOR EACH ROW EXECUTE FUNCTION "public"."update_campaigns_updated_at"();



CREATE OR REPLACE TRIGGER "trigger_donation_update_fund" AFTER INSERT OR DELETE OR UPDATE ON "public"."donations" FOR EACH ROW EXECUTE FUNCTION "public"."on_donation_update_fund"();



CREATE OR REPLACE TRIGGER "trigger_grant_status_change" AFTER UPDATE ON "public"."nonprofit_grant_applications" FOR EACH ROW WHEN (("old"."status" IS DISTINCT FROM "new"."status")) EXECUTE FUNCTION "public"."on_grant_status_change"();



CREATE OR REPLACE TRIGGER "trigger_org_capability_routes_updated_at" BEFORE UPDATE ON "public"."org_capability_routes" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trigger_org_positions_updated_at" BEFORE UPDATE ON "public"."org_positions" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trigger_phil_context_assets_updated_at" BEFORE UPDATE ON "public"."phil_context_assets" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trigger_phil_jobs_updated_at" BEFORE UPDATE ON "public"."phil_jobs" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trigger_phil_member_contexts_updated_at" BEFORE UPDATE ON "public"."phil_member_contexts" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trigger_phil_memory_entries_entity_version" BEFORE UPDATE ON "public"."phil_memory_entries" FOR EACH ROW EXECUTE FUNCTION "public"."increment_entity_version"();



CREATE OR REPLACE TRIGGER "trigger_phil_memory_entries_updated_at" BEFORE UPDATE ON "public"."phil_memory_entries" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trigger_phil_tasks_updated_at" BEFORE UPDATE ON "public"."phil_tasks" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trigger_phil_user_profiles_updated_at" BEFORE UPDATE ON "public"."phil_user_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trigger_phil_work_items_entity_version" BEFORE UPDATE ON "public"."phil_work_items" FOR EACH ROW EXECUTE FUNCTION "public"."increment_entity_version"();



CREATE OR REPLACE TRIGGER "trigger_phil_work_items_updated_at" BEFORE UPDATE ON "public"."phil_work_items" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trigger_team_assignments_updated_at" BEFORE UPDATE ON "public"."team_assignments" FOR EACH ROW EXECUTE FUNCTION "public"."update_team_assignments_updated_at"();



CREATE OR REPLACE TRIGGER "trigger_tracking_updated" BEFORE UPDATE ON "public"."donation_impact_tracking" FOR EACH ROW EXECUTE FUNCTION "public"."update_tracking_timestamp"();



CREATE OR REPLACE TRIGGER "trigger_update_need_funded" AFTER INSERT OR UPDATE ON "public"."donation_impact_tracking" FOR EACH ROW EXECUTE FUNCTION "public"."update_campaign_need_funded"();



CREATE OR REPLACE TRIGGER "update_compliance_reports_updated_at" BEFORE UPDATE ON "public"."compliance_reports" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_crm_contact_identities_updated_at" BEFORE UPDATE ON "public"."crm_contact_identities" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_donor_profiles_updated_at" BEFORE UPDATE ON "public"."donor_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_fundraising_dimensions_updated_at" BEFORE UPDATE ON "public"."fundraising_dimensions" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_grant_applications_updated_at" BEFORE UPDATE ON "public"."nonprofit_grant_applications" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_grant_opportunities_updated_at" BEFORE UPDATE ON "public"."grant_opportunities" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_grant_profiles_updated_at" BEFORE UPDATE ON "public"."nonprofit_grant_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_integration_connectors_updated_at" BEFORE UPDATE ON "public"."integration_connectors" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_integration_field_mappings_updated_at" BEFORE UPDATE ON "public"."integration_field_mappings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_kb_folders_updated_at" BEFORE UPDATE ON "public"."nonprofit_knowledge_folders" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_lgl_connections_updated_at" BEFORE UPDATE ON "public"."lgl_connections" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_nonprofit_admins_updated_at" BEFORE UPDATE ON "public"."nonprofit_admins" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_nonprofit_claims_updated_at" BEFORE UPDATE ON "public"."nonprofit_claims" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_nonprofit_dashboard_provisioning_updated_at" BEFORE UPDATE ON "public"."nonprofit_dashboard_provisioning" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_qb_connections_updated_at" BEFORE UPDATE ON "public"."qb_connections" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_recurring_giving_series_updated_at" BEFORE UPDATE ON "public"."recurring_giving_series" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_sf_connections_updated_at" BEFORE UPDATE ON "public"."sf_connections" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "volunteer_people_updated_at" BEFORE UPDATE ON "public"."volunteer_people" FOR EACH ROW EXECUTE FUNCTION "public"."update_volunteer_people_timestamp"();



CREATE OR REPLACE TRIGGER "volunteer_updated_at" BEFORE UPDATE ON "public"."nonprofit_volunteers" FOR EACH ROW EXECUTE FUNCTION "public"."update_volunteer_timestamp"();



ALTER TABLE ONLY "public"."ai_nonprofit_feedback"
    ADD CONSTRAINT "ai_nonprofit_feedback_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."analytics_events"
    ADD CONSTRAINT "analytics_events_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."nonprofit_events"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."analytics_events"
    ADD CONSTRAINT "analytics_events_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."assistant_action_log"
    ADD CONSTRAINT "assistant_action_log_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."assistant_action_log"
    ADD CONSTRAINT "assistant_action_log_reversed_by_fkey" FOREIGN KEY ("reversed_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."assistant_action_log"
    ADD CONSTRAINT "assistant_action_log_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."assistant_conversations"
    ADD CONSTRAINT "assistant_conversations_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."assistant_conversations"
    ADD CONSTRAINT "assistant_conversations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."audit_logs"
    ADD CONSTRAINT "audit_logs_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id");



ALTER TABLE ONLY "public"."audit_logs"
    ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."campaign_communications"
    ADD CONSTRAINT "campaign_communications_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."campaign_communications"
    ADD CONSTRAINT "campaign_communications_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."campaign_entities"
    ADD CONSTRAINT "campaign_entities_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."campaign_needs"
    ADD CONSTRAINT "campaign_needs_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."campaign_needs"
    ADD CONSTRAINT "campaign_needs_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."campaign_tasks"
    ADD CONSTRAINT "campaign_tasks_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."campaign_tasks"
    ADD CONSTRAINT "campaign_tasks_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."campaigns"
    ADD CONSTRAINT "campaigns_campaign_manager_id_fkey" FOREIGN KEY ("campaign_manager_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."campaigns"
    ADD CONSTRAINT "campaigns_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."campaigns"
    ADD CONSTRAINT "campaigns_linked_program_id_fkey" FOREIGN KEY ("linked_program_id") REFERENCES "public"."nonprofit_programs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."campaigns"
    ADD CONSTRAINT "campaigns_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."campaigns"
    ADD CONSTRAINT "campaigns_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "public"."nonprofit_programs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."chat_notifications"
    ADD CONSTRAINT "chat_notifications_channel_id_fkey" FOREIGN KEY ("channel_id") REFERENCES "public"."team_channels"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."chat_notifications"
    ADD CONSTRAINT "chat_notifications_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "public"."team_messages"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."chat_notifications"
    ADD CONSTRAINT "chat_notifications_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."chat_notifications"
    ADD CONSTRAINT "chat_notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."community_members"
    ADD CONSTRAINT "community_members_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "public"."communities"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."community_members"
    ADD CONSTRAINT "community_members_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."community_participation"
    ADD CONSTRAINT "community_participation_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "public"."communities"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."community_participation"
    ADD CONSTRAINT "community_participation_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."community_proposals"
    ADD CONSTRAINT "community_proposals_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "public"."communities"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."community_proposals"
    ADD CONSTRAINT "community_proposals_proposer_id_fkey" FOREIGN KEY ("proposer_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."community_votes"
    ADD CONSTRAINT "community_votes_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "public"."community_proposals"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."community_votes"
    ADD CONSTRAINT "community_votes_voter_id_fkey" FOREIGN KEY ("voter_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."compliance_reports"
    ADD CONSTRAINT "compliance_reports_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."crm_contact_identities"
    ADD CONSTRAINT "crm_contact_identities_connector_id_fkey" FOREIGN KEY ("connector_id") REFERENCES "public"."integration_connectors"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."crm_contact_identities"
    ADD CONSTRAINT "crm_contact_identities_crm_contact_id_fkey" FOREIGN KEY ("crm_contact_id") REFERENCES "public"."crm_contacts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."crm_contact_identities"
    ADD CONSTRAINT "crm_contact_identities_last_sync_run_id_fkey" FOREIGN KEY ("last_sync_run_id") REFERENCES "public"."integration_sync_runs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."crm_contact_identities"
    ADD CONSTRAINT "crm_contact_identities_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."crm_contacts"
    ADD CONSTRAINT "crm_contacts_connector_id_fkey" FOREIGN KEY ("connector_id") REFERENCES "public"."integration_connectors"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."crm_contacts"
    ADD CONSTRAINT "crm_contacts_last_sync_run_id_fkey" FOREIGN KEY ("last_sync_run_id") REFERENCES "public"."integration_sync_runs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."crm_contacts"
    ADD CONSTRAINT "crm_contacts_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."donation_impact_tracking"
    ADD CONSTRAINT "donation_impact_tracking_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."donation_impact_tracking"
    ADD CONSTRAINT "donation_impact_tracking_campaign_need_id_fkey" FOREIGN KEY ("campaign_need_id") REFERENCES "public"."campaign_needs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."donation_impact_tracking"
    ADD CONSTRAINT "donation_impact_tracking_donation_id_fkey" FOREIGN KEY ("donation_id") REFERENCES "public"."donations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."donation_impact_tracking"
    ADD CONSTRAINT "donation_impact_tracking_donor_profile_id_fkey" FOREIGN KEY ("donor_profile_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."donation_impact_tracking"
    ADD CONSTRAINT "donation_impact_tracking_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."donations"
    ADD CONSTRAINT "donations_connector_id_fkey" FOREIGN KEY ("connector_id") REFERENCES "public"."integration_connectors"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."donations"
    ADD CONSTRAINT "donations_crm_contact_id_fkey" FOREIGN KEY ("crm_contact_id") REFERENCES "public"."crm_contacts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."donations"
    ADD CONSTRAINT "donations_donor_id_fkey" FOREIGN KEY ("donor_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."donations"
    ADD CONSTRAINT "donations_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."nonprofit_events"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."donations"
    ADD CONSTRAINT "donations_last_sync_run_id_fkey" FOREIGN KEY ("last_sync_run_id") REFERENCES "public"."integration_sync_runs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."donations"
    ADD CONSTRAINT "donations_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."donations"
    ADD CONSTRAINT "donations_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."donations"
    ADD CONSTRAINT "donations_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "public"."nonprofit_programs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."donations"
    ADD CONSTRAINT "donations_recurring_series_id_fkey" FOREIGN KEY ("recurring_series_id") REFERENCES "public"."recurring_giving_series"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."donor_profiles"
    ADD CONSTRAINT "donor_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_promo_codes"
    ADD CONSTRAINT "event_promo_codes_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."nonprofit_events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_promo_codes"
    ADD CONSTRAINT "event_promo_codes_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_revenue"
    ADD CONSTRAINT "event_revenue_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."event_revenue"
    ADD CONSTRAINT "event_revenue_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_rsvps"
    ADD CONSTRAINT "event_rsvps_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."nonprofit_events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_rsvps"
    ADD CONSTRAINT "event_rsvps_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_tickets"
    ADD CONSTRAINT "event_tickets_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."event_tickets"
    ADD CONSTRAINT "event_tickets_checked_in_by_fkey" FOREIGN KEY ("checked_in_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."event_tickets"
    ADD CONSTRAINT "event_tickets_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."nonprofit_events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_tickets"
    ADD CONSTRAINT "event_tickets_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_waitlist"
    ADD CONSTRAINT "event_waitlist_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."nonprofit_events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_waitlist"
    ADD CONSTRAINT "event_waitlist_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."expense_requests"
    ADD CONSTRAINT "expense_requests_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."expense_requests"
    ADD CONSTRAINT "expense_requests_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."expense_requests"
    ADD CONSTRAINT "expense_requests_submitted_by_fkey" FOREIGN KEY ("submitted_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."financial_transactions"
    ADD CONSTRAINT "financial_transactions_connector_id_fkey" FOREIGN KEY ("connector_id") REFERENCES "public"."integration_connectors"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."financial_transactions"
    ADD CONSTRAINT "financial_transactions_crm_contact_id_fkey" FOREIGN KEY ("crm_contact_id") REFERENCES "public"."crm_contacts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."financial_transactions"
    ADD CONSTRAINT "financial_transactions_last_sync_run_id_fkey" FOREIGN KEY ("last_sync_run_id") REFERENCES "public"."integration_sync_runs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."financial_transactions"
    ADD CONSTRAINT "financial_transactions_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."form_responses"
    ADD CONSTRAINT "form_responses_form_id_fkey" FOREIGN KEY ("form_id") REFERENCES "public"."nonprofit_forms"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."form_responses"
    ADD CONSTRAINT "form_responses_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."foundation_grants_history"
    ADD CONSTRAINT "foundation_grants_history_foundation_ein_fkey" FOREIGN KEY ("foundation_ein") REFERENCES "public"."foundation_profiles"("ein") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."foundation_grants_history"
    ADD CONSTRAINT "foundation_grants_history_matched_nonprofit_id_fkey" FOREIGN KEY ("matched_nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."foundation_nonprofit_matches"
    ADD CONSTRAINT "foundation_nonprofit_matches_foundation_ein_fkey" FOREIGN KEY ("foundation_ein") REFERENCES "public"."foundation_profiles"("ein") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."foundation_nonprofit_matches"
    ADD CONSTRAINT "foundation_nonprofit_matches_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."fundraising_dimensions"
    ADD CONSTRAINT "fundraising_dimensions_connector_id_fkey" FOREIGN KEY ("connector_id") REFERENCES "public"."integration_connectors"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."fundraising_dimensions"
    ADD CONSTRAINT "fundraising_dimensions_last_sync_run_id_fkey" FOREIGN KEY ("last_sync_run_id") REFERENCES "public"."integration_sync_runs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."fundraising_dimensions"
    ADD CONSTRAINT "fundraising_dimensions_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."google_form_syncs"
    ADD CONSTRAINT "google_form_syncs_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."google_workspace_connections"
    ADD CONSTRAINT "google_workspace_connections_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."google_workspace_connections"
    ADD CONSTRAINT "google_workspace_connections_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_grant_applications"
    ADD CONSTRAINT "grant_apps_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nonprofit_grant_applications"
    ADD CONSTRAINT "grant_apps_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "public"."nonprofit_programs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."grant_opportunities"
    ADD CONSTRAINT "grant_opportunities_funder_id_fkey" FOREIGN KEY ("funder_id") REFERENCES "public"."foundation_profiles"("id");



ALTER TABLE ONLY "public"."grant_opportunities"
    ADD CONSTRAINT "grant_opportunities_grant_source_id_fkey" FOREIGN KEY ("grant_source_id") REFERENCES "public"."grant_sources"("id");



ALTER TABLE ONLY "public"."grant_sync_queue"
    ADD CONSTRAINT "grant_sync_queue_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."impact_badges"
    ADD CONSTRAINT "impact_badges_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."impact_shares"
    ADD CONSTRAINT "impact_shares_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."integration_connectors"
    ADD CONSTRAINT "integration_connectors_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."integration_connectors"
    ADD CONSTRAINT "integration_connectors_latest_sync_run_id_fkey" FOREIGN KEY ("latest_sync_run_id") REFERENCES "public"."integration_sync_runs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."integration_connectors"
    ADD CONSTRAINT "integration_connectors_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."integration_field_mappings"
    ADD CONSTRAINT "integration_field_mappings_connector_id_fkey" FOREIGN KEY ("connector_id") REFERENCES "public"."integration_connectors"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."integration_field_mappings"
    ADD CONSTRAINT "integration_field_mappings_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."integration_sync_runs"
    ADD CONSTRAINT "integration_sync_runs_connector_id_fkey" FOREIGN KEY ("connector_id") REFERENCES "public"."integration_connectors"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."integration_sync_runs"
    ADD CONSTRAINT "integration_sync_runs_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."lgl_connections"
    ADD CONSTRAINT "lgl_connections_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."lgl_connections"
    ADD CONSTRAINT "lgl_connections_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_admins"
    ADD CONSTRAINT "nonprofit_admins_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."nonprofit_admins"
    ADD CONSTRAINT "nonprofit_admins_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_admins"
    ADD CONSTRAINT "nonprofit_admins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_agent_usage_events"
    ADD CONSTRAINT "nonprofit_agent_usage_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nonprofit_agent_usage_events"
    ADD CONSTRAINT "nonprofit_agent_usage_events_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_agent_usage"
    ADD CONSTRAINT "nonprofit_agent_usage_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_ai_monthly_usage"
    ADD CONSTRAINT "nonprofit_ai_monthly_usage_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_board"
    ADD CONSTRAINT "nonprofit_board_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_claims"
    ADD CONSTRAINT "nonprofit_claims_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_claims"
    ADD CONSTRAINT "nonprofit_claims_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."nonprofit_collaborations"
    ADD CONSTRAINT "nonprofit_collaborations_initiator_id_fkey" FOREIGN KEY ("initiator_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_collaborations"
    ADD CONSTRAINT "nonprofit_collaborations_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_dashboard_provisioning"
    ADD CONSTRAINT "nonprofit_dashboard_provisioning_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "public"."nonprofit_claims"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_dashboard_provisioning"
    ADD CONSTRAINT "nonprofit_dashboard_provisioning_claimant_id_fkey" FOREIGN KEY ("claimant_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nonprofit_dashboard_provisioning"
    ADD CONSTRAINT "nonprofit_dashboard_provisioning_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_enrichment_jobs"
    ADD CONSTRAINT "nonprofit_enrichment_jobs_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_events"
    ADD CONSTRAINT "nonprofit_events_beneficiary_nonprofit_id_fkey" FOREIGN KEY ("beneficiary_nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nonprofit_events"
    ADD CONSTRAINT "nonprofit_events_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nonprofit_events"
    ADD CONSTRAINT "nonprofit_events_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nonprofit_events"
    ADD CONSTRAINT "nonprofit_events_host_id_fkey" FOREIGN KEY ("host_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nonprofit_events"
    ADD CONSTRAINT "nonprofit_events_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_events"
    ADD CONSTRAINT "nonprofit_events_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "public"."nonprofit_programs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nonprofit_forms"
    ADD CONSTRAINT "nonprofit_forms_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."nonprofit_forms"
    ADD CONSTRAINT "nonprofit_forms_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_grant_applications"
    ADD CONSTRAINT "nonprofit_grant_applications_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "public"."nonprofit_team"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nonprofit_grant_applications"
    ADD CONSTRAINT "nonprofit_grant_applications_grant_opportunity_id_fkey" FOREIGN KEY ("grant_opportunity_id") REFERENCES "public"."grant_opportunities"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_grant_applications"
    ADD CONSTRAINT "nonprofit_grant_applications_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_grant_profiles"
    ADD CONSTRAINT "nonprofit_grant_profiles_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_grants"
    ADD CONSTRAINT "nonprofit_grants_folder_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "public"."nonprofit_knowledge_folders"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nonprofit_grants"
    ADD CONSTRAINT "nonprofit_grants_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_invitations"
    ADD CONSTRAINT "nonprofit_invitations_invited_by_fkey" FOREIGN KEY ("invited_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."nonprofit_invitations"
    ADD CONSTRAINT "nonprofit_invitations_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_join_requests"
    ADD CONSTRAINT "nonprofit_join_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."nonprofit_join_requests"
    ADD CONSTRAINT "nonprofit_join_requests_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."nonprofit_knowledge_base"
    ADD CONSTRAINT "nonprofit_knowledge_base_folder_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "public"."nonprofit_knowledge_folders"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nonprofit_knowledge_base"
    ADD CONSTRAINT "nonprofit_knowledge_base_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_knowledge_folders"
    ADD CONSTRAINT "nonprofit_knowledge_folders_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_knowledge_folders"
    ADD CONSTRAINT "nonprofit_knowledge_folders_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "public"."nonprofit_knowledge_folders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_media_center"
    ADD CONSTRAINT "nonprofit_media_center_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_outputs"
    ADD CONSTRAINT "nonprofit_outputs_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_phil_api_keys"
    ADD CONSTRAINT "nonprofit_phil_api_keys_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nonprofit_phil_api_keys"
    ADD CONSTRAINT "nonprofit_phil_api_keys_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_programs"
    ADD CONSTRAINT "nonprofit_programs_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nonprofit_programs"
    ADD CONSTRAINT "nonprofit_programs_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_social_outreach"
    ADD CONSTRAINT "nonprofit_social_outreach_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_strategy"
    ADD CONSTRAINT "nonprofit_strategy_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_team"
    ADD CONSTRAINT "nonprofit_team_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_team"
    ADD CONSTRAINT "nonprofit_team_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_volunteers"
    ADD CONSTRAINT "nonprofit_volunteers_invited_by_fkey" FOREIGN KEY ("invited_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."nonprofit_volunteers"
    ADD CONSTRAINT "nonprofit_volunteers_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_volunteers"
    ADD CONSTRAINT "nonprofit_volunteers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofit_webhook_subscriptions"
    ADD CONSTRAINT "nonprofit_webhook_subscriptions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nonprofit_webhook_subscriptions"
    ADD CONSTRAINT "nonprofit_webhook_subscriptions_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nonprofits"
    ADD CONSTRAINT "nonprofits_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."nonprofits"
    ADD CONSTRAINT "nonprofits_pending_owner_id_fkey" FOREIGN KEY ("pending_owner_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."org_capability_routes"
    ADD CONSTRAINT "org_capability_routes_approver_position_id_fkey" FOREIGN KEY ("approver_position_id") REFERENCES "public"."org_positions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_capability_routes"
    ADD CONSTRAINT "org_capability_routes_backup_position_id_fkey" FOREIGN KEY ("backup_position_id") REFERENCES "public"."org_positions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_capability_routes"
    ADD CONSTRAINT "org_capability_routes_escalation_position_id_fkey" FOREIGN KEY ("escalation_position_id") REFERENCES "public"."org_positions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_capability_routes"
    ADD CONSTRAINT "org_capability_routes_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_capability_routes"
    ADD CONSTRAINT "org_capability_routes_owner_position_id_fkey" FOREIGN KEY ("owner_position_id") REFERENCES "public"."org_positions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_position_assignments"
    ADD CONSTRAINT "org_position_assignments_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_position_assignments"
    ADD CONSTRAINT "org_position_assignments_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_position_assignments"
    ADD CONSTRAINT "org_position_assignments_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "public"."org_positions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_position_assignments"
    ADD CONSTRAINT "org_position_assignments_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_position_assignments"
    ADD CONSTRAINT "org_position_assignments_team_member_id_fkey" FOREIGN KEY ("team_member_id") REFERENCES "public"."nonprofit_team"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_positions"
    ADD CONSTRAINT "org_positions_approver_position_id_fkey" FOREIGN KEY ("approver_position_id") REFERENCES "public"."org_positions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_positions"
    ADD CONSTRAINT "org_positions_backup_position_id_fkey" FOREIGN KEY ("backup_position_id") REFERENCES "public"."org_positions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_positions"
    ADD CONSTRAINT "org_positions_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_reporting_lines"
    ADD CONSTRAINT "org_reporting_lines_child_position_id_fkey" FOREIGN KEY ("child_position_id") REFERENCES "public"."org_positions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_reporting_lines"
    ADD CONSTRAINT "org_reporting_lines_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_reporting_lines"
    ADD CONSTRAINT "org_reporting_lines_parent_position_id_fkey" FOREIGN KEY ("parent_position_id") REFERENCES "public"."org_positions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_assistant_runs"
    ADD CONSTRAINT "phil_assistant_runs_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."phil_conversations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_assistant_runs"
    ADD CONSTRAINT "phil_assistant_runs_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_assistant_runs"
    ADD CONSTRAINT "phil_assistant_runs_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_audit_logs"
    ADD CONSTRAINT "phil_audit_logs_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_context_assets"
    ADD CONSTRAINT "phil_context_assets_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_context_assets"
    ADD CONSTRAINT "phil_context_assets_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "public"."phil_tasks"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_context_assets"
    ADD CONSTRAINT "phil_context_assets_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_conversations"
    ADD CONSTRAINT "phil_conversations_branched_from_conversation_id_fkey" FOREIGN KEY ("branched_from_conversation_id") REFERENCES "public"."phil_conversations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_conversations"
    ADD CONSTRAINT "phil_conversations_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_conversations"
    ADD CONSTRAINT "phil_conversations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_feedback"
    ADD CONSTRAINT "phil_feedback_assistant_run_id_fkey" FOREIGN KEY ("assistant_run_id") REFERENCES "public"."phil_assistant_runs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_feedback"
    ADD CONSTRAINT "phil_feedback_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."phil_conversations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_feedback"
    ADD CONSTRAINT "phil_feedback_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_feedback"
    ADD CONSTRAINT "phil_feedback_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_governance_events"
    ADD CONSTRAINT "phil_governance_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_governance_events"
    ADD CONSTRAINT "phil_governance_events_actor_team_member_id_fkey" FOREIGN KEY ("actor_team_member_id") REFERENCES "public"."nonprofit_team"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_governance_events"
    ADD CONSTRAINT "phil_governance_events_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_interactions"
    ADD CONSTRAINT "phil_interactions_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_interactions"
    ADD CONSTRAINT "phil_interactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_jobs"
    ADD CONSTRAINT "phil_jobs_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_jobs"
    ADD CONSTRAINT "phil_jobs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_long_term_memory"
    ADD CONSTRAINT "phil_long_term_memory_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_member_contexts"
    ADD CONSTRAINT "phil_member_contexts_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_member_contexts"
    ADD CONSTRAINT "phil_member_contexts_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_member_contexts"
    ADD CONSTRAINT "phil_member_contexts_team_member_id_fkey" FOREIGN KEY ("team_member_id") REFERENCES "public"."nonprofit_team"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_memory_entries"
    ADD CONSTRAINT "phil_memory_entries_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_memory_entries"
    ADD CONSTRAINT "phil_memory_entries_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."phil_conversations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_memory_entries"
    ADD CONSTRAINT "phil_memory_entries_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_memory_entries"
    ADD CONSTRAINT "phil_memory_entries_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_memory_entries"
    ADD CONSTRAINT "phil_memory_entries_source_asset_id_fkey" FOREIGN KEY ("source_asset_id") REFERENCES "public"."phil_context_assets"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_memory_entries"
    ADD CONSTRAINT "phil_memory_entries_supersedes_id_fkey" FOREIGN KEY ("supersedes_id") REFERENCES "public"."phil_memory_entries"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_memory_entries"
    ADD CONSTRAINT "phil_memory_entries_team_member_id_fkey" FOREIGN KEY ("team_member_id") REFERENCES "public"."nonprofit_team"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_online_grades"
    ADD CONSTRAINT "phil_online_grades_assistant_run_id_fkey" FOREIGN KEY ("assistant_run_id") REFERENCES "public"."phil_assistant_runs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_online_grades"
    ADD CONSTRAINT "phil_online_grades_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_phase_artifacts"
    ADD CONSTRAINT "phil_phase_artifacts_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."phil_conversations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_phase_artifacts"
    ADD CONSTRAINT "phil_phase_artifacts_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_phase_artifacts"
    ADD CONSTRAINT "phil_phase_artifacts_parent_artifact_id_fkey" FOREIGN KEY ("parent_artifact_id") REFERENCES "public"."phil_phase_artifacts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_phase_artifacts"
    ADD CONSTRAINT "phil_phase_artifacts_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_phase_artifacts"
    ADD CONSTRAINT "phil_phase_artifacts_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "public"."phil_assistant_runs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_phase_artifacts"
    ADD CONSTRAINT "phil_phase_artifacts_supersedes_artifact_id_fkey" FOREIGN KEY ("supersedes_artifact_id") REFERENCES "public"."phil_phase_artifacts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_preferences"
    ADD CONSTRAINT "phil_preferences_assistant_run_id_fkey" FOREIGN KEY ("assistant_run_id") REFERENCES "public"."phil_assistant_runs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_preferences"
    ADD CONSTRAINT "phil_preferences_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."phil_conversations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_preferences"
    ADD CONSTRAINT "phil_preferences_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_preferences"
    ADD CONSTRAINT "phil_preferences_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_tasks"
    ADD CONSTRAINT "phil_tasks_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."phil_conversations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_tasks"
    ADD CONSTRAINT "phil_tasks_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_tasks"
    ADD CONSTRAINT "phil_tasks_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_token_meter_events"
    ADD CONSTRAINT "phil_token_meter_events_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_token_meter_events"
    ADD CONSTRAINT "phil_token_meter_events_phil_assistant_run_id_fkey" FOREIGN KEY ("phil_assistant_run_id") REFERENCES "public"."phil_assistant_runs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_token_meter_events"
    ADD CONSTRAINT "phil_token_meter_events_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_user_profiles"
    ADD CONSTRAINT "phil_user_profiles_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_work_items"
    ADD CONSTRAINT "phil_work_items_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_work_items"
    ADD CONSTRAINT "phil_work_items_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_work_items"
    ADD CONSTRAINT "phil_work_items_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."phil_conversations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_work_items"
    ADD CONSTRAINT "phil_work_items_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_work_items"
    ADD CONSTRAINT "phil_work_items_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_workflow_requests"
    ADD CONSTRAINT "phil_workflow_requests_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."phil_conversations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."phil_workflow_requests"
    ADD CONSTRAINT "phil_workflow_requests_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."phil_workflow_requests"
    ADD CONSTRAINT "phil_workflow_requests_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."plaid_accounts"
    ADD CONSTRAINT "plaid_accounts_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."plaid_accounts"
    ADD CONSTRAINT "plaid_accounts_plaid_connection_id_fkey" FOREIGN KEY ("plaid_connection_id") REFERENCES "public"."plaid_connections"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."plaid_connections"
    ADD CONSTRAINT "plaid_connections_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."platform_revenue"
    ADD CONSTRAINT "platform_revenue_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."nonprofit_events"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."platform_revenue"
    ADD CONSTRAINT "platform_revenue_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."platform_revenue"
    ADD CONSTRAINT "platform_revenue_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "public"."event_tickets"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_nonprofit_id_fk" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nonprofit_programs"
    ADD CONSTRAINT "programs_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."protocol_requests"
    ADD CONSTRAINT "protocol_requests_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."protocol_requests"
    ADD CONSTRAINT "protocol_requests_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."qb_connections"
    ADD CONSTRAINT "qb_connections_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."qb_connections"
    ADD CONSTRAINT "qb_connections_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."recurring_expenses"
    ADD CONSTRAINT "recurring_expenses_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."recurring_giving_series"
    ADD CONSTRAINT "recurring_giving_series_connector_id_fkey" FOREIGN KEY ("connector_id") REFERENCES "public"."integration_connectors"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."recurring_giving_series"
    ADD CONSTRAINT "recurring_giving_series_crm_contact_id_fkey" FOREIGN KEY ("crm_contact_id") REFERENCES "public"."crm_contacts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."recurring_giving_series"
    ADD CONSTRAINT "recurring_giving_series_last_sync_run_id_fkey" FOREIGN KEY ("last_sync_run_id") REFERENCES "public"."integration_sync_runs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."recurring_giving_series"
    ADD CONSTRAINT "recurring_giving_series_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."saved_nonprofits"
    ADD CONSTRAINT "saved_nonprofits_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."saved_nonprofits"
    ADD CONSTRAINT "saved_nonprofits_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."sf_connections"
    ADD CONSTRAINT "sf_connections_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."sf_connections"
    ADD CONSTRAINT "sf_connections_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."sms_alert_log"
    ADD CONSTRAINT "sms_alert_log_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."sms_conversations"
    ADD CONSTRAINT "sms_conversations_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."sms_conversations"
    ADD CONSTRAINT "sms_conversations_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."social_connections"
    ADD CONSTRAINT "social_connections_connected_by_fkey" FOREIGN KEY ("connected_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."social_connections"
    ADD CONSTRAINT "social_connections_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."social_indicators"
    ADD CONSTRAINT "social_indicators_fips_fkey" FOREIGN KEY ("fips") REFERENCES "public"."county_centroids"("fips") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."social_post_drafts"
    ADD CONSTRAINT "social_post_drafts_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."social_post_drafts"
    ADD CONSTRAINT "social_post_drafts_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."team_assignments"
    ADD CONSTRAINT "team_assign_campaign_fkey" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."team_assignments"
    ADD CONSTRAINT "team_assign_event_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."nonprofit_events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."team_assignments"
    ADD CONSTRAINT "team_assign_grant_fkey" FOREIGN KEY ("grant_application_id") REFERENCES "public"."nonprofit_grant_applications"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."team_assignments"
    ADD CONSTRAINT "team_assign_program_fkey" FOREIGN KEY ("program_id") REFERENCES "public"."nonprofit_programs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."team_assignments"
    ADD CONSTRAINT "team_assignments_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."team_assignments"
    ADD CONSTRAINT "team_assignments_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."team_channel_reads"
    ADD CONSTRAINT "team_channel_reads_channel_id_fkey" FOREIGN KEY ("channel_id") REFERENCES "public"."team_channels"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."team_channel_reads"
    ADD CONSTRAINT "team_channel_reads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."team_channels"
    ADD CONSTRAINT "team_channels_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."team_channels"
    ADD CONSTRAINT "team_channels_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."team_messages"
    ADD CONSTRAINT "team_messages_channel_id_fkey" FOREIGN KEY ("channel_id") REFERENCES "public"."team_channels"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."team_messages"
    ADD CONSTRAINT "team_messages_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."team_messages"
    ADD CONSTRAINT "team_messages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."translation_jobs"
    ADD CONSTRAINT "translation_jobs_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."translation_jobs"
    ADD CONSTRAINT "translation_jobs_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."vendor_invoices"
    ADD CONSTRAINT "vendor_invoices_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."vendor_invoices"
    ADD CONSTRAINT "vendor_invoices_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."vendor_invoices"
    ADD CONSTRAINT "vendor_invoices_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."vendor_invoices"
    ADD CONSTRAINT "vendor_invoices_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."vendors"
    ADD CONSTRAINT "vendors_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."volunteer_engagements"
    ADD CONSTRAINT "volunteer_engagements_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."volunteer_engagements"
    ADD CONSTRAINT "volunteer_engagements_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."volunteer_hours"
    ADD CONSTRAINT "volunteer_hours_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."volunteer_hours"
    ADD CONSTRAINT "volunteer_hours_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."volunteer_hours"
    ADD CONSTRAINT "volunteer_hours_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."volunteer_logs"
    ADD CONSTRAINT "volunteer_logs_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."volunteer_logs"
    ADD CONSTRAINT "volunteer_logs_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."volunteer_logs"
    ADD CONSTRAINT "volunteer_logs_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."volunteer_opportunities"
    ADD CONSTRAINT "volunteer_opportunities_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."volunteer_opportunities"
    ADD CONSTRAINT "volunteer_opportunities_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."volunteer_people"
    ADD CONSTRAINT "volunteer_people_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."volunteer_value_settings"
    ADD CONSTRAINT "volunteer_value_settings_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."volunteer_value_settings"
    ADD CONSTRAINT "volunteer_value_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."webhook_outbox"
    ADD CONSTRAINT "webhook_outbox_nonprofit_id_fkey" FOREIGN KEY ("nonprofit_id") REFERENCES "public"."nonprofits"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."webhook_outbox"
    ADD CONSTRAINT "webhook_outbox_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "public"."nonprofit_webhook_subscriptions"("id") ON DELETE SET NULL;



CREATE POLICY "Admins and owners can manage LGL connection" ON "public"."lgl_connections" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("nonprofit_team"."role" = ANY (ARRAY['admin'::"text", 'owner'::"text", 'executive_director'::"text"])))))) WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("nonprofit_team"."role" = ANY (ARRAY['admin'::"text", 'owner'::"text", 'executive_director'::"text"]))))));



CREATE POLICY "Admins can delete Phil feedback" ON "public"."phil_feedback" FOR DELETE USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"]))))));



CREATE POLICY "Admins can insert Phil API keys" ON "public"."nonprofit_phil_api_keys" FOR INSERT WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['founder'::"text", 'owner'::"text", 'executive_director'::"text", 'admin'::"text", 'development_director'::"text"]))))));



CREATE POLICY "Admins can manage Phil assistant runs" ON "public"."phil_assistant_runs" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"])))))) WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"]))))));



CREATE POLICY "Admins can manage Phil feedback" ON "public"."phil_feedback" FOR UPDATE USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"])))))) WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"]))))));



CREATE POLICY "Admins can manage Phil online grades" ON "public"."phil_online_grades" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"])))))) WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"]))))));



CREATE POLICY "Admins can manage Phil preferences" ON "public"."phil_preferences" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"])))))) WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"]))))));



CREATE POLICY "Admins can manage all matches" ON "public"."foundation_nonprofit_matches" USING ((EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND ("profiles"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can manage assignments" ON "public"."team_assignments" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("nonprofit_team"."role" = ANY (ARRAY['admin'::"text", 'owner'::"text", 'executive_director'::"text"]))))));



CREATE POLICY "Admins can manage form syncs" ON "public"."google_form_syncs" USING ((EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND ("profiles"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can manage foundation profiles" ON "public"."foundation_profiles" USING ((EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND ("profiles"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can manage grants history" ON "public"."foundation_grants_history" USING ((EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND ("profiles"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can manage org assignments" ON "public"."org_position_assignments" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"])))))) WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"]))))));



CREATE POLICY "Admins can manage org positions" ON "public"."org_positions" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"])))))) WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"]))))));



CREATE POLICY "Admins can manage org reporting lines" ON "public"."org_reporting_lines" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"])))))) WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"]))))));



CREATE POLICY "Admins can manage org routes" ON "public"."org_capability_routes" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"])))))) WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"]))))));



CREATE POLICY "Admins can manage own opportunities" ON "public"."volunteer_opportunities" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("nonprofit_team"."role" = ANY (ARRAY['admin'::"text", 'owner'::"text", 'executive_director'::"text"]))))));



CREATE POLICY "Admins can manage volunteer value settings" ON "public"."volunteer_value_settings" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("nonprofit_team"."role" = ANY (ARRAY['admin'::"text", 'owner'::"text", 'executive_director'::"text"]))))));



CREATE POLICY "Admins can manage webhooks" ON "public"."nonprofit_webhook_subscriptions" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['founder'::"text", 'owner'::"text", 'executive_director'::"text", 'admin'::"text", 'development_director'::"text"])))))) WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['founder'::"text", 'owner'::"text", 'executive_director'::"text", 'admin'::"text", 'development_director'::"text"]))))));



CREATE POLICY "Admins can read Phil governance events" ON "public"."phil_governance_events" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."nonprofit_team" "nt"
  WHERE (("nt"."nonprofit_id" = "phil_governance_events"."nonprofit_id") AND ("nt"."profile_id" = "auth"."uid"()) AND (COALESCE("nt"."operator_role",
        CASE
            WHEN ("nt"."role" = 'owner'::"text") THEN 'owner'::"text"
            WHEN ("nt"."role" = ANY (ARRAY['admin'::"text", 'executive_director'::"text"])) THEN 'admin'::"text"
            WHEN ("nt"."role" = ANY (ARRAY['board_chair'::"text", 'board_member'::"text"])) THEN 'approver'::"text"
            WHEN ("nt"."role" = ANY (ARRAY['volunteer'::"text", 'guest'::"text"])) THEN 'viewer'::"text"
            ELSE 'operator'::"text"
        END) = ANY (ARRAY['approver'::"text", 'admin'::"text", 'owner'::"text"]))))));



CREATE POLICY "Admins can reverse actions" ON "public"."assistant_action_log" FOR UPDATE USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("nonprofit_team"."role" = ANY (ARRAY['admin'::"text", 'owner'::"text", 'executive_director'::"text"])))))) WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("nonprofit_team"."role" = ANY (ARRAY['admin'::"text", 'owner'::"text", 'executive_director'::"text"]))))));



CREATE POLICY "Admins can update Phil API keys" ON "public"."nonprofit_phil_api_keys" FOR UPDATE USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['founder'::"text", 'owner'::"text", 'executive_director'::"text", 'admin'::"text", 'development_director'::"text"]))))));



CREATE POLICY "Admins can update contact submissions" ON "public"."contact_submissions" FOR UPDATE USING ((( SELECT "profiles"."role"
   FROM "public"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"())) = 'admin'::"text"));



CREATE POLICY "Admins can view all audit logs" ON "public"."audit_logs" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND ("profiles"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can view all tickets" ON "public"."event_tickets" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND ("profiles"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can view contact submissions" ON "public"."contact_submissions" FOR SELECT USING ((( SELECT "profiles"."role"
   FROM "public"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"())) = 'admin'::"text"));



CREATE POLICY "Admins can view onboarding leads" ON "public"."onboarding_leads" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND ("profiles"."role" = 'admin'::"text")))));



CREATE POLICY "Admins can view org google connections" ON "public"."google_workspace_connections" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND ("profiles"."role" = 'admin'::"text")))));



CREATE POLICY "Admins have full control" ON "public"."nonprofits" USING ("public"."is_admin"());



CREATE POLICY "Admins have god-mode on profiles" ON "public"."profiles" USING ("public"."is_admin"());



CREATE POLICY "Allow public insert to feedback" ON "public"."ai_nonprofit_feedback" FOR INSERT WITH CHECK (("nonprofit_id" IS NOT NULL));



CREATE POLICY "Allow select for all" ON "public"."ai_nonprofit_feedback" FOR SELECT USING (true);



CREATE POLICY "Anonymous users can log analytics events" ON "public"."analytics_events" FOR INSERT TO "anon" WITH CHECK ((("profile_id" IS NULL) AND ("event_name" IS NOT NULL) AND ("length"("event_name") <= 200)));



CREATE POLICY "Anyone can create donations" ON "public"."donations" FOR INSERT TO "authenticated", "anon" WITH CHECK ((("nonprofit_id" IS NOT NULL) AND ("amount" IS NOT NULL) AND ("amount" > (0)::numeric)));



CREATE POLICY "Anyone can create onboarding leads" ON "public"."onboarding_leads" FOR INSERT TO "authenticated", "anon" WITH CHECK (("email" IS NOT NULL));



CREATE POLICY "Anyone can join waitlist" ON "public"."event_waitlist" FOR INSERT TO "authenticated", "anon" WITH CHECK ((("event_id" IS NOT NULL) AND ("email" IS NOT NULL)));



CREATE POLICY "Anyone can purchase tickets" ON "public"."event_tickets" FOR INSERT TO "authenticated", "anon" WITH CHECK ((("event_id" IS NOT NULL) AND ("attendee_email" IS NOT NULL)));



CREATE POLICY "Anyone can read active opportunities" ON "public"."volunteer_opportunities" FOR SELECT USING (true);



CREATE POLICY "Anyone can read nonprofit relationships" ON "public"."nonprofit_relationships" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "Anyone can submit contact form" ON "public"."contact_submissions" FOR INSERT TO "authenticated", "anon" WITH CHECK ((("email" IS NOT NULL) OR ("message" IS NOT NULL)));



CREATE POLICY "Anyone can submit form responses" ON "public"."form_responses" FOR INSERT WITH CHECK (("form_id" IS NOT NULL));



CREATE POLICY "Anyone can view foundation profiles" ON "public"."foundation_profiles" FOR SELECT USING (true);



CREATE POLICY "Anyone can view nonprofits" ON "public"."nonprofits" FOR SELECT USING (true);



CREATE POLICY "Anyone can view profile for test team" ON "public"."profiles" FOR SELECT TO "authenticated", "anon" USING (("id" IN ( SELECT "nonprofit_team"."profile_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."nonprofit_id" = 'mind-light-test-nonprofit'::"text"))));



CREATE POLICY "Anyone can view test nonprofit applications" ON "public"."nonprofit_grant_applications" FOR SELECT TO "authenticated", "anon" USING (("nonprofit_id" = 'mind-light-test-nonprofit'::"text"));



CREATE POLICY "Anyone can view test nonprofit team" ON "public"."nonprofit_team" FOR SELECT TO "authenticated", "anon" USING (("nonprofit_id" = 'mind-light-test-nonprofit'::"text"));



CREATE POLICY "Audit logs are immutable" ON "public"."audit_logs" FOR UPDATE TO "authenticated" USING (false);



CREATE POLICY "Audit logs cannot be deleted" ON "public"."audit_logs" FOR DELETE TO "authenticated" USING (false);



CREATE POLICY "Authenticated users can create requests" ON "public"."protocol_requests" FOR INSERT TO "authenticated" WITH CHECK (("profile_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Authenticated users can log analytics events" ON "public"."analytics_events" FOR INSERT TO "authenticated" WITH CHECK ((("profile_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("event_name" IS NOT NULL) AND ("length"("event_name") <= 200)));



CREATE POLICY "Authenticated users can view all team members" ON "public"."nonprofit_team" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Authenticated users can view claims" ON "public"."nonprofit_claims" FOR SELECT USING (("auth"."role"() = 'authenticated'::"text"));



CREATE POLICY "Authenticated users can view grants history" ON "public"."foundation_grants_history" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Badges are publicly viewable" ON "public"."impact_badges" FOR SELECT USING (true);



CREATE POLICY "Board is readable by everyone." ON "public"."nonprofit_board" FOR SELECT USING (true);



CREATE POLICY "Buyers and team can view tickets." ON "public"."event_tickets" FOR SELECT USING ((("buyer_id" = ( SELECT "auth"."uid"() AS "uid")) OR ("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Buyers can view their tickets" ON "public"."event_tickets" FOR SELECT USING (("buyer_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "CRM contact identities require settings admin capability" ON "public"."crm_contact_identities" USING ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text"));



CREATE POLICY "Campaign needs are publicly readable" ON "public"."campaign_needs" FOR SELECT USING (true);



CREATE POLICY "Campaigns are deletable by users with capability" ON "public"."campaigns" FOR DELETE USING ("public"."user_has_capability"("nonprofit_id", 'feature:campaign_manager'::"text"));



CREATE POLICY "Campaigns are insertable by users with capability" ON "public"."campaigns" FOR INSERT WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:campaign_manager'::"text"));



CREATE POLICY "Campaigns are readable by everyone" ON "public"."campaigns" FOR SELECT USING (true);



CREATE POLICY "Campaigns are updatable by users with capability" ON "public"."campaigns" FOR UPDATE USING ("public"."user_has_capability"("nonprofit_id", 'feature:campaign_manager'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:campaign_manager'::"text"));



CREATE POLICY "Channel creator or owner can delete" ON "public"."team_channels" FOR DELETE USING ((("created_by" = ( SELECT "auth"."uid"() AS "uid")) OR ("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text"])))))));



CREATE POLICY "Claimants and nonprofit operators can view dashboard provisioni" ON "public"."nonprofit_dashboard_provisioning" FOR SELECT USING ((("claimant_id" = "auth"."uid"()) OR ("claimant_email" = "auth"."email"()) OR (EXISTS ( SELECT 1
   FROM "public"."nonprofit_admins" "na"
  WHERE (("na"."nonprofit_id" = "nonprofit_dashboard_provisioning"."nonprofit_id") AND ("na"."user_id" = "auth"."uid"()) AND ("na"."status" = 'active'::"text")))) OR (EXISTS ( SELECT 1
   FROM "public"."nonprofit_team" "nt"
  WHERE (("nt"."nonprofit_id" = "nonprofit_dashboard_provisioning"."nonprofit_id") AND ("nt"."profile_id" = "auth"."uid"()) AND ("nt"."status" = 'active'::"text"))))));



CREATE POLICY "Collaboration parties can manage." ON "public"."nonprofit_collaborations" USING ((("initiator_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))) OR ("partner_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Collaboration parties can view." ON "public"."nonprofit_collaborations" FOR SELECT USING ((("initiator_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))) OR ("partner_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Compliance reports are deletable by users with capability" ON "public"."compliance_reports" FOR DELETE USING ("public"."user_has_capability"("nonprofit_id", 'feature:financial_command_center'::"text"));



CREATE POLICY "Compliance reports are insertable by users with capability" ON "public"."compliance_reports" FOR INSERT WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:financial_command_center'::"text"));



CREATE POLICY "Compliance reports are updatable by users with capability" ON "public"."compliance_reports" FOR UPDATE USING ("public"."user_has_capability"("nonprofit_id", 'feature:financial_command_center'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:financial_command_center'::"text"));



CREATE POLICY "Compliance reports are viewable by users with capability" ON "public"."compliance_reports" FOR SELECT USING ("public"."user_has_capability"("nonprofit_id", 'feature:financial_command_center'::"text"));



CREATE POLICY "Contacts are insertable by associated nonprofit team" ON "public"."crm_contacts" FOR INSERT WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Contacts are updatable by associated nonprofit team" ON "public"."crm_contacts" FOR UPDATE USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Contacts are viewable by associated nonprofit team" ON "public"."crm_contacts" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Demo grants are publicly readable" ON "public"."nonprofit_grants" FOR SELECT USING (("nonprofit_id" = 'demo-horizon-foundation'::"text"));



CREATE POLICY "Demo social is publicly readable" ON "public"."nonprofit_social_outreach" FOR SELECT USING (("nonprofit_id" = 'demo-horizon-foundation'::"text"));



CREATE POLICY "Demo strategy is publicly readable" ON "public"."nonprofit_strategy" FOR SELECT USING (("nonprofit_id" = 'demo-horizon-foundation'::"text"));



CREATE POLICY "Demo team is publicly readable" ON "public"."nonprofit_team" FOR SELECT USING (("nonprofit_id" = 'demo-horizon-foundation'::"text"));



CREATE POLICY "Deny all public access to cleanup logs" ON "public"."cleanup_audit_log" USING (false);



CREATE POLICY "Deny all public access to retention configs" ON "public"."retention_policies" USING (false);



CREATE POLICY "Deny direct public modifications to participation delete" ON "public"."community_participation" FOR DELETE USING (false);



CREATE POLICY "Deny direct public modifications to participation insert" ON "public"."community_participation" FOR INSERT WITH CHECK (false);



CREATE POLICY "Deny direct public modifications to participation update" ON "public"."community_participation" FOR UPDATE USING (false);



CREATE POLICY "Deny direct public modifications to votes delete" ON "public"."community_votes" FOR DELETE USING (false);



CREATE POLICY "Deny direct public modifications to votes insert" ON "public"."community_votes" FOR INSERT WITH CHECK (false);



CREATE POLICY "Deny direct public modifications to votes update" ON "public"."community_votes" FOR UPDATE USING (false);



CREATE POLICY "Deny public access to rate_limit_usage" ON "public"."rate_limit_usage" USING (false);



CREATE POLICY "Donations are manageable by users with capability" ON "public"."donations" USING ("public"."user_has_capability"("nonprofit_id", 'feature:financial_command_center'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:financial_command_center'::"text"));



CREATE POLICY "Donors can view their own tracking" ON "public"."donation_impact_tracking" FOR SELECT USING ((("donor_profile_id" = "auth"."uid"()) OR (EXISTS ( SELECT 1
   FROM "public"."nonprofit_team" "nt"
  WHERE (("nt"."nonprofit_id" = "donation_impact_tracking"."nonprofit_id") AND ("nt"."profile_id" = "auth"."uid"())))) OR (EXISTS ( SELECT 1
   FROM "public"."nonprofits" "n"
  WHERE (("n"."id" = "donation_impact_tracking"."nonprofit_id") AND ("n"."owner_id" = "auth"."uid"()))))));



CREATE POLICY "Eligible team managers can create invitations" ON "public"."nonprofit_invitations" FOR INSERT WITH CHECK ("public"."can_manage_nonprofit_team_role"("nonprofit_id", "role"));



CREATE POLICY "Eligible team managers can delete invitations" ON "public"."nonprofit_invitations" FOR DELETE USING ("public"."can_manage_nonprofit_team_role"("nonprofit_id", "role"));



CREATE POLICY "Eligible team managers can update invitations" ON "public"."nonprofit_invitations" FOR UPDATE USING ("public"."can_manage_nonprofit_team_role"("nonprofit_id", "role")) WITH CHECK ("public"."can_manage_nonprofit_team_role"("nonprofit_id", "role"));



CREATE POLICY "Engagements are deletable by team with capability" ON "public"."volunteer_engagements" FOR DELETE USING ("public"."user_has_capability"("nonprofit_id", 'feature:volunteer_management'::"text"));



CREATE POLICY "Engagements are insertable by team with capability" ON "public"."volunteer_engagements" FOR INSERT WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:volunteer_management'::"text"));



CREATE POLICY "Engagements are updatable by team with capability" ON "public"."volunteer_engagements" FOR UPDATE USING ("public"."user_has_capability"("nonprofit_id", 'feature:volunteer_management'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:volunteer_management'::"text"));



CREATE POLICY "Engagements are viewable by team with capability" ON "public"."volunteer_engagements" FOR SELECT USING ("public"."user_has_capability"("nonprofit_id", 'feature:volunteer_management'::"text"));



CREATE POLICY "Enrichment job readable by nonprofit team" ON "public"."nonprofit_enrichment_jobs" FOR SELECT USING ((("nonprofit_id" IN ( SELECT "nt"."nonprofit_id"
   FROM "public"."nonprofit_team" "nt"
  WHERE ("nt"."profile_id" = "auth"."uid"()))) OR ("nonprofit_id" IN ( SELECT "n"."id"
   FROM "public"."nonprofits" "n"
  WHERE ("n"."owner_id" = "auth"."uid"())))));



CREATE POLICY "Events are viewable by everyone" ON "public"."nonprofit_events" FOR SELECT USING (true);



CREATE POLICY "Financials are deletable by users with capability" ON "public"."financial_transactions" FOR DELETE USING ("public"."user_has_capability"("nonprofit_id", 'feature:financial_command_center'::"text"));



CREATE POLICY "Financials are insertable by users with capability" ON "public"."financial_transactions" FOR INSERT WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:financial_command_center'::"text"));



CREATE POLICY "Financials are updatable by users with capability" ON "public"."financial_transactions" FOR UPDATE USING ("public"."user_has_capability"("nonprofit_id", 'feature:financial_command_center'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:financial_command_center'::"text"));



CREATE POLICY "Financials are viewable by users with capability" ON "public"."financial_transactions" FOR SELECT USING ("public"."user_has_capability"("nonprofit_id", 'feature:financial_command_center'::"text"));



CREATE POLICY "Folders are manageable by associated nonprofit team" ON "public"."nonprofit_knowledge_folders" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Folders are viewable by associated nonprofit team" ON "public"."nonprofit_knowledge_folders" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Fundraising dimensions require settings admin capability" ON "public"."fundraising_dimensions" USING ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text"));



CREATE POLICY "Grant applications are deletable by users with capability" ON "public"."nonprofit_grant_applications" FOR DELETE USING ("public"."user_has_capability"("nonprofit_id", 'feature:grant_orchestrator'::"text"));



CREATE POLICY "Grant applications are insertable by users with capability" ON "public"."nonprofit_grant_applications" FOR INSERT WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:grant_orchestrator'::"text"));



CREATE POLICY "Grant applications are updatable by users with capability" ON "public"."nonprofit_grant_applications" FOR UPDATE USING ("public"."user_has_capability"("nonprofit_id", 'feature:grant_orchestrator'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:grant_orchestrator'::"text"));



CREATE POLICY "Grant applications are viewable by users with capability" ON "public"."nonprofit_grant_applications" FOR SELECT USING ("public"."user_has_capability"("nonprofit_id", 'feature:grant_orchestrator'::"text"));



CREATE POLICY "Grant opportunities are editable by internal admins" ON "public"."grant_opportunities" FOR UPDATE USING ((( SELECT "profiles"."role"
   FROM "public"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"())) = 'admin'::"text"));



CREATE POLICY "Grant opportunities are viewable by authenticated users" ON "public"."grant_opportunities" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Grant opportunities can be created by admins" ON "public"."grant_opportunities" FOR INSERT TO "authenticated" WITH CHECK ((("auth"."jwt"() ->> 'role'::"text") = 'admin'::"text"));



CREATE POLICY "Grant sources are viewable by authenticated users" ON "public"."grant_sources" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Grants are deletable by users with capability" ON "public"."nonprofit_grants" FOR DELETE USING ("public"."user_has_capability"("nonprofit_id", 'feature:grant_orchestrator'::"text"));



CREATE POLICY "Grants are insertable by users with capability" ON "public"."nonprofit_grants" FOR INSERT WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:grant_orchestrator'::"text"));



CREATE POLICY "Grants are updatable by users with capability" ON "public"."nonprofit_grants" FOR UPDATE USING ("public"."user_has_capability"("nonprofit_id", 'feature:grant_orchestrator'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:grant_orchestrator'::"text"));



CREATE POLICY "Grants are viewable by users with capability" ON "public"."nonprofit_grants" FOR SELECT USING ("public"."user_has_capability"("nonprofit_id", 'feature:grant_orchestrator'::"text"));



CREATE POLICY "Hosts can update their community events" ON "public"."nonprofit_events" FOR UPDATE USING ((("host_id" = ( SELECT "auth"."uid"() AS "uid")) OR ("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Integration connectors require settings admin capability" ON "public"."integration_connectors" USING ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text"));



CREATE POLICY "Integration field mappings require settings admin capability" ON "public"."integration_field_mappings" USING ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text"));



CREATE POLICY "Integration sync runs require settings admin capability" ON "public"."integration_sync_runs" USING ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text"));



CREATE POLICY "Invitations are viewable by assigned emails or users with capab" ON "public"."nonprofit_invitations" FOR SELECT USING ((("email" IN ( SELECT "au"."email"
   FROM "auth"."users" "au"
  WHERE ("au"."id" = ( SELECT "auth"."uid"() AS "uid")))) OR ("invited_by" = ( SELECT "auth"."uid"() AS "uid")) OR ("nonprofit_id" IN ( SELECT "nt"."nonprofit_id"
   FROM "public"."nonprofit_team" "nt"
  WHERE (("nt"."profile_id" = ( SELECT "auth"."uid"() AS "uid")) AND (COALESCE("nt"."status", 'active'::"text") = 'active'::"text"))))));



CREATE POLICY "Knowledge base entries are restricted to team and owner." ON "public"."nonprofit_knowledge_base" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "LGL connection requires settings admin capability" ON "public"."lgl_connections" USING ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text"));



CREATE POLICY "Leads can be updated within 24h while pending" ON "public"."onboarding_leads" FOR UPDATE USING ((("status" = 'pending'::"text") AND ("created_at" > ("now"() - '24:00:00'::interval)))) WITH CHECK (("status" = ANY (ARRAY['pending'::"text", 'completed'::"text"])));



CREATE POLICY "Media center is deletable by users with capability" ON "public"."nonprofit_media_center" FOR DELETE USING ("public"."user_has_capability"("nonprofit_id", 'feature:video_portal'::"text"));



CREATE POLICY "Media center is insertable by users with capability" ON "public"."nonprofit_media_center" FOR INSERT WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:video_portal'::"text"));



CREATE POLICY "Media center is readable by public if is_public, or by users wi" ON "public"."nonprofit_media_center" FOR SELECT USING ((("is_public" = true) OR "public"."user_has_capability"("nonprofit_id", 'feature:video_portal'::"text")));



CREATE POLICY "Media center is updatable by users with capability" ON "public"."nonprofit_media_center" FOR UPDATE USING ("public"."user_has_capability"("nonprofit_id", 'feature:video_portal'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:video_portal'::"text"));



CREATE POLICY "Nonprofit admins can manage compliance reports" ON "public"."compliance_reports" USING (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE (("nonprofit_admins"."user_id" = "auth"."uid"()) AND ("nonprofit_admins"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'editor'::"text"])))))) WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE (("nonprofit_admins"."user_id" = "auth"."uid"()) AND ("nonprofit_admins"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'editor'::"text"]))))));



CREATE POLICY "Nonprofit admins can view compliance reports" ON "public"."compliance_reports" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE (("nonprofit_admins"."user_id" = "auth"."uid"()) AND ("nonprofit_admins"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'editor'::"text"]))))));



CREATE POLICY "Nonprofit owners and admins can update their org" ON "public"."nonprofits" FOR UPDATE USING ((("owner_id" = ( SELECT "auth"."uid"() AS "uid")) OR ("id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = ( SELECT "auth"."uid"() AS "uid")))))) WITH CHECK ((("owner_id" = ( SELECT "auth"."uid"() AS "uid")) OR ("id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Nonprofit owners can update join requests" ON "public"."nonprofit_join_requests" FOR UPDATE USING (("nonprofit_id" IN ( SELECT "nonprofits"."id"
   FROM "public"."nonprofits"
  WHERE ("nonprofits"."owner_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Nonprofit owners can view event tickets" ON "public"."event_tickets" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofits"."id"
   FROM "public"."nonprofits"
  WHERE ("nonprofits"."owner_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Nonprofit owners can view join requests" ON "public"."nonprofit_join_requests" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofits"."id"
   FROM "public"."nonprofits"
  WHERE ("nonprofits"."owner_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Nonprofit owners manage promo codes" ON "public"."event_promo_codes" USING (("nonprofit_id" IN ( SELECT "nonprofits"."id"
   FROM "public"."nonprofits"
  WHERE ("nonprofits"."owner_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Nonprofits can manage their own grant profile" ON "public"."nonprofit_grant_profiles" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Nonprofits can update status of hours logged for them." ON "public"."volunteer_hours" FOR UPDATE USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid"))))) WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Nonprofits can view hours logged for them." ON "public"."volunteer_hours" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Nonprofits can view their own grant profile" ON "public"."nonprofit_grant_profiles" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Nonprofits can view their own matches" ON "public"."foundation_nonprofit_matches" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Only admins view platform revenue" ON "public"."platform_revenue" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND ("profiles"."role" = 'admin'::"text")))));



CREATE POLICY "Org owners can insert admins" ON "public"."nonprofit_admins" FOR INSERT WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofits"."id"
   FROM "public"."nonprofits"
  WHERE ("nonprofits"."owner_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Outputs are deletable by users with capability" ON "public"."nonprofit_outputs" FOR DELETE USING ("public"."user_has_capability"("nonprofit_id", 'feature:impact_crm'::"text"));



CREATE POLICY "Outputs are insertable by users with capability" ON "public"."nonprofit_outputs" FOR INSERT WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:impact_crm'::"text"));



CREATE POLICY "Outputs are readable by everyone" ON "public"."nonprofit_outputs" FOR SELECT USING (true);



CREATE POLICY "Outputs are updatable by users with capability" ON "public"."nonprofit_outputs" FOR UPDATE USING ("public"."user_has_capability"("nonprofit_id", 'feature:impact_crm'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:impact_crm'::"text"));



CREATE POLICY "Owners can manage their own nonprofit" ON "public"."nonprofits" USING (("owner_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("owner_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Owners can update their own intake data" ON "public"."nonprofits" FOR UPDATE USING ((("owner_id" = ( SELECT "auth"."uid"() AS "uid")) OR ("pending_owner_id" = ( SELECT "auth"."uid"() AS "uid")))) WITH CHECK ((("owner_id" = ( SELECT "auth"."uid"() AS "uid")) OR ("pending_owner_id" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "Owners/Admins can manage events" ON "public"."nonprofit_events" USING ((("nonprofit_id" IN ( SELECT "nonprofits"."id"
   FROM "public"."nonprofits"
  WHERE ("nonprofits"."owner_id" = ( SELECT "auth"."uid"() AS "uid")))) OR ("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("nonprofit_team"."role" = ANY (ARRAY['admin'::"text", 'owner'::"text", 'executive_director'::"text"])))))));



CREATE POLICY "Phil LTM is deletable by users with capability" ON "public"."phil_long_term_memory" FOR DELETE USING ("public"."user_has_capability"("nonprofit_id", 'feature:phil_ai'::"text"));



CREATE POLICY "Phil LTM is insertable by users with capability" ON "public"."phil_long_term_memory" FOR INSERT WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:phil_ai'::"text"));



CREATE POLICY "Phil LTM is updatable by users with capability" ON "public"."phil_long_term_memory" FOR UPDATE USING ("public"."user_has_capability"("nonprofit_id", 'feature:phil_ai'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:phil_ai'::"text"));



CREATE POLICY "Phil LTM is viewable by users with capability" ON "public"."phil_long_term_memory" FOR SELECT USING ("public"."user_has_capability"("nonprofit_id", 'feature:phil_ai'::"text"));



CREATE POLICY "Phil audit logs are deletable by users with capability" ON "public"."phil_audit_logs" FOR DELETE USING ("public"."user_has_capability"("nonprofit_id", 'feature:phil_ai'::"text"));



CREATE POLICY "Phil audit logs are insertable by users with capability" ON "public"."phil_audit_logs" FOR INSERT WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:phil_ai'::"text"));



CREATE POLICY "Phil audit logs are updatable by users with capability" ON "public"."phil_audit_logs" FOR UPDATE USING ("public"."user_has_capability"("nonprofit_id", 'feature:phil_ai'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:phil_ai'::"text"));



CREATE POLICY "Phil audit logs are viewable by users with capability" ON "public"."phil_audit_logs" FOR SELECT USING ("public"."user_has_capability"("nonprofit_id", 'feature:phil_ai'::"text"));



CREATE POLICY "Phil conversations are deletable by users with capability" ON "public"."phil_conversations" FOR DELETE USING (("public"."user_has_capability"("nonprofit_id", 'feature:phil_ai'::"text") AND ("user_id" = "auth"."uid"())));



CREATE POLICY "Phil conversations are insertable by users with capability" ON "public"."phil_conversations" FOR INSERT WITH CHECK (("public"."user_has_capability"("nonprofit_id", 'feature:phil_ai'::"text") AND ("user_id" = "auth"."uid"())));



CREATE POLICY "Phil conversations are updatable by users with capability" ON "public"."phil_conversations" FOR UPDATE USING (("public"."user_has_capability"("nonprofit_id", 'feature:phil_ai'::"text") AND ("user_id" = "auth"."uid"()))) WITH CHECK (("public"."user_has_capability"("nonprofit_id", 'feature:phil_ai'::"text") AND ("user_id" = "auth"."uid"())));



CREATE POLICY "Phil conversations are viewable by users with capability" ON "public"."phil_conversations" FOR SELECT USING (("public"."user_has_capability"("nonprofit_id", 'feature:phil_ai'::"text") AND (("user_id" = "auth"."uid"()) OR ("shared_with_org_at" IS NOT NULL))));



CREATE POLICY "Phil jobs insert by nonprofit team" ON "public"."phil_jobs" FOR INSERT WITH CHECK ((("user_id" = "auth"."uid"()) AND (("nonprofit_id" IN ( SELECT "nt"."nonprofit_id"
   FROM "public"."nonprofit_team" "nt"
  WHERE ("nt"."profile_id" = "auth"."uid"()))) OR ("nonprofit_id" IN ( SELECT "n"."id"
   FROM "public"."nonprofits" "n"
  WHERE ("n"."owner_id" = "auth"."uid"()))))));



CREATE POLICY "Phil jobs readable by nonprofit team" ON "public"."phil_jobs" FOR SELECT USING ((("nonprofit_id" IN ( SELECT "nt"."nonprofit_id"
   FROM "public"."nonprofit_team" "nt"
  WHERE ("nt"."profile_id" = "auth"."uid"()))) OR ("nonprofit_id" IN ( SELECT "n"."id"
   FROM "public"."nonprofits" "n"
  WHERE ("n"."owner_id" = "auth"."uid"())))));



CREATE POLICY "Plaid connection requires settings admin capability" ON "public"."plaid_connections" USING ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text"));



CREATE POLICY "Profiles are readable by everyone" ON "public"."profiles" FOR SELECT USING (true);



CREATE POLICY "Programs are deletable by users with capability" ON "public"."nonprofit_programs" FOR DELETE USING ("public"."user_has_capability"("nonprofit_id", 'feature:impact_crm'::"text"));



CREATE POLICY "Programs are insertable by users with capability" ON "public"."nonprofit_programs" FOR INSERT WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:impact_crm'::"text"));



CREATE POLICY "Programs are readable by everyone" ON "public"."nonprofit_programs" FOR SELECT USING (true);



CREATE POLICY "Programs are updatable by users with capability" ON "public"."nonprofit_programs" FOR UPDATE USING ("public"."user_has_capability"("nonprofit_id", 'feature:impact_crm'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:impact_crm'::"text"));



CREATE POLICY "Public can read county centroids" ON "public"."county_centroids" FOR SELECT USING (true);



CREATE POLICY "Public can read social indicators" ON "public"."social_indicators" FOR SELECT USING (true);



CREATE POLICY "Public can view active team members" ON "public"."nonprofit_team" FOR SELECT USING ((("is_public" = true) AND ("status" = 'active'::"text")));



CREATE POLICY "Public can view community participation" ON "public"."community_participation" FOR SELECT USING (true);



CREATE POLICY "Public can view community votes" ON "public"."community_votes" FOR SELECT USING (true);



CREATE POLICY "Public can view donations" ON "public"."donations" FOR SELECT USING (true);



CREATE POLICY "Public profile data is viewable by everyone" ON "public"."profiles" FOR SELECT USING (true);



CREATE POLICY "Public profiles are viewable by everyone." ON "public"."nonprofits" FOR SELECT USING (true);



CREATE POLICY "QB connection requires settings admin capability" ON "public"."qb_connections" USING ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text"));



CREATE POLICY "RSVPs are readable by everyone" ON "public"."event_rsvps" FOR SELECT USING (true);



CREATE POLICY "Recurring giving series require settings admin capability" ON "public"."recurring_giving_series" USING ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text"));



CREATE POLICY "SF connection requires settings admin capability" ON "public"."sf_connections" USING ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:settings_admin'::"text"));



CREATE POLICY "Service role can manage Phil assistant runs" ON "public"."phil_assistant_runs" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role can manage Phil circuit breakers" ON "public"."phil_circuit_breakers" USING (("auth"."role"() = 'service_role'::"text")) WITH CHECK (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "Service role can manage Phil governance events" ON "public"."phil_governance_events" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role can manage Phil phase artifacts" ON "public"."phil_phase_artifacts" USING (("auth"."role"() = 'service_role'::"text")) WITH CHECK (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "Service role can manage Phil token meter events" ON "public"."phil_token_meter_events" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role can manage api rate limits" ON "public"."api_rate_limits" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role can manage nonprofit AI monthly usage" ON "public"."nonprofit_ai_monthly_usage" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role can manage nonprofit agent usage events" ON "public"."nonprofit_agent_usage_events" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role full access to SMS alerts" ON "public"."sms_alert_log" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "Service role full access to SMS conversations" ON "public"."sms_conversations" USING (("auth"."role"() = 'service_role'::"text"));



CREATE POLICY "Service role full access to plaid_accounts" ON "public"."plaid_accounts" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role full access to plaid_connections" ON "public"."plaid_connections" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role has full access to compliance_reports" ON "public"."compliance_reports" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role manages compliance reports" ON "public"."compliance_reports" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role manages embedding cache" ON "public"."embedding_cache" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role manages nonprofit relationships" ON "public"."nonprofit_relationships" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role manages phil candid partner cache" ON "public"."phil_candid_partner_cache" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role manages search queries" ON "public"."search_queries" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role manages webhook events" ON "public"."stripe_webhook_events" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "System can insert notifications" ON "public"."chat_notifications" FOR INSERT WITH CHECK (false);



CREATE POLICY "System can insert tracking" ON "public"."donation_impact_tracking" FOR INSERT WITH CHECK (true);



CREATE POLICY "System can manage badges" ON "public"."impact_badges" FOR INSERT WITH CHECK (true);



CREATE POLICY "Team and volunteers can manage logs." ON "public"."volunteer_logs" USING ((("profile_id" = ( SELECT "auth"."uid"() AS "uid")) OR ("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Team can insert Phil workflow requests" ON "public"."phil_workflow_requests" FOR INSERT WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can manage Phil context assets" ON "public"."phil_context_assets" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"())))) WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can manage Phil tasks" ON "public"."phil_tasks" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"())))) WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can manage board." ON "public"."nonprofit_board" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Team can manage campaign needs" ON "public"."campaign_needs" USING (((EXISTS ( SELECT 1
   FROM "public"."nonprofit_team" "nt"
  WHERE (("nt"."nonprofit_id" = "campaign_needs"."nonprofit_id") AND ("nt"."profile_id" = "auth"."uid"()) AND ("nt"."role" = ANY (ARRAY['founder'::"text", 'executive_director'::"text", 'admin'::"text", 'development_director'::"text"]))))) OR (EXISTS ( SELECT 1
   FROM "public"."nonprofits" "n"
  WHERE (("n"."id" = "campaign_needs"."nonprofit_id") AND ("n"."owner_id" = "auth"."uid"()))))));



CREATE POLICY "Team can manage phil memory entries" ON "public"."phil_memory_entries" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"())))) WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can manage phil work items" ON "public"."phil_work_items" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"())))) WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can manage social outreach." ON "public"."nonprofit_social_outreach" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Team can manage strategy." ON "public"."nonprofit_strategy" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Team can manage tickets." ON "public"."event_tickets" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Team can manage tracking" ON "public"."donation_impact_tracking" USING (((EXISTS ( SELECT 1
   FROM "public"."nonprofit_team" "nt"
  WHERE (("nt"."nonprofit_id" = "donation_impact_tracking"."nonprofit_id") AND ("nt"."profile_id" = "auth"."uid"())))) OR (EXISTS ( SELECT 1
   FROM "public"."nonprofits" "n"
  WHERE (("n"."id" = "donation_impact_tracking"."nonprofit_id") AND ("n"."owner_id" = "auth"."uid"()))))));



CREATE POLICY "Team can read Phil assistant runs" ON "public"."phil_assistant_runs" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can read Phil context assets" ON "public"."phil_context_assets" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can read Phil feedback" ON "public"."phil_feedback" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can read Phil online grades" ON "public"."phil_online_grades" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can read Phil phase artifacts" ON "public"."phil_phase_artifacts" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can read Phil preferences" ON "public"."phil_preferences" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can read Phil tasks" ON "public"."phil_tasks" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can read Phil token meter events" ON "public"."phil_token_meter_events" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."nonprofit_team" "nt"
  WHERE (("nt"."nonprofit_id" = "phil_token_meter_events"."nonprofit_id") AND ("nt"."profile_id" = "auth"."uid"())))));



CREATE POLICY "Team can read Phil workflow requests" ON "public"."phil_workflow_requests" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can read nonprofit agent usage events" ON "public"."nonprofit_agent_usage_events" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."nonprofit_team" "nt"
  WHERE (("nt"."nonprofit_id" = "nonprofit_agent_usage_events"."nonprofit_id") AND ("nt"."profile_id" = "auth"."uid"())))));



CREATE POLICY "Team can read org assignments" ON "public"."org_position_assignments" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can read org positions" ON "public"."org_positions" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can read org reporting lines" ON "public"."org_reporting_lines" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can read org routes" ON "public"."org_capability_routes" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can read phil memory entries" ON "public"."phil_memory_entries" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can read phil work items" ON "public"."phil_work_items" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can view Phil API keys" ON "public"."nonprofit_phil_api_keys" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team can view action log" ON "public"."assistant_action_log" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Team can view agent usage." ON "public"."nonprofit_agent_usage" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Team can view form syncs" ON "public"."google_form_syncs" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Team can view social outreach." ON "public"."nonprofit_social_outreach" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Team can view strategy." ON "public"."nonprofit_strategy" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Team can view webhooks" ON "public"."nonprofit_webhook_subscriptions" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team managers can delete lower-tier members" ON "public"."nonprofit_team" FOR DELETE USING ("public"."can_manage_nonprofit_team_member"("nonprofit_id", "profile_id", "role"));



CREATE POLICY "Team managers can insert lower-tier members" ON "public"."nonprofit_team" FOR INSERT WITH CHECK ("public"."can_manage_nonprofit_team_member"("nonprofit_id", "profile_id", "role"));



CREATE POLICY "Team managers can update lower-tier members" ON "public"."nonprofit_team" FOR UPDATE USING ("public"."can_manage_nonprofit_team_member"("nonprofit_id", "profile_id", "role")) WITH CHECK ("public"."can_manage_nonprofit_team_member"("nonprofit_id", "profile_id", "role"));



CREATE POLICY "Team members and owners can view LGL connection" ON "public"."lgl_connections" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Team members can create channels" ON "public"."team_channels" FOR INSERT WITH CHECK ((("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))) AND ("created_by" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "Team members can insert their Phil feedback" ON "public"."phil_feedback" FOR INSERT WITH CHECK ((("profile_id" = "auth"."uid"()) AND ("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"())))));



CREATE POLICY "Team members can manage campaign entities" ON "public"."campaign_entities" USING (("campaign_id" IN ( SELECT "campaigns"."id"
   FROM "public"."campaigns"
  WHERE (("campaigns"."nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
           FROM "public"."nonprofit_team"
          WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['founder'::"text", 'executive_director'::"text", 'admin'::"text", 'development_director'::"text"]))))) OR ("campaigns"."nonprofit_id" IN ( SELECT "nonprofits"."id"
           FROM "public"."nonprofits"
          WHERE ("nonprofits"."owner_id" = "auth"."uid"())))))));



CREATE POLICY "Team members can manage campaign tasks" ON "public"."campaign_tasks" USING (("campaign_id" IN ( SELECT "campaigns"."id"
   FROM "public"."campaigns"
  WHERE (("campaigns"."nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
           FROM "public"."nonprofit_team"
          WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['founder'::"text", 'executive_director'::"text", 'admin'::"text", 'development_director'::"text"]))))) OR ("campaigns"."nonprofit_id" IN ( SELECT "nonprofits"."id"
           FROM "public"."nonprofits"
          WHERE ("nonprofits"."owner_id" = "auth"."uid"())))))));



CREATE POLICY "Team members can manage communications" ON "public"."campaign_communications" USING (("campaign_id" IN ( SELECT "campaigns"."id"
   FROM "public"."campaigns"
  WHERE (("campaigns"."nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
           FROM "public"."nonprofit_team"
          WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['founder'::"text", 'executive_director'::"text", 'admin'::"text", 'development_director'::"text"]))))) OR ("campaigns"."nonprofit_id" IN ( SELECT "nonprofits"."id"
           FROM "public"."nonprofits"
          WHERE ("nonprofits"."owner_id" = "auth"."uid"())))))));



CREATE POLICY "Team members can manage forms" ON "public"."nonprofit_forms" USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Team members can manage nonprofit knowledge base" ON "public"."nonprofit_knowledge_base" USING (("public"."user_has_capability"("nonprofit_id", 'feature:impact_crm'::"text") OR "public"."user_has_capability"("nonprofit_id", 'feature:phil_ai'::"text"))) WITH CHECK (("public"."user_has_capability"("nonprofit_id", 'feature:impact_crm'::"text") OR "public"."user_has_capability"("nonprofit_id", 'feature:phil_ai'::"text")));



CREATE POLICY "Team members can manage plaid accounts" ON "public"."plaid_accounts" USING ("public"."user_has_capability"("nonprofit_id", 'feature:financial_command_center'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:financial_command_center'::"text"));



CREATE POLICY "Team members can manage plaid connections" ON "public"."plaid_connections" USING ("public"."user_has_capability"("nonprofit_id", 'feature:financial_command_center'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:financial_command_center'::"text"));



CREATE POLICY "Team members can read teammate profiles" ON "public"."profiles" FOR SELECT USING ("public"."is_teammate"("id"));



CREATE POLICY "Team members can send messages" ON "public"."team_messages" FOR INSERT WITH CHECK ((("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))) AND ("user_id" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "Team members can view QB connection" ON "public"."qb_connections" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Team members can view SF connection" ON "public"."sf_connections" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Team members can view SMS alerts" ON "public"."sms_alert_log" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team members can view SMS conversations" ON "public"."sms_conversations" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team members can view assignments" ON "public"."team_assignments" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Team members can view campaign entities" ON "public"."campaign_entities" FOR SELECT USING (("campaign_id" IN ( SELECT "campaigns"."id"
   FROM "public"."campaigns"
  WHERE (("campaigns"."nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
           FROM "public"."nonprofit_team"
          WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))) OR ("campaigns"."nonprofit_id" IN ( SELECT "nonprofits"."id"
           FROM "public"."nonprofits"
          WHERE ("nonprofits"."owner_id" = "auth"."uid"())))))));



CREATE POLICY "Team members can view campaign tasks" ON "public"."campaign_tasks" FOR SELECT USING (("campaign_id" IN ( SELECT "campaigns"."id"
   FROM "public"."campaigns"
  WHERE (("campaigns"."nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
           FROM "public"."nonprofit_team"
          WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))) OR ("campaigns"."nonprofit_id" IN ( SELECT "nonprofits"."id"
           FROM "public"."nonprofits"
          WHERE ("nonprofits"."owner_id" = "auth"."uid"())))))));



CREATE POLICY "Team members can view channels" ON "public"."team_channels" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Team members can view communications" ON "public"."campaign_communications" FOR SELECT USING (("campaign_id" IN ( SELECT "campaigns"."id"
   FROM "public"."campaigns"
  WHERE (("campaigns"."nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
           FROM "public"."nonprofit_team"
          WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))) OR ("campaigns"."nonprofit_id" IN ( SELECT "nonprofits"."id"
           FROM "public"."nonprofits"
          WHERE ("nonprofits"."owner_id" = "auth"."uid"())))))));



CREATE POLICY "Team members can view crm contact identities" ON "public"."crm_contact_identities" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team members can view fundraising dimensions" ON "public"."fundraising_dimensions" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team members can view integration connectors" ON "public"."integration_connectors" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team members can view integration field mappings" ON "public"."integration_field_mappings" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team members can view integration sync runs" ON "public"."integration_sync_runs" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team members can view messages" ON "public"."team_messages" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Team members can view recurring giving series" ON "public"."recurring_giving_series" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = "auth"."uid"()))));



CREATE POLICY "Team members can view responses" ON "public"."form_responses" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Users and admins can manage Phil member contexts" ON "public"."phil_member_contexts" USING ((("profile_id" = "auth"."uid"()) OR ("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"]))))))) WITH CHECK ((("profile_id" = "auth"."uid"()) OR ("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"])))))));



CREATE POLICY "Users and admins can read Phil member contexts" ON "public"."phil_member_contexts" FOR SELECT USING ((("profile_id" = "auth"."uid"()) OR ("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE (("nonprofit_team"."profile_id" = "auth"."uid"()) AND ("nonprofit_team"."role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'executive_director'::"text"])))))));



CREATE POLICY "Users can RSVP to events" ON "public"."event_rsvps" FOR INSERT WITH CHECK (("profile_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can cancel their queued translation jobs" ON "public"."translation_jobs" FOR UPDATE USING ((("requested_by" = "auth"."uid"()) OR "public"."is_admin"())) WITH CHECK ((("requested_by" = "auth"."uid"()) OR "public"."is_admin"()));



CREATE POLICY "Users can create assistant conversations" ON "public"."assistant_conversations" FOR INSERT WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can create claims" ON "public"."nonprofit_claims" FOR INSERT WITH CHECK (("auth"."email"() = "claimant_email"));



CREATE POLICY "Users can create community events" ON "public"."nonprofit_events" FOR INSERT WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Users can create join requests" ON "public"."nonprofit_join_requests" FOR INSERT TO "authenticated" WITH CHECK ((("requester_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("nonprofit_id" IS NOT NULL)));



CREATE POLICY "Users can create phil interactions" ON "public"."phil_interactions" FOR INSERT WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can create shares" ON "public"."impact_shares" FOR INSERT WITH CHECK (("profile_id" = "auth"."uid"()));



CREATE POLICY "Users can create translation jobs" ON "public"."translation_jobs" FOR INSERT WITH CHECK ((("requested_by" = "auth"."uid"()) AND (("nonprofit_id" IS NULL) OR "public"."is_admin"() OR (EXISTS ( SELECT 1
   FROM "public"."nonprofit_team" "nt"
  WHERE (("nt"."nonprofit_id" = "translation_jobs"."nonprofit_id") AND ("nt"."profile_id" = "auth"."uid"())))))));



CREATE POLICY "Users can delete own messages" ON "public"."team_messages" FOR DELETE USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can delete own notifications" ON "public"."chat_notifications" FOR DELETE USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can edit own messages" ON "public"."team_messages" FOR UPDATE USING (("user_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can insert their own audit logs" ON "public"."audit_logs" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can insert their own profile" ON "public"."donor_profiles" FOR INSERT WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can insert their own uploads" ON "public"."grant_sync_queue" FOR INSERT WITH CHECK (("auth"."uid"() = "uploaded_by"));



CREATE POLICY "Users can log own actions" ON "public"."assistant_action_log" FOR INSERT WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can manage own google connections" ON "public"."google_workspace_connections" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can manage own read receipts" ON "public"."team_channel_reads" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can manage their own Phil user profile" ON "public"."phil_user_profiles" USING (("profile_id" = "auth"."uid"())) WITH CHECK (("profile_id" = "auth"."uid"()));



CREATE POLICY "Users can manage their own RSVPs" ON "public"."event_rsvps" USING (("profile_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can manage their own engagements" ON "public"."volunteer_engagements" USING (("profile_id" = "auth"."uid"())) WITH CHECK (("profile_id" = "auth"."uid"()));



CREATE POLICY "Users can manage their own profile" ON "public"."profiles" USING (("id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can manage their responses" ON "public"."nonprofit_eligibility_responses" USING (("auth"."uid"() IS NOT NULL));



CREATE POLICY "Users can only log their own volunteer hours" ON "public"."volunteer_hours" FOR INSERT WITH CHECK (("profile_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can read their own Phil user profile" ON "public"."phil_user_profiles" FOR SELECT USING (("profile_id" = "auth"."uid"()));



CREATE POLICY "Users can request to volunteer" ON "public"."nonprofit_volunteers" FOR INSERT WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can save nonprofits" ON "public"."saved_nonprofits" FOR INSERT WITH CHECK (("profile_id" = "auth"."uid"()));



CREATE POLICY "Users can unsave nonprofits" ON "public"."saved_nonprofits" FOR DELETE USING (("profile_id" = "auth"."uid"()));



CREATE POLICY "Users can update own assistant conversations" ON "public"."assistant_conversations" FOR UPDATE USING (("user_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can update own notifications" ON "public"."chat_notifications" FOR UPDATE USING (("user_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can update own phil interaction feedback" ON "public"."phil_interactions" FOR UPDATE USING (("user_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can update their own profile" ON "public"."donor_profiles" FOR UPDATE USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can update their own volunteer hours" ON "public"."volunteer_hours" FOR UPDATE USING (("profile_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("profile_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can view own admin records" ON "public"."nonprofit_admins" FOR SELECT USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can view own assistant conversations" ON "public"."assistant_conversations" FOR SELECT USING ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) OR ("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Users can view own google connections" ON "public"."google_workspace_connections" FOR SELECT USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can view own join requests" ON "public"."nonprofit_join_requests" FOR SELECT USING (("requester_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can view own notifications" ON "public"."chat_notifications" FOR SELECT USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can view own phil interactions" ON "public"."phil_interactions" FOR SELECT USING ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) OR ("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Users can view own requests." ON "public"."protocol_requests" FOR SELECT USING (("profile_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can view own search history" ON "public"."search_queries" FOR SELECT TO "authenticated" USING (("profile_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can view own volunteer records" ON "public"."nonprofit_volunteers" FOR SELECT USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can view their context audit logs" ON "public"."audit_logs" FOR SELECT TO "authenticated" USING ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) OR ("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Users can view their own badges" ON "public"."impact_badges" FOR SELECT USING (("profile_id" = "auth"."uid"()));



CREATE POLICY "Users can view their own claims" ON "public"."nonprofit_claims" FOR SELECT USING (("auth"."email"() = "claimant_email"));



CREATE POLICY "Users can view their own profile" ON "public"."donor_profiles" FOR SELECT USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can view their own queue items" ON "public"."grant_sync_queue" FOR SELECT USING (("auth"."uid"() = "uploaded_by"));



CREATE POLICY "Users can view their own shares" ON "public"."impact_shares" FOR SELECT USING (("profile_id" = "auth"."uid"()));



CREATE POLICY "Users can view their own volunteer hours." ON "public"."volunteer_hours" FOR SELECT USING (("profile_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can view their saved nonprofits" ON "public"."saved_nonprofits" FOR SELECT USING (("profile_id" = "auth"."uid"()));



CREATE POLICY "Users can view their translation jobs" ON "public"."translation_jobs" FOR SELECT USING ((("requested_by" = "auth"."uid"()) OR "public"."is_admin"() OR (EXISTS ( SELECT 1
   FROM "public"."nonprofit_team" "nt"
  WHERE (("nt"."nonprofit_id" = "translation_jobs"."nonprofit_id") AND ("nt"."profile_id" = "auth"."uid"()))))));



CREATE POLICY "Users can view their waitlist entries" ON "public"."event_waitlist" FOR SELECT USING (("profile_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Volunteer logs are readable by everyone." ON "public"."volunteer_logs" FOR SELECT USING (true);



CREATE POLICY "Volunteer people are deletable by users with capability" ON "public"."volunteer_people" FOR DELETE USING ("public"."user_has_capability"("nonprofit_id", 'feature:volunteer_management'::"text"));



CREATE POLICY "Volunteer people are insertable by users with capability" ON "public"."volunteer_people" FOR INSERT WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:volunteer_management'::"text"));



CREATE POLICY "Volunteer people are updatable by users with capability" ON "public"."volunteer_people" FOR UPDATE USING ("public"."user_has_capability"("nonprofit_id", 'feature:volunteer_management'::"text")) WITH CHECK ("public"."user_has_capability"("nonprofit_id", 'feature:volunteer_management'::"text"));



CREATE POLICY "Volunteer people are viewable by users with capability" ON "public"."volunteer_people" FOR SELECT USING ("public"."user_has_capability"("nonprofit_id", 'feature:volunteer_management'::"text"));



CREATE POLICY "Volunteers can view own records" ON "public"."nonprofit_volunteers" FOR SELECT USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."ai_nonprofit_feedback" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."analytics_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."api_rate_limits" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."assistant_action_log" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."assistant_conversations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."audit_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."campaign_communications" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."campaign_entities" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."campaign_needs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."campaign_tasks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."campaigns" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."chat_notifications" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."cleanup_audit_log" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."communities" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "communities_dormant_deny_all" ON "public"."communities" USING (false);



ALTER TABLE "public"."community_members" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "community_members_dormant_deny_all" ON "public"."community_members" USING (false);



ALTER TABLE "public"."community_participation" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "community_participation_dormant_deny_all" ON "public"."community_participation" USING (false);



ALTER TABLE "public"."community_proposals" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "community_proposals_dormant_deny_all" ON "public"."community_proposals" USING (false);



ALTER TABLE "public"."community_votes" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "community_votes_dormant_deny_all" ON "public"."community_votes" USING (false);



ALTER TABLE "public"."compliance_reports" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."contact_submissions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."county_centroids" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."crm_contact_identities" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."crm_contacts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."donation_impact_tracking" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."donations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."donor_profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."embedding_cache" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."event_promo_codes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."event_revenue" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "event_revenue_delete" ON "public"."event_revenue" FOR DELETE USING (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"()))));



CREATE POLICY "event_revenue_insert" ON "public"."event_revenue" FOR INSERT WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"()))));



CREATE POLICY "event_revenue_select" ON "public"."event_revenue" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"()))));



CREATE POLICY "event_revenue_update" ON "public"."event_revenue" FOR UPDATE WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"()))));



ALTER TABLE "public"."event_rsvps" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."event_tickets" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."event_waitlist" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."expense_requests" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "expense_requests_insert" ON "public"."expense_requests" FOR INSERT WITH CHECK ((("submitted_by" = "auth"."uid"()) AND ("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"())
UNION
 SELECT "nonprofit_volunteers"."nonprofit_id"
   FROM "public"."nonprofit_volunteers"
  WHERE (("nonprofit_volunteers"."user_id" = "auth"."uid"()) AND ("nonprofit_volunteers"."status" = 'active'::"text"))))));



CREATE POLICY "expense_requests_select" ON "public"."expense_requests" FOR SELECT USING ((("submitted_by" = "auth"."uid"()) OR ("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"())))));



CREATE POLICY "expense_requests_update" ON "public"."expense_requests" FOR UPDATE USING (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"()))));



ALTER TABLE "public"."financial_transactions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."form_responses" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."foundation_grants_history" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."foundation_nonprofit_matches" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."foundation_profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."fundraising_dimensions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."google_form_syncs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."google_workspace_connections" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."grant_opportunities" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."grant_sources" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."grant_sync_queue" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."impact_badges" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."impact_shares" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."integration_connectors" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."integration_field_mappings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."integration_sync_runs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."lgl_connections" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_admins" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_agent_usage" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_agent_usage_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_ai_monthly_usage" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_board" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_claims" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_collaborations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_dashboard_provisioning" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_eligibility_responses" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_enrichment_jobs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_forms" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_grant_applications" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_grant_profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_grants" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_invitations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_join_requests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_knowledge_base" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_knowledge_folders" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_media_center" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_outputs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_phil_api_keys" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_programs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_relationships" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_social_outreach" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_strategy" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_team" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_volunteers" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofit_webhook_subscriptions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nonprofits" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."onboarding_leads" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."org_capability_routes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."org_position_assignments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."org_positions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."org_reporting_lines" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_assistant_runs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_audit_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_candid_partner_cache" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_circuit_breakers" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_context_assets" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_conversations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_feedback" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_governance_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_interactions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_jobs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_long_term_memory" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_member_contexts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_memory_entries" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_online_grades" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_phase_artifacts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_preferences" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_tasks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_token_meter_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_user_profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_work_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."phil_workflow_requests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."plaid_accounts" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "plaid_accounts_deny_all" ON "public"."plaid_accounts" USING (false);



ALTER TABLE "public"."plaid_connections" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "plaid_connections_deny_all" ON "public"."plaid_connections" USING (false);



ALTER TABLE "public"."platform_revenue" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."protocol_requests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."qb_connections" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."rate_limit_usage" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."recurring_expenses" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "recurring_expenses_delete" ON "public"."recurring_expenses" FOR DELETE USING (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"()))));



CREATE POLICY "recurring_expenses_insert" ON "public"."recurring_expenses" FOR INSERT WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"()))));



CREATE POLICY "recurring_expenses_select" ON "public"."recurring_expenses" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"()))));



CREATE POLICY "recurring_expenses_update" ON "public"."recurring_expenses" FOR UPDATE USING (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"()))));



ALTER TABLE "public"."recurring_giving_series" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."retention_policies" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."saved_nonprofits" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."search_queries" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."sf_connections" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."sms_alert_log" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."sms_conversations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."social_connections" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "social_connections_delete" ON "public"."social_connections" FOR DELETE USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "social_connections_insert" ON "public"."social_connections" FOR INSERT WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "social_connections_select" ON "public"."social_connections" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "social_connections_update" ON "public"."social_connections" FOR UPDATE USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



ALTER TABLE "public"."social_indicators" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."social_post_drafts" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "social_post_drafts_delete" ON "public"."social_post_drafts" FOR DELETE USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "social_post_drafts_insert" ON "public"."social_post_drafts" FOR INSERT WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "social_post_drafts_select" ON "public"."social_post_drafts" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "social_post_drafts_update" ON "public"."social_post_drafts" FOR UPDATE USING (("nonprofit_id" IN ( SELECT "nonprofit_team"."nonprofit_id"
   FROM "public"."nonprofit_team"
  WHERE ("nonprofit_team"."profile_id" = ( SELECT "auth"."uid"() AS "uid")))));



ALTER TABLE "public"."stripe_webhook_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."team_assignments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."team_channel_reads" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."team_channels" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."team_messages" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."translation_jobs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."vendor_invoices" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "vendor_invoices_delete" ON "public"."vendor_invoices" FOR DELETE USING (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"()))));



CREATE POLICY "vendor_invoices_insert" ON "public"."vendor_invoices" FOR INSERT WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"()))));



CREATE POLICY "vendor_invoices_select" ON "public"."vendor_invoices" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"()))));



CREATE POLICY "vendor_invoices_update" ON "public"."vendor_invoices" FOR UPDATE USING (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"()))));



ALTER TABLE "public"."vendors" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "vendors_delete" ON "public"."vendors" FOR DELETE USING (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"()))));



CREATE POLICY "vendors_insert" ON "public"."vendors" FOR INSERT WITH CHECK (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"()))));



CREATE POLICY "vendors_select" ON "public"."vendors" FOR SELECT USING (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"()))));



CREATE POLICY "vendors_update" ON "public"."vendors" FOR UPDATE USING (("nonprofit_id" IN ( SELECT "nonprofit_admins"."nonprofit_id"
   FROM "public"."nonprofit_admins"
  WHERE ("nonprofit_admins"."user_id" = "auth"."uid"()))));



ALTER TABLE "public"."volunteer_engagements" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."volunteer_hours" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."volunteer_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."volunteer_opportunities" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."volunteer_people" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."volunteer_value_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."webhook_outbox" ENABLE ROW LEVEL SECURITY;


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



GRANT ALL ON FUNCTION "public"."are_valid_locales"("locales" "text"[]) TO "anon";
GRANT ALL ON FUNCTION "public"."are_valid_locales"("locales" "text"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."are_valid_locales"("locales" "text"[]) TO "service_role";



GRANT ALL ON FUNCTION "public"."audit_dashboard_entity_created"() TO "anon";
GRANT ALL ON FUNCTION "public"."audit_dashboard_entity_created"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."audit_dashboard_entity_created"() TO "service_role";



GRANT ALL ON FUNCTION "public"."auto_discover_relationships"("sim_threshold" double precision, "max_neighbors" integer, "batch_limit" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."auto_discover_relationships"("sim_threshold" double precision, "max_neighbors" integer, "batch_limit" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."auto_discover_relationships"("sim_threshold" double precision, "max_neighbors" integer, "batch_limit" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."auto_rsvp_on_ticket_purchase"() TO "anon";
GRANT ALL ON FUNCTION "public"."auto_rsvp_on_ticket_purchase"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."auto_rsvp_on_ticket_purchase"() TO "service_role";



GRANT ALL ON FUNCTION "public"."can_access_nonprofit_id"("_nonprofit_id" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."can_access_nonprofit_id"("_nonprofit_id" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."can_access_nonprofit_id"("_nonprofit_id" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."can_manage_nonprofit_team_member"("target_nonprofit_id" "text", "target_profile_id" "uuid", "target_role" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."can_manage_nonprofit_team_member"("target_nonprofit_id" "text", "target_profile_id" "uuid", "target_role" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."can_manage_nonprofit_team_member"("target_nonprofit_id" "text", "target_profile_id" "uuid", "target_role" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."can_manage_nonprofit_team_role"("target_nonprofit_id" "text", "target_role" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."can_manage_nonprofit_team_role"("target_nonprofit_id" "text", "target_role" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."can_manage_nonprofit_team_role"("target_nonprofit_id" "text", "target_role" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."check_and_increment_rate_limit"("ident" "text", "ep" "text", "max_reqs" integer, "window_seconds" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."check_and_increment_rate_limit"("ident" "text", "ep" "text", "max_reqs" integer, "window_seconds" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_and_increment_rate_limit"("ident" "text", "ep" "text", "max_reqs" integer, "window_seconds" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."check_event_capacity"() TO "anon";
GRANT ALL ON FUNCTION "public"."check_event_capacity"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_event_capacity"() TO "service_role";



GRANT ALL ON FUNCTION "public"."check_nonprofit_access"("target_nonprofit_id" "text", "min_role" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."check_nonprofit_access"("target_nonprofit_id" "text", "min_role" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_nonprofit_access"("target_nonprofit_id" "text", "min_role" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."claim_agent_credit"("np_id" "text", "actor_id" "uuid", "action_name" "text", "assistant_key" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."claim_agent_credit"("np_id" "text", "actor_id" "uuid", "action_name" "text", "assistant_key" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."claim_agent_credit"("np_id" "text", "actor_id" "uuid", "action_name" "text", "assistant_key" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."cleanup_ephemeral_workspaces"() TO "anon";
GRANT ALL ON FUNCTION "public"."cleanup_ephemeral_workspaces"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cleanup_ephemeral_workspaces"() TO "service_role";



GRANT ALL ON TABLE "public"."grant_opportunities" TO "anon";
GRANT ALL ON TABLE "public"."grant_opportunities" TO "authenticated";
GRANT ALL ON TABLE "public"."grant_opportunities" TO "service_role";



GRANT ALL ON FUNCTION "public"."compute_grant_quality_score"("grant_row" "public"."grant_opportunities") TO "anon";
GRANT ALL ON FUNCTION "public"."compute_grant_quality_score"("grant_row" "public"."grant_opportunities") TO "authenticated";
GRANT ALL ON FUNCTION "public"."compute_grant_quality_score"("grant_row" "public"."grant_opportunities") TO "service_role";



GRANT ALL ON FUNCTION "public"."ensure_default_channel"("p_nonprofit_id" "text", "p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."ensure_default_channel"("p_nonprofit_id" "text", "p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."ensure_default_channel"("p_nonprofit_id" "text", "p_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."event_rsvps_fill_nonprofit_id"() TO "anon";
GRANT ALL ON FUNCTION "public"."event_rsvps_fill_nonprofit_id"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."event_rsvps_fill_nonprofit_id"() TO "service_role";



GRANT ALL ON FUNCTION "public"."find_similar_nonprofits"("target_nonprofit_id" "text", "similarity_threshold" double precision, "limit_count" integer, "exclude_existing_relationships" boolean) TO "anon";
GRANT ALL ON FUNCTION "public"."find_similar_nonprofits"("target_nonprofit_id" "text", "similarity_threshold" double precision, "limit_count" integer, "exclude_existing_relationships" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."find_similar_nonprofits"("target_nonprofit_id" "text", "similarity_threshold" double precision, "limit_count" integer, "exclude_existing_relationships" boolean) TO "service_role";



GRANT ALL ON FUNCTION "public"."fn_audit_log"() TO "anon";
GRANT ALL ON FUNCTION "public"."fn_audit_log"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."fn_audit_log"() TO "service_role";



GRANT ALL ON FUNCTION "public"."fn_prune_audit_logs"("retention_days" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."fn_prune_audit_logs"("retention_days" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."fn_prune_audit_logs"("retention_days" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."generate_ticket_code"() TO "anon";
GRANT ALL ON FUNCTION "public"."generate_ticket_code"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."generate_ticket_code"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_admin_unified_financials"("start_date" "date", "end_date" "date") TO "anon";
GRANT ALL ON FUNCTION "public"."get_admin_unified_financials"("start_date" "date", "end_date" "date") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_admin_unified_financials"("start_date" "date", "end_date" "date") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_impact_score"("target_profile_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_impact_score"("target_profile_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_impact_score"("target_profile_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_nonprofit_ai_limit_context"("np_id" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_nonprofit_ai_limit_context"("np_id" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."get_nonprofit_ai_limit_context"("np_id" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_nonprofit_ai_limit_context"("np_id" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_nonprofit_count_in_viewport"("min_lat" double precision, "max_lat" double precision, "min_lng" double precision, "max_lng" double precision) TO "anon";
GRANT ALL ON FUNCTION "public"."get_nonprofit_count_in_viewport"("min_lat" double precision, "max_lat" double precision, "min_lng" double precision, "max_lng" double precision) TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_nonprofit_count_in_viewport"("min_lat" double precision, "max_lat" double precision, "min_lng" double precision, "max_lng" double precision) TO "service_role";



GRANT ALL ON FUNCTION "public"."get_nonprofits_in_viewport"("min_lat" double precision, "max_lat" double precision, "min_lng" double precision, "max_lng" double precision, "zoom_level" integer, "max_results" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."get_nonprofits_in_viewport"("min_lat" double precision, "max_lat" double precision, "min_lng" double precision, "max_lng" double precision, "zoom_level" integer, "max_results" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_nonprofits_in_viewport"("min_lat" double precision, "max_lat" double precision, "min_lng" double precision, "max_lng" double precision, "zoom_level" integer, "max_results" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."get_or_create_dm_channel"("p_nonprofit_id" "text", "p_user_a" "uuid", "p_user_b" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_or_create_dm_channel"("p_nonprofit_id" "text", "p_user_a" "uuid", "p_user_b" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_or_create_dm_channel"("p_nonprofit_id" "text", "p_user_a" "uuid", "p_user_b" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_phil_analytics"("np_id" "text", "days" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."get_phil_analytics"("np_id" "text", "days" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_phil_analytics"("np_id" "text", "days" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."get_search_suggestions"("prefix" "text", "p_profile_id" "uuid", "limit_count" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."get_search_suggestions"("prefix" "text", "p_profile_id" "uuid", "limit_count" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_search_suggestions"("prefix" "text", "p_profile_id" "uuid", "limit_count" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."get_unread_chat_count"("p_nonprofit_id" "text", "p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_unread_chat_count"("p_nonprofit_id" "text", "p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_unread_chat_count"("p_nonprofit_id" "text", "p_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_user_capabilities"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_user_capabilities"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_user_capabilities"() TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



GRANT ALL ON FUNCTION "public"."increment_entity_version"() TO "anon";
GRANT ALL ON FUNCTION "public"."increment_entity_version"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."increment_entity_version"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_admin"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_platform_admin"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_platform_admin"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_platform_admin"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_teammate"("target_profile_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."is_teammate"("target_profile_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_teammate"("target_profile_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."is_valid_locale"("locale" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."is_valid_locale"("locale" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_valid_locale"("locale" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."lock_grant_queue_item"() TO "anon";
GRANT ALL ON FUNCTION "public"."lock_grant_queue_item"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."lock_grant_queue_item"() TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_enrichment_jobs" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_enrichment_jobs" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_enrichment_jobs" TO "service_role";



REVOKE ALL ON FUNCTION "public"."lock_nonprofit_enrichment_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."lock_nonprofit_enrichment_job"() TO "anon";
GRANT ALL ON FUNCTION "public"."lock_nonprofit_enrichment_job"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."lock_nonprofit_enrichment_job"() TO "service_role";



GRANT ALL ON FUNCTION "public"."log_admin_action"() TO "anon";
GRANT ALL ON FUNCTION "public"."log_admin_action"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."log_admin_action"() TO "service_role";



GRANT ALL ON FUNCTION "public"."mark_channel_notifications_read"("p_channel_id" "uuid", "p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."mark_channel_notifications_read"("p_channel_id" "uuid", "p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."mark_channel_notifications_read"("p_channel_id" "uuid", "p_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."match_grant_opportunities"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."match_grant_opportunities"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."match_grant_opportunities"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."match_knowledge"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "filter_nonprofit_id" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."match_knowledge"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "filter_nonprofit_id" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."match_knowledge"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "filter_nonprofit_id" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."match_knowledge"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "filter_nonprofit_id" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."match_knowledge_base"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "filter_nonprofit_id" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."match_knowledge_base"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "filter_nonprofit_id" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."match_knowledge_base"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "filter_nonprofit_id" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."match_nonprofits"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."match_nonprofits"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."match_nonprofits"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."match_nonprofits_v2"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "geo_min_lat" double precision, "geo_max_lat" double precision, "geo_min_lng" double precision, "geo_max_lng" double precision, "location_filter" "text", "category_filter" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."match_nonprofits_v2"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "geo_min_lat" double precision, "geo_max_lat" double precision, "geo_min_lng" double precision, "geo_max_lng" double precision, "location_filter" "text", "category_filter" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."match_nonprofits_v2"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "geo_min_lat" double precision, "geo_max_lat" double precision, "geo_min_lng" double precision, "geo_max_lng" double precision, "location_filter" "text", "category_filter" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."match_nonprofits_v3"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "popularity_boost" double precision, "geo_min_lat" double precision, "geo_max_lat" double precision, "geo_min_lng" double precision, "geo_max_lng" double precision, "location_filter" "text", "category_filter" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."match_nonprofits_v3"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "popularity_boost" double precision, "geo_min_lat" double precision, "geo_max_lat" double precision, "geo_min_lng" double precision, "geo_max_lng" double precision, "location_filter" "text", "category_filter" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."match_nonprofits_v3"("query_embedding" "extensions"."vector", "match_threshold" double precision, "match_count" integer, "popularity_boost" double precision, "geo_min_lat" double precision, "geo_max_lat" double precision, "geo_min_lng" double precision, "geo_max_lng" double precision, "location_filter" "text", "category_filter" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."nonprofit_team_role_tier"("input_role" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."nonprofit_team_role_tier"("input_role" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."nonprofit_team_role_tier"("input_role" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."notify_donation_received"() TO "anon";
GRANT ALL ON FUNCTION "public"."notify_donation_received"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."notify_donation_received"() TO "service_role";



GRANT ALL ON FUNCTION "public"."notify_team_on_message"() TO "anon";
GRANT ALL ON FUNCTION "public"."notify_team_on_message"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."notify_team_on_message"() TO "service_role";



GRANT ALL ON FUNCTION "public"."on_donation_update_fund"() TO "anon";
GRANT ALL ON FUNCTION "public"."on_donation_update_fund"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."on_donation_update_fund"() TO "service_role";



GRANT ALL ON FUNCTION "public"."on_grant_status_change"() TO "anon";
GRANT ALL ON FUNCTION "public"."on_grant_status_change"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."on_grant_status_change"() TO "service_role";



GRANT ALL ON FUNCTION "public"."phil_memory_decay"("p_nonprofit_id" "text", "p_decay_factor" numeric, "p_min_confidence" numeric, "p_stale_days" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."phil_memory_decay"("p_nonprofit_id" "text", "p_decay_factor" numeric, "p_min_confidence" numeric, "p_stale_days" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."phil_memory_decay"("p_nonprofit_id" "text", "p_decay_factor" numeric, "p_min_confidence" numeric, "p_stale_days" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."phil_memory_forgotten_purge"("p_before" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."phil_memory_forgotten_purge"("p_before" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."phil_memory_forgotten_purge"("p_before" timestamp with time zone) TO "service_role";



GRANT ALL ON FUNCTION "public"."phil_memory_sweep_expired"("p_nonprofit_id" "text", "p_before" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."phil_memory_sweep_expired"("p_nonprofit_id" "text", "p_before" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."phil_memory_sweep_expired"("p_nonprofit_id" "text", "p_before" timestamp with time zone) TO "service_role";



GRANT ALL ON FUNCTION "public"."prevent_mass_delete"() TO "anon";
GRANT ALL ON FUNCTION "public"."prevent_mass_delete"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."prevent_mass_delete"() TO "service_role";



GRANT ALL ON FUNCTION "public"."provision_demo_workspace"("p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."provision_demo_workspace"("p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."provision_demo_workspace"("p_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."queue_translation_job"("target_nonprofit_id" "text", "target_entity_type" "text", "target_entity_id" "text", "job_source_locale" "text", "job_target_locale" "text", "job_payload" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."queue_translation_job"("target_nonprofit_id" "text", "target_entity_type" "text", "target_entity_id" "text", "job_source_locale" "text", "job_target_locale" "text", "job_payload" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."queue_translation_job"("target_nonprofit_id" "text", "target_entity_type" "text", "target_entity_id" "text", "job_source_locale" "text", "job_target_locale" "text", "job_payload" "jsonb") TO "service_role";



GRANT ALL ON FUNCTION "public"."rebalance_community_weights"("target_community_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."rebalance_community_weights"("target_community_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."rebalance_community_weights"("target_community_id" "uuid") TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_ai_monthly_usage" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_ai_monthly_usage" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_ai_monthly_usage" TO "service_role";



REVOKE ALL ON FUNCTION "public"."record_nonprofit_ai_token_usage"("np_id" "text", "prompt_token_delta" bigint, "completion_token_delta" bigint, "total_token_delta" bigint, "request_delta" integer, "happened_at" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."record_nonprofit_ai_token_usage"("np_id" "text", "prompt_token_delta" bigint, "completion_token_delta" bigint, "total_token_delta" bigint, "request_delta" integer, "happened_at" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."record_nonprofit_ai_token_usage"("np_id" "text", "prompt_token_delta" bigint, "completion_token_delta" bigint, "total_token_delta" bigint, "request_delta" integer, "happened_at" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."record_nonprofit_ai_token_usage"("np_id" "text", "prompt_token_delta" bigint, "completion_token_delta" bigint, "total_token_delta" bigint, "request_delta" integer, "happened_at" timestamp with time zone) TO "service_role";



GRANT ALL ON FUNCTION "public"."record_search_click"("p_query_id" "uuid", "p_nonprofit_id" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."record_search_click"("p_query_id" "uuid", "p_nonprofit_id" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."record_search_click"("p_query_id" "uuid", "p_nonprofit_id" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."refresh_my_identity"() TO "anon";
GRANT ALL ON FUNCTION "public"."refresh_my_identity"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."refresh_my_identity"() TO "service_role";



GRANT ALL ON FUNCTION "public"."refresh_nonprofit_popularity"() TO "anon";
GRANT ALL ON FUNCTION "public"."refresh_nonprofit_popularity"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."refresh_nonprofit_popularity"() TO "service_role";



GRANT ALL ON FUNCTION "public"."resolve_nonprofit_phil_quota_params"("p_plan" "text", "p_trial_ends" timestamp with time zone, "p_policy" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."resolve_nonprofit_phil_quota_params"("p_plan" "text", "p_trial_ends" timestamp with time zone, "p_policy" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."resolve_nonprofit_phil_quota_params"("p_plan" "text", "p_trial_ends" timestamp with time zone, "p_policy" "jsonb") TO "service_role";



GRANT ALL ON FUNCTION "public"."resolve_user_identity"("target_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."resolve_user_identity"("target_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."resolve_user_identity"("target_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."reveal_hidden_nonprofit"("code" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."reveal_hidden_nonprofit"("code" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."reveal_hidden_nonprofit"("code" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."run_scheduled_cleanup"() TO "anon";
GRANT ALL ON FUNCTION "public"."run_scheduled_cleanup"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."run_scheduled_cleanup"() TO "service_role";



GRANT ALL ON FUNCTION "public"."scary_accurate_discovery"("query_embedding" "extensions"."vector", "filter_location" "text", "semantic_weight" double precision, "swarm_weight" double precision, "match_threshold" double precision, "limit_count" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."scary_accurate_discovery"("query_embedding" "extensions"."vector", "filter_location" "text", "semantic_weight" double precision, "swarm_weight" double precision, "match_threshold" double precision, "limit_count" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."scary_accurate_discovery"("query_embedding" "extensions"."vector", "filter_location" "text", "semantic_weight" double precision, "swarm_weight" double precision, "match_threshold" double precision, "limit_count" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."semantic_search"("query_embedding" "extensions"."vector", "match_count" integer, "similarity_threshold" double precision) TO "anon";
GRANT ALL ON FUNCTION "public"."semantic_search"("query_embedding" "extensions"."vector", "match_count" integer, "similarity_threshold" double precision) TO "authenticated";
GRANT ALL ON FUNCTION "public"."semantic_search"("query_embedding" "extensions"."vector", "match_count" integer, "similarity_threshold" double precision) TO "service_role";



GRANT ALL ON FUNCTION "public"."semantic_search_filtered"("query_embedding" "extensions"."vector", "match_count" integer, "similarity_threshold" double precision, "location_filter" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."semantic_search_filtered"("query_embedding" "extensions"."vector", "match_count" integer, "similarity_threshold" double precision, "location_filter" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."semantic_search_filtered"("query_embedding" "extensions"."vector", "match_count" integer, "similarity_threshold" double precision, "location_filter" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."set_dashboard_entity_creator"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_dashboard_entity_creator"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_dashboard_entity_creator"() TO "service_role";



GRANT ALL ON FUNCTION "public"."sync_profile_email_from_auth"() TO "anon";
GRANT ALL ON FUNCTION "public"."sync_profile_email_from_auth"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."sync_profile_email_from_auth"() TO "service_role";



GRANT ALL ON FUNCTION "public"."track_file_upload"("np_id" "uuid", "file_bytes" bigint) TO "anon";
GRANT ALL ON FUNCTION "public"."track_file_upload"("np_id" "uuid", "file_bytes" bigint) TO "authenticated";
GRANT ALL ON FUNCTION "public"."track_file_upload"("np_id" "uuid", "file_bytes" bigint) TO "service_role";



GRANT ALL ON FUNCTION "public"."track_grant_write"("np_id" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."track_grant_write"("np_id" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."track_grant_write"("np_id" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."track_pdf_export"("np_id" "uuid", "pdf_type" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."track_pdf_export"("np_id" "uuid", "pdf_type" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."track_pdf_export"("np_id" "uuid", "pdf_type" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."trigger_grant_worker"() TO "anon";
GRANT ALL ON FUNCTION "public"."trigger_grant_worker"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trigger_grant_worker"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_assistant_conversation_timestamp"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_assistant_conversation_timestamp"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_assistant_conversation_timestamp"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_campaign_need_funded"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_campaign_need_funded"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_campaign_need_funded"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_campaign_needs_timestamp"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_campaign_needs_timestamp"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_campaign_needs_timestamp"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_campaigns_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_campaigns_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_campaigns_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_event_attendee_count"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_event_attendee_count"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_event_attendee_count"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_grant_quality_score"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_grant_quality_score"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_grant_quality_score"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_nonprofit_active_campaigns"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_nonprofit_active_campaigns"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_nonprofit_active_campaigns"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_nonprofit_donation_stats"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_nonprofit_donation_stats"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_nonprofit_donation_stats"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_nonprofit_staff_tier"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_nonprofit_staff_tier"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_nonprofit_staff_tier"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_onboarding_leads_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_onboarding_leads_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_onboarding_leads_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_social_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_social_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_social_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_storage_usage"("np_id" "text", "bytes_used" bigint) TO "anon";
GRANT ALL ON FUNCTION "public"."update_storage_usage"("np_id" "text", "bytes_used" bigint) TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_storage_usage"("np_id" "text", "bytes_used" bigint) TO "service_role";



GRANT ALL ON FUNCTION "public"."update_team_assignments_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_team_assignments_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_team_assignments_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_team_message_timestamp"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_team_message_timestamp"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_team_message_timestamp"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_tracking_timestamp"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_tracking_timestamp"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_tracking_timestamp"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_translation_jobs_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_translation_jobs_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_translation_jobs_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_volunteer_people_timestamp"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_volunteer_people_timestamp"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_volunteer_people_timestamp"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_volunteer_timestamp"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_volunteer_timestamp"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_volunteer_timestamp"() TO "service_role";



GRANT ALL ON FUNCTION "public"."use_agent_credit"("np_id" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."use_agent_credit"("np_id" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."use_agent_credit"("np_id" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."user_has_capability"("target_nonprofit_id" "text", "required_cap" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."user_has_capability"("target_nonprofit_id" "text", "required_cap" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."user_has_capability"("target_nonprofit_id" "text", "required_cap" "text") TO "service_role";



GRANT ALL ON TABLE "public"."admin_financial_runway" TO "anon";
GRANT ALL ON TABLE "public"."admin_financial_runway" TO "authenticated";
GRANT ALL ON TABLE "public"."admin_financial_runway" TO "service_role";



GRANT ALL ON TABLE "public"."ai_nonprofit_feedback" TO "anon";
GRANT ALL ON TABLE "public"."ai_nonprofit_feedback" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_nonprofit_feedback" TO "service_role";



GRANT ALL ON TABLE "public"."analytics_events" TO "anon";
GRANT ALL ON TABLE "public"."analytics_events" TO "authenticated";
GRANT ALL ON TABLE "public"."analytics_events" TO "service_role";



GRANT ALL ON TABLE "public"."api_rate_limits" TO "anon";
GRANT ALL ON TABLE "public"."api_rate_limits" TO "authenticated";
GRANT ALL ON TABLE "public"."api_rate_limits" TO "service_role";



GRANT ALL ON TABLE "public"."assistant_action_log" TO "anon";
GRANT ALL ON TABLE "public"."assistant_action_log" TO "authenticated";
GRANT ALL ON TABLE "public"."assistant_action_log" TO "service_role";



GRANT ALL ON TABLE "public"."assistant_action_summary" TO "anon";
GRANT ALL ON TABLE "public"."assistant_action_summary" TO "authenticated";
GRANT ALL ON TABLE "public"."assistant_action_summary" TO "service_role";



GRANT ALL ON TABLE "public"."assistant_conversations" TO "anon";
GRANT ALL ON TABLE "public"."assistant_conversations" TO "authenticated";
GRANT ALL ON TABLE "public"."assistant_conversations" TO "service_role";



GRANT ALL ON TABLE "public"."audit_logs" TO "anon";
GRANT ALL ON TABLE "public"."audit_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."audit_logs" TO "service_role";



GRANT ALL ON TABLE "public"."campaign_communications" TO "anon";
GRANT ALL ON TABLE "public"."campaign_communications" TO "authenticated";
GRANT ALL ON TABLE "public"."campaign_communications" TO "service_role";



GRANT ALL ON TABLE "public"."campaign_entities" TO "anon";
GRANT ALL ON TABLE "public"."campaign_entities" TO "authenticated";
GRANT ALL ON TABLE "public"."campaign_entities" TO "service_role";



GRANT ALL ON TABLE "public"."campaign_needs" TO "anon";
GRANT ALL ON TABLE "public"."campaign_needs" TO "authenticated";
GRANT ALL ON TABLE "public"."campaign_needs" TO "service_role";



GRANT ALL ON TABLE "public"."campaign_tasks" TO "anon";
GRANT ALL ON TABLE "public"."campaign_tasks" TO "authenticated";
GRANT ALL ON TABLE "public"."campaign_tasks" TO "service_role";



GRANT ALL ON TABLE "public"."campaigns" TO "anon";
GRANT ALL ON TABLE "public"."campaigns" TO "authenticated";
GRANT ALL ON TABLE "public"."campaigns" TO "service_role";



GRANT ALL ON TABLE "public"."chat_notifications" TO "anon";
GRANT ALL ON TABLE "public"."chat_notifications" TO "authenticated";
GRANT ALL ON TABLE "public"."chat_notifications" TO "service_role";



GRANT ALL ON TABLE "public"."cleanup_audit_log" TO "anon";
GRANT ALL ON TABLE "public"."cleanup_audit_log" TO "authenticated";
GRANT ALL ON TABLE "public"."cleanup_audit_log" TO "service_role";



GRANT ALL ON TABLE "public"."communities" TO "anon";
GRANT ALL ON TABLE "public"."communities" TO "authenticated";
GRANT ALL ON TABLE "public"."communities" TO "service_role";



GRANT ALL ON TABLE "public"."community_members" TO "anon";
GRANT ALL ON TABLE "public"."community_members" TO "authenticated";
GRANT ALL ON TABLE "public"."community_members" TO "service_role";



GRANT ALL ON TABLE "public"."community_participation" TO "anon";
GRANT ALL ON TABLE "public"."community_participation" TO "authenticated";
GRANT ALL ON TABLE "public"."community_participation" TO "service_role";



GRANT ALL ON TABLE "public"."community_proposals" TO "anon";
GRANT ALL ON TABLE "public"."community_proposals" TO "authenticated";
GRANT ALL ON TABLE "public"."community_proposals" TO "service_role";



GRANT ALL ON TABLE "public"."community_votes" TO "anon";
GRANT ALL ON TABLE "public"."community_votes" TO "authenticated";
GRANT ALL ON TABLE "public"."community_votes" TO "service_role";



GRANT ALL ON TABLE "public"."compliance_reports" TO "anon";
GRANT ALL ON TABLE "public"."compliance_reports" TO "authenticated";
GRANT ALL ON TABLE "public"."compliance_reports" TO "service_role";



GRANT ALL ON TABLE "public"."contact_submissions" TO "anon";
GRANT ALL ON TABLE "public"."contact_submissions" TO "authenticated";
GRANT ALL ON TABLE "public"."contact_submissions" TO "service_role";



GRANT ALL ON TABLE "public"."county_centroids" TO "anon";
GRANT ALL ON TABLE "public"."county_centroids" TO "authenticated";
GRANT ALL ON TABLE "public"."county_centroids" TO "service_role";



GRANT ALL ON TABLE "public"."crm_contact_identities" TO "anon";
GRANT ALL ON TABLE "public"."crm_contact_identities" TO "authenticated";
GRANT ALL ON TABLE "public"."crm_contact_identities" TO "service_role";



GRANT ALL ON TABLE "public"."crm_contacts" TO "anon";
GRANT ALL ON TABLE "public"."crm_contacts" TO "authenticated";
GRANT ALL ON TABLE "public"."crm_contacts" TO "service_role";



GRANT ALL ON TABLE "public"."donation_impact_tracking" TO "anon";
GRANT ALL ON TABLE "public"."donation_impact_tracking" TO "authenticated";
GRANT ALL ON TABLE "public"."donation_impact_tracking" TO "service_role";



GRANT ALL ON TABLE "public"."donations" TO "anon";
GRANT ALL ON TABLE "public"."donations" TO "authenticated";
GRANT ALL ON TABLE "public"."donations" TO "service_role";



GRANT ALL ON TABLE "public"."donor_profiles" TO "anon";
GRANT ALL ON TABLE "public"."donor_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."donor_profiles" TO "service_role";



GRANT ALL ON TABLE "public"."embedding_cache" TO "anon";
GRANT ALL ON TABLE "public"."embedding_cache" TO "authenticated";
GRANT ALL ON TABLE "public"."embedding_cache" TO "service_role";



GRANT ALL ON TABLE "public"."event_promo_codes" TO "anon";
GRANT ALL ON TABLE "public"."event_promo_codes" TO "authenticated";
GRANT ALL ON TABLE "public"."event_promo_codes" TO "service_role";



GRANT ALL ON TABLE "public"."event_revenue" TO "anon";
GRANT ALL ON TABLE "public"."event_revenue" TO "authenticated";
GRANT ALL ON TABLE "public"."event_revenue" TO "service_role";



GRANT ALL ON TABLE "public"."event_rsvps" TO "anon";
GRANT ALL ON TABLE "public"."event_rsvps" TO "authenticated";
GRANT ALL ON TABLE "public"."event_rsvps" TO "service_role";



GRANT ALL ON TABLE "public"."event_tickets" TO "anon";
GRANT ALL ON TABLE "public"."event_tickets" TO "authenticated";
GRANT ALL ON TABLE "public"."event_tickets" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_events" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_events" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_events" TO "service_role";



GRANT ALL ON TABLE "public"."event_ticket_stats" TO "anon";
GRANT ALL ON TABLE "public"."event_ticket_stats" TO "authenticated";
GRANT ALL ON TABLE "public"."event_ticket_stats" TO "service_role";



GRANT ALL ON TABLE "public"."event_waitlist" TO "anon";
GRANT ALL ON TABLE "public"."event_waitlist" TO "authenticated";
GRANT ALL ON TABLE "public"."event_waitlist" TO "service_role";



GRANT ALL ON TABLE "public"."expense_requests" TO "anon";
GRANT ALL ON TABLE "public"."expense_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."expense_requests" TO "service_role";



GRANT ALL ON TABLE "public"."financial_transactions" TO "anon";
GRANT ALL ON TABLE "public"."financial_transactions" TO "authenticated";
GRANT ALL ON TABLE "public"."financial_transactions" TO "service_role";



GRANT ALL ON TABLE "public"."financial_ledger" TO "anon";
GRANT ALL ON TABLE "public"."financial_ledger" TO "authenticated";
GRANT ALL ON TABLE "public"."financial_ledger" TO "service_role";



GRANT ALL ON TABLE "public"."form_responses" TO "anon";
GRANT ALL ON TABLE "public"."form_responses" TO "authenticated";
GRANT ALL ON TABLE "public"."form_responses" TO "service_role";



GRANT ALL ON TABLE "public"."foundation_grants_history" TO "anon";
GRANT ALL ON TABLE "public"."foundation_grants_history" TO "authenticated";
GRANT ALL ON TABLE "public"."foundation_grants_history" TO "service_role";



GRANT ALL ON TABLE "public"."foundation_nonprofit_matches" TO "anon";
GRANT ALL ON TABLE "public"."foundation_nonprofit_matches" TO "authenticated";
GRANT ALL ON TABLE "public"."foundation_nonprofit_matches" TO "service_role";



GRANT ALL ON TABLE "public"."foundation_profiles" TO "anon";
GRANT ALL ON TABLE "public"."foundation_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."foundation_profiles" TO "service_role";



GRANT ALL ON TABLE "public"."fundraising_dimensions" TO "anon";
GRANT ALL ON TABLE "public"."fundraising_dimensions" TO "authenticated";
GRANT ALL ON TABLE "public"."fundraising_dimensions" TO "service_role";



GRANT ALL ON TABLE "public"."google_form_syncs" TO "anon";
GRANT ALL ON TABLE "public"."google_form_syncs" TO "authenticated";
GRANT ALL ON TABLE "public"."google_form_syncs" TO "service_role";



GRANT ALL ON TABLE "public"."google_workspace_connections" TO "anon";
GRANT ALL ON TABLE "public"."google_workspace_connections" TO "authenticated";
GRANT ALL ON TABLE "public"."google_workspace_connections" TO "service_role";



GRANT ALL ON TABLE "public"."grant_sources" TO "anon";
GRANT ALL ON TABLE "public"."grant_sources" TO "authenticated";
GRANT ALL ON TABLE "public"."grant_sources" TO "service_role";



GRANT ALL ON TABLE "public"."grant_sync_queue" TO "anon";
GRANT ALL ON TABLE "public"."grant_sync_queue" TO "authenticated";
GRANT ALL ON TABLE "public"."grant_sync_queue" TO "service_role";



GRANT ALL ON TABLE "public"."grants_needing_attention" TO "anon";
GRANT ALL ON TABLE "public"."grants_needing_attention" TO "authenticated";
GRANT ALL ON TABLE "public"."grants_needing_attention" TO "service_role";



GRANT ALL ON TABLE "public"."impact_badges" TO "anon";
GRANT ALL ON TABLE "public"."impact_badges" TO "authenticated";
GRANT ALL ON TABLE "public"."impact_badges" TO "service_role";



GRANT ALL ON TABLE "public"."impact_shares" TO "anon";
GRANT ALL ON TABLE "public"."impact_shares" TO "authenticated";
GRANT ALL ON TABLE "public"."impact_shares" TO "service_role";



GRANT ALL ON TABLE "public"."integration_connectors" TO "anon";
GRANT ALL ON TABLE "public"."integration_connectors" TO "authenticated";
GRANT ALL ON TABLE "public"."integration_connectors" TO "service_role";



GRANT ALL ON TABLE "public"."integration_field_mappings" TO "anon";
GRANT ALL ON TABLE "public"."integration_field_mappings" TO "authenticated";
GRANT ALL ON TABLE "public"."integration_field_mappings" TO "service_role";



GRANT ALL ON TABLE "public"."integration_sync_runs" TO "anon";
GRANT ALL ON TABLE "public"."integration_sync_runs" TO "authenticated";
GRANT ALL ON TABLE "public"."integration_sync_runs" TO "service_role";



GRANT ALL ON TABLE "public"."lgl_connections" TO "anon";
GRANT ALL ON TABLE "public"."lgl_connections" TO "authenticated";
GRANT ALL ON TABLE "public"."lgl_connections" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_admins" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_admins" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_admins" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_agent_usage" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_agent_usage" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_agent_usage" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_agent_usage_events" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_agent_usage_events" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_agent_usage_events" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_board" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_board" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_board" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_claims" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_claims" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_claims" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_collaborations" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_collaborations" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_collaborations" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_dashboard_provisioning" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_dashboard_provisioning" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_dashboard_provisioning" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_eligibility_responses" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_eligibility_responses" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_eligibility_responses" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_forms" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_forms" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_forms" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_grant_applications" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_grant_applications" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_grant_applications" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_grant_profiles" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_grant_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_grant_profiles" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_grants" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_grants" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_grants" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_invitations" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_invitations" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_invitations" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_join_requests" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_join_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_join_requests" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_knowledge_base" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_knowledge_base" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_knowledge_base" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_knowledge_folders" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_knowledge_folders" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_knowledge_folders" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_media_center" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_media_center" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_media_center" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_outputs" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_outputs" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_outputs" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_phil_api_keys" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_phil_api_keys" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_phil_api_keys" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofits" TO "anon";
GRANT ALL ON TABLE "public"."nonprofits" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofits" TO "service_role";



GRANT ALL ON TABLE "public"."search_queries" TO "anon";
GRANT ALL ON TABLE "public"."search_queries" TO "authenticated";
GRANT ALL ON TABLE "public"."search_queries" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_popularity" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_programs" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_programs" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_programs" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_relationships" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_relationships" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_relationships" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_team" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_team" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_team" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_snapshot" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_snapshot" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_snapshot" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_social_outreach" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_social_outreach" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_social_outreach" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_strategy" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_strategy" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_strategy" TO "service_role";



GRANT ALL ON TABLE "public"."profiles" TO "anon";
GRANT ALL ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_team_view" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_team_view" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_team_view" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_volunteers" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_volunteers" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_volunteers" TO "service_role";



GRANT ALL ON TABLE "public"."nonprofit_webhook_subscriptions" TO "anon";
GRANT ALL ON TABLE "public"."nonprofit_webhook_subscriptions" TO "authenticated";
GRANT ALL ON TABLE "public"."nonprofit_webhook_subscriptions" TO "service_role";



GRANT ALL ON TABLE "public"."onboarding_leads" TO "anon";
GRANT ALL ON TABLE "public"."onboarding_leads" TO "authenticated";
GRANT ALL ON TABLE "public"."onboarding_leads" TO "service_role";



GRANT ALL ON TABLE "public"."org_capability_routes" TO "anon";
GRANT ALL ON TABLE "public"."org_capability_routes" TO "authenticated";
GRANT ALL ON TABLE "public"."org_capability_routes" TO "service_role";



GRANT ALL ON TABLE "public"."org_position_assignments" TO "anon";
GRANT ALL ON TABLE "public"."org_position_assignments" TO "authenticated";
GRANT ALL ON TABLE "public"."org_position_assignments" TO "service_role";



GRANT ALL ON TABLE "public"."org_positions" TO "anon";
GRANT ALL ON TABLE "public"."org_positions" TO "authenticated";
GRANT ALL ON TABLE "public"."org_positions" TO "service_role";



GRANT ALL ON TABLE "public"."org_reporting_lines" TO "anon";
GRANT ALL ON TABLE "public"."org_reporting_lines" TO "authenticated";
GRANT ALL ON TABLE "public"."org_reporting_lines" TO "service_role";



GRANT ALL ON TABLE "public"."outreach_queue" TO "anon";
GRANT ALL ON TABLE "public"."outreach_queue" TO "authenticated";
GRANT ALL ON TABLE "public"."outreach_queue" TO "service_role";



GRANT ALL ON TABLE "public"."phil_assistant_runs" TO "anon";
GRANT ALL ON TABLE "public"."phil_assistant_runs" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_assistant_runs" TO "service_role";



GRANT ALL ON TABLE "public"."phil_assistant_run_analytics_v1" TO "anon";
GRANT ALL ON TABLE "public"."phil_assistant_run_analytics_v1" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_assistant_run_analytics_v1" TO "service_role";



GRANT ALL ON TABLE "public"."phil_audit_logs" TO "anon";
GRANT ALL ON TABLE "public"."phil_audit_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_audit_logs" TO "service_role";



GRANT ALL ON TABLE "public"."phil_candid_partner_cache" TO "anon";
GRANT ALL ON TABLE "public"."phil_candid_partner_cache" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_candid_partner_cache" TO "service_role";



GRANT ALL ON TABLE "public"."phil_circuit_breakers" TO "anon";
GRANT ALL ON TABLE "public"."phil_circuit_breakers" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_circuit_breakers" TO "service_role";



GRANT ALL ON TABLE "public"."phil_context_assets" TO "anon";
GRANT ALL ON TABLE "public"."phil_context_assets" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_context_assets" TO "service_role";



GRANT ALL ON TABLE "public"."phil_conversations" TO "anon";
GRANT ALL ON TABLE "public"."phil_conversations" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_conversations" TO "service_role";



GRANT ALL ON TABLE "public"."phil_feedback" TO "anon";
GRANT ALL ON TABLE "public"."phil_feedback" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_feedback" TO "service_role";



GRANT ALL ON TABLE "public"."phil_governance_events" TO "anon";
GRANT ALL ON TABLE "public"."phil_governance_events" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_governance_events" TO "service_role";



GRANT ALL ON TABLE "public"."phil_interactions" TO "anon";
GRANT ALL ON TABLE "public"."phil_interactions" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_interactions" TO "service_role";



GRANT ALL ON TABLE "public"."phil_jobs" TO "anon";
GRANT ALL ON TABLE "public"."phil_jobs" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_jobs" TO "service_role";



GRANT ALL ON TABLE "public"."phil_long_term_memory" TO "anon";
GRANT ALL ON TABLE "public"."phil_long_term_memory" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_long_term_memory" TO "service_role";



GRANT ALL ON TABLE "public"."phil_member_contexts" TO "anon";
GRANT ALL ON TABLE "public"."phil_member_contexts" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_member_contexts" TO "service_role";



GRANT ALL ON TABLE "public"."phil_memory_entries" TO "anon";
GRANT ALL ON TABLE "public"."phil_memory_entries" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_memory_entries" TO "service_role";



GRANT ALL ON TABLE "public"."phil_online_grades" TO "anon";
GRANT ALL ON TABLE "public"."phil_online_grades" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_online_grades" TO "service_role";



GRANT ALL ON TABLE "public"."phil_phase_artifacts" TO "anon";
GRANT ALL ON TABLE "public"."phil_phase_artifacts" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_phase_artifacts" TO "service_role";



GRANT ALL ON TABLE "public"."phil_preferences" TO "anon";
GRANT ALL ON TABLE "public"."phil_preferences" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_preferences" TO "service_role";



GRANT ALL ON TABLE "public"."phil_tasks" TO "anon";
GRANT ALL ON TABLE "public"."phil_tasks" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_tasks" TO "service_role";



GRANT ALL ON TABLE "public"."phil_token_meter_events" TO "anon";
GRANT ALL ON TABLE "public"."phil_token_meter_events" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_token_meter_events" TO "service_role";



GRANT ALL ON TABLE "public"."phil_token_meter_monthly_v1" TO "anon";
GRANT ALL ON TABLE "public"."phil_token_meter_monthly_v1" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_token_meter_monthly_v1" TO "service_role";



GRANT ALL ON TABLE "public"."phil_user_profiles" TO "anon";
GRANT ALL ON TABLE "public"."phil_user_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_user_profiles" TO "service_role";



GRANT ALL ON TABLE "public"."phil_work_items" TO "anon";
GRANT ALL ON TABLE "public"."phil_work_items" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_work_items" TO "service_role";



GRANT ALL ON TABLE "public"."phil_workflow_requests" TO "anon";
GRANT ALL ON TABLE "public"."phil_workflow_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."phil_workflow_requests" TO "service_role";



GRANT ALL ON TABLE "public"."plaid_accounts" TO "anon";
GRANT ALL ON TABLE "public"."plaid_accounts" TO "authenticated";
GRANT ALL ON TABLE "public"."plaid_accounts" TO "service_role";



GRANT ALL ON TABLE "public"."plaid_connections" TO "anon";
GRANT ALL ON TABLE "public"."plaid_connections" TO "authenticated";
GRANT ALL ON TABLE "public"."plaid_connections" TO "service_role";



GRANT ALL ON TABLE "public"."platform_revenue" TO "anon";
GRANT ALL ON TABLE "public"."platform_revenue" TO "authenticated";
GRANT ALL ON TABLE "public"."platform_revenue" TO "service_role";



GRANT ALL ON TABLE "public"."platform_revenue_summary" TO "anon";
GRANT ALL ON TABLE "public"."platform_revenue_summary" TO "authenticated";
GRANT ALL ON TABLE "public"."platform_revenue_summary" TO "service_role";



GRANT ALL ON TABLE "public"."profiles_public" TO "anon";
GRANT ALL ON TABLE "public"."profiles_public" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles_public" TO "service_role";



GRANT ALL ON TABLE "public"."protocol_requests" TO "anon";
GRANT ALL ON TABLE "public"."protocol_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."protocol_requests" TO "service_role";



GRANT ALL ON TABLE "public"."qb_connections" TO "anon";
GRANT ALL ON TABLE "public"."qb_connections" TO "authenticated";
GRANT ALL ON TABLE "public"."qb_connections" TO "service_role";



GRANT ALL ON TABLE "public"."rate_limit_usage" TO "anon";
GRANT ALL ON TABLE "public"."rate_limit_usage" TO "authenticated";
GRANT ALL ON TABLE "public"."rate_limit_usage" TO "service_role";



GRANT ALL ON TABLE "public"."recurring_expenses" TO "anon";
GRANT ALL ON TABLE "public"."recurring_expenses" TO "authenticated";
GRANT ALL ON TABLE "public"."recurring_expenses" TO "service_role";



GRANT ALL ON TABLE "public"."recurring_giving_series" TO "anon";
GRANT ALL ON TABLE "public"."recurring_giving_series" TO "authenticated";
GRANT ALL ON TABLE "public"."recurring_giving_series" TO "service_role";



GRANT ALL ON TABLE "public"."retention_policies" TO "anon";
GRANT ALL ON TABLE "public"."retention_policies" TO "authenticated";
GRANT ALL ON TABLE "public"."retention_policies" TO "service_role";



GRANT ALL ON TABLE "public"."saved_nonprofits" TO "anon";
GRANT ALL ON TABLE "public"."saved_nonprofits" TO "authenticated";
GRANT ALL ON TABLE "public"."saved_nonprofits" TO "service_role";



GRANT ALL ON TABLE "public"."sf_connections" TO "anon";
GRANT ALL ON TABLE "public"."sf_connections" TO "authenticated";
GRANT ALL ON TABLE "public"."sf_connections" TO "service_role";



GRANT ALL ON TABLE "public"."sms_alert_log" TO "anon";
GRANT ALL ON TABLE "public"."sms_alert_log" TO "authenticated";
GRANT ALL ON TABLE "public"."sms_alert_log" TO "service_role";



GRANT ALL ON TABLE "public"."sms_conversations" TO "anon";
GRANT ALL ON TABLE "public"."sms_conversations" TO "authenticated";
GRANT ALL ON TABLE "public"."sms_conversations" TO "service_role";



GRANT ALL ON TABLE "public"."social_connections" TO "anon";
GRANT ALL ON TABLE "public"."social_connections" TO "authenticated";
GRANT ALL ON TABLE "public"."social_connections" TO "service_role";



GRANT ALL ON TABLE "public"."social_indicators" TO "anon";
GRANT ALL ON TABLE "public"."social_indicators" TO "authenticated";
GRANT ALL ON TABLE "public"."social_indicators" TO "service_role";



GRANT ALL ON TABLE "public"."social_indicators_latest" TO "anon";
GRANT ALL ON TABLE "public"."social_indicators_latest" TO "authenticated";
GRANT ALL ON TABLE "public"."social_indicators_latest" TO "service_role";



GRANT ALL ON TABLE "public"."social_post_drafts" TO "anon";
GRANT ALL ON TABLE "public"."social_post_drafts" TO "authenticated";
GRANT ALL ON TABLE "public"."social_post_drafts" TO "service_role";



GRANT ALL ON TABLE "public"."stripe_webhook_events" TO "anon";
GRANT ALL ON TABLE "public"."stripe_webhook_events" TO "authenticated";
GRANT ALL ON TABLE "public"."stripe_webhook_events" TO "service_role";



GRANT ALL ON TABLE "public"."team_assignments" TO "anon";
GRANT ALL ON TABLE "public"."team_assignments" TO "authenticated";
GRANT ALL ON TABLE "public"."team_assignments" TO "service_role";



GRANT ALL ON TABLE "public"."team_channel_reads" TO "anon";
GRANT ALL ON TABLE "public"."team_channel_reads" TO "authenticated";
GRANT ALL ON TABLE "public"."team_channel_reads" TO "service_role";



GRANT ALL ON TABLE "public"."team_channels" TO "anon";
GRANT ALL ON TABLE "public"."team_channels" TO "authenticated";
GRANT ALL ON TABLE "public"."team_channels" TO "service_role";



GRANT ALL ON TABLE "public"."team_messages" TO "anon";
GRANT ALL ON TABLE "public"."team_messages" TO "authenticated";
GRANT ALL ON TABLE "public"."team_messages" TO "service_role";



GRANT ALL ON TABLE "public"."translation_jobs" TO "anon";
GRANT ALL ON TABLE "public"."translation_jobs" TO "authenticated";
GRANT ALL ON TABLE "public"."translation_jobs" TO "service_role";



GRANT ALL ON TABLE "public"."user_stats" TO "anon";
GRANT ALL ON TABLE "public"."user_stats" TO "authenticated";
GRANT ALL ON TABLE "public"."user_stats" TO "service_role";



GRANT ALL ON TABLE "public"."vendor_invoices" TO "anon";
GRANT ALL ON TABLE "public"."vendor_invoices" TO "authenticated";
GRANT ALL ON TABLE "public"."vendor_invoices" TO "service_role";



GRANT ALL ON TABLE "public"."vendors" TO "anon";
GRANT ALL ON TABLE "public"."vendors" TO "authenticated";
GRANT ALL ON TABLE "public"."vendors" TO "service_role";



GRANT ALL ON TABLE "public"."volunteer_engagements" TO "anon";
GRANT ALL ON TABLE "public"."volunteer_engagements" TO "authenticated";
GRANT ALL ON TABLE "public"."volunteer_engagements" TO "service_role";



GRANT ALL ON TABLE "public"."volunteer_hours" TO "anon";
GRANT ALL ON TABLE "public"."volunteer_hours" TO "authenticated";
GRANT ALL ON TABLE "public"."volunteer_hours" TO "service_role";



GRANT ALL ON TABLE "public"."volunteer_logs" TO "anon";
GRANT ALL ON TABLE "public"."volunteer_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."volunteer_logs" TO "service_role";



GRANT ALL ON TABLE "public"."volunteer_opportunities" TO "anon";
GRANT ALL ON TABLE "public"."volunteer_opportunities" TO "authenticated";
GRANT ALL ON TABLE "public"."volunteer_opportunities" TO "service_role";



GRANT ALL ON TABLE "public"."volunteer_people" TO "anon";
GRANT ALL ON TABLE "public"."volunteer_people" TO "authenticated";
GRANT ALL ON TABLE "public"."volunteer_people" TO "service_role";



GRANT ALL ON TABLE "public"."volunteer_value_settings" TO "anon";
GRANT ALL ON TABLE "public"."volunteer_value_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."volunteer_value_settings" TO "service_role";



GRANT ALL ON TABLE "public"."webhook_outbox" TO "anon";
GRANT ALL ON TABLE "public"."webhook_outbox" TO "authenticated";
GRANT ALL ON TABLE "public"."webhook_outbox" TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";







