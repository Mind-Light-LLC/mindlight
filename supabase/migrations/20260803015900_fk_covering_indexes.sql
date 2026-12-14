-- 20260803015900_fk_covering_indexes.sql
--
-- Covering indexes for every foreign key the Supabase performance advisor
-- reported as unindexed on 2026-08-02 (lint 0001_unindexed_foreign_keys,
-- 126 findings, list re-derived from pg_constraint + pg_index on live and
-- matched 1:1 against the advisor before generation). Without these, every
-- cascade delete and FK-join on the referencing side is a sequential scan.
--
-- Guarded per entry: skips when the table is absent (a database built from repo
-- migrations alone trails production) and when the index name already exists.
-- At current row counts these build instantly; no CONCURRENTLY needed.

do $$
declare
  spec record;
  created_count int := 0;
begin
  for spec in
    select * from (values
      ('account_erasure_requests', 'idx_account_erasure_requests_user_id', '"user_id"'),
      ('campaign_communications', 'idx_campaign_communications_approved_by', '"approved_by"'),
      ('campaigns', 'idx_campaigns_campaign_manager_id', '"campaign_manager_id"'),
      ('campaigns', 'idx_campaigns_linked_program_id', '"linked_program_id"'),
      ('chart_of_accounts', 'idx_chart_of_accounts_confirmed_by', '"confirmed_by"'),
      ('chart_of_accounts', 'idx_chart_of_accounts_last_sync_run_id', '"last_sync_run_id"'),
      ('chat_notifications', 'idx_chat_notifications_message_id', '"message_id"'),
      ('chat_notifications', 'idx_chat_notifications_nonprofit_id', '"nonprofit_id"'),
      ('communication_consent', 'idx_communication_consent_recorded_by', '"recorded_by"'),
      ('community_votes', 'idx_community_votes_voter_id', '"voter_id"'),
      ('crm_contact_identities', 'idx_crm_contact_identities_last_sync_run_id', '"last_sync_run_id"'),
      ('crm_contacts', 'idx_crm_contacts_last_sync_run_id', '"last_sync_run_id"'),
      ('donation_impact_tracking', 'idx_donation_impact_tracking_campaign_need_id', '"campaign_need_id"'),
      ('donations', 'idx_donations_last_sync_run_id', '"last_sync_run_id"'),
      ('donations', 'idx_donations_thanked_by', '"thanked_by"'),
      ('event_checkin_tokens', 'idx_event_checkin_tokens_created_by', '"created_by"'),
      ('event_revenue', 'idx_event_revenue_created_by', '"created_by"'),
      ('event_rsvps', 'idx_event_rsvps_profile_id', '"profile_id"'),
      ('event_ticket_orders', 'idx_event_ticket_orders_nonprofit_id', '"nonprofit_id"'),
      ('event_ticket_orders', 'idx_event_ticket_orders_ticket_type_id', '"ticket_type_id"'),
      ('expense_requests', 'idx_expense_requests_reviewed_by', '"reviewed_by"'),
      ('financial_transactions', 'idx_financial_transactions_last_sync_run_id', '"last_sync_run_id"'),
      ('fiscal_periods', 'idx_fiscal_periods_closed_by', '"closed_by"'),
      ('fiscal_periods', 'idx_fiscal_periods_reopened_by', '"reopened_by"'),
      ('fundraising_dimensions', 'idx_fundraising_dimensions_connector_id', '"connector_id"'),
      ('fundraising_dimensions', 'idx_fundraising_dimensions_last_sync_run_id', '"last_sync_run_id"'),
      ('grant_allocations', 'idx_grant_allocations_site_id', '"site_id"'),
      ('grant_application_milestones', 'idx_grant_application_milestones_application_id', '"application_id"'),
      ('grant_data_tables', 'idx_grant_data_tables_application_id', '"application_id"'),
      ('grant_sync_queue', 'idx_grant_sync_queue_uploaded_by', '"uploaded_by"'),
      ('integration_connectors', 'idx_integration_connectors_created_by', '"created_by"'),
      ('integration_connectors', 'idx_integration_connectors_latest_sync_run_id', '"latest_sync_run_id"'),
      ('integration_field_mappings', 'idx_integration_field_mappings_nonprofit_id', '"nonprofit_id"'),
      ('nonprofit_aspirations', 'idx_nonprofit_aspirations_updated_by', '"updated_by"'),
      ('nonprofit_brand_assets', 'idx_nonprofit_brand_assets_nonprofit_id', '"nonprofit_id"'),
      ('nonprofit_field_facts', 'idx_nonprofit_field_facts_superseded_by', '"superseded_by"'),
      ('nonprofit_funds', 'idx_nonprofit_funds_program_id', '"program_id"'),
      ('nonprofit_goals', 'idx_nonprofit_goals_program_id', '"program_id"'),
      ('nonprofit_grant_applications', 'idx_nonprofit_grant_applications_approved_by_user', '"approved_by_user"'),
      ('nonprofit_grant_applications', 'idx_nonprofit_grant_applications_grant_opportunity_id', '"grant_opportunity_id"'),
      ('nonprofit_mission', 'idx_nonprofit_mission_updated_by', '"updated_by"'),
      ('nonprofit_phil_api_keys', 'idx_nonprofit_phil_api_keys_created_by', '"created_by"'),
      ('nonprofit_phil_instructions', 'idx_nonprofit_phil_instructions_updated_by', '"updated_by"'),
      ('nonprofit_pillars', 'idx_nonprofit_pillars_updated_by', '"updated_by"'),
      ('nonprofit_program_outcomes', 'idx_nonprofit_program_outcomes_attestation_id', '"attestation_id"'),
      ('nonprofit_program_outcomes', 'idx_nonprofit_program_outcomes_program_id', '"program_id"'),
      ('nonprofit_programs', 'idx_nonprofit_programs_pillar_id', '"pillar_id"'),
      ('nonprofit_prospects', 'idx_nonprofit_prospects_converted_nonprofit_id', '"converted_nonprofit_id"'),
      ('nonprofit_team', 'idx_nonprofit_team_reports_to_team_member_id', '"reports_to_team_member_id"'),
      ('nonprofit_team_peer_links', 'idx_nonprofit_team_peer_links_source_team_member_id', '"source_team_member_id"'),
      ('nonprofit_team_peer_links', 'idx_nonprofit_team_peer_links_target_team_member_id', '"target_team_member_id"'),
      ('nonprofit_voice_profile', 'idx_nonprofit_voice_profile_updated_by', '"updated_by"'),
      ('nonprofit_webhook_subscriptions', 'idx_nonprofit_webhook_subscriptions_created_by', '"created_by"'),
      ('org_archives', 'idx_org_archives_created_by', '"created_by"'),
      ('org_capability_routes', 'idx_org_capability_routes_approver_position_id', '"approver_position_id"'),
      ('org_capability_routes', 'idx_org_capability_routes_backup_position_id', '"backup_position_id"'),
      ('org_capability_routes', 'idx_org_capability_routes_escalation_position_id', '"escalation_position_id"'),
      ('org_capability_routes', 'idx_org_capability_routes_owner_position_id', '"owner_position_id"'),
      ('org_position_assignments', 'idx_org_position_assignments_assigned_by', '"assigned_by"'),
      ('org_position_assignments', 'idx_org_position_assignments_profile_id', '"profile_id"'),
      ('org_position_assignments', 'idx_org_position_assignments_team_member_id', '"team_member_id"'),
      ('org_positions', 'idx_org_positions_approver_position_id', '"approver_position_id"'),
      ('org_positions', 'idx_org_positions_backup_position_id', '"backup_position_id"'),
      ('org_reporting_lines', 'idx_org_reporting_lines_child_position_id', '"child_position_id"'),
      ('org_reporting_lines', 'idx_org_reporting_lines_parent_position_id', '"parent_position_id"'),
      ('phil_action_outcomes', 'idx_phil_action_outcomes_work_item_id', '"work_item_id"'),
      ('phil_assistant_runs', 'idx_phil_assistant_runs_profile_id', '"profile_id"'),
      ('phil_context_assets', 'idx_phil_context_assets_uploaded_by', '"uploaded_by"'),
      ('phil_conversations', 'idx_phil_conversations_branched_from_conversation_id', '"branched_from_conversation_id"'),
      ('phil_feedback', 'idx_phil_feedback_profile_id', '"profile_id"'),
      ('phil_governance_events', 'idx_phil_governance_events_actor_id', '"actor_id"'),
      ('phil_governance_events', 'idx_phil_governance_events_actor_team_member_id', '"actor_team_member_id"'),
      ('phil_grant_playbooks', 'idx_phil_grant_playbooks_created_by', '"created_by"'),
      ('phil_job_stream_events', 'idx_phil_job_stream_events_nonprofit_id', '"nonprofit_id"'),
      ('phil_knowledge_index_queue', 'idx_phil_knowledge_index_queue_nonprofit_id', '"nonprofit_id"'),
      ('phil_llm_calls', 'idx_phil_llm_calls_user_id', '"user_id"'),
      ('phil_member_contexts', 'idx_phil_member_contexts_profile_id', '"profile_id"'),
      ('phil_member_contexts', 'idx_phil_member_contexts_team_member_id', '"team_member_id"'),
      ('phil_memory_documents', 'idx_phil_memory_documents_approved_by', '"approved_by"'),
      ('phil_memory_documents', 'idx_phil_memory_documents_last_edited_by', '"last_edited_by"'),
      ('phil_memory_entries', 'idx_phil_memory_entries_approved_by', '"approved_by"'),
      ('phil_memory_entries', 'idx_phil_memory_entries_conversation_id', '"conversation_id"'),
      ('phil_memory_entries', 'idx_phil_memory_entries_supersedes_id', '"supersedes_id"'),
      ('phil_memory_entries', 'idx_phil_memory_entries_team_member_id', '"team_member_id"'),
      ('phil_orchestration_runs', 'idx_phil_orchestration_runs_conversation_id', '"conversation_id"'),
      ('phil_orchestration_runs', 'idx_phil_orchestration_runs_requested_by', '"requested_by"'),
      ('phil_phase_artifacts', 'idx_phil_phase_artifacts_conversation_id', '"conversation_id"'),
      ('phil_phase_artifacts', 'idx_phil_phase_artifacts_parent_artifact_id', '"parent_artifact_id"'),
      ('phil_phase_artifacts', 'idx_phil_phase_artifacts_profile_id', '"profile_id"'),
      ('phil_phase_artifacts', 'idx_phil_phase_artifacts_supersedes_artifact_id', '"supersedes_artifact_id"'),
      ('phil_prediction_feedback', 'idx_phil_prediction_feedback_run_id', '"run_id"'),
      ('phil_preferences', 'idx_phil_preferences_conversation_id', '"conversation_id"'),
      ('phil_preferences', 'idx_phil_preferences_profile_id', '"profile_id"'),
      ('phil_suggested_edits', 'idx_phil_suggested_edits_decided_by', '"decided_by"'),
      ('phil_suggested_edits', 'idx_phil_suggested_edits_source_run_id', '"source_run_id"'),
      ('phil_tasks', 'idx_phil_tasks_profile_id', '"profile_id"'),
      ('phil_token_meter_events', 'idx_phil_token_meter_events_profile_id', '"profile_id"'),
      ('phil_work_items', 'idx_phil_work_items_approved_by', '"approved_by"'),
      ('phil_work_items', 'idx_phil_work_items_assigned_to', '"assigned_to"'),
      ('phil_work_items', 'idx_phil_work_items_conversation_id', '"conversation_id"'),
      ('phil_work_items', 'idx_phil_work_items_requested_by', '"requested_by"'),
      ('phil_workflow_requests', 'idx_phil_workflow_requests_conversation_id', '"conversation_id"'),
      ('phil_workflow_requests', 'idx_phil_workflow_requests_profile_id', '"profile_id"'),
      ('pledges', 'idx_pledges_connector_id', '"connector_id"'),
      ('pledges', 'idx_pledges_last_sync_run_id', '"last_sync_run_id"'),
      ('profiles', 'idx_profiles_nonprofit_id', '"nonprofit_id"'),
      ('program_artifact_comments', 'idx_program_artifact_comments_author_id', '"author_id"'),
      ('program_artifact_comments', 'idx_program_artifact_comments_nonprofit_id', '"nonprofit_id"'),
      ('program_artifacts', 'idx_program_artifacts_assigned_to', '"assigned_to"'),
      ('program_artifacts', 'idx_program_artifacts_created_by', '"created_by"'),
      ('program_artifacts', 'idx_program_artifacts_parent_artifact_id', '"parent_artifact_id"'),
      ('program_beneficiaries', 'idx_program_beneficiaries_nonprofit_id', '"nonprofit_id"'),
      ('program_field_messages', 'idx_program_field_messages_result_record_id', '"result_record_id"'),
      ('recurring_giving_series', 'idx_recurring_giving_series_connector_id', '"connector_id"'),
      ('recurring_giving_series', 'idx_recurring_giving_series_crm_contact_id', '"crm_contact_id"'),
      ('recurring_giving_series', 'idx_recurring_giving_series_last_sync_run_id', '"last_sync_run_id"'),
      ('saved_nonprofits', 'idx_saved_nonprofits_nonprofit_id', '"nonprofit_id"'),
      ('sms_conversations', 'idx_sms_conversations_profile_id', '"profile_id"'),
      ('trial_balance_lines', 'idx_trial_balance_lines_last_sync_run_id', '"last_sync_run_id"'),
      ('vendor_invoices', 'idx_vendor_invoices_approved_by', '"approved_by"'),
      ('vendor_invoices', 'idx_vendor_invoices_created_by', '"created_by"'),
      ('verification_attestations', 'idx_verification_attestations_superseded_by', '"superseded_by"'),
      ('volunteer_engagements', 'idx_volunteer_engagements_nonprofit_id', '"nonprofit_id"'),
      ('webhook_outbox', 'idx_webhook_outbox_nonprofit_id', '"nonprofit_id"'),
      ('webhook_outbox', 'idx_webhook_outbox_subscription_id', '"subscription_id"'),
      ('workspace_files', 'idx_workspace_files_uploaded_by', '"uploaded_by"')
    ) as t(tab, idx, cols)
  loop
    if to_regclass(format('public.%I', spec.tab)) is null then
      raise notice 'fk index %: skipped, table public.% is absent', spec.idx, spec.tab;
    elsif to_regclass(format('public.%I', spec.idx)) is not null then
      continue;
    else
      execute format('CREATE INDEX %I ON public.%I (%s)', spec.idx, spec.tab, spec.cols);
      created_count := created_count + 1;
    end if;
  end loop;
  raise notice 'fk covering indexes: % created', created_count;
end $$;
