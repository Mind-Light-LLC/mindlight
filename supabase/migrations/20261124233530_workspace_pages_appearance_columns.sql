-- 20261124233530_workspace_pages_appearance_columns.sql
-- Allocated by: npm run migrations:new -- workspace_pages_appearance_columns
--
-- Adds shared visual identity metadata (icon_id, color_id, rail_group) to
-- public.workspace_pages so custom workspaces created in the rail synchronize
-- their chosen glyph, accent color, and rail group (primary vs more) across
-- every seated member of the nonprofit organization.
--
-- Additive only. Existing RLS policies on public.workspace_pages
-- (workspace_pages_select, workspace_pages_insert, workspace_pages_update,
-- workspace_pages_runner_select) remain unchanged and govern all access.

alter table public.workspace_pages
  add column if not exists icon_id text,
  add column if not exists color_id text,
  add column if not exists rail_group text not null default 'primary';

alter table public.workspace_pages
  drop constraint if exists workspace_pages_icon_id_check,
  add constraint workspace_pages_icon_id_check
    check (icon_id is null or char_length(btrim(icon_id)) between 1 and 64),
  drop constraint if exists workspace_pages_color_id_check,
  add constraint workspace_pages_color_id_check
    check (color_id is null or char_length(btrim(color_id)) between 1 and 32),
  drop constraint if exists workspace_pages_rail_group_check,
  add constraint workspace_pages_rail_group_check
    check (rail_group in ('primary', 'more'));

comment on column public.workspace_pages.icon_id is
  'Catalog glyph id for a custom workspace pill (e.g. cases, pantry, grants). Null uses name inference.';
comment on column public.workspace_pages.color_id is
  'Accent palette key for a custom workspace pill and header (e.g. cases, finances, grants, donors). Null uses name inference.';
comment on column public.workspace_pages.rail_group is
  'Side-rail section where this custom workspace sits: primary or more.';

revoke all (icon_id, color_id, rail_group)
  on table public.workspace_pages from public, anon;

grant update (icon_id, color_id, rail_group)
  on table public.workspace_pages to authenticated;

grant select (icon_id, color_id, rail_group)
  on table public.workspace_pages to phil_task_runner;
