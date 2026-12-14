-- 20260917055333_named_approver_window.sql
--
-- Allocated by: npm run migrations:new -- named_approver_window
--
-- The named approver, with an escalation window (T408). Decided 2026-09-13: a
-- Phil proposal that names an approver may be decided ONLY by that person until
-- an escalation window passes; after it, any member at the approver floor may
-- decide, and the row records that the decision was out of route. Until this
-- migration the route was recorded and never enforced: phil_work_items_update
-- let any approver-tier member write a decided status whatever the route said.
--
-- ADDS, additive only:
--   phil_work_items.escalation_at             when the window closes; NULL = no
--                                             window (unrouted item, tier floor only)
--   phil_work_items.decided_out_of_route      the decision came from someone the
--                                             route did not name, after the window
--   phil_work_items.decided_out_of_route_reason
--   nonprofit_member_tasks status 'pending_approval'
--                                             a teammate task may wait on a
--                                             decision (the Board, T409); the
--                                             decision itself lives on the linked
--                                             phil_work_items row (work_item_id)
--
-- NARROWS one policy, phil_work_items_update (not a normalized copy; verified
-- with rls:truth 2026-09-17). Unchanged: any active member may write a row that
-- stays in draft / pending_approval / cancelled. Changed: a row in a decided
-- status must be written by someone at the approver floor AND either the route
-- names nobody, or the writer IS the named team member, or the window has
-- passed and the row says decided_out_of_route. The Edge handler enforces the
-- same rule with the same message; this is the layer under it for a direct
-- PostgREST write. Service-role writes bypass RLS as before.
--
-- Nothing dropped, nothing backfilled: the 3 pending rows on 2026-09-16 carry no
-- named approver and no escalation_at, so they stay decidable at the tier floor.

-- One statement per column: the schema scanner credits one ADD COLUMN per
-- ALTER TABLE, and the attestation names each column as pending on this file.
alter table public.phil_work_items
  add column if not exists escalation_at timestamptz;
alter table public.phil_work_items
  add column if not exists decided_out_of_route boolean not null default false;
alter table public.phil_work_items
  add column if not exists decided_out_of_route_reason text;

comment on column public.phil_work_items.escalation_at is
  'When the named approver''s window closes (staged_at + the route''s window, 48h by default). NULL when the route names nobody; then the tier floor alone decides.';
comment on column public.phil_work_items.decided_out_of_route is
  'True when the deciding member was not the one the route named, which the policy allows only after escalation_at. Never cleared.';
comment on column public.phil_work_items.decided_out_of_route_reason is
  'Why the route was not followed, written with the decision (window passed, named approver away).';

-- Teammate tasks may wait on a decision. The decision is recorded on the linked
-- work item; this value only lets the task say where it is.
alter table public.nonprofit_member_tasks
  drop constraint if exists nonprofit_member_tasks_status_check;
alter table public.nonprofit_member_tasks
  add constraint nonprofit_member_tasks_status_check
  check (status in ('open', 'in_progress', 'pending_approval', 'done', 'cancelled'));

-- The narrowed policy. WITH CHECK sees the row as written, so a decided row is
-- tested against who is writing it and what the route says.
drop policy if exists phil_work_items_update on public.phil_work_items;
create policy phil_work_items_update on public.phil_work_items
  for update to authenticated
  using (
    exists (
      select 1 from public.nonprofit_team nt
      where nt.nonprofit_id = phil_work_items.nonprofit_id
        and nt.profile_id = (select auth.uid())
        and coalesce(nt.status, 'active') = 'active'
    )
  )
  with check (
    exists (
      select 1 from public.nonprofit_team nt
      where nt.nonprofit_id = phil_work_items.nonprofit_id
        and nt.profile_id = (select auth.uid())
        and coalesce(nt.status, 'active') = 'active'
        and (
          phil_work_items.status in ('draft', 'pending_approval', 'cancelled')
          or (
            (
              lower(coalesce(nt.operator_role, '')) in ('approver', 'admin', 'owner')
              or public.nonprofit_team_role_tier(nt.role) <= 1
            )
            and (
              nullif(phil_work_items.approval_route ->> 'approverTeamMemberId', '') is null
              or nt.id::text = phil_work_items.approval_route ->> 'approverTeamMemberId'
              or (
                phil_work_items.escalation_at is not null
                and now() >= phil_work_items.escalation_at
                and phil_work_items.decided_out_of_route = true
              )
            )
          )
        )
    )
  );

comment on policy phil_work_items_update on public.phil_work_items is
  'Any active member may keep a row in draft / pending_approval / cancelled. A decided row (approved, executing, executed, rejected) needs the approver floor AND the named approver, or the passed window with decided_out_of_route set, or a route naming nobody. Narrowed 2026-09-17 (T408).';
