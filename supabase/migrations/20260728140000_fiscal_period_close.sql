-- Slice 2 of the Financial Statement Engine: period close.
--
-- Plan: .claude/plans/2026-07-28-financial-statement-engine (spec.md, Slice 2).
-- Risk tier RED (financial data + RLS + definer RPCs).
--
-- WHY
-- A financial statement is only reproducible if the period it covers cannot
-- move underneath it. Slice 1 created fiscal_periods.status but nothing
-- enforced it: a resync could silently rewrite a prior year, and last year's
-- comparative column would move without anyone noticing. This migration makes
-- the status mean something.
--
-- draft -> closed -> locked, with a deliberate reopen path back from closed.
-- The rules are mirrored in supabase/functions/_shared/finance/periodTransitions.ts
-- so the sync path and the UI refuse for the same reasons, in the same words.
-- This file is the enforcement point; that module is the explanation.
--
-- The load-bearing rule: a period whose trial balance does not balance CANNOT
-- be closed. Closing is what licenses a statement to be derived, so closing an
-- unbalanced period would bless figures that do not add up.
--
-- Unclassified accounts are deliberately NOT a blocker. They degrade the
-- functional expense split, which the engine already reports as a gap, and
-- refusing to close over them would leave an org unable to close at all.
--
-- ADDITIVE. Idempotent. No destructive alter. Does not touch public.nonprofits.

begin;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. Reopen trail. Kept on the period row rather than in a new audit table:
--    one reopen is the interesting event, and it belongs next to the status
--    it explains.
-- ────────────────────────────────────────────────────────────────────────────

alter table public.fiscal_periods
  add column if not exists reopened_at timestamptz,
  add column if not exists reopened_by uuid references auth.users(id) on delete set null,
  add column if not exists reopened_reason text;

comment on column public.fiscal_periods.reopened_reason is
  'Why a closed period was reopened. Required by reopen_fiscal_period(); a reopen '
  'with no stated reason is the thing an auditor asks about.';

-- ────────────────────────────────────────────────────────────────────────────
-- 2. Mutability helper.
--    SECURITY DEFINER so the trigger can read the parent period regardless of
--    the caller's RLS view. It returns a boolean about a row the caller already
--    identified, so it leaks nothing they could not already infer.
-- ────────────────────────────────────────────────────────────────────────────

create or replace function public.fiscal_period_is_mutable(p_period_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select fp.status = 'draft' from public.fiscal_periods fp where fp.id = p_period_id),
    -- No such period: let the foreign key raise the real error rather than
    -- masking it with a confusing "period is closed".
    true
  );
$$;

revoke all on function public.fiscal_period_is_mutable(uuid) from public;
revoke all on function public.fiscal_period_is_mutable(uuid) from anon;
grant execute on function public.fiscal_period_is_mutable(uuid) to authenticated;
grant execute on function public.fiscal_period_is_mutable(uuid) to service_role;

-- ────────────────────────────────────────────────────────────────────────────
-- 3. Trial balance lines are immutable once their period leaves draft.
--    Applies to the service role too: the sync adapters bypass RLS, so a
--    policy alone would not stop a resync from rewriting a closed year.
-- ────────────────────────────────────────────────────────────────────────────

create or replace function public.guard_closed_period_lines()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period_id uuid;
begin
  v_period_id := case when tg_op = 'DELETE' then old.period_id else new.period_id end;

  if not public.fiscal_period_is_mutable(v_period_id) then
    raise exception
      'Fiscal period % is closed or locked; its trial balance cannot be changed. Reopen the period first.',
      v_period_id
      using errcode = 'check_violation';
  end if;

  -- A line cannot be moved INTO a non-draft period either.
  if tg_op = 'UPDATE' and new.period_id is distinct from old.period_id then
    if not public.fiscal_period_is_mutable(old.period_id) then
      raise exception
        'Fiscal period % is closed or locked; lines cannot be moved out of it.', old.period_id
        using errcode = 'check_violation';
    end if;
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists guard_trial_balance_lines_closed on public.trial_balance_lines;
create trigger guard_trial_balance_lines_closed
  before insert or update or delete on public.trial_balance_lines
  for each row execute function public.guard_closed_period_lines();

-- ────────────────────────────────────────────────────────────────────────────
-- 4. The period row itself: a locked period is frozen, and the dates of a
--    non-draft period cannot be redefined under the figures.
-- ────────────────────────────────────────────────────────────────────────────

create or replace function public.guard_fiscal_period_transition()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'locked' and new.status = 'locked' then
    if new.period_start is distinct from old.period_start
       or new.period_end is distinct from old.period_end
       or new.nonprofit_id is distinct from old.nonprofit_id then
      raise exception 'Fiscal period % is locked and cannot be edited.', old.id
        using errcode = 'check_violation';
    end if;
  end if;

  -- Unlocking is not an ordinary update. It goes through a platform admin.
  if old.status = 'locked' and new.status <> 'locked' then
    if not _internal.is_platform_admin() then
      raise exception
        'Fiscal period % is locked. Only a platform administrator can unlock it.', old.id
        using errcode = 'insufficient_privilege';
    end if;
  end if;

  -- The period a set of figures covers cannot be redefined once closed.
  if old.status <> 'draft'
     and (new.period_start is distinct from old.period_start
          or new.period_end is distinct from old.period_end) then
    raise exception
      'Fiscal period % is %; its date range cannot be changed while it holds closed figures.',
      old.id, old.status
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_fiscal_periods_transition on public.fiscal_periods;
create trigger guard_fiscal_periods_transition
  before update on public.fiscal_periods
  for each row execute function public.guard_fiscal_period_transition();

-- ────────────────────────────────────────────────────────────────────────────
-- 5. close_fiscal_period: the only sanctioned way from draft to closed.
--    Definer so it can write the row, with an explicit capability gate first.
-- ────────────────────────────────────────────────────────────────────────────

create or replace function public.close_fiscal_period(p_period_id uuid)
returns public.fiscal_periods
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.fiscal_periods;
  v_lines  bigint;
  v_debit  numeric(18,2);
  v_credit numeric(18,2);
begin
  select * into v_period from public.fiscal_periods where id = p_period_id;
  if not found then
    raise exception 'Fiscal period % does not exist.', p_period_id using errcode = 'no_data_found';
  end if;

  -- Capability gate BEFORE anything else, so a caller without it learns nothing
  -- about the period.
  if not public.user_has_capability(v_period.nonprofit_id, 'feature:financial_command_center') then
    raise exception 'You do not have permission to close periods for this organisation.'
      using errcode = 'insufficient_privilege';
  end if;

  if v_period.status = 'closed' then
    raise exception 'This period is already closed.' using errcode = 'check_violation';
  end if;
  if v_period.status = 'locked' then
    raise exception
      'This period is locked. Unlocking it is a deliberate act, not part of closing.'
      using errcode = 'check_violation';
  end if;

  select count(*), coalesce(sum(debit), 0), coalesce(sum(credit), 0)
    into v_lines, v_debit, v_credit
  from public.trial_balance_lines
  where period_id = p_period_id and deleted_at is null;

  if v_lines = 0 then
    raise exception
      'This period holds no trial balance yet, so there is nothing to close. Sync it from your accounting system first.'
      using errcode = 'check_violation';
  end if;

  -- The load-bearing rule. Tolerance is half a cent: float rounding is not a
  -- real break, anything larger is.
  if abs(v_debit - v_credit) >= 0.005 then
    raise exception
      'This period does not balance: debits % against credits %, a difference of %. Closing it would freeze figures that do not add up.',
      v_debit, v_credit, abs(v_debit - v_credit)
      using errcode = 'check_violation';
  end if;

  update public.fiscal_periods
     set status = 'closed', closed_at = timezone('utc', now()), closed_by = auth.uid()
   where id = p_period_id
   returning * into v_period;

  return v_period;
end;
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 6. reopen_fiscal_period / lock_fiscal_period
-- ────────────────────────────────────────────────────────────────────────────

create or replace function public.reopen_fiscal_period(p_period_id uuid, p_reason text)
returns public.fiscal_periods
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.fiscal_periods;
begin
  select * into v_period from public.fiscal_periods where id = p_period_id;
  if not found then
    raise exception 'Fiscal period % does not exist.', p_period_id using errcode = 'no_data_found';
  end if;

  if not public.user_has_capability(v_period.nonprofit_id, 'feature:financial_command_center') then
    raise exception 'You do not have permission to reopen periods for this organisation.'
      using errcode = 'insufficient_privilege';
  end if;

  if v_period.status = 'draft' then
    raise exception 'This period is already open.' using errcode = 'check_violation';
  end if;
  if v_period.status = 'locked' and not _internal.is_platform_admin() then
    raise exception
      'This period is locked, which usually means it has been audited or filed. Reopening it needs a platform administrator.'
      using errcode = 'insufficient_privilege';
  end if;

  -- A reopen with no stated reason is exactly what an auditor asks about.
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'Give a reason for reopening this period.' using errcode = 'check_violation';
  end if;

  update public.fiscal_periods
     set status = 'draft',
         closed_at = null,
         closed_by = null,
         reopened_at = timezone('utc', now()),
         reopened_by = auth.uid(),
         reopened_reason = btrim(p_reason)
   where id = p_period_id
   returning * into v_period;

  return v_period;
end;
$$;

create or replace function public.lock_fiscal_period(p_period_id uuid)
returns public.fiscal_periods
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.fiscal_periods;
begin
  select * into v_period from public.fiscal_periods where id = p_period_id;
  if not found then
    raise exception 'Fiscal period % does not exist.', p_period_id using errcode = 'no_data_found';
  end if;

  if not public.user_has_capability(v_period.nonprofit_id, 'feature:financial_command_center') then
    raise exception 'You do not have permission to lock periods for this organisation.'
      using errcode = 'insufficient_privilege';
  end if;

  if v_period.status = 'draft' then
    raise exception 'Close this period before locking it.' using errcode = 'check_violation';
  end if;
  if v_period.status = 'locked' then
    raise exception 'This period is already locked.' using errcode = 'check_violation';
  end if;

  update public.fiscal_periods set status = 'locked' where id = p_period_id
   returning * into v_period;

  return v_period;
end;
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 7. Grants. No anon on any of these: they mutate org accounting state.
-- ────────────────────────────────────────────────────────────────────────────

revoke all on function public.close_fiscal_period(uuid) from public, anon;
revoke all on function public.reopen_fiscal_period(uuid, text) from public, anon;
revoke all on function public.lock_fiscal_period(uuid) from public, anon;

grant execute on function public.close_fiscal_period(uuid) to authenticated, service_role;
grant execute on function public.reopen_fiscal_period(uuid, text) to authenticated, service_role;
grant execute on function public.lock_fiscal_period(uuid) to authenticated, service_role;

commit;
