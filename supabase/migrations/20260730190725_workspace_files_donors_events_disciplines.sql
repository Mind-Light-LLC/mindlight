-- Widen workspace_files.discipline to admit Donors and Events.
--
-- Purpose
--   The workspace Library files every document under a discipline
--   (src/lib/disciplines.ts). Until now that was a closed set of three:
--   development, finances, programs. Donor material was folded into
--   development and event material had no home at all, so anything event
--   shaped landed in Unfiled and a donor thank-you sat in the grants drawer.
--   This migration widens the CHECK so the two new disciplines can be stored.
--
-- ADDITIVE AND NON-DESTRUCTIVE
--   The new constraint is a strict superset of the old one: every value that
--   passed before still passes. No row is rewritten, no column is dropped, no
--   RLS policy changes, and the (nonprofit_id, discipline, folder) index is
--   untouched. A rollback is the same statement with the original three-value
--   list, and it stays valid as long as no row has yet used the new values.
--
-- Folder note (application-level, no data change here)
--   'donor-relations' moved from the development folder list to the donors
--   list in the same change. `folder` is an unconstrained text column, so no
--   existing row is invalidated; a file still filed under
--   development/donor-relations resolves to development/general in the reader
--   until someone moves it. Nothing is lost or hidden.
--
-- Program artifacts are NOT affected: their discipline is derived at read time
-- by classifyFolder(), never stored, so donor updates re-file themselves the
-- moment the application code lands.

begin;

alter table public.workspace_files
  drop constraint if exists workspace_files_discipline_check;

alter table public.workspace_files
  add constraint workspace_files_discipline_check
  check (
    discipline in ('development', 'donors', 'events', 'finances', 'programs')
  );

comment on column public.workspace_files.discipline is
  'Library discipline this file is filed under. Closed set, mirrored in '
  'src/lib/disciplines.ts DISCIPLINES: development, donors, events, finances, '
  'programs. Null means unfiled.';

commit;

-- end of migration: workspace_files_donors_events_disciplines
