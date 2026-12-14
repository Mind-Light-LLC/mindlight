-- 20260805180300_team_roster_members.sql
--
-- A team row can name a person who does not have an account yet.
--
-- WHY. nonprofit_team has no name column at all. A member's name is read from
-- the joined profiles row, which only exists once somebody has signed up. So a
-- roster imported from an organization's public staff page has nowhere to put
-- the name and renders as "Unknown / No contact info", which is what happened to
-- 35 real Los Angeles Regional Food Bank staff on 2026-08-05.
--
-- The second half is worse and is why this is a migration and not a UI patch.
-- Those rows were written status = 'active', and the directory reads active as
-- "in the workspace with Full access". Thirty-five people who have never logged
-- in were presented as full members. A roster entry and a member are different
-- things and the schema could not tell them apart.
--
--   full_name      the person, when there is no profile to read it from
--   invite_email   where an invitation would go, entered by the org, never scraped
--   roster_source  where the row came from, so imported is distinguishable from
--                  invited-by-a-human
--
-- Membership state stays on the EXISTING status column: 'pending' is a roster
-- entry or an unaccepted invite, 'active' means they are really in. No new
-- state machine.
--
-- Additive: three nullable columns, two CHECKs, one index, one backfill of rows
-- this same programme created.

ALTER TABLE public.nonprofit_team
  ADD COLUMN IF NOT EXISTS full_name     text,
  ADD COLUMN IF NOT EXISTS invite_email  text,
  ADD COLUMN IF NOT EXISTS roster_source text;

COMMENT ON COLUMN public.nonprofit_team.full_name IS
  'The person name when there is no profile row to read it from. Once they accept an invite, profiles.full_name is the source of truth and this is the fallback.';
COMMENT ON COLUMN public.nonprofit_team.invite_email IS
  'Where an invitation would be sent. Entered by the organization. NEVER populated from a scraped page: a public staff listing gives names and titles, not consent to be emailed.';
COMMENT ON COLUMN public.nonprofit_team.roster_source IS
  'Provenance. public_staff_page / irs_990 / csv_import are people we listed; invited / manual are people somebody deliberately added.';

-- BACKFILL FIRST. The identifies_someone CHECK below is violated by exactly the
-- rows this migration exists to repair, so adding it before the repair fails.
UPDATE public.nonprofit_team
SET full_name      = COALESCE(full_name, bio),
    bio            = NULL,
    status         = 'pending',
    roster_source  = COALESCE(roster_source, 'public_staff_page')
WHERE profile_id IS NULL
  AND full_name IS NULL
  AND bio IS NOT NULL;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.nonprofit_team'::regclass
      AND conname='nonprofit_team_roster_source_check'
  ) THEN
    ALTER TABLE public.nonprofit_team
      ADD CONSTRAINT nonprofit_team_roster_source_check
      CHECK (roster_source IS NULL OR roster_source = ANY (ARRAY[
        'public_staff_page', 'irs_990', 'csv_import', 'manual', 'invited'
      ]));
  END IF;

  -- A row has to name somebody: it points at a profile, or it carries a name of
  -- its own. Without this, the "Unknown" rows can come straight back.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.nonprofit_team'::regclass
      AND conname='nonprofit_team_identifies_someone'
  ) THEN
    ALTER TABLE public.nonprofit_team
      ADD CONSTRAINT nonprofit_team_identifies_someone
      CHECK (profile_id IS NOT NULL OR full_name IS NOT NULL);
  END IF;
END $$;

-- The directory's own question: who is on the roster but not yet in.
CREATE INDEX IF NOT EXISTS idx_nonprofit_team_pending_roster
  ON public.nonprofit_team(nonprofit_id, order_index)
  WHERE profile_id IS NULL;
