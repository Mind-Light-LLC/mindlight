-- Protect local reporting snapshots; external books remain independently managed.
BEGIN;

CREATE OR REPLACE FUNCTION public.guard_finance_reporting_records()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  prior jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  current_row jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  prior_start date;
  prior_end date;
  current_start date;
  current_end date;
  period record;
BEGIN
  IF TG_TABLE_NAME = 'financial_transactions' THEN
    prior_start := (prior->>'transaction_date')::date;
    prior_end := prior_start;
    current_start := (current_row->>'transaction_date')::date;
    current_end := current_start;
  ELSIF TG_TABLE_NAME = 'payroll_allocations' THEN
    prior_start := (prior->>'period_start')::date;
    prior_end := (prior->>'period_end')::date;
    current_start := (current_row->>'period_start')::date;
    current_end := (current_row->>'period_end')::date;
  ELSE
    RAISE EXCEPTION 'Unsupported reporting-period guard table';
  END IF;

  FOR period IN
    SELECT fp.id, fp.status, fp.period_start, fp.period_end
    FROM public.fiscal_periods fp
    WHERE fp.deleted_at IS NULL AND (
      (fp.nonprofit_id = prior->>'nonprofit_id'
        AND fp.period_start <= prior_end AND fp.period_end >= prior_start)
      OR (fp.nonprofit_id = current_row->>'nonprofit_id'
        AND fp.period_start <= current_end AND fp.period_end >= current_start)
    )
    ORDER BY fp.id FOR SHARE
  LOOP
    IF period.status <> 'draft' THEN
      RAISE EXCEPTION 'Reporting period % (% to %) is %; reopen it before changing its records.',
        period.id, period.period_start, period.period_end, period.status
        USING ERRCODE = 'check_violation';
    END IF;
  END LOOP;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_closed_period_lines()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  prior_period uuid := CASE WHEN TG_OP <> 'INSERT' THEN OLD.period_id END;
  current_period uuid := CASE WHEN TG_OP <> 'DELETE' THEN NEW.period_id END;
  period record;
BEGIN
  FOR period IN
    SELECT fp.id, fp.status FROM public.fiscal_periods fp
    WHERE fp.id IN (prior_period, current_period)
    ORDER BY fp.id FOR SHARE
  LOOP
    IF period.status <> 'draft' THEN
      RAISE EXCEPTION 'Fiscal period % is closed or locked; reopen it before changing its trial balance.',
        period.id USING ERRCODE = 'check_violation';
    END IF;
  END LOOP;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_finance_period_scope()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' THEN
      RAISE EXCEPTION 'New reporting periods must start as drafts and close through the close action.'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'A closed or locked reporting period cannot be deleted.'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSIF NEW.nonprofit_id IS DISTINCT FROM OLD.nonprofit_id
    OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
    OR (OLD.status <> 'draft' AND (
      NEW.period_start IS DISTINCT FROM OLD.period_start
      OR NEW.period_end IS DISTINCT FROM OLD.period_end
      OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
    )) THEN
    RAISE EXCEPTION 'A reporting period cannot change organization or discard its closed scope.'
      USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF auth.uid() IS NULL OR NOT public.user_has_capability(OLD.nonprofit_id, 'feature:financial_command_center') THEN
      RAISE EXCEPTION 'Reporting period status changes require an authorized human.'
        USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.deleted_at IS NOT NULL OR NEW.deleted_at IS NOT NULL THEN
      RAISE EXCEPTION 'A deleted reporting period cannot change status.'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.status = 'draft' AND (
      NEW.reopened_by IS DISTINCT FROM auth.uid()
      OR NEW.reopened_at IS DISTINCT FROM timezone('utc', now())
      OR coalesce(btrim(NEW.reopened_reason), '') = ''
    ) THEN
      RAISE EXCEPTION 'Reopen this period through the authorized action and record a reason.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_finance_reporting_records() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.guard_finance_period_scope() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.guard_closed_period_lines() FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS guard_financial_transactions_period ON public.financial_transactions;
CREATE TRIGGER guard_financial_transactions_period
  BEFORE INSERT OR UPDATE OR DELETE ON public.financial_transactions
  FOR EACH ROW EXECUTE FUNCTION public.guard_finance_reporting_records();
DROP TRIGGER IF EXISTS guard_payroll_allocations_period ON public.payroll_allocations;
CREATE TRIGGER guard_payroll_allocations_period
  BEFORE INSERT OR UPDATE OR DELETE ON public.payroll_allocations
  FOR EACH ROW EXECUTE FUNCTION public.guard_finance_reporting_records();
DROP TRIGGER IF EXISTS guard_trial_balance_lines_closed ON public.trial_balance_lines;
CREATE TRIGGER guard_trial_balance_lines_closed
  BEFORE INSERT OR UPDATE OR DELETE ON public.trial_balance_lines
  FOR EACH ROW EXECUTE FUNCTION public.guard_closed_period_lines();
DROP TRIGGER IF EXISTS guard_finance_period_scope ON public.fiscal_periods;
CREATE TRIGGER guard_finance_period_scope
  BEFORE INSERT OR UPDATE OR DELETE ON public.fiscal_periods
  FOR EACH ROW EXECUTE FUNCTION public.guard_finance_period_scope();

CREATE OR REPLACE FUNCTION public.close_fiscal_period(p_period_id uuid)
 RETURNS fiscal_periods
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_period public.fiscal_periods;
  v_lines  bigint;
  v_debit  numeric(18,2);
  v_credit numeric(18,2);
begin
  select * into v_period from public.fiscal_periods where id = p_period_id for update;
  if not found then
    raise exception 'Fiscal period % does not exist.', p_period_id using errcode = 'no_data_found';
  end if;

  if not public.user_has_capability(v_period.nonprofit_id, 'feature:financial_command_center') then
    raise exception 'You do not have permission to close periods for this organisation.'
      using errcode = 'insufficient_privilege';
  end if;

  if v_period.status = 'closed' then
    raise exception 'This period is already closed.' using errcode = 'check_violation';
  end if;
  if v_period.status = 'locked' then
    raise exception 'This period is locked. Unlocking it is a deliberate act, not part of closing.'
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

  if abs(v_debit - v_credit) >= 0.005 then
    raise exception
      'This period does not balance: debits % against credits %, a difference of %. Closing it would freeze figures that do not add up.',
      v_debit, v_credit, abs(v_debit - v_credit) using errcode = 'check_violation';
  end if;

  update public.fiscal_periods
     set status = 'closed', closed_at = timezone('utc', now()), closed_by = auth.uid()
   where id = p_period_id
   returning * into v_period;

  return v_period;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reopen_fiscal_period(p_period_id uuid, p_reason text)
 RETURNS fiscal_periods
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_period public.fiscal_periods;
begin
  select * into v_period from public.fiscal_periods where id = p_period_id for update;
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

  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'Give a reason for reopening this period.' using errcode = 'check_violation';
  end if;

  update public.fiscal_periods
     set status = 'draft', closed_at = null, closed_by = null,
         reopened_at = timezone('utc', now()), reopened_by = auth.uid(),
         reopened_reason = btrim(p_reason)
   where id = p_period_id
   returning * into v_period;

  return v_period;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.lock_fiscal_period(p_period_id uuid)
 RETURNS fiscal_periods
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_period public.fiscal_periods;
begin
  select * into v_period from public.fiscal_periods where id = p_period_id for update;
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
$function$
;

COMMIT;
