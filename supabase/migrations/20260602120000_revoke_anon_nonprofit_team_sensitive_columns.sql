-- 20260602120000_revoke_anon_nonprofit_team_sensitive_columns.sql
-- SECURITY FIX (DRAFT for human review; do NOT apply without sign-off). ESCALATE-class: PII table.
--
-- Finding: the {public} policy "Public can view active team members" on public.nonprofit_team
-- (baseline.sql:12278) is `USING (is_public = true AND status = 'active')` with NO role
-- restriction, so it grants ANONYMOUS callers row access. RLS is row-level, so an anon caller can
-- `SELECT salary, alert_preferences, ... FROM nonprofit_team WHERE is_public AND status='active'`
-- directly via PostgREST. `is_public` DEFAULTS to true, so by default every active staffer's
-- SALARY is anonymously readable. (The earlier uncommitted 20260601130000 migration scoped only
-- the separate authenticated `USING(true)` policy; it does NOT close this anon path.)
--
-- The app's public team display reads public.nonprofit_team_view (security_invoker), which selects
-- ONLY safe columns (id, nonprofit_id, profile_id, role, job_title, department, bio, phone,
-- linkedin_url, is_public, order_index, status, joined_at) and intentionally NOT salary /
-- alert_preferences / capabilities / proposed_position / operator_role / sms_opt_in.
--
-- Fix: keep the row policy (the public view depends on it for anon), but switch anon from a
-- table-level SELECT grant to a COLUMN-level grant on only the safe (view) columns. PostgREST
-- honors column grants, so anon can no longer read salary/operational columns via the base table,
-- while nonprofit_team_view keeps working for signed-out visitors.
--
-- Scope: anon only. Within-org visibility for authenticated members (any member can see salary)
-- is a separate, broader concern not addressed here.
--
-- VERIFY before applying: confirm the public team page renders via nonprofit_team_view (not the
-- base table) and needs none of the revoked columns for anon. Test signed-out: load a public
-- nonprofit profile's team section. Then attempt an anon base-table read of `salary` and confirm
-- it is rejected.

revoke select on public.nonprofit_team from anon;

grant select (
  id,
  nonprofit_id,
  profile_id,
  role,
  job_title,
  department,
  bio,
  phone,
  linkedin_url,
  is_public,
  order_index,
  status,
  joined_at
) on public.nonprofit_team to anon;
