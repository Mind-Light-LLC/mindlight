-- anon_security_definer_function_executable.
-- These SECURITY DEFINER functions are staff tools or triggers. Logged-out
-- visitors do not call them. authenticated and service_role keep execute.
-- Public anon APIs (BMF search, SSO lookup, guest RSVP, the map viewport,
-- search_hybrid, search suggestions, reveal_hidden_nonprofit,
-- public_data_embedding_count) are left granted.

revoke all on function public.can_access_org_report(text) from public, anon;
grant execute on function public.can_access_org_report(text) to authenticated, service_role;

revoke all on function public.close_out_event(uuid, numeric) from public, anon;
grant execute on function public.close_out_event(uuid, numeric) to authenticated, service_role;

revoke all on function public.find_similar_nonprofits(text, double precision, integer, boolean) from public, anon;
grant execute on function public.find_similar_nonprofits(text, double precision, integer, boolean) to authenticated, service_role;

revoke all on function public.get_admin_unified_financials(date, date) from public, anon;
grant execute on function public.get_admin_unified_financials(date, date) to authenticated, service_role;

revoke all on function public.get_phil_llm_health(text) from public, anon;
grant execute on function public.get_phil_llm_health(text) to authenticated, service_role;

revoke all on function public.is_phil_llm_health_viewer(text) from public, anon;
grant execute on function public.is_phil_llm_health_viewer(text) to authenticated, service_role;

revoke all on function public.org_report_version_access(uuid, text, boolean) from public, anon;
grant execute on function public.org_report_version_access(uuid, text, boolean) to authenticated, service_role;

revoke all on function public.promote_event_waitlist(uuid, integer) from public, anon;
grant execute on function public.promote_event_waitlist(uuid, integer) to authenticated, service_role;

revoke all on function public.schedule_event_reminders(uuid) from public, anon;
grant execute on function public.schedule_event_reminders(uuid) to authenticated, service_role;

revoke all on function public.enforce_nonprofit_owner_column() from public, anon;
grant execute on function public.enforce_nonprofit_owner_column() to authenticated, service_role;

revoke all on function public.enforce_profile_authority_columns() from public, anon;
grant execute on function public.enforce_profile_authority_columns() to authenticated, service_role;

revoke all on function public.guard_fiscal_period_transition() from public, anon;
grant execute on function public.guard_fiscal_period_transition() to authenticated, service_role;
