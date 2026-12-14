-- nonprofit_programs: stop world-readable drafts/paused rows.
-- - Anonymous and signed-in visitors only see rows with status = 'active' (published),
--   matching the public nonprofit profile (NonprofitDetail / ProgramsTab).
-- - Team members who pass user_has_capability(..., 'feature:impact_crm') — or elevated
--   roles handled inside that function — still SELECT all programs for their nonprofit.
-- - Service role (Edge, cron) bypasses RLS unchanged.

DROP POLICY IF EXISTS "Programs are readable by everyone" ON public.nonprofit_programs;

CREATE POLICY "Programs are publicly readable when active"
  ON public.nonprofit_programs
  FOR SELECT
  USING (status = 'active');

CREATE POLICY "Programs are readable by org members with CRM capability"
  ON public.nonprofit_programs
  FOR SELECT
  USING (public.user_has_capability(nonprofit_id, 'feature:impact_crm'::text));
