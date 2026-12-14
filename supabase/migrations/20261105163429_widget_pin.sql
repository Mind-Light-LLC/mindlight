-- 20261105163429_widget_pin.sql
--
-- Allocated by: npm run migrations:new -- widget_pin
--
-- A pin keeps a widget at the front of its page. The existing kept flag means
-- retain a widget when a replacement is suggested; it is not a layout pin.
-- task_installs_update already limits changes to the adding person with an
-- active seat or an active org admin. Grant only the new column to authenticated.
-- Existing row-level security and all other column grants stay in place.

alter table public.task_installs
  add column if not exists pinned boolean not null default false;

grant update (pinned) on table public.task_installs to authenticated;

comment on column public.task_installs.pinned is
  'Layout pin on a saved workspace page. Independent of kept, which retains a widget during replacement suggestions.';
