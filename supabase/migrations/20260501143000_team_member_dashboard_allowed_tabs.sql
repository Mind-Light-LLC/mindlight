-- Per–team-member dashboard nav allowlist (workspace tab ids).
-- NULL = full sidebar (subject to tier/capability rules). Non-null array = restricted nav for non-leadership roles (see WorkspaceContext).
-- Only team managers may UPDATE another member's nonprofit_team row (existing RLS); members cannot edit their own row.

ALTER TABLE public.nonprofit_team
ADD COLUMN IF NOT EXISTS dashboard_allowed_tabs text[] DEFAULT NULL;

COMMENT ON COLUMN public.nonprofit_team.dashboard_allowed_tabs IS
  'Workspace sidebar tab ids this member may open (e.g. phil, grants, team). NULL means unrestricted team-member navigation. Implicit settings/overview added client-side.';
