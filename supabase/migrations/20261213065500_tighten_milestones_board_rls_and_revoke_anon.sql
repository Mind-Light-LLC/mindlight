-- 20261213065500_tighten_milestones_board_rls_and_revoke_anon.sql
--
-- Remediates live SEC-06 rls:truth findings on public.grant_milestones,
-- public.nonprofit_board, public.nonprofit_invitations, and public.volunteer_people:
--   1. All 4 policies on public.grant_milestones and the 3 write policies on
--      public.nonprofit_board checked nonprofit_team.profile_id = auth.uid()
--      without requiring nonprofit_team.status = 'active', letting inactive
--      or pending members retain read/write/delete access.
--   2. anon still held SELECT, REFERENCES, and TRIGGER grants on all four
--      internal workspace tables.

DROP POLICY IF EXISTS "Team can read grant milestones" ON public.grant_milestones;
CREATE POLICY "Team can read grant milestones"
  ON public.grant_milestones
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING (
    nonprofit_id IN (
      SELECT nonprofit_team.nonprofit_id
      FROM public.nonprofit_team
      WHERE nonprofit_team.profile_id = (SELECT auth.uid())
        AND nonprofit_team.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Team can insert grant milestones" ON public.grant_milestones;
CREATE POLICY "Team can insert grant milestones"
  ON public.grant_milestones
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (
    nonprofit_id IN (
      SELECT nonprofit_team.nonprofit_id
      FROM public.nonprofit_team
      WHERE nonprofit_team.profile_id = (SELECT auth.uid())
        AND nonprofit_team.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Team can update grant milestones" ON public.grant_milestones;
CREATE POLICY "Team can update grant milestones"
  ON public.grant_milestones
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (
    nonprofit_id IN (
      SELECT nonprofit_team.nonprofit_id
      FROM public.nonprofit_team
      WHERE nonprofit_team.profile_id = (SELECT auth.uid())
        AND nonprofit_team.status = 'active'
    )
  )
  WITH CHECK (
    nonprofit_id IN (
      SELECT nonprofit_team.nonprofit_id
      FROM public.nonprofit_team
      WHERE nonprofit_team.profile_id = (SELECT auth.uid())
        AND nonprofit_team.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Team can delete grant milestones" ON public.grant_milestones;
CREATE POLICY "Team can delete grant milestones"
  ON public.grant_milestones
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (
    nonprofit_id IN (
      SELECT nonprofit_team.nonprofit_id
      FROM public.nonprofit_team
      WHERE nonprofit_team.profile_id = (SELECT auth.uid())
        AND nonprofit_team.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Team can insert board members" ON public.nonprofit_board;
CREATE POLICY "Team can insert board members"
  ON public.nonprofit_board
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (
    nonprofit_id IN (
      SELECT nonprofit_team.nonprofit_id
      FROM public.nonprofit_team
      WHERE nonprofit_team.profile_id = (SELECT auth.uid())
        AND nonprofit_team.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Team can update board members" ON public.nonprofit_board;
CREATE POLICY "Team can update board members"
  ON public.nonprofit_board
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (
    nonprofit_id IN (
      SELECT nonprofit_team.nonprofit_id
      FROM public.nonprofit_team
      WHERE nonprofit_team.profile_id = (SELECT auth.uid())
        AND nonprofit_team.status = 'active'
    )
  )
  WITH CHECK (
    nonprofit_id IN (
      SELECT nonprofit_team.nonprofit_id
      FROM public.nonprofit_team
      WHERE nonprofit_team.profile_id = (SELECT auth.uid())
        AND nonprofit_team.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Team can delete board members" ON public.nonprofit_board;
CREATE POLICY "Team can delete board members"
  ON public.nonprofit_board
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (
    nonprofit_id IN (
      SELECT nonprofit_team.nonprofit_id
      FROM public.nonprofit_team
      WHERE nonprofit_team.profile_id = (SELECT auth.uid())
        AND nonprofit_team.status = 'active'
    )
  );

REVOKE ALL ON TABLE public.grant_milestones FROM anon;
REVOKE ALL ON TABLE public.nonprofit_board FROM anon;
REVOKE ALL ON TABLE public.nonprofit_invitations FROM anon;
REVOKE ALL ON TABLE public.volunteer_people FROM anon;
