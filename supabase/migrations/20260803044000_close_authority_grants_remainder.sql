-- 20260803044000_close_authority_grants_remainder.sql
--
-- SECURITY: finish the SEC-06 burndown. Revoke the browser write grants that
-- are not used on the six remaining authority tables (campaign_tasks,
-- grant_milestones, nonprofit_board, nonprofit_invitations, team_assignments,
-- volunteer_people), and split the three FOR ALL policies among them into the
-- verbs they are actually used for.
--
-- PROPOSED. NOT APPLIED. Human-gated (ESCALATE-class: grants and RLS).
-- APPLIED TO PRODUCTION. The line above was true when written and is kept for
-- history. Confirmed 2026-08-03 by ledger (version 20260803044000) and BY
-- OBJECT. The proof is the ASYMMETRY of the surviving grants, which nothing but
-- this migration's selective revokes produces. For `authenticated`:
--   * campaign_tasks, team_assignments     SELECT + UPDATE only
--   * grant_milestones, nonprofit_board,
--     volunteer_people                     keep INSERT/UPDATE/DELETE, no TRUNCATE
--   * nonprofit_invitations                UPDATE + DELETE, no INSERT, no TRUNCATE
-- `anon` holds no write verb on any of the six. The three FOR ALL policies are
-- gone and their replacements are live: "Team members can update campaign tasks"
-- (polcmd w), "Admins can update assignments" (w), and the board trio "Team can
-- insert / update / delete board members" (a, w, d).
-- 2026-08-03 is the confirmation date. The ledger has no applied-at column, so
-- the date this was actually applied is not recoverable from it.
--
-- VERSION COLLISION, know this before renaming anything: a second file,
-- 20260803044000_normalize_permissive_policies.sql, carries the SAME 14-digit
-- version. supabase_migrations.schema_migrations is PRIMARY KEY (version), so
-- only one of the pair can ever be recorded, and the row for 20260803044000
-- names THIS file (`close_authority_grants_remainder`). The normalizer is
-- nonetheless applied on prod, proven by object rather than by ledger: 302
-- policies carry the comment its body writes. It is knowingly allowlisted in
-- scripts/audit/migration_version_allowlist.json (owner dpujara@mindlight.studio,
-- expires 2026-09-01) with a decision still owed, and its residue defeats
-- 20260803044500. Read that file's header.
--
-- This is the tail of the work 20260803033000 started. That migration cleared
-- the three organization tables. These six are the same grant shape, but they
-- are NOT the same case, and the difference is the whole point of this file:
-- on four of the six the browser genuinely writes, under RLS policies that are
-- correctly written. So this migration revokes less than its predecessor did,
-- on purpose, and says exactly where and why it stopped.
--
-- ---------------------------------------------------------------------------
-- THE HOLE
--
-- Live, re-introspected 2026-08-03 immediately before this file was written
-- (project zdcbqrqriawuutsbambd). All six tables carry the identical grant set
-- for BOTH browser roles:
--
--   anon AND authenticated hold
--     DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE
--
-- which is byte-identical to service_role's set on the same tables. Every one
-- of the twelve (table, role) pairs is a SEC-06 finding, and together with the
-- six pairs 20260803033000 clears they are the entire baseline of 18.
--
-- Each of the six is an authority table under the SEC-06 definition
-- (scripts/audit/securityDetectors.mjs: a public relation carrying `role`,
-- `owner_id` or `user_type`). Which column, introspected rather than assumed:
--
--   campaign_tasks         owner_id  uuid, nullable
--   grant_milestones       owner_id  uuid, nullable
--   nonprofit_board        role      text, NOT NULL
--   nonprofit_invitations  role      text, NOT NULL
--   team_assignments       role      text, nullable
--   volunteer_people       role      text, nullable
--
-- Worth stating plainly rather than letting the detector's label do the
-- arguing: on nonprofit_board, nonprofit_invitations, team_assignments and
-- volunteer_people the `role` column really does decide authority, because it
-- is the role a person holds in the organization. On campaign_tasks and
-- grant_milestones, `owner_id` is a task assignee, not a privilege. Those two
-- are in scope because the ratchet's definition puts them there, and the
-- revoke is still correct on its own merits (nothing calls them), but nobody
-- should read "authority table" there as "privilege escalation".
--
-- The three FOR ALL policies. anon reaches none of them (every predicate
-- resolves through auth.uid(), which is null, so every subquery is empty and
-- the IN test is false), so the exposure is to any signed-in user:
--
--   campaign_tasks   "Team members can manage campaign tasks"
--     FOR ALL TO PUBLIC, USING (campaign_id IN campaigns of an org where the
--     caller is founder / executive_director / admin / development_director,
--     or owns the org). polwithcheck is NULL, so Postgres reuses USING as the
--     WITH CHECK: the policy silently carries INSERT and DELETE.
--   nonprofit_board  "Team can manage board."
--     FOR ALL TO PUBLIC, USING (nonprofit_id IN the caller's nonprofit_team
--     rows). Any member of any tier, with no status test. Also no WITH CHECK.
--   team_assignments "Admins can manage assignments"
--     FOR ALL TO PUBLIC, USING (nonprofit_id IN the caller's nonprofit_team
--     rows where role is admin / owner / executive_director). Also no
--     WITH CHECK.
--
-- ---------------------------------------------------------------------------
-- WHY 20260803033000 DID NOT COVER THESE
--
-- Scope, and it said so. That migration's closing note names these six tables
-- and the number they leave behind ("SEC-06 18 -> 12 ... The remaining 12 are
-- the same bug class on six other authority tables"). It was deliberately one
-- unit of work on the three tables that carried a live, self-serve privilege
-- escalation: mint an organization you own, publish it to the Giving Map, then
-- enroll yourself as its admin. None of these six is reachable that way.
--
-- That difference in severity is why they were split, and it is also why this
-- file cannot simply repeat the previous one. On the organization tables every
-- browser write path turned out to be dead code sitting on top of a real Edge
-- path. Here, four of the six have LIVE browser writers, and two of those are
-- the product's only way to do the thing at all.
--
-- ---------------------------------------------------------------------------
-- WHAT THE BROWSER ACTUALLY DOES, PER TABLE
--
-- Traced to the call site in src/ and to the render site, not assumed. Every
-- write below goes through the @api barrel or api.supabase directly, which is
-- PostgREST with the caller's JWT, and is therefore subject to these grants.
--
-- campaign_tasks: NOTHING. Zero references in src/ and api/ outside the
--   generated src/types/supabase.ts. The only writer anywhere in the repo is
--   supabase/functions/phil-staged-runtime/index.ts:254,
--   `svc.from('campaign_tasks').insert(rows)`, where `svc` is
--   getServiceRoleClient() (SUPABASE_SERVICE_ROLE_KEY, index.ts:34).
--   -> INSERT, DELETE, TRUNCATE revoked from both roles. Grant was a leftover.
--
-- grant_milestones: INSERT IS LIVE. grantsApi.scaffoldWorkspace
--   (src/api/domains/grants/grantsApi.ts:355) does
--   supabase.from('grant_milestones').insert(...) from the browser, and its own
--   header states the design: "from the browser; RLS on both tables enforces
--   org scope). No service-role path." Two live callers:
--   useGrantNofoIntake.ts:158 (reached from portfolio/NofoUploadBar.tsx:23) and
--   GrantIntakeUploader.tsx:154. SELECT is live too (listMilestones).
--   No browser UPDATE or DELETE of this table exists.
--   -> INSERT RETAINED for authenticated. See the retention note below.
--
-- nonprofit_board: INSERT AND DELETE ARE LIVE. ToolkitManagementModal is
--   rendered at src/features/dashboard/NonprofitDashboardV2.tsx:235, its
--   `board` type maps to this table
--   (ToolkitManagementModal/constants.ts:7), and its controller calls
--   teamApi.createRecord -> api.create and teamApi.deleteRecord -> api.delete
--   (useToolkitManagementModal.ts:115 and :151, team.ts:108 and :111).
--   Adding and removing a board member is browser-side by design; there is no
--   Edge action for it.
--   -> INSERT and DELETE RETAINED for authenticated.
--
-- nonprofit_invitations: DELETE IS LIVE, INSERT IS NOT.
--   DELETE: teamApi.cancelInvite (team.ts:77, api.delete) is called from
--   PendingStaffInvites.tsx:70, which is rendered by DirectorySubtab.tsx:128,
--   which is rendered by TeamView.tsx:70. Cancelling a pending invite is a real
--   screen a real user reaches, and no Edge function offers a cancel or revoke
--   action (grepped supabase/functions for cancel/revoke invitation: the only
--   status='revoked' write is send-team-invitation's own delivery-failure
--   rollback, under the service-role key).
--   INSERT: teamApi.createInvitation (team.ts:95, api.create) has ZERO callers.
--   Invitations are minted by supabase/functions/send-team-invitation, which
--   authenticates the caller with a user-scoped client (index.ts:64) and then
--   writes with supabaseAdmin (index.ts:91, SUPABASE_SERVICE_ROLE_KEY). The
--   browser reaches it through api.invoke; TeamInviteModal.tsx never touches
--   PostgREST for this.
--   -> DELETE RETAINED. INSERT revoked: it is dead, and the grant lets a client
--      mint an invitation row directly, skipping the Edge path that generates
--      the token, sends the mail, and voids the row when delivery fails.
--
-- team_assignments: NOTHING LIVE. teamAssignmentsApi exists
--   (src/api/domains/teamAssignments.ts, with assign/update/unassign/delete)
--   and is re-exported through the barrel (src/api/index.ts:167 and :348), but
--   no feature or component imports it. The only `teamAssignments` hits under
--   src/features are `formData.teamAssignments` in the campaign wizard
--   (StepTeam.tsx:123 and :134), which is a local form field, not this API.
--   Edge touches the table once, read-only, under the service-role client:
--   _shared/crossPillarSnapshot.ts:234 `admin.from('team_assignments').select`.
--   -> INSERT, DELETE, TRUNCATE revoked from both roles.
--
-- volunteer_people: INSERT IS LIVE. The volunteer CSV import does
--   api.supabase.from('volunteer_people').upsert(volunteers, { onConflict:
--   'nonprofit_id,email' }) at
--   components/import-modal/useVolunteerImportModalController.ts:237. An upsert
--   needs INSERT. VolunteerImportModal is rendered at PeopleSubtab.tsx:247.
--   The other four references are SELECTs. No browser DELETE exists.
--   -> INSERT RETAINED for authenticated.
--
-- ---------------------------------------------------------------------------
-- THE RULE THIS MIGRATION APPLIES, AND WHERE IT DELIBERATELY STOPS
--
-- A verb is revoked when src/ does not use it AND at least one of:
--   (a) revoking it clears the (table, role) pair for SEC-06, or
--   (b) the verb is TRUNCATE, which row level security cannot police at all, or
--   (c) a canonical server-side path exists that the grant lets a client skip.
--
-- The reason (a) matters is arithmetic that is easy to miss. SEC-06 counts a
-- (table, role) pair if the role holds ANY of INSERT, DELETE or TRUNCATE. On
-- grant_milestones, nonprofit_board, nonprofit_invitations and volunteer_people
-- at least one of those verbs is live for `authenticated`, so those four pairs
-- CANNOT clear no matter what else is revoked. Revoking a second, unused verb
-- there buys zero ratchet movement and costs real regression risk the first
-- time someone wires up the obvious feature. So it is not revoked, and the
-- specific verbs left standing are named here so the next reader knows this was
-- decided rather than missed:
--
--   grant_milestones.DELETE      (authenticated) kept. Policy "Team can delete
--     grant milestones" is correct and org-scoped; no browser caller yet.
--   volunteer_people.DELETE      (authenticated) kept. Policy is capability
--     gated on user_has_capability(nonprofit_id, 'feature:volunteer_management');
--     no browser caller yet.
--   nonprofit_board.UPDATE, grant_milestones.UPDATE, volunteer_people.UPDATE,
--     nonprofit_invitations.UPDATE  kept. UPDATE is outside SEC-06 entirely.
--
-- TRUNCATE is revoked everywhere, from both roles, on all six. It is not
-- reachable through PostgREST and nothing uses it, but it is also not subject
-- to row level security, so it is the one verb where a correct policy cannot
-- save us. Same reasoning as 20260731184000 and 20260803033000.
--
-- Consequence, stated rather than buried: this migration takes SEC-06 from 12
-- to 4, not to 0. The four survivors are grant_milestones, nonprofit_board,
-- nonprofit_invitations and volunteer_people, all for `authenticated`, all
-- because a live product feature needs the verb. That is the honest floor for a
-- grant-only change. Driving those four to zero means moving board management,
-- invite cancellation, NOFO scaffolding and volunteer import to SECURITY
-- DEFINER RPCs or Edge actions, which is a product change, not a security
-- migration, and is NOT attempted here.
--
-- ---------------------------------------------------------------------------
-- WHY THIS IS SAFE, AND WHAT WAS CHECKED
--
-- Could this lock out a legitimate flow? Checked one role at a time. Getting
-- this wrong in either direction is the failure mode, so both directions are
-- answered.
--
--   * anon loses every write verb on all six, including UPDATE. It could never
--     have used any of them. Introspected, per table: campaign_tasks,
--     nonprofit_board and team_assignments gate on `profile_id = auth.uid()` in
--     nonprofit_team, which is an empty subquery for a null uid;
--     grant_milestones' four policies are TO authenticated, so anon has no
--     policy on that table at all; nonprofit_invitations gates writes on
--     can_manage_nonprofit_team_role, which opens with
--     "if auth.uid() is null then return false"; volunteer_people gates on
--     user_has_capability, whose both branches require auth.uid() to match a
--     row. anon writes were already 100 percent denied by RLS. This removes the
--     grant sitting under that denial.
--   * authenticated keeps SELECT everywhere, so no read path changes.
--   * authenticated keeps every write verb src/ actually calls: grant_milestones
--     INSERT, nonprofit_board INSERT and DELETE, nonprofit_invitations DELETE,
--     volunteer_people INSERT. Each was traced to a rendered component above.
--   * authenticated loses campaign_tasks and team_assignments writes entirely.
--     Both have zero browser callers and zero rows on prod. campaign_tasks is
--     written only by phil-staged-runtime under the service-role key, which is
--     unaffected.
--   * authenticated loses nonprofit_invitations INSERT. Named cost: if a
--     browser-side "create invitation" is ever wired to teamApi.createInvitation
--     it will fail with 42501, and the correct fix is to call the
--     send-team-invitation Edge function, which is what the live UI already
--     does.
--   * platform admins are the same `authenticated` Postgres role, so they lose
--     the same verbs. Stated plainly rather than glossed. No admin screen writes
--     any of these six tables from the browser.
--   * service_role is untouched, holds its grants independently, and
--     rolbypassrls is true for it on this database (introspected). Every Edge
--     function, cron job and migration keeps working unchanged.
--
-- Invitation acceptance was the single most important thing to get right here,
-- because src/api/domains/nonprofitIntake.ts:128-134 states as settled law that
-- acceptance MUST go through the accept_team_invitation SECURITY DEFINER RPC,
-- "RLS on nonprofit_team intentionally forbids self-inserts". That claim was
-- VERIFIED against the live system rather than trusted:
--   * pg_proc says accept_team_invitation has prosecdef = true and its owner is
--     `postgres`.
--   * pg_roles says postgres has rolbypassrls = true.
-- So the function executes with postgres's privileges: it consults neither the
-- caller's table grants nor RLS. Its UPDATE of nonprofit_invitations (setting
-- status='accepted') and its INSERT into nonprofit_team both survive this
-- migration AND 20260803033000's revoke of nonprofit_team INSERT. Accepting an
-- invitation is unaffected. The same reasoning covers can_access_nonprofit_id,
-- can_manage_nonprofit_team_role and user_has_capability, all SECURITY DEFINER
-- and all owned by postgres.
--
-- ---------------------------------------------------------------------------
-- COMPOSITION WITH TRIGGERS
--
-- This migration performs NO DML. It changes grants and policies only, and it
-- creates no trigger and no function. Grants and policies are evaluated before
-- a row is ever presented to a trigger, so there is no ordering question and
-- nothing to compete with: a revoked INSERT fails at permission-check time, the
-- BEFORE trigger never runs, and no AFTER trigger fires.
--
-- public.nonprofits is not touched by this file at all, so its five triggers,
-- including the two documented in .claude/rules/supabase.md as blocking
-- legitimate writes (prevent_mass_delete_nonprofits and tr_audit_nonprofits),
-- are outside this migration's blast radius entirely. The disable/enable
-- workaround in that rule is deliberately NOT used, here or in the companion
-- file: it exists for migrations performing DML on public.nonprofits, neither
-- of these performs any, and disabling a trigger a migration does not need
-- would only open a window.
--
-- The six tables in scope carry six triggers between them, introspected live:
--   campaign_tasks         trigger_campaign_tasks_updated_at      BEFORE UPDATE
--   grant_milestones       set_grant_milestones_updated_at        BEFORE UPDATE
--   nonprofit_invitations  tr_audit_nonprofit_invitations         AFTER I/U/D
--   nonprofit_invitations  tr_expire_stale_pending_invitations    BEFORE INSERT
--   team_assignments       trigger_team_assignments_updated_at    BEFORE UPDATE
--   volunteer_people       volunteer_people_updated_at            BEFORE UPDATE
-- nonprofit_board has none. Every one of them fires on a verb that either
-- survives (UPDATE everywhere; nonprofit_invitations DELETE, which
-- tr_audit_nonprofit_invitations audits) or is one this migration removes, in
-- which case the trigger simply stops seeing statements that no longer happen.
-- tr_expire_stale_pending_invitations is BEFORE INSERT on nonprofit_invitations
-- and the browser INSERT grant is revoked here; it keeps firing for the Edge
-- function's inserts, which run under service_role.
--
-- ---------------------------------------------------------------------------
-- VERIFIED ON THE LIVE DATABASE, 2026-08-03, BEFORE WRITING
--   1. information_schema.role_table_grants: the identical seven-privilege set
--      on all six tables for both anon and authenticated.
--   2. pg_policy with pg_get_expr on BOTH polqual and polwithcheck for all six
--      tables: 17 policies, three of them FOR ALL, all three with polwithcheck
--      NULL. RLS is enabled and not forced on all six.
--   3. pg_attribute: which of role / owner_id / user_type makes each table an
--      authority table, listed above.
--   4. pg_trigger: the six triggers listed above, all tgenabled 'O'.
--   5. pg_proc: accept_team_invitation, can_manage_nonprofit_team_role,
--      user_has_capability and can_access_nonprofit_id are all SECURITY DEFINER
--      and all owned by postgres. pg_roles: postgres and service_role both have
--      rolbypassrls = true; anon and authenticated do not.
--   6. The SEC-01 and SEC-06 detector SQL from
--      scripts/audit/securityDetectors.mjs, run verbatim against prod: SEC-01 =
--      6 and SEC-06 = 18, matching security_posture_baseline.json exactly.
--   7. Live row counts: campaign_tasks 0, nonprofit_board 0, team_assignments 0,
--      nonprofit_invitations 3, grant_milestones 6, volunteer_people 24. Note
--      that nonprofit_board having 0 rows is NOT an argument for revoking its
--      grants: the add and remove UI is wired and rendered, it has just not been
--      used yet, and revoking would break it on first use.
-- ---------------------------------------------------------------------------

begin;

-- A. anon loses every write verb on all six. Every write predicate on every one
--    of them resolves false for a null auth.uid(), so RLS already denied all of
--    this. These revokes remove the grant sitting underneath that denial.
revoke insert, delete, truncate, update on public.campaign_tasks        from anon;
revoke insert, delete, truncate, update on public.grant_milestones      from anon;
revoke insert, delete, truncate, update on public.nonprofit_board       from anon;
revoke insert, delete, truncate, update on public.nonprofit_invitations from anon;
revoke insert, delete, truncate, update on public.team_assignments      from anon;
revoke insert, delete, truncate, update on public.volunteer_people      from anon;

-- B. authenticated: revoke only what src/ does not use.

-- Nothing in the browser writes these two. campaign_tasks is written solely by
-- phil-staged-runtime under the service-role key; team_assignments has an API
-- module with no importers. Both pairs clear SEC-06 completely.
revoke insert, delete, truncate on public.campaign_tasks   from authenticated;
revoke insert, delete, truncate on public.team_assignments from authenticated;

-- INSERT is live (grantsApi.scaffoldWorkspace, NOFO intake). DELETE is kept
-- because the pair cannot clear while INSERT stays, and its DELETE policy is
-- correct and org-scoped. TRUNCATE goes: RLS cannot police it.
revoke truncate on public.grant_milestones from authenticated;

-- INSERT and DELETE are both live (board member add and remove, in
-- ToolkitManagementModal). Only TRUNCATE is removable.
revoke truncate on public.nonprofit_board from authenticated;

-- INSERT is live (volunteer CSV import upsert). DELETE is kept for the same
-- reason as grant_milestones: no ratchet gain, correct capability-gated policy.
revoke truncate on public.volunteer_people from authenticated;

-- DELETE is live (cancel a pending invite, PendingStaffInvites). INSERT is dead
-- in src/ and lets a client mint an invitation row directly, skipping
-- send-team-invitation's token generation, mail delivery, and its rollback that
-- voids the row when delivery fails.
revoke insert, truncate on public.nonprofit_invitations from authenticated;

-- C. Split the three FOR ALL policies into the verbs they are used for.
--    Each replacement reproduces the original predicate EXACTLY, including its
--    existing auth.uid() call shape. This migration changes which verbs a policy
--    covers, not what it evaluates; rewriting the expressions for the initplan
--    optimisation at the same time would make a behavioral diff and a
--    performance diff indistinguishable. That work belongs to the RLS initplan
--    cell.
--
--    All three are recreated TO authenticated rather than TO PUBLIC. anon's
--    result is unchanged (every predicate is false for a null uid) and
--    service_role is unaffected either way, because rolbypassrls is true for it.

-- campaign_tasks. No browser caller exists for any verb, but UPDATE is outside
-- SEC-06 and a campaign task UI is the obvious next feature, so UPDATE is kept
-- explicit rather than silently dropped along with the FOR ALL. INSERT and
-- DELETE are now denied twice over: no grant and no policy.
-- SELECT is unaffected: "Team members can view campaign tasks" already covers
-- every org member, which is strictly broader than this policy's role list.
drop policy if exists "Team members can manage campaign tasks" on public.campaign_tasks;

create policy "Team members can update campaign tasks"
  on public.campaign_tasks for update to authenticated
  using (
    campaign_id in (
      select campaigns.id from campaigns
      where campaigns.nonprofit_id in (
              select nonprofit_team.nonprofit_id from nonprofit_team
              where nonprofit_team.profile_id = auth.uid()
                and nonprofit_team.role = any (array['founder', 'executive_director', 'admin', 'development_director'])
            )
         or campaigns.nonprofit_id in (
              select nonprofits.id from nonprofits where nonprofits.owner_id = auth.uid()
            )
    )
  )
  with check (
    campaign_id in (
      select campaigns.id from campaigns
      where campaigns.nonprofit_id in (
              select nonprofit_team.nonprofit_id from nonprofit_team
              where nonprofit_team.profile_id = auth.uid()
                and nonprofit_team.role = any (array['founder', 'executive_director', 'admin', 'development_director'])
            )
         or campaigns.nonprofit_id in (
              select nonprofits.id from nonprofits where nonprofits.owner_id = auth.uid()
            )
    )
  );

-- team_assignments. Same shape as campaign_tasks: nothing live, UPDATE kept
-- explicit, INSERT and DELETE now denied by both grant and policy.
-- SELECT is unaffected: "Team members can view assignments" covers every org
-- member, which is broader than this policy's admin / owner / ED list.
drop policy if exists "Admins can manage assignments" on public.team_assignments;

create policy "Admins can update assignments"
  on public.team_assignments for update to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
        and nonprofit_team.role = any (array['admin', 'owner', 'executive_director'])
    )
  )
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
        and nonprofit_team.role = any (array['admin', 'owner', 'executive_director'])
    )
  );

-- nonprofit_board. Here all three write verbs stay reachable, because adding
-- and removing a board member is a live browser flow. The split is therefore
-- behavior-preserving by construction: three explicit policies carrying the
-- policy's own predicate, in place of one FOR ALL that carried the same
-- predicate implicitly. What it buys is that the next person to widen one verb
-- has to widen exactly one verb.
-- SELECT is unaffected: "Board readable by org members" is
-- can_access_nonprofit_id(nonprofit_id), which is is_admin() OR the same
-- membership test, so it is strictly broader than what is dropped here.
drop policy if exists "Team can manage board." on public.nonprofit_board;

create policy "Team can insert board members"
  on public.nonprofit_board for insert to authenticated
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  );

create policy "Team can update board members"
  on public.nonprofit_board for update to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  )
  with check (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  );

create policy "Team can delete board members"
  on public.nonprofit_board for delete to authenticated
  using (
    nonprofit_id in (
      select nonprofit_team.nonprofit_id from nonprofit_team
      where nonprofit_team.profile_id = (select auth.uid())
    )
  );

commit;

-- NOT changed here, on purpose, and recorded so none of it is mistaken for an
-- oversight:
--
--  * The four SEC-06 findings that survive: grant_milestones, nonprofit_board,
--    nonprofit_invitations and volunteer_people, all for `authenticated`. Each
--    is a live feature needing the verb. Closing them is a product change (move
--    the write to a definer RPC or an Edge action), not a grant change.
--  * "Anyone can view campaign tasks" style SELECT breadth is untouched
--    everywhere. This migration narrows no read.
--  * nonprofit_board's write predicate has no status test, so a nonprofit_team
--    row with status other than 'active' still passes it. Same class of gap as
--    the one the companion migration 20260803044500 fixes on public.nonprofits,
--    on a different table, and left alone here so that each fix can be reviewed
--    and reverted on its own. Worth picking up next.
--  * campaign_tasks and team_assignments keep their UPDATE grant for
--    `authenticated` despite having no caller. UPDATE is outside SEC-06 and
--    removing it would only have to be undone when the UI lands.
--
-- Expected posture movement (npm run security:posture), computed by running the
-- detectors' own SQL from scripts/audit/securityDetectors.mjs against prod with
-- the post-state encoded, not estimated:
--   SEC-01  5 -> 2   (this file drops 3 of the 5 FOR ALL policies remaining
--                     after 20260803033000; the survivors are "Admins have full
--                     control" on nonprofits and "Admins have god-mode on
--                     profiles")
--   SEC-06 12 -> 4   (8 of the 12 pairs clear; the 4 named above do not)
-- Against the committed baseline of SEC-01 6 and SEC-06 18, applying
-- 20260803033000 and then this file lands on SEC-01 2, SEC-06 4.
-- Run with --update-baseline AFTER applying, never before. The ratchet may only
-- fall, and it must reflect the database rather than the intention.
--
-- Post-apply verification (run all nine):
--   1. As a signed-in member of an org, board management still works end to end
--      in the dashboard toolkit modal: add a board member, edit one, delete one.
--      All three must succeed. This is the single most likely thing to break if
--      this migration is wrong.
--   2. As a signed-in team manager, cancel a pending invite from Team ->
--      Directory. It must succeed (nonprofit_invitations DELETE retained).
--   3. Send a NEW invitation from TeamInviteModal. It must succeed: it goes
--      through the send-team-invitation Edge function, not PostgREST.
--   4. Accept an invitation through /onboarding?token=. It must succeed: the
--      accept_team_invitation definer RPC consults neither caller grants nor
--      RLS. Confirm the nonprofit_team row appears and the invitation flips to
--      'accepted'.
--   5. Upload a NOFO in the grants portfolio. grant_milestones rows must be
--      created (INSERT retained), and the workspace must scaffold.
--   6. Import volunteers from a CSV. Rows must land in volunteer_people
--      (INSERT retained via upsert).
--   7. As a signed-in non-admin user, from the browser client, confirm the
--      removals: insert into campaign_tasks, insert into team_assignments, and
--      insert into nonprofit_invitations must each fail with
--      42501 permission denied.
--   8. Confirm no read regressed: campaign tasks, team assignments, board,
--      invitations, milestones and volunteers all still list in their
--      workspaces.
--   9. Re-run the grant probe and confirm the intended end state:
--        select table_name, grantee,
--               string_agg(privilege_type, ', ' order by privilege_type)
--        from information_schema.role_table_grants
--        where table_schema='public'
--          and table_name in ('campaign_tasks','grant_milestones',
--                             'nonprofit_board','nonprofit_invitations',
--                             'team_assignments','volunteer_people')
--          and grantee in ('anon','authenticated')
--        group by table_name, grantee order by table_name, grantee;
--      -> anon holds only REFERENCES, SELECT, TRIGGER on all six.
--         authenticated holds REFERENCES, SELECT, TRIGGER, UPDATE on
--         campaign_tasks and team_assignments; the same plus INSERT on
--         grant_milestones and volunteer_people, plus DELETE on those two as
--         well; the same plus INSERT and DELETE on nonprofit_board; and the same
--         plus DELETE on nonprofit_invitations. No TRUNCATE anywhere for either
--         browser role.
