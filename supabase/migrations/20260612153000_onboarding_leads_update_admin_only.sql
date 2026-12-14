-- Security deep dive 2026-06-12, DB-3: the onboarding_leads UPDATE policy gated only on
-- (status = 'pending' AND created_at > now() - 24h) with NO ownership or role predicate, so any
-- authenticated user could rewrite any pending lead within 24h (IDOR). The only legitimate
-- updater is a platform admin managing leads (src/api/domains/admin.ts). Mirror the existing
-- SELECT policy ("Admins can view onboarding leads"): restrict UPDATE to admins. The auth.uid()
-- call is wrapped in a sub-select so it is evaluated once per statement, not per row.

DROP POLICY IF EXISTS "Leads can be updated within 24h while pending" ON public.onboarding_leads;

CREATE POLICY "Admins can update onboarding leads"
  ON public.onboarding_leads
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );
