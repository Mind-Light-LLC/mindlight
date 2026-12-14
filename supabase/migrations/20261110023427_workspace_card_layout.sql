-- 20261110023427_workspace_card_layout.sql
--
-- Allocated by: npm run migrations:new -- workspace_card_layout
--
-- Saved card layouts for the workspace card pages. Program spec:
-- .claude/plans/workspace-card-grid/spec.md, Storage.
--
-- public.workspace_workflow_placements holds one row per card per page. This
-- file makes four changes to it:
--
--   1. col_span and row_span say how many grid cells a card covers. Null means
--      the card's default size, which lives in code. The checks match the grid:
--      1 to 4 columns, 1 to 3 rows.
--   2. authenticated may update the two new columns. Who may touch a row does
--      not change: the three existing policies still decide that.
--   3. 'home' joins the tab check, so Home can save a layout. Home has no saved
--      pages (workspace_pages_tab_check does not admit it), so a Home row
--      always carries a null page_id.
--   4. workspace_workflow_placements_known_key_check is dropped. The pattern
--      check, workspace_workflow_placements_key_check, stays and becomes the
--      only database rule on workflow_key. The closed list of cards moves to
--      src/api/domains/widgets/workspaceCardCatalog.ts, so a new card no longer
--      needs a migration.
--
-- NEEDS HUMAN REVIEW BEFORE PRODUCTION. Change 4 is structural, not additive.
-- After it the database accepts any key that matches the pattern, and only
-- application code keeps the card list closed. Nothing is lost: no row, column
-- or policy is removed, and every key the old check allowed still passes. The
-- land pipeline reads a dropped constraint as a hold, which is right. Dishant
-- applies this file by hand, then runs npm run types:supabase, before any
-- batch that contains it reaches main.
--
-- Verified live and read-only on 2026-11-10 UTC: the table holds 0 rows, so the
-- new checks have nothing to validate and no existing row can break them.

alter table public.workspace_workflow_placements
  add column if not exists col_span smallint,
  add column if not exists row_span smallint;

-- Drop then add, so a second run still ends with both checks in place. A check
-- written inline on the column would be skipped whenever the column exists.
alter table public.workspace_workflow_placements
  drop constraint if exists workspace_workflow_placements_col_span_check,
  add constraint workspace_workflow_placements_col_span_check
    check (col_span between 1 and 4),
  drop constraint if exists workspace_workflow_placements_row_span_check,
  add constraint workspace_workflow_placements_row_span_check
    check (row_span between 1 and 3);

comment on column public.workspace_workflow_placements.col_span is
  'Grid columns the card covers, 1 to 4. Null means the default size from code.';
comment on column public.workspace_workflow_placements.row_span is
  'Grid rows the card covers, 1 to 3. Null means the default size from code.';

grant update (col_span, row_span)
  on table public.workspace_workflow_placements to authenticated;

alter table public.workspace_workflow_placements
  drop constraint if exists workspace_workflow_placements_tab_check,
  add constraint workspace_workflow_placements_tab_check
    check (workspace_tab in ('home', 'programs', 'grants', 'donors', 'financials'));

alter table public.workspace_workflow_placements
  drop constraint if exists workspace_workflow_placements_known_key_check;
