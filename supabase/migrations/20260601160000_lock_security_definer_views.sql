-- 20260601160000_lock_security_definer_views.sql
-- SECURITY FIX. Four views were SECURITY DEFINER (RLS-bypassing) AND readable by anon.
-- The three phil_* views select base tables directly with no guard and leak per-nonprofit
-- operational and billing data to unauthenticated callers. admin_financial_runway is incidentally
-- protected because it routes through the admin-guarded get_admin_unified_financials function,
-- but it should not be anon-reachable either. Revoke anon/public and switch to security_invoker
-- so the caller's own RLS applies on the base tables.
--
-- FOLLOW-UP (test): confirm the authenticated admin/ops dashboards that consume these views still
-- return rows under invoker semantics. The base tables (phil_assistant_runs, phil_llm_calls,
-- phil_token_meter_events, and the financial sources) must have RLS read policies for the
-- consuming role (admins via is_admin()). Test locally first.

revoke select on public.admin_financial_runway from anon, public;
grant select on public.admin_financial_runway to authenticated;
alter view public.admin_financial_runway set (security_invoker = true);

revoke select on public.phil_assistant_run_analytics_v1 from anon, public;
grant select on public.phil_assistant_run_analytics_v1 to authenticated;
alter view public.phil_assistant_run_analytics_v1 set (security_invoker = true);

revoke select on public.phil_llm_health_15min from anon, public;
grant select on public.phil_llm_health_15min to authenticated;
alter view public.phil_llm_health_15min set (security_invoker = true);

revoke select on public.phil_token_meter_monthly_v1 from anon, public;
grant select on public.phil_token_meter_monthly_v1 to authenticated;
alter view public.phil_token_meter_monthly_v1 set (security_invoker = true);
