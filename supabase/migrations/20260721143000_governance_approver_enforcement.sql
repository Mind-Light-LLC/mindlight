-- Governance: make the approver gate real at the database boundary.
--
-- Context. Approval authority for Phil work items is already modelled and
-- enforced in Edge (`philGovernanceActionHandlers.approveOrExecuteWorkItem` ->
-- `requireOperatorAccess(nonprofit_id, user.id, 'approver')`). That path is
-- correct. The gap this migration closes is that the database itself did not
-- enforce it, so any caller holding a member JWT could bypass Edge entirely and
-- write `phil_work_items` directly, because "Team can manage phil work items"
-- was declared with no FOR clause (therefore FOR ALL) and checked only
-- nonprofit_team membership. Same class of bug as the memory-visibility policy
-- fixed on 2026-07-16: a permissive FOR ALL "manage" policy silently negating a
-- narrower intent.
--
-- Scope note. This migration deliberately makes NO product decision about how
-- operator_role and role should relate. It installs a FLOOR that both current
-- vocabularies satisfy, so nobody who can approve today loses the ability, and
-- nobody below the floor gains it. Reconciling operator_role (the per-person
-- override) with role tiers (the role-based base) is the follow-on governance
-- slice, not a security fix.
--
-- No donor, payment, or PII data is touched.

-- -- 1. Fail closed on an unknown role -----------------------------------------
--
-- The `else 1` fail-open this section was originally written against was already
-- fixed on 2026-07-06 by 20260706085135_harden_team_invite_gates.sql, and prod
-- verifiably ends in `else 99` today. This section therefore only RESTATES the
-- current tier ladder so the rest of the migration reads as one unit; it must
-- keep `else 99`. Do not lower it to 6: that is the `intern` tier, so an
-- unrecognised role would become indistinguishable from a real one, and it is a
-- loosening rather than a hardening. Verified safe against prod: all active
-- nonprofit_team rows carry a known role (admin, executive_director, staff).
--
-- Signature is unchanged, so this REPLACES rather than overloads. (create or
-- replace with a changed parameter list would create a second overload and
-- leave the old body live.)
create or replace function public.nonprofit_team_role_tier(input_role text)
returns integer
language sql
immutable
set search_path to 'public', 'pg_temp'
as $$
  select case lower(coalesce(input_role, ''))
    when 'founder' then 0 when 'owner' then 0 when 'executive_director' then 0 when 'board_chair' then 0
    when 'admin' then 1 when 'board_member' then 1
    when 'director' then 2 when 'development_director' then 2 when 'program_director' then 2 when 'finance' then 2 when 'operations' then 2
    when 'manager' then 3
    when 'staff' then 4 when 'member' then 4
    when 'volunteer' then 5
    when 'intern' then 6
    else 99 end;
$$;

comment on function public.nonprofit_team_role_tier(text) is
  'Role seniority ladder, 0 = most senior. Unknown roles resolve to 99 (least privilege), fail closed.';

-- -- 1b. Let the operator_role override actually fall through ------------------
--
-- Edge already implements the intended model:
--   getEffectiveOperatorRole = membership.operator_role || mapLegacyRoleToOperatorRole(role)
-- i.e. an explicit per-person override, else derive authority from the role.
--
-- That fallback never fires, because operator_role carries a DB default of
-- 'operator', which is truthy. Every row therefore looks like a deliberate
-- override to `||`, and mapLegacyRoleToOperatorRole is dead code in practice.
-- Live consequence on prod today: an `admin` defaulted to operator_role
-- 'operator' ranks BELOW the approver floor and cannot approve, while a `staff`
-- member explicitly set to 'admin' can.
--
-- Making the default NULL restores the intended semantics for every row created
-- from here on: NULL means "derive from role", non-NULL means "deliberate
-- override".
--
-- Existing rows are deliberately NOT backfilled. We cannot distinguish a row
-- that was defaulted from one an operator set on purpose, and guessing would
-- silently grant or revoke approval authority on live memberships. The two
-- incoherent prod rows are reported for a human decision instead.
alter table public.nonprofit_team alter column operator_role drop default;

comment on column public.nonprofit_team.operator_role is
  'Explicit approval-authority override. NULL means derive from role via mapLegacyRoleToOperatorRole. Ranked by OPERATOR_ROLE_RANK; approver is the floor that may sign off a routed work item.';

-- -- 2. phil_work_items: split the FOR ALL policy, gate decision statuses ------
--
-- Policy shape follows docs/engineering/DATA_CONTRACT.md: exactly one policy per
-- operation, so permissive policies never OR into a wider grant than intended.
--
-- The approver floor is inlined (not a SECURITY DEFINER helper) to match the
-- convention established by grant_approval_events, which avoids the
-- anon-execute-grant regression. nonprofit_team_role_tier is an immutable SQL
-- function, not SECURITY DEFINER, so calling it inside a policy body is safe.
--
-- Status vocabulary (from phil_work_items_status_check):
--   proposal states : draft, pending_approval, cancelled  -> any active member
--   decision states : approved, executing, executed, rejected -> approver only
--
-- Members may still propose work and cancel their own proposals. Only an
-- approver may record a decision. This mirrors what Edge already enforces.

alter table public.phil_work_items enable row level security;

drop policy if exists "Team can manage phil work items" on public.phil_work_items;
drop policy if exists "Team can read phil work items" on public.phil_work_items;
drop policy if exists phil_work_items_select on public.phil_work_items;
drop policy if exists phil_work_items_insert on public.phil_work_items;
drop policy if exists phil_work_items_update on public.phil_work_items;
drop policy if exists phil_work_items_delete on public.phil_work_items;

create policy phil_work_items_select
  on public.phil_work_items for select to authenticated
  using (
    exists (
      select 1 from public.nonprofit_team nt
      where nt.nonprofit_id = phil_work_items.nonprofit_id
        and nt.profile_id = (select auth.uid())
        and coalesce(nt.status, 'active') = 'active'
    )
  );

create policy phil_work_items_insert
  on public.phil_work_items for insert to authenticated
  with check (
    exists (
      select 1 from public.nonprofit_team nt
      where nt.nonprofit_id = phil_work_items.nonprofit_id
        and nt.profile_id = (select auth.uid())
        and coalesce(nt.status, 'active') = 'active'
        and (
          -- proposing is open to any active member
          phil_work_items.status in ('draft', 'pending_approval', 'cancelled')
          -- recording a decision requires the approver floor
          or lower(coalesce(nt.operator_role, '')) in ('approver', 'admin', 'owner')
          or public.nonprofit_team_role_tier(nt.role) <= 1
        )
    )
  );

create policy phil_work_items_update
  on public.phil_work_items for update to authenticated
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
          or lower(coalesce(nt.operator_role, '')) in ('approver', 'admin', 'owner')
          or public.nonprofit_team_role_tier(nt.role) <= 1
        )
    )
  );

-- Deletes are approver-only. The row is the audit trail of a decision; a member
-- who may only propose must not be able to erase a proposal after the fact.
create policy phil_work_items_delete
  on public.phil_work_items for delete to authenticated
  using (
    exists (
      select 1 from public.nonprofit_team nt
      where nt.nonprofit_id = phil_work_items.nonprofit_id
        and nt.profile_id = (select auth.uid())
        and coalesce(nt.status, 'active') = 'active'
        and (
          lower(coalesce(nt.operator_role, '')) in ('approver', 'admin', 'owner')
          or public.nonprofit_team_role_tier(nt.role) <= 1
        )
    )
  );

-- -- 3. grant_approval_events: stop sign-off forgery ---------------------------
--
-- The insert policy checked membership only. It constrained neither reviewer_role
-- nor actor_id, so any member could append
--   (reviewer_role='executive', decision='approved', actor_id=<somebody else>)
-- and, because REQUIRED_REVIEWER_ROLES is all four roles, drive an application to
-- readiness='approved' under another person's name. The table is append-only with
-- no update or delete policy, so a forged row is permanent.
--
-- Two independent fixes:
--   a) actor_id must equal the caller. A sign-off is an attributed act.
--   b) recording any reviewer_role requires the approver floor.
--
-- (b) is a floor, not the reviewer_role -> team-role mapping. Deciding WHICH
-- person is the finance approver vs the program approver is the governance
-- design slice; this only stops a volunteer from signing as the executive.
-- The select policy is unchanged.

drop policy if exists "Team can insert grant approval events" on public.grant_approval_events;

create policy "Team can insert grant approval events"
  on public.grant_approval_events for insert to authenticated
  with check (
    actor_id = (select auth.uid())
    and exists (
      select 1 from public.nonprofit_team nt
      where nt.nonprofit_id = grant_approval_events.nonprofit_id
        and nt.profile_id = (select auth.uid())
        and coalesce(nt.status, 'active') = 'active'
        and (
          lower(coalesce(nt.operator_role, '')) in ('approver', 'admin', 'owner')
          or public.nonprofit_team_role_tier(nt.role) <= 2
        )
    )
  );
