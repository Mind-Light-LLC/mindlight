-- Grant application milestones: a collaborative, back-timed milestone list for
-- one row of public.nonprofit_grant_applications.
--
-- Why this exists
--   The v2 grant workspace Timeline stage needs a real, team-editable milestone
--   list per application. Phase 0 shipped an honest placeholder (no table, no
--   writes). This migration adds the net-new table that backs the data layer in
--   Phase 1: each milestone has a title, an optional due date and owner, a status
--   in a small closed set, and a stable sort order. It is org-scoped by
--   nonprofit_id and cascades from its parent application so milestones never
--   outlive the application they belong to.
--
-- What each column does
--   - nonprofit_id      Org scope. Drives RLS via nonprofit_team membership.
--   - application_id     Parent application (FK, ON DELETE CASCADE).
--   - title              Required milestone label.
--   - description        Optional longer note.
--   - due_date           Optional target date (date, not timestamptz: milestones
--                        are day-granular like the portfolio deadlines).
--   - owner_profile_id   Optional assignee. A profile id; intentionally NOT a hard
--                        FK so a former member's id can remain on the row and the
--                        UI can render an honest "former member" owner state.
--   - status             'pending' | 'in_progress' | 'done' | 'skipped' (CHECK).
--   - source             'human' | 'phil' (CHECK). Phase 1 writes 'human' only;
--                        'phil' is reserved for a later Phil back-timing proposal
--                        and is NOT produced by any code in this slice.
--   - work_item_id       Optional link to a phil_work_items row for a future
--                        governed write path. Unused by Phase 1 writes.
--   - sort_order         Manual ordering within an application (default 0).
--   - created_by         auth.uid() of the creator. Required to be self by the
--                        insert policy so a teammate cannot forge authorship.
--   - created_at         Set on insert (UTC).
--   - updated_at         Maintained by the set_updated_at trigger below.
--
-- RLS
--   Default deny, RLS on, authenticated only, no anon grants. All four policies
--   scope by nonprofit_team membership (the same membership check the rest of the
--   org-scoped surfaces use). The insert policy additionally pins created_by to
--   auth.uid() and requires the parent application to belong to the same org, so
--   a milestone cannot be attached to another org's application. No policy body
--   uses SECURITY DEFINER.
--
-- Trigger
--   set_grant_application_milestones_updated_at uses the existing
--   public.update_updated_at_column() helper (defined in the baseline,
--   00000000000000_baseline.sql), the same function the grant applications,
--   member tasks, and Phil tables use for their updated_at maintenance.
--
-- Idempotency
--   create table / index / policy use IF NOT EXISTS where the dialect allows, so
--   re-running the table and index DDL is safe. (Postgres has no IF NOT EXISTS
--   for CREATE POLICY or CREATE TRIGGER; those run once per fresh history.)

create table if not exists public.grant_application_milestones (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null,
  application_id uuid not null
    references public.nonprofit_grant_applications(id) on delete cascade,
  title text not null,
  description text,
  due_date date,
  owner_profile_id uuid,
  status text not null default 'pending'
    check (status in ('pending', 'in_progress', 'done', 'skipped')),
  source text not null default 'human'
    check (source in ('human', 'phil')),
  work_item_id uuid,
  sort_order integer not null default 0,
  created_by uuid,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_grant_milestones_application
  on public.grant_application_milestones (application_id, due_date);
create index if not exists idx_grant_milestones_owner
  on public.grant_application_milestones (nonprofit_id, owner_profile_id, status);

alter table public.grant_application_milestones enable row level security;

create policy "Team can read grant milestones"
  on public.grant_application_milestones for select to authenticated
  using (nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid()));

create policy "Team can create grant milestones"
  on public.grant_application_milestones for insert to authenticated
  with check (
    created_by = auth.uid()
    and nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid())
    and application_id in (select id from public.nonprofit_grant_applications where nonprofit_grant_applications.nonprofit_id = grant_application_milestones.nonprofit_id)
  );

create policy "Team can update grant milestones"
  on public.grant_application_milestones for update to authenticated
  using (nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid()))
  with check (nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid()));

create policy "Team can delete grant milestones"
  on public.grant_application_milestones for delete to authenticated
  using (nonprofit_id in (select nonprofit_team.nonprofit_id from public.nonprofit_team where nonprofit_team.profile_id = auth.uid()));

create trigger set_grant_application_milestones_updated_at
  before update on public.grant_application_milestones
  for each row execute function public.update_updated_at_column();

-- end of migration: grant_application_milestones
