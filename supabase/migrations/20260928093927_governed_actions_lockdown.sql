-- 20260928093927_governed_actions_lockdown.sql
--
-- Allocated by: npm run migrations:new -- governed_actions_lockdown
--
-- ============================================================================
-- governed_actions: written by edge functions on the service role only, and
-- its lifecycle enforced for every role
-- ============================================================================
-- RED TIER. An RLS and grant change on the governance record. It needs
-- Dishant's review before it is applied to production. Read the dispatcher
-- note below before applying: it names one edge change that should land first.
--
-- WHY
--   public.governed_actions is the record of what a person or agent proposed,
--   who approved it, and what executed. Read on production 2026-09-28
--   (.claude/plans/2026-09-28-governed-actions-lockdown/schema-attestation.md):
--   authenticated holds SELECT, INSERT and UPDATE; anon holds nothing. The
--   INSERT and UPDATE policies admit any nonprofit_team row whose status is
--   null, active or approved, with no role floor, and the UPDATE policy has no
--   WITH CHECK. So any team member could insert a row that already reads
--   executed with any receipt_hash, or stamp approved_by on a pending row with
--   their own id. The table carries no role, owner_id or user_type column, so
--   SEC-06 cannot see it. Wave S write-back (connector writes through
--   approvals) will be built on this table, so it becomes server-written only
--   first.
--
--   The only writer today is the outbox dispatcher's donor acknowledgment
--   (supabase/functions/outbox-dispatcher/lib/reactions.ts, lib/store.ts and
--   _shared/jurisdiction/packs/governedActionRecord.ts). It writes with the
--   service role, which holds BYPASSRLS. No code under src/ or api/ reads or
--   writes the table. Production holds 0 rows.
--
-- WHAT
--   1. Grants. anon: everything revoked (it held nothing; re-asserted).
--      authenticated: everything revoked, then SELECT granted back, so it ends
--      holding SELECT only. service_role and ci_gate are untouched.
--   2. Policies dropped by their live names:
--        governed_actions_insert  INSERT to authenticated, WITH CHECK team row
--                                 with status null, active or approved
--        governed_actions_update  UPDATE to authenticated, USING the same, no
--                                 WITH CHECK
--      There was no DELETE policy (live read: three policies, none for
--      DELETE). governed_actions_select (SELECT to authenticated, same
--      predicate) is recreated under the same name, narrowed to
--      nt.status = 'active'. The status check on nonprofit_team allows only
--      pending, active and inactive, so the 'approved' branch matched nothing,
--      and the null branch matched no live row (11 active, 35 pending, 0 null).
--      The narrowed predicate relies on no helper: it reads nonprofit_team
--      directly, authenticated holds no INSERT on nonprofit_team, and a member
--      cannot activate their own row (can_manage_nonprofit_team_member refuses
--      a target equal to auth.uid()). The migration fails unless exactly this
--      one policy remains afterwards, so a normalized _norm copy or a dashboard
--      policy cannot keep the old access alive beside the new one.
--   3. public.governed_actions_lifecycle_guard(), fired BEFORE INSERT OR UPDATE
--      by trg_governed_actions_lifecycle, for every role. Triggers do not honour
--      BYPASSRLS, and service_role neither owns the table nor may disable its
--      triggers, so these rules bind the edge functions too. Every refusal is
--      SQLSTATE 23514 (check_violation) with the rule in the message.
--        Birth (INSERT): status is proposed, simulated, policy_blocked,
--          pending_approval or approved; executed_at and receipt_hash are null.
--        Identity: id, nonprofit_id, idempotency_key, principal_type,
--          principal_id and created_at never change. tenant_id is generated
--          always from nonprofit_id, so it is frozen with it; Postgres already
--          refuses a direct write to it, and a BEFORE trigger reads NULL for a
--          stored generated column, so the guard never compares it.
--        Status: only the transitions in the table below.
--        Approval: approved_by and approved_at never change once set, not even
--          to null.
--        The action: action_verb, parameters, execution_rail and approval_tier
--          never change once the row is approved (approved_at set, or status
--          approved or later) or closed. What was approved is what executes.
--        Execution: entering executed requires executed_at and receipt_hash.
--          Outside that one transition neither ever changes, so both stay null
--          until the row executes and are frozen from then on. Once executed,
--          the other receipt inputs (remote_reference_id, policy_jurisdiction,
--          policy_evaluation) are frozen too, so the stored hash keeps
--          describing the row.
--      Still writable on any row: conversation_id (its foreign key is ON
--      DELETE SET NULL, and deleting a Phil conversation must keep working),
--      remote_acknowledgement, simulated_effect, rejection_reason,
--      source_system, source_record_id, deleted_at, and updated_at (stamped by
--      set_governed_actions_updated_at).
--   4. A table comment saying who writes the table and why.
--
-- TRANSITIONS (old -> new; same-status updates are not transitions)
--   proposed          -> simulated, policy_blocked, pending_approval,
--                        approved, rejected, cancelled
--   simulated         -> policy_blocked, pending_approval, approved,
--                        rejected, cancelled
--   policy_blocked    -> simulated, pending_approval, approved, rejected,
--                        cancelled
--   pending_approval  -> policy_blocked, approved, rejected, cancelled
--   approved          -> executing, executed, failed, cancelled
--   executing         -> executed, failed
--   executed, failed, rejected, cancelled: terminal, no transition out.
--   Derived from governed_actions_status_check (the ten values) read in
--   protocol order: proposal, simulation, policy check, approval, execution.
--   Nothing returns to proposed. An approved action that must not run is
--   cancelled (or fails) and a new proposal is recorded.
--   governed_actions_approval_stamped still requires approved_by and
--   approved_at for approved, executing and executed on the human tiers.
--
-- THE DISPATCHER, AND WHY ITS PATH STAYS LEGAL
--   reactions.ts builds the row on the autonomous_green tier and inserts it
--   with ON CONFLICT (nonprofit_id, idempotency_key) DO NOTHING, as approved
--   (policy passes) or policy_blocked (held). Both are legal birth states with
--   no stamps. A held row is never updated. A sent confirmation updates
--   approved -> executed with remote_reference_id, remote_acknowledgement,
--   executed_at, receipt_hash and updated_at: a legal transition that sets
--   both required stamps. The test replays that exact sequence.
--
--   Two RETRY paths change from silent to loud. Each needs the reaction to
--   run again after its first attempt reached the database, and production
--   has never recorded a row, so neither has occurred:
--     a. The execute stamp committed but the reaction did not record success
--        (lost response, killed worker, failed ledger write). The retry sends
--        the confirmation again and re-stamps executed -> executed with a new
--        executed_at and receipt_hash. Today that overwrites the first receipt;
--        now it is refused.
--     b. A held row whose hold notice failed to post, retried after the packs
--        stop blocking. The retry sends and stamps policy_blocked -> executed,
--        leaving a row that reads executed with policy_evaluation.blocked =
--        true. Now it is refused.
--   In both the email leaves before the refusal, so the event retries, sending
--   again each time, until it dead-letters at 8 attempts. The fix is in the
--   reaction, not here: read the stored row's status after the upsert and send
--   only when it is approved. It is written out in the attestation's Findings
--   and should land before this is applied.
--
-- WHAT THIS DOES NOT COVER
--   - A service-role writer can still insert a row born approved on the
--     autonomous tier and walk it to executed. The guard makes that walk
--     legal-only; who may start it is the edge function's job.
--   - Self-approval, and a second approver for dual_control_red: the table
--     holds one approved_by. Wave S decides both.
--   - approved_by references auth.users ON DELETE SET NULL. Deleting the
--     account of anyone who approved an action is now refused, because that
--     cascade would erase the approver. That is deliberate and is a Finding.
--   - Deleting an organization with governed actions was already refused by
--     trg_governed_actions_no_delete; unchanged.
--   - The table owner and a superuser can still disable triggers.
--
-- ROLLBACK
--   drop trigger trg_governed_actions_lifecycle on public.governed_actions;
--   drop function public.governed_actions_lifecycle_guard();
--   grant insert, update on public.governed_actions to authenticated;
--   then recreate governed_actions_insert, governed_actions_update and
--   governed_actions_select exactly as 20260906040000 wrote them.
--
-- Proven on an isolated PostgreSQL by supabase/tests/governedActionsLockdown.test.sql.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Grants: browser roles read, and only authenticated, and only SELECT
-- ---------------------------------------------------------------------------
revoke all on table public.governed_actions from public;
revoke all on table public.governed_actions from anon;
revoke all on table public.governed_actions from authenticated;
grant select on table public.governed_actions to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Policies: the member write policies go; one read policy stays
-- ---------------------------------------------------------------------------
drop policy if exists governed_actions_insert on public.governed_actions;
drop policy if exists governed_actions_update on public.governed_actions;
drop policy if exists governed_actions_select on public.governed_actions;

create policy governed_actions_select on public.governed_actions
  as permissive
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.nonprofit_team nt
      where nt.nonprofit_id = governed_actions.nonprofit_id
        and nt.profile_id = (select auth.uid())
        and nt.status = 'active'
    )
  );

comment on policy governed_actions_select on public.governed_actions is
  'Active members of the organization read its governed actions. Browser roles cannot write them; edge functions write them on the service role (20260928093927).';

-- ---------------------------------------------------------------------------
-- 3. The lifecycle guard
-- ---------------------------------------------------------------------------
create or replace function public.governed_actions_lifecycle_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_allowed text[];
begin
  if tg_op = 'INSERT' then
    if new.status not in ('proposed', 'simulated', 'policy_blocked', 'pending_approval', 'approved') then
      raise exception 'governed_actions: an action is recorded before it runs, so it cannot start as %', new.status
        using errcode = 'check_violation',
              hint = 'Insert it as proposed, simulated, policy_blocked, pending_approval or approved, then move it with an update.';
    end if;
    if new.executed_at is not null or new.receipt_hash is not null then
      raise exception 'governed_actions: executed_at and receipt_hash are written by the execution stamp, never at insert'
        using errcode = 'check_violation';
    end if;
    return new;
  end if;

  -- Identity. tenant_id is generated from nonprofit_id and reads NULL here.
  if new.id is distinct from old.id
     or new.nonprofit_id is distinct from old.nonprofit_id
     or new.idempotency_key is distinct from old.idempotency_key
     or new.principal_type is distinct from old.principal_type
     or new.principal_id is distinct from old.principal_id
     or new.created_at is distinct from old.created_at then
    raise exception 'governed_actions: id, nonprofit_id, idempotency_key, principal and created_at never change (action %)', old.id
      using errcode = 'check_violation';
  end if;

  -- Status transitions.
  if new.status is distinct from old.status then
    v_allowed := case old.status
      when 'proposed' then array['simulated', 'policy_blocked', 'pending_approval', 'approved', 'rejected', 'cancelled']
      when 'simulated' then array['policy_blocked', 'pending_approval', 'approved', 'rejected', 'cancelled']
      when 'policy_blocked' then array['simulated', 'pending_approval', 'approved', 'rejected', 'cancelled']
      when 'pending_approval' then array['policy_blocked', 'approved', 'rejected', 'cancelled']
      when 'approved' then array['executing', 'executed', 'failed', 'cancelled']
      when 'executing' then array['executed', 'failed']
      else array[]::text[]
    end;
    if not (new.status = any (v_allowed)) then
      raise exception 'governed_actions: % to % is not a legal transition (action %)', old.status, new.status, old.id
        using errcode = 'check_violation',
              hint = 'executed, failed, rejected and cancelled are terminal. Record a new proposal instead of reopening one.';
    end if;
  end if;

  -- The approval stamp is written once.
  if old.approved_by is not null and new.approved_by is distinct from old.approved_by then
    raise exception 'governed_actions: approved_by never changes once set (action %)', old.id
      using errcode = 'check_violation',
            hint = 'Deleting the account of someone who approved an action is refused for the same reason.';
  end if;
  if old.approved_at is not null and new.approved_at is distinct from old.approved_at then
    raise exception 'governed_actions: approved_at never changes once set (action %)', old.id
      using errcode = 'check_violation';
  end if;

  -- What was approved is what executes.
  if (old.approved_at is not null
      or old.status in ('approved', 'executing', 'executed', 'failed', 'rejected', 'cancelled'))
     and (new.action_verb is distinct from old.action_verb
          or new.parameters is distinct from old.parameters
          or new.execution_rail is distinct from old.execution_rail
          or new.approval_tier is distinct from old.approval_tier) then
    raise exception 'governed_actions: the action (verb, parameters, rail, tier) is frozen once approved or closed (action %)', old.id
      using errcode = 'check_violation';
  end if;

  -- The execution stamp: set exactly once, by the transition into executed.
  if new.status = 'executed' and old.status is distinct from 'executed' then
    if new.executed_at is null or new.receipt_hash is null then
      raise exception 'governed_actions: entering executed requires executed_at and receipt_hash (action %)', old.id
        using errcode = 'check_violation';
    end if;
  elsif new.executed_at is distinct from old.executed_at
     or new.receipt_hash is distinct from old.receipt_hash then
    raise exception 'governed_actions: executed_at and receipt_hash are written once, by the transition into executed (action %)', old.id
      using errcode = 'check_violation',
            hint = 'An executed action is not stamped twice. If it ran again, that is a second action with its own idempotency key.';
  end if;

  if old.status = 'executed'
     and (new.remote_reference_id is distinct from old.remote_reference_id
          or new.policy_jurisdiction is distinct from old.policy_jurisdiction
          or new.policy_evaluation is distinct from old.policy_evaluation) then
    raise exception 'governed_actions: the receipt inputs (remote_reference_id, policy) are frozen once executed (action %)', old.id
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

comment on function public.governed_actions_lifecycle_guard() is
  'Lifecycle of a governed action, for every role including service_role: born before execution, legal status transitions only, terminal statuses final, approval and execution stamps written once, identity and the approved action frozen (20260928093927).';

revoke all on function public.governed_actions_lifecycle_guard() from public, anon, authenticated, service_role;

drop trigger if exists trg_governed_actions_lifecycle on public.governed_actions;
create trigger trg_governed_actions_lifecycle
  before insert or update on public.governed_actions
  for each row execute function public.governed_actions_lifecycle_guard();

-- ---------------------------------------------------------------------------
-- 4. Say who writes it
-- ---------------------------------------------------------------------------
comment on table public.governed_actions is
  'Durable record of governed actions: proposal, policy evaluation, approval, rail execution and receipt. Written only by edge functions on the service role; browser roles hold SELECT, scoped to active members of the organization (20260928093927). A record its own subjects can write proves nothing about who approved what or what ran, so no member policy writes it, and governed_actions_lifecycle_guard enforces the lifecycle for every role.';

-- ---------------------------------------------------------------------------
-- 5. Post-conditions: refuse to commit a partial lockdown
-- ---------------------------------------------------------------------------
do $$
declare
  v_policies text;
begin
  select string_agg(polname || ':' || polcmd::text, ',' order by polname)
    into v_policies
    from pg_policy
   where polrelid = 'public.governed_actions'::regclass;
  if v_policies is distinct from 'governed_actions_select:r' then
    raise exception 'governed_actions lockdown: expected only governed_actions_select, found %',
      coalesce(v_policies, 'no policy');
  end if;

  if has_table_privilege('anon', 'public.governed_actions', 'select, insert, update, delete, truncate, references, trigger')
     or has_table_privilege('authenticated', 'public.governed_actions', 'insert, update, delete, truncate, references, trigger')
     or not has_table_privilege('authenticated', 'public.governed_actions', 'select') then
    raise exception 'governed_actions lockdown: anon must hold nothing and authenticated only SELECT';
  end if;

  if not exists (
    select 1 from pg_trigger
     where tgrelid = 'public.governed_actions'::regclass
       and tgname = 'trg_governed_actions_lifecycle'
       and tgenabled = 'O'
  ) then
    raise exception 'governed_actions lockdown: trg_governed_actions_lifecycle is missing or disabled';
  end if;
end $$;

commit;
