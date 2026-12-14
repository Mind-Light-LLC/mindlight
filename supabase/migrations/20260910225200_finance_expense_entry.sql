BEGIN;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='financial_transactions' AND column_name='currency')
    OR to_regprocedure('_internal.finance_allocation_currency_is_current(jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Manual expense entry requires the finance record and allocation currency migrations.' USING ERRCODE='55000';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.record_finance_expense(p_nonprofit_id text,p_request_id uuid,p_expense jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_actor uuid; v_field text; v_amount numeric; v_scale integer; v_date date;
  v_currency text; v_payee text; v_function text; v_fund text; v_category text; v_receipt text; v_memo text;
  v_program_id uuid; v_vendor_id uuid; v_allocation_id uuid; v_external_id text;
  v_row public.financial_transactions; v_allocation public.grant_allocations; v_grant public.nonprofit_grants;
  v_vendor public.vendors; v_spent numeric; v_count bigint; v_ambiguous boolean; v_check jsonb;
BEGIN
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  IF public.user_has_capability(p_nonprofit_id,'feature:financial_command_center') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Financial command center access is required for this organization.' USING ERRCODE='42501';
  END IF;
  IF p_request_id IS NULL OR jsonb_typeof(p_expense) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'A request id and expense object are required.' USING ERRCODE='22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_object_keys(p_expense) k WHERE k<>ALL(ARRAY[
    'expense_date','amount','currency','payee','function_type','fund_type','program_id','vendor_id','allocation_id','category','receipt_url','memo'
  ])) THEN
    RAISE EXCEPTION 'Expense input contains unsupported fields.' USING ERRCODE='22023';
  END IF;
  FOREACH v_field IN ARRAY ARRAY['expense_date','amount','currency','payee','function_type','fund_type'] LOOP
    IF jsonb_typeof(p_expense->v_field) IS DISTINCT FROM 'string' OR nullif(btrim(p_expense->>v_field),'') IS NULL THEN
      RAISE EXCEPTION 'Expense % must be a nonempty string.',v_field USING ERRCODE='22023';
    END IF;
  END LOOP;
  FOREACH v_field IN ARRAY ARRAY['program_id','vendor_id','allocation_id','category','receipt_url','memo'] LOOP
    IF p_expense ? v_field AND jsonb_typeof(p_expense->v_field) NOT IN ('string','null') THEN
      RAISE EXCEPTION 'Expense % must be a string or null.',v_field USING ERRCODE='22023';
    END IF;
  END LOOP;
  IF length(p_expense->>'amount')>32 OR p_expense->>'amount' !~ '^(0|[1-9][0-9]*)(\.[0-9]{1,2})?$'
    OR p_expense->>'expense_date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
    RAISE EXCEPTION 'Use a positive decimal amount with at most two fraction digits and a calendar date.' USING ERRCODE='22023';
  END IF;
  v_amount:=(p_expense->>'amount')::numeric;
  v_currency:=p_expense->>'currency';
  v_scale:=_internal.finance_currency_scale(v_currency);
  IF v_amount<=0 OR v_amount>9999999999.99 OR v_scale IS NULL
    OR v_amount*power(10::numeric,v_scale)<>trunc(v_amount*power(10::numeric,v_scale)) THEN
    RAISE EXCEPTION 'Amount must fit the recorded currency and numeric(12,2) storage exactly.' USING ERRCODE='22023';
  END IF;
  BEGIN
    v_date:=(p_expense->>'expense_date')::date;
    v_program_id:=nullif(p_expense->>'program_id','')::uuid;
    v_vendor_id:=nullif(p_expense->>'vendor_id','')::uuid;
    v_allocation_id:=nullif(p_expense->>'allocation_id','')::uuid;
  EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow THEN
    RAISE EXCEPTION 'Expense date or record identifier is invalid.' USING ERRCODE='22023';
  END;
  v_payee:=btrim(p_expense->>'payee'); v_function:=p_expense->>'function_type'; v_fund:=p_expense->>'fund_type';
  v_category:=nullif(btrim(p_expense->>'category'),''); v_receipt:=nullif(btrim(p_expense->>'receipt_url'),''); v_memo:=nullif(btrim(p_expense->>'memo'),'');
  IF length(v_payee)>255 OR length(v_category)>120 OR length(v_receipt)>4000 OR length(v_memo)>4000
    OR v_function NOT IN ('program','management','fundraising')
    OR v_fund NOT IN ('unrestricted','temporarily_restricted','permanently_restricted')
    OR (v_function='program' AND v_program_id IS NULL) THEN
    RAISE EXCEPTION 'Choose valid accounting dimensions and bounded payee, category, receipt and memo values.' USING ERRCODE='22023';
  END IF;
  v_external_id:='manual-expense:'||p_request_id::text;
  PERFORM pg_advisory_xact_lock(hashtextextended('finance-manual-expense:'||jsonb_build_array(p_nonprofit_id,p_request_id)::text,0));
  SELECT * INTO v_row FROM public.financial_transactions
    WHERE nonprofit_id=p_nonprofit_id AND source='manual' AND external_id=v_external_id FOR UPDATE;
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  IF public.user_has_capability(p_nonprofit_id,'feature:financial_command_center') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Financial command center access is required for this organization.' USING ERRCODE='42501';
  END IF;
  IF FOUND THEN
    IF v_row.transaction_type IS DISTINCT FROM 'expense' OR v_row.external_type IS DISTINCT FROM 'manual_expense'
      OR v_row.amount IS DISTINCT FROM -v_amount OR v_row.currency IS DISTINCT FROM v_currency OR v_row.transaction_date IS DISTINCT FROM v_date
      OR v_row.vendor_name IS DISTINCT FROM v_payee OR v_row.vendor_id IS DISTINCT FROM v_vendor_id::text
      OR v_row.function_type IS DISTINCT FROM v_function OR v_row.fund_type IS DISTINCT FROM v_fund
      OR v_row.program_id IS DISTINCT FROM v_program_id OR v_row.allocation_id IS DISTINCT FROM v_allocation_id
      OR v_row.category IS DISTINCT FROM v_category OR v_row.receipt_url IS DISTINCT FROM v_receipt OR v_row.memo IS DISTINCT FROM v_memo THEN
      RAISE EXCEPTION 'This request id already records different expense details. Reload the existing entry.' USING ERRCODE='23505';
    END IF;
    RETURN jsonb_build_object('transaction',to_jsonb(v_row)||jsonb_build_object('amount',v_row.amount::text),'duplicate',true);
  END IF;
  IF v_fund<>'unrestricted' AND v_allocation_id IS NULL THEN
    RAISE EXCEPTION 'A restricted expense requires a selected, current allocation.' USING ERRCODE='23514',DETAIL='needs_review: allocation_required';
  END IF;
  IF v_allocation_id IS NOT NULL THEN
    SELECT * INTO v_allocation FROM public.grant_allocations WHERE id=v_allocation_id AND nonprofit_id=p_nonprofit_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Allocation was not found in this organization.' USING ERRCODE='23514',DETAIL='needs_review: allocation_scope';
    END IF;
    IF v_allocation.status NOT IN ('approved','active') OR v_allocation.approved_by IS NULL OR v_allocation.approved_at IS NULL
      OR _internal.finance_allocation_currency_is_current(to_jsonb(v_allocation)) IS DISTINCT FROM true
      OR v_allocation.currency IS DISTINCT FROM v_currency OR v_allocation.program_id IS DISTINCT FROM v_program_id
      OR v_allocation.allocated_amount<=0 OR v_allocation.allocated_amount::text IN ('NaN','Infinity','-Infinity')
      OR v_allocation.allocated_amount*power(10::numeric,v_scale)<>trunc(v_allocation.allocated_amount*power(10::numeric,v_scale))
      OR nullif(btrim(v_allocation.restriction_basis),'') IS NULL
      OR v_allocation.time_window_start IS NULL OR v_allocation.time_window_end IS NULL
      OR v_date<v_allocation.time_window_start OR v_date>v_allocation.time_window_end THEN
      RAISE EXCEPTION 'Allocation approval, denomination, program or date evidence needs review.' USING ERRCODE='23514',DETAIL='needs_review: allocation_evidence';
    END IF;
    IF v_category IS NULL
      OR (nullif(btrim(v_allocation.cost_category),'') IS NULL AND coalesce(cardinality(v_allocation.cost_categories),0)=0)
      OR (nullif(btrim(v_allocation.cost_category),'') IS NOT NULL AND v_category<>v_allocation.cost_category)
      OR (cardinality(v_allocation.cost_categories)>0 AND v_category<>ALL(v_allocation.cost_categories))
      OR EXISTS (SELECT 1 FROM unnest(v_allocation.cost_categories) c WHERE nullif(btrim(c),'') IS NULL) THEN
      RAISE EXCEPTION 'Expense category is outside the recorded allocation bounds or those bounds are incomplete.' USING ERRCODE='23514',DETAIL='needs_review: allocation_category';
    END IF;
    SELECT * INTO v_grant FROM public.nonprofit_grants WHERE id=v_allocation.grant_id AND nonprofit_id=p_nonprofit_id FOR SHARE;
    IF NOT FOUND OR v_grant.status IS NULL OR v_grant.status NOT IN ('awarded','reporting')
      OR (v_grant.project_period_start IS NOT NULL AND v_date<v_grant.project_period_start)
      OR (v_grant.project_period_end IS NOT NULL AND v_date>v_grant.project_period_end)
      OR (v_grant.allowed_cost_categories IS NOT NULL AND v_category<>ALL(v_grant.allowed_cost_categories))
      OR EXISTS (SELECT 1 FROM unnest(v_grant.allowed_cost_categories) c WHERE nullif(btrim(c),'') IS NULL) THEN
      RAISE EXCEPTION 'Grant organization, award status or explicit date/category bounds need review.' USING ERRCODE='23514',DETAIL='needs_review: grant_scope';
    END IF;
  END IF;
  IF v_program_id IS NOT NULL THEN
    PERFORM 1 FROM public.nonprofit_programs WHERE id=v_program_id AND nonprofit_id=p_nonprofit_id AND status='active' FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Select an active program in this organization.' USING ERRCODE='23514',DETAIL='needs_review: program_scope';
    END IF;
  END IF;
  IF v_vendor_id IS NOT NULL THEN
    SELECT * INTO v_vendor FROM public.vendors WHERE id=v_vendor_id AND nonprofit_id=p_nonprofit_id AND is_active IS TRUE FOR SHARE;
    IF NOT FOUND OR v_vendor.name IS DISTINCT FROM v_payee THEN
      RAISE EXCEPTION 'Select a current active vendor and its recorded name in this organization.' USING ERRCODE='23514';
    END IF;
  END IF;
  IF v_allocation_id IS NOT NULL THEN
    PERFORM 1 FROM public.financial_transactions WHERE allocation_id=v_allocation_id FOR SHARE;
    SELECT count(*),coalesce(sum(-amount),0),coalesce(bool_or(
      nonprofit_id IS DISTINCT FROM p_nonprofit_id OR currency IS DISTINCT FROM v_currency OR transaction_type IS DISTINCT FROM 'expense'
      OR amount>=0 OR amount::text IN ('NaN','Infinity','-Infinity') OR program_id IS DISTINCT FROM v_program_id OR grant_id IS DISTINCT FROM v_grant.id
      OR transaction_date<v_allocation.time_window_start OR transaction_date>v_allocation.time_window_end
    ),false) INTO v_count,v_spent,v_ambiguous FROM public.financial_transactions WHERE allocation_id=v_allocation_id;
    IF v_ambiguous OR v_spent+v_amount>v_allocation.allocated_amount THEN
      RAISE EXCEPTION 'The allocation has incomplete or conflicting linked spending, or this expense exceeds its remaining recorded bound.'
        USING ERRCODE='23514',DETAIL='needs_review: local_recorded_allocation_spend';
    END IF;
    v_check:=jsonb_build_object('state','matched_at_entry','basis','local_recorded_linked_expenses',
      'allocation_id',v_allocation.id,'grant_id',v_grant.id,'scope_hash',v_allocation.currency_evidence->>'scope_hash',
      'allocation_updated_at',v_allocation.updated_at,'currency',v_currency,'allocation_amount_major',v_allocation.allocated_amount::text,
      'previously_recorded_major',v_spent::text,'proposed_major',v_amount::text,'remaining_after_major',(v_allocation.allocated_amount-v_spent-v_amount)::text,
      'linked_record_count',v_count);
  ELSE
    v_check:=jsonb_build_object('state','unallocated','basis','recorded_unreconciled');
  END IF;
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  IF public.user_has_capability(p_nonprofit_id,'feature:financial_command_center') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Financial command center access is required for this organization.' USING ERRCODE='42501';
  END IF;
  INSERT INTO public.financial_transactions (
    nonprofit_id,source,external_id,external_type,transaction_type,transaction_date,amount,currency,description,
    category,vendor_name,vendor_id,fund_type,function_type,program_id,allocation_id,grant_id,receipt_url,memo,
    status,allowability_status,reconciliation_meta,raw_data
  ) VALUES (
    p_nonprofit_id,'manual',v_external_id,'manual_expense','expense',v_date,-v_amount,v_currency,v_payee,
    v_category,v_payee,v_vendor_id::text,v_fund,v_function,v_program_id,v_allocation_id,v_grant.id,v_receipt,v_memo,
    'pending','needs_review',jsonb_build_object('manual_expense',jsonb_build_object('version',1,'actor_id',v_actor,
      'recorded_at',clock_timestamp(),'basis','recorded_unreconciled','allocation_check',v_check)),
    jsonb_build_object('manual_expense_input',p_expense,'request_id',p_request_id)
  ) RETURNING * INTO v_row;
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  IF public.user_has_capability(p_nonprofit_id,'feature:financial_command_center') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Financial command center access is required for this organization.' USING ERRCODE='42501';
  END IF;
  RETURN jsonb_build_object('transaction',to_jsonb(v_row)||jsonb_build_object('amount',v_row.amount::text),'duplicate',false);
END $$;

REVOKE ALL ON FUNCTION public.record_finance_expense(text,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.record_finance_expense(text,uuid,jsonb) TO authenticated;
COMMENT ON FUNCTION public.record_finance_expense(text,uuid,jsonb) IS 'Human manual expense entry. Exact signed major units, current allocation bounds and operational period guards; recording remains pending and needs_review, not approval or verified grant allowability.';

COMMIT;
