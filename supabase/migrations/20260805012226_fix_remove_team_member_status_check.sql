-- 20260805012226_fix_remove_team_member_status_check.sql
--
-- Allocated by: npm run migrations:new -- fix_remove_team_member_status_check
--
-- remove_nonprofit_team_member IS BROKEN IN PRODUCTION. EVERY CALL RAISES 23514.
--
-- Introspected on prod 2026-08-04, by object:
--
--   pg_get_functiondef(public.remove_nonprofit_team_member(text, uuid, text)):
--     update public.nonprofit_team set status = 'removed' where id = v_target.id;
--
--   nonprofit_team_status_check:
--     CHECK (status = ANY (ARRAY['pending'::text, 'active'::text, 'inactive'::text]))
--
-- 'removed' is not in the permitted set, so the UPDATE always violates the
-- constraint and the function always throws. Proven behaviourally in two
-- rolled-back transactions rather than reasoned from the definitions:
--
--   update public.nonprofit_team set status = 'removed' where id = (...);
--     ERROR: new row for relation "nonprofit_team" violates check constraint
--            "nonprofit_team_status_check"
--   update public.nonprofit_team set status = 'inactive' where id = (...);
--     accepted, reads back 'inactive'
--
-- The function is correctly GUARDED (it refuses a null auth.uid(), delegates
-- authority to can_manage_nonprofit_team_member, and refuses to remove the last
-- active admin), so this is a correctness bug and not a security one. Nobody can
-- remove a team member today; they get an opaque constraint error.
--
-- WHY 'inactive' RATHER THAN WIDENING THE CONSTRAINT.
--
-- Both options make the call succeed and both deny the member, because every
-- membership gate in this system matches status = 'active' only. They differ in
-- what they mean to the next reader and to the UI, so the choice was made on
-- evidence rather than taste:
--
--   1. Nothing expects the string 'removed' for a team member. It appears
--      nowhere in src/, supabase/functions/, api/ or mobile/ in connection with
--      nonprofit_team. The only status: 'removed' in the repo is on a DIFFERENT
--      table, team_assignments (src/api/domains/teamAssignments.ts:73).
--   2. The RPC has no TypeScript call sites at all. The only references to it in
--      the repo are inside its own defining migration, so no client is reading a
--      return value or a status string and expecting that word.
--   3. 'inactive' is already the established vocabulary for exactly this act.
--      src/features/team/internal/components/directory/EmployeeCardModal.tsx:53
--      toggles a member between 'active' and 'inactive', and
--      directory/StaffTable.tsx:281 renders status as "green = active, amber =
--      inactive". A fourth value would render as neither.
--   4. src/api/domains/team.ts already documents the closed set and the reason it
--      is closed: it names nonprofit_team_status_check as permitting ('pending',
--      'active', 'inactive') and states that "every membership gate matches
--      status = 'active' only, so 'pending' and 'inactive' deny identically".
--      Widening the constraint would silently invalidate a comment a previous
--      author wrote as a load-bearing statement about the schema.
--   5. Widening adds a fourth state that no gate, no UI and no generated type
--      knows about, and leaves two different strings both meaning "denied". That
--      is the kind of near-synonym that produces a bug later, when someone
--      filters on status <> 'inactive' and misses the removed rows.
--   6. Nothing is lost by keeping the word out of the column, because the EVENT
--      is already recorded as an event: this function writes an audit_logs row
--      with action = 'nonprofit.team.member_removed', and its return value is
--      still jsonb_build_object('removed', true, ...). The audit trail carries
--      the intent, the column carries the state the rest of the system can read.
--      That split is the right one and it is what makes 'inactive' lossless here.
--
-- Live data agrees that nothing depends on a fourth value: all 9 nonprofit_team
-- rows currently read 'active', and no row anywhere holds 'removed', because the
-- constraint has never permitted one to be written.
--
-- SECOND CHANGE, in the audit row. proposed_data asserted 'status', 'removed',
-- which would have been a false record of what the UPDATE actually wrote even if
-- the write had succeeded. It now states 'inactive', so the audit row and the
-- table agree.
--
-- ORDERING HAZARD, AND WHY A SECOND FILE IS ALSO EDITED IN THIS CELL.
--
-- The function is defined by supabase/migrations/20260805090000_claim_nonprofit_
-- and_team_removal.sql. That timestamp is 09:00 on 2026-08-05 and this one is
-- 01:22 on 2026-08-05, so this migration sorts BEFORE the file that defines the
-- function. npm run migrations:new allocates from the current time and walks
-- forward, so it cannot hand out a stamp later than a future-dated file, and
-- hand-naming a migration is banned.
--
-- That matters more than a replay-ordering nicety, because 20260805090000 is
-- applied to prod BY OBJECT but is absent from supabase_migrations.schema_
-- migrations (checked: 0 rows). Anything that later walks the NOT APPLIED list
-- and applies it would re-run its create or replace and reinstate 'removed' on
-- the live database, undoing this fix with no error and no output.
--
-- So the defining file is corrected in the same cell, and this migration repairs
-- the function that is live right now. Every order converges on 'inactive': this
-- file then that one, that one then this file, or either alone.
--
-- ROLLBACK. Restores the exact function introspected on prod 2026-08-04, which is
-- the broken one, so this is a rollback of record rather than a thing to want:
-- re-apply supabase/migrations/20260805090000_claim_nonprofit_and_team_removal.sql
-- as it stood at commit 756f3596, or equivalently re-run the body below with
-- 'removed' in place of 'inactive' on both the UPDATE and the proposed_data.
--
-- POST-APPLY CHECKS: at the foot of this file.

begin;

create or replace function public.remove_nonprofit_team_member(
  p_nonprofit_id text,
  p_profile_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := auth.uid();
  v_target record;
  v_remaining int;
begin
  if v_uid is null then
    raise exception 'remove_nonprofit_team_member: not signed in' using errcode = '28000';
  end if;

  -- Reuses the SAME authority check the INSERT policy uses, so add and remove
  -- can never drift apart. It already refuses self-targeting and enforces the
  -- role tier, and it treats nonprofits.owner_id as authority.
  if not public.can_manage_nonprofit_team_member(p_nonprofit_id, p_profile_id, null) then
    raise exception 'remove_nonprofit_team_member: not permitted' using errcode = '42501';
  end if;

  select t.id, t.role, t.status into v_target
  from public.nonprofit_team t
  where t.nonprofit_id = p_nonprofit_id and t.profile_id = p_profile_id;

  if v_target.id is null then
    raise exception 'remove_nonprofit_team_member: not a member of this organisation'
      using errcode = 'P0002';
  end if;

  -- Never strip an organisation of its last active admin. An org nobody can
  -- administer is unrecoverable without platform intervention.
  select count(*) into v_remaining
  from public.nonprofit_team t
  where t.nonprofit_id = p_nonprofit_id
    and t.status = 'active'
    and t.role = 'admin'
    and t.profile_id <> p_profile_id;

  if v_target.role = 'admin' and v_target.status = 'active' and v_remaining = 0 then
    raise exception 'remove_nonprofit_team_member: this is the last admin; promote someone else first'
      using errcode = '42501';
  end if;

  -- Deactivate rather than delete: the audit trail must still be able to name
  -- who this was, and a hard delete would orphan every row that references them.
  --
  -- 'inactive', not 'removed'. nonprofit_team_status_check permits exactly
  -- ('pending', 'active', 'inactive'), so 'removed' raised 23514 on every call.
  -- The removal is recorded as an EVENT in the audit row below; the column holds
  -- the STATE that every membership gate in the system already understands.
  update public.nonprofit_team
     set status = 'inactive'
   where id = v_target.id;

  insert into public.audit_logs (
    user_id, nonprofit_id, action, status, original_data, proposed_data, metadata
  )
  values (
    v_uid, p_nonprofit_id, 'nonprofit.team.member_removed', 'completed',
    jsonb_build_object('profile_id', p_profile_id, 'role', v_target.role, 'status', v_target.status),
    jsonb_build_object('profile_id', p_profile_id, 'role', v_target.role, 'status', 'inactive'),
    jsonb_build_object('reason', p_reason)
  );

  return jsonb_build_object('removed', true, 'profile_id', p_profile_id);
end;
$$;

comment on function public.remove_nonprofit_team_member(text, uuid, text) is
  'Deactivate a team member by setting status to inactive, which is what nonprofit_team_status_check permits; the removal itself is recorded as a nonprofit.team.member_removed audit event. Reuses can_manage_nonprofit_team_member so add and remove authority cannot drift. Refuses to remove the last active admin.';

-- Unchanged from the defining migration, restated because create or replace does
-- not touch privileges and this file should be sufficient on its own.
revoke all on function public.remove_nonprofit_team_member(text, uuid, text) from public, anon;
grant execute on function public.remove_nonprofit_team_member(text, uuid, text) to authenticated;

commit;

-- ---------------------------------------------------------------------------
-- POST-APPLY CHECKS. Run against prod after applying.
--
-- 1. The live body no longer writes the impossible value. Expect writes_inactive
--    true and writes_removed_status false.
--
--    select pg_get_functiondef(p.oid) like '%set status = ''inactive''%' as writes_inactive,
--           pg_get_functiondef(p.oid) like '%set status = ''removed''%'  as writes_removed_status
--      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--     where n.nspname = 'public' and p.proname = 'remove_nonprofit_team_member';
--
-- 2. The constraint is untouched. Expect the original three-value CHECK.
--
--    select pg_get_constraintdef(con.oid)
--      from pg_constraint con join pg_class c on c.oid = con.conrelid
--      join pg_namespace n on n.oid = c.relnamespace
--     where n.nspname = 'public' and c.relname = 'nonprofit_team'
--       and con.conname = 'nonprofit_team_status_check';
--
-- 3. Authority is unchanged. Expect anon absent and authenticated present.
--
--    select grantee, privilege_type from information_schema.role_routine_grants
--     where routine_schema = 'public'
--       and routine_name = 'remove_nonprofit_team_member';
--
-- 4. Behavioural, in a transaction you ROLL BACK: the write the function performs
--    is now accepted where it previously raised 23514.
--
--    begin;
--      update public.nonprofit_team set status = 'inactive'
--       where id = (select id from public.nonprofit_team order by id limit 1);
--      select status from public.nonprofit_team order by id limit 1;  -- inactive
--    rollback;
-- ---------------------------------------------------------------------------
