-- Fold public.nonprofit_grants into public.nonprofit_grant_applications so a
-- workspace keeps one canonical grant record across discovery, application,
-- award, allocations, funder reporting, and reminder scans.

ALTER TABLE public.nonprofit_grant_applications
  ADD COLUMN IF NOT EXISTS funder_name text,
  ADD COLUMN IF NOT EXISTS grant_name text,
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS deadline timestamp with time zone,
  ADD COLUMN IF NOT EXISTS focus_area text,
  ADD COLUMN IF NOT EXISTS content text,
  ADD COLUMN IF NOT EXISTS extracted_data jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS folder_id uuid REFERENCES public.nonprofit_knowledge_folders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS project_period_start date,
  ADD COLUMN IF NOT EXISTS project_period_end date,
  ADD COLUMN IF NOT EXISTS allowed_cost_categories text[],
  ADD COLUMN IF NOT EXISTS reporting_requirements jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS restriction_type text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'nonprofit_grant_applications_restriction_type_check'
  ) THEN
    ALTER TABLE public.nonprofit_grant_applications
      ADD CONSTRAINT nonprofit_grant_applications_restriction_type_check
      CHECK (
        restriction_type IS NULL
        OR restriction_type IN ('unrestricted', 'temporarily_restricted', 'permanently_restricted')
      );
  END IF;
END
$$;

DO $fold$
BEGIN
  -- 1. Copy fields from linked nonprofit_grants rows onto their parent application.
  UPDATE public.nonprofit_grant_applications AS app
  SET
    funder_name = COALESCE(NULLIF(BTRIM(app.funder_name), ''), NULLIF(BTRIM(g.funder_name), '')),
    grant_name = COALESCE(NULLIF(BTRIM(app.grant_name), ''), NULLIF(BTRIM(g.grant_name), ''), NULLIF(BTRIM(g.title), '')),
    title = COALESCE(NULLIF(BTRIM(app.title), ''), NULLIF(BTRIM(g.title), ''), NULLIF(BTRIM(g.grant_name), '')),
    deadline = COALESCE(app.deadline, g.deadline),
    focus_area = COALESCE(NULLIF(BTRIM(app.focus_area), ''), NULLIF(BTRIM(g.focus_area), '')),
    content = COALESCE(app.content, g.content),
    extracted_data = CASE
      WHEN app.extracted_data IS NULL OR app.extracted_data = '{}'::jsonb THEN COALESCE(g.extracted_data, '{}'::jsonb)
      ELSE app.extracted_data
    END,
    folder_id = COALESCE(app.folder_id, g.folder_id),
    program_id = COALESCE(app.program_id, g.program_id),
    project_period_start = COALESCE(app.project_period_start, g.project_period_start),
    project_period_end = COALESCE(app.project_period_end, g.project_period_end),
    allowed_cost_categories = COALESCE(app.allowed_cost_categories, g.allowed_cost_categories),
    reporting_requirements = CASE
      WHEN app.reporting_requirements IS NULL OR app.reporting_requirements = '[]'::jsonb THEN COALESCE(g.reporting_requirements, '[]'::jsonb)
      ELSE app.reporting_requirements
    END,
    amount_requested = COALESCE(app.amount_requested, g.amount_requested),
    amount_awarded = CASE
      WHEN g.status = 'awarded' THEN COALESCE(app.amount_awarded, g.amount_requested)
      ELSE app.amount_awarded
    END
  FROM public.nonprofit_grants AS g
  WHERE g.grant_application_id = app.id
    AND g.nonprofit_id = app.nonprofit_id;

  -- 2. Insert any standalone nonprofit_grants rows into nonprofit_grant_applications
  --    preserving g.id so existing grant_allocations / financial_transactions links hold.
  INSERT INTO public.nonprofit_grant_applications (
    id,
    nonprofit_id,
    status,
    funder_name,
    grant_name,
    title,
    deadline,
    focus_area,
    content,
    notes,
    extracted_data,
    folder_id,
    program_id,
    project_period_start,
    project_period_end,
    allowed_cost_categories,
    reporting_requirements,
    amount_requested,
    amount_awarded,
    created_at,
    updated_at
  )
  SELECT
    g.id,
    g.nonprofit_id,
    COALESCE(NULLIF(BTRIM(g.status), ''), 'discovered'),
    g.funder_name,
    COALESCE(NULLIF(BTRIM(g.grant_name), ''), NULLIF(BTRIM(g.title), '')),
    COALESCE(NULLIF(BTRIM(g.title), ''), NULLIF(BTRIM(g.grant_name), '')),
    g.deadline,
    g.focus_area,
    g.content,
    g.notes,
    COALESCE(g.extracted_data, '{}'::jsonb),
    g.folder_id,
    g.program_id,
    g.project_period_start,
    g.project_period_end,
    g.allowed_cost_categories,
    COALESCE(g.reporting_requirements, '[]'::jsonb),
    g.amount_requested,
    CASE WHEN g.status = 'awarded' THEN g.amount_requested ELSE NULL END,
    COALESCE(g.created_at, NOW()),
    COALESCE(g.updated_at, NOW())
  FROM public.nonprofit_grants AS g
  WHERE g.grant_application_id IS NULL
    AND g.nonprofit_id IS NOT NULL
  ON CONFLICT (id) DO NOTHING;

  UPDATE public.nonprofit_grants AS g
  SET grant_application_id = g.id
  WHERE g.grant_application_id IS NULL
    AND EXISTS (SELECT 1 FROM public.nonprofit_grant_applications AS app WHERE app.id = g.id);

  -- 3. Backfill funder_name, title, grant_name, and deadline from linked grant_opportunities.
  UPDATE public.nonprofit_grant_applications AS app
  SET
    funder_name = COALESCE(NULLIF(BTRIM(app.funder_name), ''), NULLIF(BTRIM(o.funder_name), '')),
    title = COALESCE(NULLIF(BTRIM(app.title), ''), NULLIF(BTRIM(o.title), '')),
    grant_name = COALESCE(NULLIF(BTRIM(app.grant_name), ''), NULLIF(BTRIM(app.title), ''), NULLIF(BTRIM(o.title), '')),
    deadline = COALESCE(app.deadline, o.deadline)
  FROM public.grant_opportunities AS o
  WHERE app.grant_opportunity_id = o.id
    AND (
      NULLIF(BTRIM(app.funder_name), '') IS NULL
      OR NULLIF(BTRIM(app.title), '') IS NULL
      OR NULLIF(BTRIM(app.grant_name), '') IS NULL
      OR app.deadline IS NULL
    );
END
$fold$;

-- Update allocation validation & currency-evidence trigger functions BEFORE
-- repointing grant_allocations.grant_id so the INITIALLY IMMEDIATE trigger
-- trg_grant_allocations_approval_gate evaluates against nonprofit_grant_applications.
CREATE OR REPLACE FUNCTION public.grant_allocation_window_valid(p_allocation_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  SELECT
    (a.time_window_start IS NULL OR g.project_period_end IS NULL OR a.time_window_start <= g.project_period_end)
    AND (a.time_window_end IS NULL OR g.project_period_start IS NULL OR a.time_window_end >= g.project_period_start)
    AND (a.time_window_end IS NULL OR p.start_date IS NULL OR a.time_window_end >= p.start_date)
  FROM public.grant_allocations a
  JOIN public.nonprofit_grant_applications g ON g.id = a.grant_id
  JOIN public.nonprofit_programs p ON p.id = a.program_id
  WHERE a.id = p_allocation_id;
$function$;

CREATE OR REPLACE FUNCTION public.grant_allocation_category_allowed(p_allocation_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  SELECT
    CASE
      WHEN g.allowed_cost_categories IS NULL OR cardinality(g.allowed_cost_categories) = 0 THEN TRUE
      ELSE (
        ARRAY(
          SELECT DISTINCT c
          FROM unnest(
            COALESCE(a.cost_categories, ARRAY[]::text[])
            || CASE WHEN a.cost_category IS NULL THEN ARRAY[]::text[] ELSE ARRAY[a.cost_category] END
          ) AS c
          WHERE c IS NOT NULL AND btrim(c) <> ''
        ) <@ g.allowed_cost_categories
      )
    END
  FROM public.grant_allocations a
  JOIN public.nonprofit_grant_applications g ON g.id = a.grant_id
  WHERE a.id = p_allocation_id;
$function$;

CREATE OR REPLACE FUNCTION public.guard_finance_allocation_currency_evidence()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE v_actor uuid; v_scale integer; v_reference text;
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.currency IS NULL AND NEW.currency_evidence IS NULL THEN RETURN NEW; END IF;
  ELSIF NEW.currency IS NOT DISTINCT FROM OLD.currency AND NEW.currency_evidence IS NOT DISTINCT FROM OLD.currency_evidence THEN
    RETURN NEW;
  END IF;
  v_actor:=_internal.finance_approval_actor(NEW.nonprofit_id,true);
  IF TG_OP='UPDATE' THEN
    PERFORM 1 FROM public.grant_allocations a WHERE a.id=OLD.id FOR UPDATE;
  END IF;
  v_scale:=_internal.finance_currency_scale(NEW.currency);
  v_reference:=nullif(btrim(NEW.currency_evidence->>'reference'),'');
  IF v_scale IS NULL OR jsonb_typeof(NEW.currency_evidence) IS DISTINCT FROM 'object'
    OR jsonb_typeof(NEW.currency_evidence->'reference') IS DISTINCT FROM 'string'
    OR v_reference IS NULL OR length(v_reference)>2000 THEN
    RAISE EXCEPTION 'Record a recognized uppercase currency and a source reference of at most 2000 characters.' USING ERRCODE='23514';
  END IF;
  IF NEW.allocated_amount IS NULL OR NEW.allocated_amount<=0 OR NEW.allocated_amount::text IN ('NaN','Infinity','-Infinity')
    OR NEW.allocated_amount*power(10::numeric,v_scale)<>trunc(NEW.allocated_amount*power(10::numeric,v_scale)) THEN
    RAISE EXCEPTION 'Allocation amount must be positive and exactly representable in the recorded currency.' USING ERRCODE='23514';
  END IF;
  IF NEW.status IS NULL OR NEW.status NOT IN ('approved','active') OR NEW.approved_by IS NULL OR NEW.approved_at IS NULL THEN
    RAISE EXCEPTION 'Currency evidence requires an approved or active allocation with recorded approval metadata.' USING ERRCODE='23514';
  END IF;
  PERFORM 1 FROM public.nonprofit_grant_applications g WHERE g.id=NEW.grant_id AND g.nonprofit_id=NEW.nonprofit_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Allocation grant must belong to the same organization.' USING ERRCODE='23514'; END IF;
  PERFORM 1 FROM public.nonprofit_programs p WHERE p.id=NEW.program_id AND p.nonprofit_id=NEW.nonprofit_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Allocation program must belong to the same organization.' USING ERRCODE='23514'; END IF;
  IF TG_OP='UPDATE' AND OLD.currency IS NOT NULL AND NEW.currency IS DISTINCT FROM OLD.currency
    AND EXISTS (SELECT 1 FROM public.financial_transactions t WHERE t.allocation_id=OLD.id) THEN
    RAISE EXCEPTION 'An allocation currency cannot change after expenses have been attributed.' USING ERRCODE='23514';
  END IF;
  NEW.currency_evidence:=jsonb_build_object('version',1,'kind','manual_entry','reference',v_reference,
    'actor_id',v_actor,'recorded_at',clock_timestamp(),'scope_hash',_internal.finance_allocation_currency_scope(to_jsonb(NEW)));
  NEW.updated_at:=clock_timestamp();
  RETURN NEW;
END $function$;

ALTER TABLE public.grant_allocations
  DROP CONSTRAINT IF EXISTS grant_allocations_grant_id_fkey;

DO $repoint_allocations$
BEGIN
  UPDATE public.grant_allocations AS ga
  SET grant_id = g.grant_application_id
  FROM public.nonprofit_grants AS g
  WHERE ga.grant_id = g.id
    AND g.grant_application_id IS NOT NULL
    AND ga.grant_id <> g.grant_application_id;

  UPDATE public.financial_transactions AS ft
  SET grant_id = g.grant_application_id
  FROM public.nonprofit_grants AS g
  WHERE ft.grant_id = g.id
    AND g.grant_application_id IS NOT NULL
    AND ft.grant_id <> g.grant_application_id;
END
$repoint_allocations$;

ALTER TABLE public.grant_allocations
  ADD CONSTRAINT grant_allocations_grant_id_fkey
  FOREIGN KEY (grant_id) REFERENCES public.nonprofit_grant_applications(id) ON DELETE CASCADE;

CREATE OR REPLACE FUNCTION public.on_grant_status_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_funder_name text;
BEGIN
  IF NEW.status = 'awarded'
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'awarded')
     AND COALESCE(NEW.amount_awarded, 0) > 0 THEN
    v_funder_name := NULLIF(BTRIM(NEW.funder_name), '');
    IF v_funder_name IS NULL AND NEW.grant_opportunity_id IS NOT NULL THEN
      SELECT NULLIF(BTRIM(o.funder_name), '')
      INTO v_funder_name
      FROM public.grant_opportunities AS o
      WHERE o.id = NEW.grant_opportunity_id
      LIMIT 1;
    END IF;
    INSERT INTO public.financial_transactions (
      nonprofit_id,
      source,
      transaction_type,
      transaction_date,
      amount,
      currency,
      fund_type,
      description,
      category,
      grant_id,
      program_id,
      status
    )
    VALUES (
      NEW.nonprofit_id,
      'grant',
      'income',
      CURRENT_DATE,
      NEW.amount_awarded,
      'USD',
      COALESCE(NEW.restriction_type, 'unrestricted'),
      'Grant awarded: ' || COALESCE(v_funder_name, NULLIF(BTRIM(NEW.title), ''), 'Unknown Foundation'),
      'grant_revenue',
      NEW.id,
      NEW.program_id,
      'approved'
    );
    IF NEW.fund_id IS NOT NULL THEN
      UPDATE public.nonprofit_funds
      SET balance = balance + NEW.amount_awarded, updated_at = NOW()
      WHERE id = NEW.fund_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trigger_grant_status_change ON public.nonprofit_grant_applications;
CREATE TRIGGER trigger_grant_status_change
  AFTER INSERT OR UPDATE ON public.nonprofit_grant_applications
  FOR EACH ROW
  WHEN (NEW.status = 'awarded')
  EXECUTE FUNCTION public.on_grant_status_change();

CREATE OR REPLACE VIEW public.v_grant_allocation_coverage
WITH (security_invoker = on) AS
SELECT
  a.id AS allocation_id,
  a.nonprofit_id,
  a.grant_id,
  COALESCE(g.grant_name, g.title) AS grant_name,
  a.program_id,
  p.name AS program_name,
  a.status,
  a.allocated_amount,
  a.time_window_start,
  a.time_window_end,
  a.cost_category,
  a.cost_categories,
  grant_allocation_window_valid(a.id) AS window_valid,
  grant_allocation_category_allowed(a.id) AS category_valid,
  COALESCE(
    (
      SELECT sum(ft.amount) AS sum
      FROM public.financial_transactions ft
      WHERE ft.allocation_id = a.id
        AND ft.transaction_type = 'expense'::text
        AND public.grant_expenditure_allowability(ft.id) = 'allowed'::text
    ),
    0::numeric
  ) AS covered_spend
FROM public.grant_allocations a
JOIN public.nonprofit_grant_applications g ON g.id = a.grant_id
JOIN public.nonprofit_programs p ON p.id = a.program_id;

CREATE OR REPLACE FUNCTION public.record_finance_expense(p_nonprofit_id text, p_request_id uuid, p_expense jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_actor uuid; v_field text; v_amount numeric; v_scale integer; v_date date;
  v_currency text; v_payee text; v_function text; v_fund text; v_category text; v_receipt text; v_memo text;
  v_program_id uuid; v_vendor_id uuid; v_allocation_id uuid; v_external_id text;
  v_row public.financial_transactions; v_allocation public.grant_allocations; v_grant public.nonprofit_grant_applications;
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
    SELECT * INTO v_grant FROM public.nonprofit_grant_applications WHERE id=v_allocation.grant_id AND nonprofit_id=p_nonprofit_id FOR SHARE;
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
END $function$;

CREATE OR REPLACE FUNCTION public.plan_finance_invoice_execution(p_nonprofit_id text, p_invoice_id uuid, p_connector_id uuid, p_vendor_ref text, p_account_ref text, p_client_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_actor uuid; v_state jsonb; v_invoice public.vendor_invoices; v_connector public.integration_connectors;
  v_row public.finance_invoice_executions; v_body jsonb; v_binding jsonb; v_fingerprint text; v_execution_id uuid;
BEGIN
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  IF p_client_request_id IS NULL OR p_vendor_ref IS NULL OR p_account_ref IS NULL
    OR p_vendor_ref !~ '^[A-Za-z0-9_-]{1,64}$' OR p_account_ref !~ '^[A-Za-z0-9_-]{1,64}$' THEN
    RAISE EXCEPTION 'Choose an explicit provider vendor and expense account.' USING ERRCODE='22023';
  END IF;
  v_state:=_internal.finance_approval_state(p_nonprofit_id,'invoice',p_invoice_id);
  SELECT * INTO v_invoice FROM public.vendor_invoices WHERE id=p_invoice_id AND nonprofit_id=p_nonprofit_id;
  IF v_invoice.amount<=0 OR v_invoice.currency IS NULL OR v_invoice.invoice_date IS NULL
    OR v_invoice.status IN ('paid','void','cancelled') THEN
    RAISE EXCEPTION 'A payable needs a positive amount, explicit currency and invoice date before export.' USING ERRCODE='23514';
  END IF;
  IF v_invoice.fund_id IS NOT NULL THEN
    PERFORM 1 FROM public.nonprofit_funds WHERE id=v_invoice.fund_id AND nonprofit_id=p_nonprofit_id FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'The invoice fund is outside this organization.' USING ERRCODE='23514'; END IF;
  END IF;
  IF v_invoice.grant_id IS NOT NULL THEN
    PERFORM 1 FROM public.nonprofit_grant_applications WHERE id=v_invoice.grant_id AND nonprofit_id=p_nonprofit_id FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'The invoice grant is outside this organization.' USING ERRCODE='23514'; END IF;
  END IF;
  SELECT * INTO v_connector FROM public.integration_connectors WHERE id=p_connector_id AND nonprofit_id=p_nonprofit_id FOR SHARE;
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  IF NOT FOUND OR v_connector.provider<>'quickbooks' OR v_connector.status<>'connected' OR NOT v_connector.is_enabled
    OR nullif(btrim(v_connector.account_metadata->>'realm_id'),'') IS NULL THEN
    RAISE EXCEPTION 'Choose a connected QuickBooks company in this organization.' USING ERRCODE='23514';
  END IF;
  v_state:=_internal.finance_approval_state(p_nonprofit_id,'invoice',p_invoice_id);
  SELECT * INTO v_row FROM public.finance_invoice_executions WHERE nonprofit_id=p_nonprofit_id AND client_request_id=p_client_request_id;
  v_execution_id:=coalesce(v_row.id,gen_random_uuid());
  v_body:=jsonb_build_object('PrivateNote','Mind Light execution '||v_execution_id::text,'VendorRef',jsonb_build_object('value',p_vendor_ref),
    'TxnDate',v_invoice.invoice_date,'CurrencyRef',jsonb_build_object('value',v_invoice.currency),
    'Line',jsonb_build_array(jsonb_build_object('Amount',v_invoice.amount::numeric/100,
      'DetailType','AccountBasedExpenseLineDetail','AccountBasedExpenseLineDetail',jsonb_build_object('AccountRef',jsonb_build_object('value',p_account_ref)))));
  IF v_invoice.due_date IS NOT NULL THEN v_body:=v_body||jsonb_build_object('DueDate',v_invoice.due_date); END IF;
  IF nullif(btrim(v_invoice.invoice_number),'') IS NOT NULL THEN v_body:=v_body||jsonb_build_object('DocNumber',v_invoice.invoice_number); END IF;
  v_binding:=jsonb_build_object('nonprofit_id',p_nonprofit_id,'invoice_id',p_invoice_id,
    'invoice_revision',v_state->'revision','content_hash',v_state->>'content_hash',
    'policy_revision',v_state->'policy_revision','policy_hash',v_state->>'policy_hash',
    'connector_id',p_connector_id,'realm_id',v_connector.account_metadata->>'realm_id','provider_body',v_body);
  v_fingerprint:=encode(extensions.digest(v_binding::text,'sha256'),'hex');
  SELECT * INTO v_row FROM public.finance_invoice_executions WHERE nonprofit_id=p_nonprofit_id AND client_request_id=p_client_request_id;
  IF FOUND THEN
    IF v_row.fingerprint<>v_fingerprint THEN RAISE EXCEPTION 'This request is already bound to a different invoice plan.' USING ERRCODE='40001'; END IF;
    RETURN _internal.finance_invoice_execution_receipt(v_row);
  END IF;
  IF EXISTS (SELECT 1 FROM public.finance_invoice_executions WHERE invoice_id=p_invoice_id AND status IN ('executing','unknown','written')) THEN
    RAISE EXCEPTION 'This invoice already has a bill dispatch. Verify its stored receipt before continuing.' USING ERRCODE='23505';
  END IF;
  INSERT INTO public.finance_invoice_executions(id,nonprofit_id,invoice_id,invoice_revision,content_hash,policy_revision,policy_hash,
    connector_id,realm_id,vendor_ref,account_ref,amount_cents,currency,invoice_date,provider_body,approval_snapshot,
    fingerprint,client_request_id,planned_by,events)
  VALUES(v_execution_id,p_nonprofit_id,p_invoice_id,(v_state->>'revision')::bigint,v_state->>'content_hash',(v_state->>'policy_revision')::bigint,
    v_state->>'policy_hash',p_connector_id,v_connector.account_metadata->>'realm_id',p_vendor_ref,p_account_ref,
    v_invoice.amount,v_invoice.currency,v_invoice.invoice_date,v_body,v_state,v_fingerprint,p_client_request_id,v_actor,
    jsonb_build_array(jsonb_build_object('status','planned','actor_id',v_actor,'at',now()))) RETURNING * INTO v_row;
  RETURN _internal.finance_invoice_execution_receipt(v_row);
END $function$;

CREATE OR REPLACE FUNCTION public.claim_finance_invoice_execution(p_nonprofit_id text, p_execution_id uuid, p_expected_fingerprint text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE v_actor uuid; v_row public.finance_invoice_executions; v_state jsonb; v_connector public.integration_connectors;
  v_invoice public.vendor_invoices; v_claimed_at timestamptz;
BEGIN
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  SELECT * INTO v_row FROM public.finance_invoice_executions WHERE id=p_execution_id AND nonprofit_id=p_nonprofit_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'No execution receipt was found in this organization.' USING ERRCODE='P0002'; END IF;
  IF p_expected_fingerprint IS DISTINCT FROM v_row.fingerprint THEN RAISE EXCEPTION 'Reload and review this invoice plan.' USING ERRCODE='40001'; END IF;
  IF v_row.status IN ('written','rejected','unknown') THEN RETURN _internal.finance_invoice_execution_receipt(v_row)||'{"dispatch":false}'::jsonb; END IF;
  v_state:=_internal.finance_approval_state(p_nonprofit_id,'invoice',v_row.invoice_id);
  SELECT * INTO v_row FROM public.finance_invoice_executions WHERE id=p_execution_id FOR UPDATE;
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  IF v_row.status='executing' AND v_row.lease_expires_at<=clock_timestamp() THEN
    UPDATE public.finance_invoice_executions SET status='unknown',updated_at=clock_timestamp(),last_error='Dispatch lease expired; verify the provider before continuing.',
      events=events||jsonb_build_array(jsonb_build_object('status','unknown','actor_id',v_actor,'at',clock_timestamp(),'reason','lease_expired'))
      WHERE id=p_execution_id RETURNING * INTO v_row;
  END IF;
  IF v_row.status<>'planned' THEN RETURN _internal.finance_invoice_execution_receipt(v_row)||'{"dispatch":false}'::jsonb; END IF;
  IF v_row.invoice_revision IS DISTINCT FROM (v_state->>'revision')::bigint OR v_row.content_hash IS DISTINCT FROM v_state->>'content_hash'
    OR v_row.policy_revision IS DISTINCT FROM (v_state->>'policy_revision')::bigint OR v_row.policy_hash IS DISTINCT FROM v_state->>'policy_hash' THEN
    RAISE EXCEPTION 'The invoice or approval policy changed. Review a new plan.' USING ERRCODE='40001';
  END IF;
  IF NOT coalesce((v_state->>'approved')::boolean,false) THEN RAISE EXCEPTION 'This invoice requires current human approvals.' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_invoice FROM public.vendor_invoices WHERE id=v_row.invoice_id;
  IF v_invoice.status IN ('paid','void','cancelled') THEN RAISE EXCEPTION 'This invoice is no longer payable.' USING ERRCODE='23514'; END IF;
  IF v_invoice.fund_id IS NOT NULL THEN
    PERFORM 1 FROM public.nonprofit_funds WHERE id=v_invoice.fund_id AND nonprofit_id=p_nonprofit_id FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'The invoice fund is outside this organization.' USING ERRCODE='23514'; END IF;
  END IF;
  IF v_invoice.grant_id IS NOT NULL THEN
    PERFORM 1 FROM public.nonprofit_grant_applications WHERE id=v_invoice.grant_id AND nonprofit_id=p_nonprofit_id FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'The invoice grant is outside this organization.' USING ERRCODE='23514'; END IF;
  END IF;
  SELECT * INTO v_connector FROM public.integration_connectors WHERE id=v_row.connector_id AND nonprofit_id=p_nonprofit_id FOR SHARE;
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  IF NOT FOUND OR v_connector.provider<>'quickbooks' OR v_connector.status<>'connected' OR NOT v_connector.is_enabled
    OR v_connector.account_metadata->>'realm_id' IS DISTINCT FROM v_row.realm_id THEN
    RAISE EXCEPTION 'The connected company changed. Review the connection before continuing.' USING ERRCODE='40001';
  END IF;
  v_state:=_internal.finance_approval_state(p_nonprofit_id,'invoice',v_row.invoice_id);
  IF NOT coalesce((v_state->>'approved')::boolean,false) THEN RAISE EXCEPTION 'This invoice requires current human approvals.' USING ERRCODE='42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.finance_invoice_executions WHERE invoice_id=v_row.invoice_id AND id<>v_row.id AND status IN ('executing','unknown','written')) THEN
    RAISE EXCEPTION 'This invoice already has a bill dispatch.' USING ERRCODE='23505';
  END IF;
  v_claimed_at:=clock_timestamp();
  UPDATE public.finance_invoice_executions SET status='executing',lease_token=gen_random_uuid(),lease_expires_at=v_claimed_at+interval '2 minutes',
    confirmed_by=v_actor,confirmed_at=v_claimed_at,updated_at=v_claimed_at,
    events=events||jsonb_build_array(jsonb_build_object('status','executing','actor_id',v_actor,'at',v_claimed_at,'approval_state',v_state))
    WHERE id=p_execution_id RETURNING * INTO v_row;
  RETURN _internal.finance_invoice_execution_receipt(v_row)||jsonb_build_object('dispatch',true,'lease_token',v_row.lease_token);
END $function$;

CREATE OR REPLACE FUNCTION public.provision_demo_workspace(p_user_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
    v_np_id text;
    v_event_id uuid;
    v_channel_id uuid;
    v_uid uuid := auth.uid();
begin
    -- Its own statement, not a conjunct. A null test folded into a larger AND
    -- is the SEC-04 shape, where a null user skips the guard entirely.
    if v_uid is null then
        raise exception 'provision_demo_workspace: not signed in' using errcode = '28000';
    end if;

    -- Refuse rather than silently rewrite, so a caller asking for someone
    -- else's workspace learns that it was refused.
    if p_user_id is not null and p_user_id <> v_uid then
        raise exception 'provision_demo_workspace: you may only provision your own demo workspace'
          using errcode = '42501';
    end if;

    -- Every write below uses v_uid, never p_user_id.
    v_np_id := 'demo-' || substr(v_uid::text, 1, 8) || '-' || substr(md5(now()::text), 1, 6);

    -- Create the nonprofit
    insert into public.nonprofits (
        id, name, description, mission_statement,
        city, state, address,
        focus_areas, ein,
        logo_url, website_url,
        plan_type, subscription_status,
        is_ephemeral, ephemeral_created_at,
        created_at
    ) values (
        v_np_id,
        'Horizon Youth Foundation',
        'Empowering underserved youth through education, mentorship, and creative arts programming across Los Angeles County.',
        'To break the cycle of poverty by providing every young person with the tools, mentors, and creative outlets they need to build a thriving future.',
        'Los Angeles', 'CA', '1847 W Martin Luther King Jr Blvd, Los Angeles, CA 90062',
        array['Education', 'Youth Development', 'Arts & Culture', 'Mentorship'],
        '95-' || lpad(floor(random() * 10000000)::text, 7, '0'),
        null, 'https://horizonyouthfoundation.org',
        'verified', 'active',
        true, now(),
        now()
    );

    -- Add the demo user as founder on the team
    insert into public.nonprofit_team (nonprofit_id, profile_id, role, job_title, status, joined_at, is_public)
    values (v_np_id, v_uid, 'founder', 'Executive Director', 'active', now(), true);

    -- Add the demo user as admin
    insert into public.nonprofit_admins (nonprofit_id, user_id, role, status)
    values (v_np_id, v_uid, 'owner', 'active');

    -- Seed: Board Members
    insert into public.nonprofit_board (nonprofit_id, name, role, email, bio, is_active) values
        (v_np_id, 'Dr. Maria Chen', 'Chair', 'mchen@example.org', 'Professor of Education Policy at UCLA. 20+ years in youth advocacy.', true),
        (v_np_id, 'James Washington', 'Vice Chair', 'jwashington@example.org', 'CEO of Washington Consulting Group. Lifelong mentor and community leader.', true),
        (v_np_id, 'Priya Sharma', 'Treasurer', 'psharma@example.org', 'CPA, Partner at Deloitte. Specialist in nonprofit financial governance.', true),
        (v_np_id, 'Carlos Rivera', 'Secretary', 'crivera@example.org', 'Attorney at Rivera & Associates. Pro bono advocate for education access.', true),
        (v_np_id, 'Amara Johnson', 'Member', 'ajohnson@example.org', 'Former program alumna. Now a software engineer at Google, giving back.', true);

    -- Seed: Strategy / Goals
    insert into public.nonprofit_strategy (nonprofit_id, strategy_type, title, description, target_date, status, progress, priority) values
        (v_np_id, 'goal', 'Serve 500 youth by Q3 2026', 'Expand enrollment across all three after-school sites to reach 500 active participants.', '2026-09-30', 'active', 62, 'high'),
        (v_np_id, 'initiative', 'Launch Creative Arts Lab', 'Build a dedicated media production studio for youth documentary and music projects.', '2026-06-15', 'active', 35, 'high'),
        (v_np_id, 'milestone', 'Secure $500K in grants', 'Close three major foundation grants to fund 2026-2027 programs.', '2026-12-31', 'active', 40, 'critical'),
        (v_np_id, 'okr', 'Improve program retention to 85%', 'Implement mentorship pairing and family engagement strategies.', '2026-08-31', 'active', 55, 'medium');

    -- Seed: Outputs / Impact Metrics
    insert into public.nonprofit_outputs (nonprofit_id, output_type, quantity, period_start, period_end, notes, verified) values
        (v_np_id, 'Youth served', 347, '2025-09-01', '2026-02-28', 'After-school programs at 3 sites', true),
        (v_np_id, 'Mentorship hours', 4200, '2025-09-01', '2026-02-28', '1-on-1 and group sessions', true),
        (v_np_id, 'Workshops delivered', 86, '2025-09-01', '2026-02-28', 'STEM, arts, financial literacy', true),
        (v_np_id, 'College applications supported', 42, '2025-10-01', '2026-01-31', 'Seniors placed into 4-year universities', true),
        (v_np_id, 'Meals provided', 12500, '2025-09-01', '2026-02-28', 'Free snacks and dinners at all sites', false);

    -- Seed: Donations
    insert into public.donations (nonprofit_id, amount, currency, status, donor_name, donor_email, message, created_at) values
        (v_np_id, 5000.00, 'usd', 'completed', 'The Annenberg Foundation', 'grants@annenberg.org', 'Annual program support', now() - interval '45 days'),
        (v_np_id, 2500.00, 'usd', 'completed', 'Sarah Mitchell', 'sarah.m@gmail.com', 'Keep up the incredible work!', now() - interval '30 days'),
        (v_np_id, 1000.00, 'usd', 'completed', 'David Park', 'dpark@outlook.com', 'In honor of my daughter who graduated from your program.', now() - interval '21 days'),
        (v_np_id, 250.00, 'usd', 'completed', 'Anonymous', null, null, now() - interval '14 days'),
        (v_np_id, 500.00, 'usd', 'completed', 'Maria Gonzalez', 'mgonzalez@yahoo.com', 'Monthly recurring, love your mission', now() - interval '7 days'),
        (v_np_id, 10000.00, 'usd', 'completed', 'California Community Foundation', 'grants@calfund.org', 'Youth Arts Innovation Grant', now() - interval '3 days'),
        (v_np_id, 150.00, 'usd', 'completed', 'Kevin Chen', 'kchen@gmail.com', 'Small gift, big heart', now() - interval '1 day');

    -- Seed: Grants Pipeline
    insert into public.nonprofit_grant_applications (nonprofit_id, funder_name, grant_name, title, amount_requested, amount_awarded, status, deadline, focus_area) values
        (v_np_id, 'The Kresge Foundation', 'Advancing Arts Education', 'Advancing Arts Education', 150000.00, 150000.00, 'awarded', '2026-01-15', 'Arts & Culture'),
        (v_np_id, 'Weingart Foundation', 'Youth Development Initiative', 'Youth Development Initiative', 200000.00, null, 'submitted', '2026-04-30', 'Youth Development'),
        (v_np_id, 'Ralph M. Parsons Foundation', 'STEM Access Program', 'STEM Access Program', 75000.00, null, 'drafting', '2026-06-01', 'Education'),
        (v_np_id, 'Ahmanson Foundation', 'Community Building Grant', 'Community Building Grant', 100000.00, null, 'researching', '2026-07-15', 'Community');

    -- Seed: Events
    insert into public.nonprofit_events (id, nonprofit_id, title, description, event_date, location, event_type, status, is_public)
    values (
        gen_random_uuid(), v_np_id,
        'Youth Showcase 2026',
        'Annual showcase featuring student art, film screenings, spoken word, and live performances. Families, donors, and community leaders welcome.',
        now() + interval '30 days',
        '1847 W Martin Luther King Jr Blvd, Los Angeles, CA 90062',
        'showcase', 'upcoming', true
    ) returning id into v_event_id;

    insert into public.nonprofit_events (nonprofit_id, title, description, event_date, location, event_type, status, is_public) values
        (v_np_id, 'Board Meeting, Q1 Review',
         'Quarterly board meeting to review financials, program outcomes, and strategic priorities.',
         now() + interval '14 days', 'Virtual / Zoom', 'meeting', 'upcoming', false),
        (v_np_id, 'Community Volunteer Day',
         'Join us for a day of service: painting murals, organizing supplies, and prepping the new arts lab.',
         now() + interval '45 days', 'South LA Community Center', 'volunteer', 'upcoming', true);

    -- Seed: Chat, general channel + welcome messages
    insert into public.team_channels (id, nonprofit_id, name, description, created_by, is_default)
    values (gen_random_uuid(), v_np_id, 'general', 'Organization-wide updates & announcements', v_uid, true)
    returning id into v_channel_id;

    insert into public.team_messages (channel_id, nonprofit_id, user_id, content, is_system, created_at) values
        (v_channel_id, v_np_id, v_uid, '👋 Welcome to Horizon Youth Foundation! This is your team chat, for real-time coordination.', true, now() - interval '2 hours'),
        (v_channel_id, v_np_id, v_uid, '📋 Your demo workspace is pre-loaded with realistic data so you can explore every feature. Try the Grants pipeline, Team Hub, Events, and more!', true, now() - interval '1 hour');

    return v_np_id;
end;
$function$;

CREATE INDEX IF NOT EXISTS idx_grant_applications_nonprofit_status_deadline
  ON public.nonprofit_grant_applications (nonprofit_id, status, deadline);

REVOKE ALL ON FUNCTION public.guard_finance_allocation_currency_evidence() FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION public.record_finance_expense(text, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_finance_expense(text, uuid, jsonb) TO authenticated;

REVOKE ALL ON FUNCTION public.plan_finance_invoice_execution(text, uuid, uuid, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_finance_invoice_execution(text, uuid, uuid, text, text, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.claim_finance_invoice_execution(text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_finance_invoice_execution(text, uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.provision_demo_workspace(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.provision_demo_workspace(uuid) TO service_role;
