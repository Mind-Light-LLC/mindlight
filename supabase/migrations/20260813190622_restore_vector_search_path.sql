-- Restore vector search: every pgvector function is pinned to a search_path that
-- cannot see the operator it depends on.
--
-- THE OUTAGE. Live, discovered 2026-08-13 while smoke-testing crisis discovery:
--
--   semantic-search -> match_nonprofits_v4 -> "operator does not exist:
--   extensions.vector <=> extensions.vector"
--
-- Every one of these functions is SECURITY DEFINER with SET search_path = public.
-- The pgvector operator class lives in the extensions schema, not public, so the
-- function body cannot resolve <=> at all. The functions were not wrong when they
-- were written; the vector extension is in extensions and the pinned path never
-- included it.
--
-- BLAST RADIUS, which is why this is not a one-function fix: 11 functions and 15
-- overloads, covering map semantic search (match_nonprofits*), grant matching
-- (match_grant_opportunities*), Phil knowledge retrieval (match_knowledge*),
-- similarity (find_similar_nonprofits) and relationship discovery. Every vector
-- search in the product returns an error rather than results, and each caller
-- fails soft, so the surfaces show "no results" instead of an error. That is why
-- an outage this wide was invisible: a broken search and an empty search look
-- identical from the outside.
--
-- WHY THIS IS SAFE. It changes no function body and grants nothing. It widens an
-- explicit search_path by one schema. extensions is owned by supabase_admin and is
-- not user-writable, so a definer function resolving operators there is not a
-- privilege path; leaving search_path MUTABLE would be the risk, and this keeps it
-- explicitly pinned. Execute grants are unchanged: postgres and service_role only,
-- with no anon or authenticated grant on any of them.
--
-- Proven before writing: applied inside a transaction against prod and rolled back.
-- match_nonprofits_v4 went from "operator does not exist" to a successful call on
-- the search_path change alone.

alter function public.auto_discover_relationships(sim_threshold double precision, max_neighbors integer, batch_limit integer) set search_path = public, extensions;
alter function public.find_similar_nonprofits(target_nonprofit_id text, similarity_threshold double precision, limit_count integer, exclude_existing_relationships boolean) set search_path = public, extensions;
alter function public.match_foundations_for_nonprofit(p_nonprofit_id text, p_limit integer, p_min_grants integer) set search_path = public, extensions;
alter function public.match_grant_opportunities(query_embedding vector, match_threshold double precision, match_count integer) set search_path = public, extensions;
alter function public.match_grant_opportunities_for_nonprofit(p_nonprofit_id text, p_match_count integer, p_include_all_countries boolean, p_include_loose_matches boolean) set search_path = public, extensions;
alter function public.match_knowledge(query_embedding vector, match_threshold double precision, match_count integer, filter_nonprofit_id text) set search_path = public, extensions;
alter function public.match_knowledge_v2(query_embedding vector, match_threshold double precision, match_count integer, filter_nonprofit_id text) set search_path = public, extensions;
alter function public.match_nonprofits(query_embedding vector, match_threshold double precision, match_count integer) set search_path = public, extensions;
alter function public.match_nonprofits_v2(query_embedding vector, match_threshold double precision, match_count integer, geo_min_lat double precision, geo_max_lat double precision, geo_min_lng double precision, geo_max_lng double precision, location_filter text, category_filter text) set search_path = public, extensions;
alter function public.match_nonprofits_v3(query_embedding vector, match_threshold double precision, match_count integer, popularity_boost double precision, geo_min_lat double precision, geo_max_lat double precision, geo_min_lng double precision, geo_max_lng double precision, location_filter text, category_filter text) set search_path = public, extensions;
alter function public.match_nonprofits_v4(query_embedding vector, match_threshold double precision, match_count integer, popularity_boost double precision, geo_min_lat double precision, geo_max_lat double precision, geo_min_lng double precision, geo_max_lng double precision, location_filter text, category_filter text) set search_path = public, extensions;
alter function public.match_phil_knowledge_chunks(query_embedding vector, p_nonprofit_id text, match_count integer, exclude_source_kind text, min_similarity double precision) set search_path = public, extensions;
alter function public.match_phil_memory_entries(query_embedding vector, p_nonprofit_id text, match_count integer, min_similarity double precision, p_profile_id uuid, p_is_admin boolean) set search_path = public, extensions;
alter function public.match_phil_sector_chunks(query_embedding vector, match_count integer, p_category text) set search_path = public, extensions;
alter function public.search_hybrid(query_text text, query_embedding vector, entity_types text[], match_count integer, rrf_k integer, geo_min_lat double precision, geo_max_lat double precision, geo_min_lng double precision, geo_max_lng double precision) set search_path = public, extensions;
