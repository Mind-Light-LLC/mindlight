-- 20260731185500_prevent_nonprofit_ownership_theft.sql
-- SECURITY (HIGH): stop an organization admin seizing ownership of the org
-- from its owner by writing public.nonprofits.owner_id.
--
-- PROPOSED. NOT APPLIED. Human-gated (ESCALATE-class: authority column).
-- APPLIED TO PRODUCTION. The line above was true when written and is kept for
-- history. Confirmed 2026-08-03 by ledger (version 20260731185500) and BY
-- OBJECT, which is the stronger proof:
--   * pg_get_triggerdef(tr_enforce_nonprofit_owner_column) reads BEFORE INSERT
--     OR DELETE OR UPDATE ON public.nonprofits FOR EACH ROW. Nothing but this
--     migration creates that trigger.
--   * pg_get_functiondef(public.enforce_nonprofit_owner_column) matches the body
--     below statement for statement, all three 42501 messages included. The live
--     copy has the inline comments stripped, so it was applied from a condensed
--     form of this file rather than from the file verbatim.
-- 2026-08-03 is the confirmation date. The ledger has no applied-at column, so
-- the date this was actually applied is not recoverable from it.
--
-- NOTE, because this is the guard most likely to be mistaken for a fix it is not:
-- its INSERT branch raises only when new.owner_id is distinct from the actor, so
-- creating an org owned by YOURSELF is permitted by design. Closing that is
-- 20260803033000_close_authority_table_grants.sql, which as of 2026-08-03 is
-- still correctly labelled NOT APPLIED: authenticated holds INSERT and DELETE on
-- public.nonprofits, and has_column_privilege on owner_id for UPDATE is true.
--
-- The hole. The live UPDATE policy is:
--
--   "Nonprofit owners and admins can update their org"  FOR UPDATE  TO public
--     USING / WITH CHECK (
--       owner_id = (select auth.uid())
--       OR id IN (select nonprofit_id from nonprofit_admins
--                 where user_id = (select auth.uid()))
--     )
--
-- Both sides test the row, neither restricts the COLUMNS, and
-- has_column_privilege('authenticated','nonprofits','owner_id','UPDATE') is
-- true. So a member of nonprofit_admins can issue
--
--   update nonprofits set owner_id = auth.uid() where id = '<their org>';
--
-- The WITH CHECK still passes, because they are still an admin of that org.
-- The org now belongs to them. That is not merely a label: it is tier 0 in
-- can_manage_nonprofit_team_member, which grants actor_tier := 0 to anyone
-- matching nonprofits.owner_id and lets them manage every team member below
-- them, including the person who used to own the organization.
--
-- Why no policy can fix this. A WITH CHECK expression sees only NEW. To say
-- "you may not change owner_id" you must compare NEW to OLD, and RLS has no
-- access to OLD in a WITH CHECK. The USING clause sees OLD but cannot see the
-- proposed value. Column-level REVOKE would work but is too blunt: the owner
-- and the service-role transfer paths legitimately write the column. A
-- BEFORE trigger is the only mechanism that can compare the two, so this
-- mirrors the shape of enforce_profile_authority_columns.
--
-- The lesson from 20260701011111, applied. That migration guarded UPDATE only
-- and left INSERT and DELETE open, which is what 20260731184000 had to clean
-- up. So this guard covers every verb that can reach owner_id, and the verbs
-- were checked against the live grants rather than assumed:
--
--   * UPDATE  - reachable. The policy above, plus "Owners can update their own
--               intake data", plus the FOR ALL policy below.
--   * INSERT  - reachable. "Owners can manage their own nonprofit" is polcmd
--               '*' (FOR ALL) TO PUBLIC with WITH CHECK
--               (owner_id = (select auth.uid())), and authenticated holds the
--               INSERT grant. Creating your own org is legitimate; creating one
--               owned by somebody else is not.
--   * DELETE  - reachable. Same FOR ALL policy, USING (owner_id = auth.uid()),
--               and authenticated holds DELETE. RLS already limits this to the
--               owner, so the profiles-style delete-then-reinsert escalation
--               does NOT work here: a non-owner admin cannot delete the row in
--               the first place. The guard re-asserts it anyway, so that a
--               future loosening of that policy cannot silently reopen the
--               seizure path through a different verb.
--
-- Composition with the two known-hostile triggers on this table. Verified live:
--   prevent_mass_delete_nonprofits  AFTER DELETE ... FOR EACH STATEMENT
--   tr_audit_nonprofits             AFTER INSERT OR DELETE OR UPDATE ... FOR EACH ROW
--   tr_public_map_items_nonprofits  AFTER INSERT OR UPDATE OF <cols> ... FOR EACH ROW
-- All three are AFTER. This guard is BEFORE, so it runs first and never
-- competes with them for ordering; a rejection aborts the statement before any
-- AFTER trigger fires, so no audit row is written for a write that never
-- happened. prevent_mass_delete only raises above 10 deleted rows and reads the
-- `deleted_rows` transition table, which a BEFORE ROW trigger does not disturb.
--
-- The documented disable/enable workaround in .claude/rules/supabase.md is NOT
-- used here, and must not be: it exists for migrations that perform DML on
-- public.nonprofits. This migration performs none. It creates a function and a
-- trigger and touches not one row, so there is nothing for prevent_mass_delete
-- or tr_audit_nonprofits to block. Disabling them would only widen the window.
--
-- ---------------------------------------------------------------------------
-- Verified on the live database (project zdcbqrqriawuutsbambd) 2026-07-31:
--   1. The UPDATE policy is unchanged and still column-unrestricted, with the
--      nonprofit_admins subquery in BOTH USING and WITH CHECK.
--   2. has_column_privilege('authenticated','public.nonprofits','owner_id',
--      'UPDATE') = true. Also true for pending_owner_id.
--   3. has_table_privilege for INSERT and DELETE on public.nonprofits is true
--      for BOTH authenticated and anon.
--   4. "Owners can manage their own nonprofit" really is polcmd='*' TO PUBLIC.
--      (anon cannot use it in practice: auth.uid() is null, and
--      owner_id = null is null, not true. The grants are still over-broad.)
--   5. nonprofits.owner_id is uuid, nonprofits.id is text.
--   6. can_manage_nonprofit_team_member still assigns actor_tier := 0 purely
--      from `n.owner_id = auth.uid()`, confirming the impact.
--   7. No database function promotes pending_owner_id into owner_id: scanning
--      every function body in public and _internal for owner_id assignment
--      returns only can_manage_nonprofit_team_member,
--      can_manage_nonprofit_team_role and the three update_nonprofit_* stats
--      triggers, none of which write owner_id.
--
-- Could this lock out a legitimate flow? No. Every writer was checked:
--   * The browser never writes owner_id. Grepping src/ and api/ for owner_id
--     returns reads, type declarations and one staged local object
--     (createAccountStaging.ts), and there is no from('nonprofits').insert or
--     .update carrying it. Ordinary org-profile edits (name, logo, mission)
--     leave owner_id untouched, so the guard is inert for them.
--   * create-managed-user (Edge) sets owner_id at creation and again on update.
--     It runs with the service-role key, so auth.uid() is null -> allowed.
--   * account-erasure/erasureStore.ts transfers ownership with
--     update({ owner_id: newOwnerId, pending_owner_id: null }). Service role,
--     auth.uid() null -> allowed. The explicit auth.role() = 'service_role'
--     branch below is belt and braces in case that ever runs with a caller JWT.
--   * A genuine owner handing the org to someone else is explicitly permitted:
--     the guard tests the PRE-EXISTING owner, so old.owner_id = auth.uid()
--     passes and the transfer succeeds.
--   * Platform admins are unaffected.
--   * The three stats triggers (update_nonprofit_donation_stats,
--     update_nonprofit_active_campaigns, update_nonprofit_staff_tier) update
--     other columns, so owner_id is not distinct from itself and they pass.
--
-- Adjacent hole found while verifying, NOT fixed here (separate change, so as
-- not to bundle unrelated DDL): the same UPDATE policy filters nonprofit_admins
-- by user_id only, with no status test. A row whose status is 'revoked',
-- 'pending' or anything else still grants full UPDATE over the organization.
-- All 4 live nonprofit_admins rows are currently status='active', so nothing is
-- exploiting it today, and adding the filter is safe whenever it is picked up.
-- ---------------------------------------------------------------------------

begin;

create or replace function public.enforce_nonprofit_owner_column()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  actor uuid := auth.uid();
  privileged boolean;
begin
  -- Privileged callers, in order:
  --   * service_role, migrations, postgres, cron, and every Edge function
  --     using the service-role key: these have no auth.uid();
  --   * belt and braces, an Edge function that forwards a caller JWT while
  --     acting with service-role authority still reads as service_role here;
  --   * platform admins, who may move ownership as part of support work.
  -- is_admin() returns NULL when the caller has no profile row, and NULL is
  -- not true, so an unknown caller falls through to the checks. Fail closed.
  privileged := actor is null
                or coalesce(auth.role(), '') = 'service_role'
                or coalesce(public.is_admin(), false);

  if privileged then
    -- Never fold these into one CASE expression. PL/pgSQL passes every branch
    -- of a CASE to the executor as a parameter, so it would read both OLD and
    -- NEW, and one of them is unassigned on any given operation ("record old
    -- is not assigned yet"). Branch on TG_OP with IF and touch only the record
    -- that exists.
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- Creating your own organization is fine. Creating one already owned by
    -- somebody else is not.
    if new.owner_id is not null and new.owner_id is distinct from actor then
      raise exception
        'Not authorized to create an organization owned by another user'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- The authority column. Everything else on the row is left to RLS.
    if new.owner_id is distinct from old.owner_id then
      -- Only the CURRENT owner may hand the organization over. An org admin
      -- listed in nonprofit_admins passes the RLS policy but fails here.
      if old.owner_id is distinct from actor then
        raise exception
          'Only the current owner or a platform admin may change organization ownership'
          using errcode = '42501';
      end if;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    -- Re-assert what RLS already says, so that a future loosening of the
    -- FOR ALL policy cannot reopen seizure through delete-then-reinsert.
    if old.owner_id is distinct from actor then
      raise exception
        'Only the owner or a platform admin may delete an organization'
        using errcode = '42501';
    end if;
    return old;
  end if;

  return new;
end;
$$;

drop trigger if exists tr_enforce_nonprofit_owner_column on public.nonprofits;
create trigger tr_enforce_nonprofit_owner_column
  before insert or update or delete on public.nonprofits
  for each row
  execute function public.enforce_nonprofit_owner_column();

commit;

-- Post-apply verification:
--   1. as a nonprofit_admins member who is NOT the owner:
--        update nonprofits set owner_id = auth.uid() where id = '<org>';
--      -> 42501, and select owner_id confirms it is unchanged
--   2. the same admin can still edit the org normally:
--        update nonprofits set description = 'x' where id = '<org>';   -- OK
--   3. as the current owner, transferring ownership still works:
--        update nonprofits set owner_id = '<other user>' where id = '<org>'; -- OK
--   4. a platform admin can still reassign ownership
--   5. create-managed-user still provisions an org with its owner set
--   6. account-erasure still transfers ownership away from an erased user
--   7. the audit trail is intact: a permitted owner_id change still writes an
--      audit_logs row via tr_audit_nonprofits
