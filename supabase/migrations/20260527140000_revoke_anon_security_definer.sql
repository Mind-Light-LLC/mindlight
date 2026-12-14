-- supabase/migrations/20260527140000_revoke_anon_security_definer.sql
--
-- Revoke EXECUTE from anon (and public, to close inheritance leaks) on the
-- SECURITY DEFINER functions in the public schema flagged by the Supabase
-- advisor on 2026-05-27 (lint code 0028_anon_security_definer_function_executable).
--
-- The advisor flagged 83 SECURITY DEFINER functions in public.* whose EXECUTE
-- grant included the anon role. Anonymous callers can therefore invoke them
-- via /rest/v1/rpc/<name>. That is the wrong default on a platform that
-- handles donations, donor PII, mission ledger writes, and admin financial
-- views. This migration partitions every flagged function into one of four
-- buckets and applies the per-bucket privilege action. The categorization
-- rationale lives in docs/security/anon_rpc_audit.md.
--
-- One function is deferred. public.get_admin_unified_financials has a single
-- browser caller at src/api/domains/financials.ts that requires an Edge
-- function wrapper before revocation. It is tracked in follow-up slug
-- 2026-05-27-admin-financials-edge-wrapper and is NOT included below.
--
-- Bucket A. Retained anon-callable. Revoke from PUBLIC only.
--   These functions back public surfaces invoked from supabase-js with the
--   anon publishable key. Revoking from anon would break the homepage hero,
--   the discovery map, donor sign-up, and trigger pathways that fire under
--   the anon role on public.* row writes from public surfaces.
--   - scary_accurate_discovery (homepage and /map keyword search)
--   - find_similar_nonprofits (discovery surface and nonprofit detail)
--   - get_search_suggestions (search pill autocomplete)
--   - get_impact_score (public profile impact summary)
--   - get_nonprofits_in_viewport (discovery map marker fetch)
--   - get_nonprofit_count_in_viewport (discovery map coverage hint)
--   - public_map_items_after_campaign_row (trigger-internal map refresh)
--   - public_map_items_after_event_row (trigger-internal map refresh)
--   - public_map_items_after_nonprofit_row (trigger-internal map refresh)
--   - public_map_items_sync_from_campaign (map item sync trigger)
--   - public_map_items_sync_from_event (map item sync trigger)
--   - public_map_items_sync_from_nonprofit (map item sync trigger)
--   - public_map_items_touch_hq (map item HQ touch trigger)
--   - trg_donation_touch_map_item (donation trigger that refreshes map item)
--   - trg_program_touch_map_item (program trigger that refreshes map item)
--   - reveal_hidden_nonprofit (anonymous donor reveal flow by share code)
--   - handle_new_user (Supabase auth on_auth_user_created trigger; anon
--     required because the trigger runs as part of the sign-up handshake
--     before a JWT exists)
--
-- Bucket B. Revoke from PUBLIC and ANON, grant to AUTHENTICATED.
--   Each function requires a signed-in user. Anon was unnecessary and is a
--   leak; authenticated callers retain access.
--
-- Bucket C. Admin-only. Revoke from PUBLIC, ANON, AUTHENTICATED, grant to
--   SERVICE_ROLE. Body still gates on is_admin() or is_platform_admin().
--   is_admin and is_platform_admin themselves move to service_role-only;
--   they have no browser callers and are referenced only by other SECURITY
--   DEFINER functions and RLS policies, which execute under the postgres
--   role regardless of caller grants.
--
-- Bucket D. Service-role only. Revoke from PUBLIC, ANON, AUTHENTICATED,
--   grant to SERVICE_ROLE. These are invoked exclusively by Edge functions,
--   schedulers, or triggers. No interactive call site exists.
--
-- Idempotency. Each statement is wrapped in
--   do $$ begin execute '...'; exception when undefined_function then null; end $$;
-- so a re-run on a partially applied environment, or after a function
-- rename in a later migration, is a no-op. Any other error still propagates.
--
-- Post-merge verification. Re-run the Supabase advisor scan and confirm
-- zero 0028_anon_security_definer_function_executable findings. See
-- docs/security/anon_rpc_audit.md for the full checklist.

begin;

-- =====================================================================
-- Bucket A. Retained anon-callable. Revoke from PUBLIC only.
-- =====================================================================

do $$ begin
  execute 'revoke execute on function public.scary_accurate_discovery(extensions.vector, text, double precision, double precision, double precision, integer) from public';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.find_similar_nonprofits(text, double precision, integer, boolean) from public';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.get_search_suggestions(text, uuid, integer) from public';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.get_impact_score(uuid) from public';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.get_nonprofits_in_viewport(double precision, double precision, double precision, double precision, integer, integer) from public';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.get_nonprofit_count_in_viewport(double precision, double precision, double precision, double precision) from public';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.public_map_items_after_campaign_row() from public';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.public_map_items_after_event_row() from public';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.public_map_items_after_nonprofit_row() from public';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.public_map_items_sync_from_campaign(uuid) from public';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.public_map_items_sync_from_event(uuid) from public';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.public_map_items_sync_from_nonprofit(text) from public';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.public_map_items_touch_hq(text) from public';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.trg_donation_touch_map_item() from public';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.trg_program_touch_map_item() from public';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.reveal_hidden_nonprofit(text) from public';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.handle_new_user() from public';
exception when undefined_function then null; end $$;

-- =====================================================================
-- Bucket B. Revoke from PUBLIC and ANON, grant to AUTHENTICATED.
-- =====================================================================

do $$ begin
  execute 'revoke execute on function public.record_search_click(uuid, text) from public, anon';
  execute 'grant execute on function public.record_search_click(uuid, text) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.queue_translation_job(text, text, text, text, text, jsonb) from public, anon';
  execute 'grant execute on function public.queue_translation_job(text, text, text, text, text, jsonb) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.provision_demo_workspace(uuid) from public, anon';
  execute 'grant execute on function public.provision_demo_workspace(uuid) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.refresh_my_identity() from public, anon';
  execute 'grant execute on function public.refresh_my_identity() to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.get_user_capabilities() from public, anon';
  execute 'grant execute on function public.get_user_capabilities() to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.user_has_capability(text, text) from public, anon';
  execute 'grant execute on function public.user_has_capability(text, text) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.is_teammate(uuid) from public, anon';
  execute 'grant execute on function public.is_teammate(uuid) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.can_access_nonprofit_id(text) from public, anon';
  execute 'grant execute on function public.can_access_nonprofit_id(text) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.check_nonprofit_access(text, text) from public, anon';
  execute 'grant execute on function public.check_nonprofit_access(text, text) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.can_manage_nonprofit_team_member(text, uuid, text) from public, anon';
  execute 'grant execute on function public.can_manage_nonprofit_team_member(text, uuid, text) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.can_manage_nonprofit_team_role(text, text) from public, anon';
  execute 'grant execute on function public.can_manage_nonprofit_team_role(text, text) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.can_manage_storage_for_nonprofit(text) from public, anon';
  execute 'grant execute on function public.can_manage_storage_for_nonprofit(text) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.ensure_default_channel(text, uuid) from public, anon';
  execute 'grant execute on function public.ensure_default_channel(text, uuid) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.get_or_create_dm_channel(text, uuid, uuid) from public, anon';
  execute 'grant execute on function public.get_or_create_dm_channel(text, uuid, uuid) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.mark_channel_notifications_read(uuid, uuid) from public, anon';
  execute 'grant execute on function public.mark_channel_notifications_read(uuid, uuid) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.notify_team_on_message() from public, anon';
  execute 'grant execute on function public.notify_team_on_message() to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.get_unread_chat_count(text, uuid) from public, anon';
  execute 'grant execute on function public.get_unread_chat_count(text, uuid) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.track_file_upload(uuid, bigint) from public, anon';
  execute 'grant execute on function public.track_file_upload(uuid, bigint) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.track_pdf_export(uuid, text) from public, anon';
  execute 'grant execute on function public.track_pdf_export(uuid, text) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.set_dashboard_entity_creator() from public, anon';
  execute 'grant execute on function public.set_dashboard_entity_creator() to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.audit_dashboard_entity_created() from public, anon';
  execute 'grant execute on function public.audit_dashboard_entity_created() to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.event_rsvps_fill_nonprofit_id() from public, anon';
  execute 'grant execute on function public.event_rsvps_fill_nonprofit_id() to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.update_storage_usage(text, bigint) from public, anon';
  execute 'grant execute on function public.update_storage_usage(text, bigint) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.get_phil_analytics(text, integer) from public, anon';
  execute 'grant execute on function public.get_phil_analytics(text, integer) to authenticated';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.auto_discover_relationships(double precision, integer, integer) from public, anon';
  execute 'grant execute on function public.auto_discover_relationships(double precision, integer, integer) to authenticated';
exception when undefined_function then null; end $$;

-- =====================================================================
-- Bucket C. Admin-only. Revoke from PUBLIC, ANON, AUTHENTICATED, grant to
-- SERVICE_ROLE. Body continues to gate on is_admin() or is_platform_admin().
-- get_admin_unified_financials is intentionally omitted; deferred to slug
-- 2026-05-27-admin-financials-edge-wrapper.
-- =====================================================================

do $$ begin
  execute 'revoke execute on function public.is_admin() from public, anon, authenticated';
  execute 'grant execute on function public.is_admin() to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.is_platform_admin() from public, anon, authenticated';
  execute 'grant execute on function public.is_platform_admin() to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.log_admin_action() from public, anon, authenticated';
  execute 'grant execute on function public.log_admin_action() to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.fn_audit_log() from public, anon, authenticated';
  execute 'grant execute on function public.fn_audit_log() to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.fn_prune_audit_logs(integer) from public, anon, authenticated';
  execute 'grant execute on function public.fn_prune_audit_logs(integer) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.refresh_nonprofit_popularity() from public, anon, authenticated';
  execute 'grant execute on function public.refresh_nonprofit_popularity() to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.rebalance_community_weights(uuid) from public, anon, authenticated';
  execute 'grant execute on function public.rebalance_community_weights(uuid) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.reconcile_stale_phil_assistant_runs() from public, anon, authenticated';
  execute 'grant execute on function public.reconcile_stale_phil_assistant_runs() to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.run_scheduled_cleanup() from public, anon, authenticated';
  execute 'grant execute on function public.run_scheduled_cleanup() to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.cleanup_ephemeral_workspaces() from public, anon, authenticated';
  execute 'grant execute on function public.cleanup_ephemeral_workspaces() to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.update_nonprofit_staff_tier() from public, anon, authenticated';
  execute 'grant execute on function public.update_nonprofit_staff_tier() to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.update_nonprofit_active_campaigns() from public, anon, authenticated';
  execute 'grant execute on function public.update_nonprofit_active_campaigns() to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.update_nonprofit_donation_stats() from public, anon, authenticated';
  execute 'grant execute on function public.update_nonprofit_donation_stats() to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.lock_grant_queue_item() from public, anon, authenticated';
  execute 'grant execute on function public.lock_grant_queue_item() to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.lock_nonprofit_enrichment_job() from public, anon, authenticated';
  execute 'grant execute on function public.lock_nonprofit_enrichment_job() to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.trigger_grant_worker() from public, anon, authenticated';
  execute 'grant execute on function public.trigger_grant_worker() to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.track_grant_write(text) from public, anon, authenticated';
  execute 'grant execute on function public.track_grant_write(text) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.match_grant_opportunities(extensions.vector, double precision, integer) from public, anon, authenticated';
  execute 'grant execute on function public.match_grant_opportunities(extensions.vector, double precision, integer) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.notify_donation_received() from public, anon, authenticated';
  execute 'grant execute on function public.notify_donation_received() to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.log_mission_ledger_revision() from public, anon, authenticated';
  execute 'grant execute on function public.log_mission_ledger_revision() to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.sync_profile_email_from_auth() from public, anon, authenticated';
  execute 'grant execute on function public.sync_profile_email_from_auth() to service_role';
exception when undefined_function then null; end $$;

-- =====================================================================
-- Bucket D. Service-role only, internal-only. Revoke from PUBLIC, ANON,
-- AUTHENTICATED, grant to SERVICE_ROLE.
-- =====================================================================

do $$ begin
  execute 'revoke execute on function public.check_and_increment_rate_limit(text, text, integer, integer) from public, anon, authenticated';
  execute 'grant execute on function public.check_and_increment_rate_limit(text, text, integer, integer) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.claim_agent_credit(text, uuid, text, text) from public, anon, authenticated';
  execute 'grant execute on function public.claim_agent_credit(text, uuid, text, text) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.use_agent_credit(text) from public, anon, authenticated';
  execute 'grant execute on function public.use_agent_credit(text) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.get_nonprofit_ai_limit_context(text) from public, anon, authenticated';
  execute 'grant execute on function public.get_nonprofit_ai_limit_context(text) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.record_nonprofit_ai_token_usage(text, bigint, bigint, bigint, integer, timestamp with time zone) from public, anon, authenticated';
  execute 'grant execute on function public.record_nonprofit_ai_token_usage(text, bigint, bigint, bigint, integer, timestamp with time zone) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.resolve_user_identity(uuid) from public, anon, authenticated';
  execute 'grant execute on function public.resolve_user_identity(uuid) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.match_knowledge(extensions.vector, double precision, integer, text) from public, anon, authenticated';
  execute 'grant execute on function public.match_knowledge(extensions.vector, double precision, integer, text) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.match_knowledge_v2(extensions.vector(1024), double precision, integer, text) from public, anon, authenticated';
  execute 'grant execute on function public.match_knowledge_v2(extensions.vector(1024), double precision, integer, text) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.match_knowledge_base(extensions.vector, double precision, integer, text) from public, anon, authenticated';
  execute 'grant execute on function public.match_knowledge_base(extensions.vector, double precision, integer, text) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.match_knowledge_base_v2(extensions.vector(1024), double precision, integer, text) from public, anon, authenticated';
  execute 'grant execute on function public.match_knowledge_base_v2(extensions.vector(1024), double precision, integer, text) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.match_nonprofits(extensions.vector, double precision, integer) from public, anon, authenticated';
  execute 'grant execute on function public.match_nonprofits(extensions.vector, double precision, integer) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.match_nonprofits_v2(extensions.vector, double precision, integer, double precision, double precision, double precision, double precision, text, text) from public, anon, authenticated';
  execute 'grant execute on function public.match_nonprofits_v2(extensions.vector, double precision, integer, double precision, double precision, double precision, double precision, text, text) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.match_nonprofits_v3(extensions.vector, double precision, integer, double precision, double precision, double precision, double precision, double precision, text, text) from public, anon, authenticated';
  execute 'grant execute on function public.match_nonprofits_v3(extensions.vector, double precision, integer, double precision, double precision, double precision, double precision, double precision, text, text) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.match_nonprofits_v4(extensions.vector(1024), double precision, integer, double precision, double precision, double precision, double precision, double precision, text, text) from public, anon, authenticated';
  execute 'grant execute on function public.match_nonprofits_v4(extensions.vector(1024), double precision, integer, double precision, double precision, double precision, double precision, double precision, text, text) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.phil_memory_decay(text, numeric, numeric, integer) from public, anon, authenticated';
  execute 'grant execute on function public.phil_memory_decay(text, numeric, numeric, integer) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.phil_memory_forgotten_purge(timestamp with time zone) from public, anon, authenticated';
  execute 'grant execute on function public.phil_memory_forgotten_purge(timestamp with time zone) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.phil_memory_quota_status(text) from public, anon, authenticated';
  execute 'grant execute on function public.phil_memory_quota_status(text) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.phil_memory_resolve_quota_bytes(text) from public, anon, authenticated';
  execute 'grant execute on function public.phil_memory_resolve_quota_bytes(text) to service_role';
exception when undefined_function then null; end $$;

do $$ begin
  execute 'revoke execute on function public.phil_memory_sweep_expired(text, timestamp with time zone) from public, anon, authenticated';
  execute 'grant execute on function public.phil_memory_sweep_expired(text, timestamp with time zone) to service_role';
exception when undefined_function then null; end $$;

commit;

-- POST-MERGE verification:
-- 1. Re-run the Supabase advisor scan.
-- 2. Confirm zero 0028_anon_security_definer_function_executable findings.
-- 3. Manual smoke: load / and /map signed out, click a marker, run a
--    search, click a hidden-nonprofit reveal link, sign up as a new donor.
-- 4. See docs/security/anon_rpc_audit.md for the verification checklist.
