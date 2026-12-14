-- Server-side approver-gated grant submission RPC, idempotent award-to-books
-- trigger, and atomic record_grant_award RPC bridging grants and finance.

CREATE OR REPLACE FUNCTION public.submit_grant_application(
  p_nonprofit_id text,
  p_application_id uuid,
  p_method text,
  p_package_hash text DEFAULT NULL,
  p_confirmation_number text DEFAULT NULL,
  p_follow_up_due_date date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_app public.nonprofit_grant_applications;
  v_submission public.grant_submissions;
  v_milestone public.grant_application_milestones;
  v_approved_count integer := 0;
  v_blocked_count integer := 0;
  v_approver_id uuid;
  v_approved_at timestamptz;
  v_method text := LOWER(COALESCE(BTRIM(p_method), ''));
  v_package_hash text;
  v_confirmation text := NULLIF(BTRIM(p_confirmation_number), '');
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to submit a grant application.'
      USING ERRCODE = '42501';
  END IF;

  IF NULLIF(BTRIM(p_nonprofit_id), '') IS NULL OR p_application_id IS NULL THEN
    RAISE EXCEPTION 'Organization id and application id are required.'
      USING ERRCODE = '22023';
  END IF;

  IF public.user_has_capability(p_nonprofit_id, 'feature:grant_orchestrator') IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Grant orchestrator access is required to submit this application.'
      USING ERRCODE = '42501';
  END IF;

  IF v_method NOT IN ('grants_gov', 'portal', 'email', 'mail', 'other') THEN
    RAISE EXCEPTION 'Submission method must be one of grants_gov, portal, email, mail, or other.'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_app
  FROM public.nonprofit_grant_applications
  WHERE id = p_application_id
    AND nonprofit_id = p_nonprofit_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Grant application was not found in this organization.'
      USING ERRCODE = 'P0002';
  END IF;

  WITH latest_per_role AS (
    SELECT DISTINCT ON (e.reviewer_role)
      e.reviewer_role,
      e.decision,
      e.actor_id,
      e.created_at,
      e.order_index
    FROM public.grant_approval_events AS e
    WHERE e.application_id = p_application_id
      AND e.nonprofit_id = p_nonprofit_id
      AND e.deleted_at IS NULL
      AND e.reviewer_role IN ('grants_lead', 'program', 'finance', 'executive')
    ORDER BY e.reviewer_role, e.created_at DESC, e.order_index DESC
  )
  SELECT
    COUNT(*) FILTER (WHERE decision = 'approved' AND actor_id IS NOT NULL),
    COUNT(*) FILTER (WHERE decision IN ('changes_requested', 'rejected'))
  INTO v_approved_count, v_blocked_count
  FROM latest_per_role;

  IF v_blocked_count > 0 THEN
    RAISE EXCEPTION 'Cannot submit while a reviewer has requested changes or rejected the package.'
      USING ERRCODE = '42501';
  END IF;

  IF v_approved_count < 1 THEN
    RAISE EXCEPTION 'Named human approval in Review and Approval is required before submitting.'
      USING ERRCODE = '42501';
  END IF;

  WITH latest_per_role AS (
    SELECT DISTINCT ON (e.reviewer_role)
      e.reviewer_role,
      e.decision,
      e.actor_id,
      e.created_at,
      e.order_index
    FROM public.grant_approval_events AS e
    WHERE e.application_id = p_application_id
      AND e.nonprofit_id = p_nonprofit_id
      AND e.deleted_at IS NULL
      AND e.reviewer_role IN ('grants_lead', 'program', 'finance', 'executive')
    ORDER BY e.reviewer_role, e.created_at DESC, e.order_index DESC
  )
  SELECT l.actor_id, l.created_at
  INTO v_approver_id, v_approved_at
  FROM latest_per_role AS l
  WHERE l.decision = 'approved'
    AND l.actor_id IS NOT NULL
  ORDER BY CASE WHEN l.reviewer_role = 'executive' THEN 0 ELSE 1 END, l.created_at DESC, l.order_index DESC
  LIMIT 1;

  v_package_hash := COALESCE(
    NULLIF(BTRIM(p_package_hash), ''),
    (
      SELECT pv.package_hash
      FROM public.grant_package_versions AS pv
      WHERE pv.application_id = p_application_id
        AND pv.nonprofit_id = p_nonprofit_id
        AND pv.deleted_at IS NULL
      ORDER BY pv.version DESC
      LIMIT 1
    ),
    'workspace-approved-' || p_application_id::text
  );

  INSERT INTO public.grant_submissions (
    application_id,
    nonprofit_id,
    method,
    confirmation_number,
    package_hash,
    actor_id
  )
  VALUES (
    p_application_id,
    p_nonprofit_id,
    v_method,
    v_confirmation,
    v_package_hash,
    v_actor_id
  )
  RETURNING * INTO v_submission;

  UPDATE public.nonprofit_grant_applications
  SET
    status = 'submitted',
    submitted_date = COALESCE(submitted_date, NOW()),
    approved_by_user = COALESCE(approved_by_user, v_approver_id),
    approved_at = COALESCE(approved_at, v_approved_at),
    updated_at = NOW()
  WHERE id = p_application_id
    AND nonprofit_id = p_nonprofit_id
  RETURNING * INTO v_app;

  IF p_follow_up_due_date IS NOT NULL THEN
    INSERT INTO public.grant_application_milestones (
      nonprofit_id,
      application_id,
      title,
      due_date,
      status,
      source,
      created_by
    )
    VALUES (
      p_nonprofit_id,
      p_application_id,
      'Funder decision follow-up',
      p_follow_up_due_date,
      'pending',
      'human',
      v_actor_id
    )
    RETURNING * INTO v_milestone;
  END IF;

  RETURN jsonb_build_object(
    'application', to_jsonb(v_app),
    'submission', to_jsonb(v_submission),
    'milestone', CASE WHEN v_milestone.id IS NOT NULL THEN to_jsonb(v_milestone) ELSE NULL END
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.on_grant_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_funder_name text;
  v_grant_label text;
  v_grant_restriction text;
  v_fund_type text;
  v_net_asset_class text;
  v_fund_restriction text;
  v_tx_id uuid;
  v_new_fund_id uuid;
BEGIN
  IF NEW.status = 'awarded'
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'awarded')
     AND COALESCE(NEW.amount_awarded, 0) > 0
     AND NEW.nonprofit_id IS NOT NULL THEN
    v_funder_name := NULLIF(BTRIM(NEW.funder_name), '');
    IF v_funder_name IS NULL AND NEW.grant_opportunity_id IS NOT NULL THEN
      SELECT NULLIF(BTRIM(o.funder_name), '')
      INTO v_funder_name
      FROM public.grant_opportunities AS o
      WHERE o.id = NEW.grant_opportunity_id
      LIMIT 1;
    END IF;

    v_grant_label := COALESCE(
      NULLIF(BTRIM(NEW.grant_name), ''),
      NULLIF(BTRIM(NEW.title), ''),
      CASE WHEN v_funder_name IS NOT NULL THEN v_funder_name || ' Grant Award' ELSE 'Grant Award' END
    );

    IF NEW.restriction_type IS NOT NULL THEN
      v_grant_restriction := NEW.restriction_type;
      IF NEW.restriction_type = 'temporarily_restricted' THEN
        v_fund_type := 'temporarily';
        v_net_asset_class := 'with_donor_restrictions';
        v_fund_restriction := CASE
          WHEN COALESCE(NEW.notes, '') ILIKE 'Time Restricted%' THEN 'time'
          ELSE 'purpose'
        END;
      ELSIF NEW.restriction_type = 'permanently_restricted' THEN
        v_fund_type := 'permanently';
        v_net_asset_class := 'with_donor_restrictions';
        v_fund_restriction := 'perpetual';
      ELSE
        v_fund_type := 'unrestricted';
        v_net_asset_class := 'without_donor_restrictions';
        v_fund_restriction := NULL;
      END IF;
    ELSIF COALESCE(NEW.notes, '') ILIKE 'Program Restricted%' THEN
      v_grant_restriction := 'temporarily_restricted';
      v_fund_type := 'temporarily';
      v_net_asset_class := 'with_donor_restrictions';
      v_fund_restriction := 'purpose';
    ELSIF COALESCE(NEW.notes, '') ILIKE 'Time Restricted%' THEN
      v_grant_restriction := 'temporarily_restricted';
      v_fund_type := 'temporarily';
      v_net_asset_class := 'with_donor_restrictions';
      v_fund_restriction := 'time';
    ELSIF COALESCE(NEW.notes, '') ILIKE 'Unrestricted%' THEN
      v_grant_restriction := 'unrestricted';
      v_fund_type := 'unrestricted';
      v_net_asset_class := 'without_donor_restrictions';
      v_fund_restriction := NULL;
    ELSE
      v_grant_restriction := NULL;
      v_fund_type := NULL;
      v_net_asset_class := NULL;
      v_fund_restriction := NULL;
    END IF;

    INSERT INTO public.financial_transactions (
      nonprofit_id,
      source,
      external_id,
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
      'grant-award:' || NEW.id::text,
      'income',
      COALESCE(NEW.decision_date::date, CURRENT_DATE),
      NEW.amount_awarded,
      'USD',
      COALESCE(v_grant_restriction, 'unrestricted'),
      'Grant awarded: ' || COALESCE(v_funder_name, NULLIF(BTRIM(NEW.title), ''), 'Unknown Foundation'),
      'grant_revenue',
      NEW.id,
      NEW.program_id,
      'approved'
    )
    ON CONFLICT (nonprofit_id, source, external_id) DO NOTHING
    RETURNING id INTO v_tx_id;

    IF v_tx_id IS NOT NULL THEN
      IF NEW.fund_id IS NOT NULL THEN
        UPDATE public.nonprofit_funds
        SET balance = balance + NEW.amount_awarded, updated_at = NOW()
        WHERE id = NEW.fund_id
          AND nonprofit_id = NEW.nonprofit_id;
      ELSIF v_fund_restriction IS NOT NULL THEN
        INSERT INTO public.nonprofit_funds (
          nonprofit_id,
          name,
          type,
          balance,
          program_id,
          description,
          expires_at,
          status,
          net_asset_class,
          restriction_type
        )
        VALUES (
          NEW.nonprofit_id,
          v_grant_label,
          v_fund_type,
          NEW.amount_awarded,
          NEW.program_id,
          'Grant award fund for ' || COALESCE(v_funder_name, v_grant_label),
          CASE WHEN NEW.project_period_end IS NOT NULL THEN NEW.project_period_end::timestamptz ELSE NULL END,
          'active',
          v_net_asset_class,
          v_fund_restriction
        )
        RETURNING id INTO v_new_fund_id;
      END IF;

      IF v_new_fund_id IS NOT NULL OR (NEW.restriction_type IS NULL AND v_grant_restriction IS NOT NULL) THEN
        UPDATE public.nonprofit_grant_applications
        SET
          fund_id = COALESCE(fund_id, v_new_fund_id),
          restriction_type = COALESCE(restriction_type, v_grant_restriction),
          title = COALESCE(NULLIF(BTRIM(title), ''), v_grant_label),
          grant_name = COALESCE(NULLIF(BTRIM(grant_name), ''), v_grant_label)
        WHERE id = NEW.id;
      END IF;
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

CREATE OR REPLACE FUNCTION public.record_grant_award(
  p_nonprofit_id text,
  p_award jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_actor_id uuid := auth.uid();
  v_application_id uuid;
  v_existing_app public.nonprofit_grant_applications;
  v_has_existing boolean := FALSE;
  v_app_id uuid;
  v_amount numeric;
  v_restriction_raw text;
  v_grant_restriction text;
  v_fund_type text;
  v_net_asset_class text;
  v_fund_restriction text;
  v_restriction_label text;
  v_award_date date;
  v_period_start date;
  v_period_end date;
  v_program_id uuid;
  v_report_due_date date;
  v_funder_name text;
  v_title text;
  v_grant_name text;
  v_fund public.nonprofit_funds;
  v_tx public.financial_transactions;
  v_app public.nonprofit_grant_applications;
  v_milestones_json jsonb := '[]'::jsonb;
  v_ms_item jsonb;
  v_ms_title text;
  v_ms_desc text;
  v_ms_due date;
  v_ms_row public.grant_application_milestones;
  v_ms_idx integer := 0;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to record a grant award.'
      USING ERRCODE = '42501';
  END IF;

  IF NULLIF(BTRIM(p_nonprofit_id), '') IS NULL THEN
    RAISE EXCEPTION 'Organization id is required.'
      USING ERRCODE = '22023';
  END IF;

  IF public.user_has_capability(p_nonprofit_id, 'feature:grant_orchestrator') IS DISTINCT FROM TRUE
     OR public.user_has_capability(p_nonprofit_id, 'feature:financial_command_center') IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Grant orchestrator and financial command center access are required to record a grant award.'
      USING ERRCODE = '42501';
  END IF;

  IF p_award IS NULL OR jsonb_typeof(p_award) <> 'object' THEN
    RAISE EXCEPTION 'Award payload must be a JSON object.'
      USING ERRCODE = '22023';
  END IF;

  BEGIN
    IF NULLIF(BTRIM(p_award->>'application_id'), '') IS NOT NULL THEN
      v_application_id := NULLIF(BTRIM(p_award->>'application_id'), '')::uuid;
    END IF;
    v_award_date := COALESCE(NULLIF(BTRIM(p_award->>'award_date'), '')::date, CURRENT_DATE);
    v_period_start := NULLIF(BTRIM(p_award->>'project_period_start'), '')::date;
    v_period_end := NULLIF(BTRIM(p_award->>'project_period_end'), '')::date;
    IF NULLIF(BTRIM(p_award->>'program_id'), '') IS NOT NULL THEN
      v_program_id := NULLIF(BTRIM(p_award->>'program_id'), '')::uuid;
    END IF;
    v_report_due_date := NULLIF(BTRIM(p_award->>'report_due_date'), '')::date;
    v_amount := NULLIF(BTRIM(p_award->>'amount_awarded'), '')::numeric;
  EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow THEN
    RAISE EXCEPTION 'Award payload contains an invalid identifier, date, or numeric amount.'
      USING ERRCODE = '22023';
  END;

  IF v_amount IS NULL
     OR v_amount <= 0
     OR v_amount > 9999999999.99
     OR v_amount::text IN ('NaN', 'Infinity', '-Infinity')
     OR v_amount <> ROUND(v_amount, 2) THEN
    RAISE EXCEPTION 'Award amount must be a positive USD amount with at most two decimal places.'
      USING ERRCODE = '22023';
  END IF;

  IF v_period_start IS NOT NULL AND v_period_end IS NOT NULL AND v_period_end < v_period_start THEN
    RAISE EXCEPTION 'Project period end date must be on or after the project period start date.'
      USING ERRCODE = '22023';
  END IF;

  v_restriction_raw := REPLACE(
    LOWER(COALESCE(NULLIF(BTRIM(p_award->>'restriction'), ''), 'program_restricted')),
    ' ',
    '_'
  );

  IF v_restriction_raw = 'unrestricted' THEN
    v_grant_restriction := 'unrestricted';
    v_fund_type := 'unrestricted';
    v_net_asset_class := 'without_donor_restrictions';
    v_fund_restriction := NULL;
    v_restriction_label := 'Unrestricted';
  ELSIF v_restriction_raw = 'time_restricted' THEN
    v_grant_restriction := 'temporarily_restricted';
    v_fund_type := 'temporarily';
    v_net_asset_class := 'with_donor_restrictions';
    v_fund_restriction := 'time';
    v_restriction_label := 'Time Restricted';
  ELSIF v_restriction_raw IN ('program_restricted', 'temporarily_restricted') THEN
    v_grant_restriction := 'temporarily_restricted';
    v_fund_type := 'temporarily';
    v_net_asset_class := 'with_donor_restrictions';
    v_fund_restriction := 'purpose';
    v_restriction_label := 'Program Restricted';
  ELSE
    RAISE EXCEPTION 'Unsupported restriction type: choose unrestricted, program_restricted, or time_restricted.'
      USING ERRCODE = '22023';
  END IF;

  IF v_application_id IS NOT NULL THEN
    SELECT * INTO v_existing_app
    FROM public.nonprofit_grant_applications
    WHERE id = v_application_id
      AND nonprofit_id = p_nonprofit_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Grant application was not found in this organization.'
        USING ERRCODE = 'P0002';
    END IF;
    v_has_existing := TRUE;
  END IF;

  v_app_id := COALESCE(v_existing_app.id, gen_random_uuid());
  PERFORM pg_advisory_xact_lock(
    hashtextextended('grant-award:' || p_nonprofit_id || ':' || v_app_id::text, 0)
  );

  v_program_id := COALESCE(v_program_id, v_existing_app.program_id);
  IF v_program_id IS NOT NULL THEN
    PERFORM 1
    FROM public.nonprofit_programs
    WHERE id = v_program_id
      AND nonprofit_id = p_nonprofit_id
    FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected program does not belong to this organization.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  v_funder_name := COALESCE(
    NULLIF(BTRIM(p_award->>'funder_name'), ''),
    NULLIF(BTRIM(v_existing_app.funder_name), '')
  );
  IF v_funder_name IS NULL AND v_existing_app.grant_opportunity_id IS NOT NULL THEN
    SELECT NULLIF(BTRIM(o.funder_name), '')
    INTO v_funder_name
    FROM public.grant_opportunities AS o
    WHERE o.id = v_existing_app.grant_opportunity_id
    LIMIT 1;
  END IF;

  v_title := COALESCE(
    NULLIF(BTRIM(p_award->>'title'), ''),
    NULLIF(BTRIM(p_award->>'grant_name'), ''),
    NULLIF(BTRIM(v_existing_app.title), ''),
    NULLIF(BTRIM(v_existing_app.grant_name), ''),
    CASE WHEN v_funder_name IS NOT NULL THEN v_funder_name || ' Grant Award' ELSE 'Grant Award' END
  );

  v_grant_name := COALESCE(
    NULLIF(BTRIM(p_award->>'grant_name'), ''),
    NULLIF(BTRIM(p_award->>'title'), ''),
    NULLIF(BTRIM(v_existing_app.grant_name), ''),
    v_title
  );

  IF v_has_existing AND v_existing_app.fund_id IS NOT NULL THEN
    UPDATE public.nonprofit_funds
    SET
      name = v_grant_name,
      type = v_fund_type,
      balance = v_amount,
      program_id = v_program_id,
      expires_at = CASE
        WHEN COALESCE(v_period_end, v_existing_app.project_period_end) IS NOT NULL
          THEN COALESCE(v_period_end, v_existing_app.project_period_end)::timestamptz
        ELSE expires_at
      END,
      net_asset_class = v_net_asset_class,
      restriction_type = v_fund_restriction,
      updated_at = NOW()
    WHERE id = v_existing_app.fund_id
      AND nonprofit_id = p_nonprofit_id
    RETURNING * INTO v_fund;
  END IF;

  IF v_fund.id IS NULL THEN
    INSERT INTO public.nonprofit_funds (
      nonprofit_id,
      name,
      type,
      balance,
      program_id,
      description,
      expires_at,
      status,
      net_asset_class,
      restriction_type
    )
    VALUES (
      p_nonprofit_id,
      v_grant_name,
      v_fund_type,
      v_amount,
      v_program_id,
      'Grant award fund for ' || COALESCE(v_funder_name, v_title),
      CASE
        WHEN COALESCE(v_period_end, v_existing_app.project_period_end) IS NOT NULL
          THEN COALESCE(v_period_end, v_existing_app.project_period_end)::timestamptz
        ELSE NULL
      END,
      'active',
      v_net_asset_class,
      v_fund_restriction
    )
    RETURNING * INTO v_fund;
  END IF;

  INSERT INTO public.financial_transactions (
    nonprofit_id,
    source,
    external_id,
    transaction_type,
    transaction_date,
    amount,
    currency,
    fund_type,
    description,
    category,
    grant_id,
    program_id,
    status,
    approved_by,
    approved_at
  )
  VALUES (
    p_nonprofit_id,
    'grant',
    'grant-award:' || v_app_id::text,
    'income',
    v_award_date,
    v_amount,
    'USD',
    v_grant_restriction,
    'Grant awarded: ' || COALESCE(v_funder_name, v_title, 'Unknown Foundation'),
    'grant_revenue',
    v_app_id,
    v_program_id,
    'approved',
    v_actor_id,
    NOW()
  )
  ON CONFLICT (nonprofit_id, source, external_id) DO UPDATE
  SET
    transaction_date = EXCLUDED.transaction_date,
    amount = EXCLUDED.amount,
    currency = EXCLUDED.currency,
    fund_type = EXCLUDED.fund_type,
    description = EXCLUDED.description,
    category = EXCLUDED.category,
    grant_id = EXCLUDED.grant_id,
    program_id = EXCLUDED.program_id,
    status = EXCLUDED.status,
    updated_at = NOW()
  RETURNING * INTO v_tx;

  IF v_has_existing THEN
    UPDATE public.nonprofit_grant_applications
    SET
      status = 'awarded',
      funder_name = COALESCE(v_funder_name, funder_name),
      title = v_title,
      grant_name = v_grant_name,
      amount_awarded = v_amount,
      decision_date = v_award_date::timestamptz,
      restriction_type = v_grant_restriction,
      fund_id = v_fund.id,
      program_id = v_program_id,
      project_period_start = COALESCE(v_period_start, project_period_start),
      project_period_end = COALESCE(v_period_end, project_period_end),
      allowed_cost_categories = CASE
        WHEN cardinality(allowed_cost_categories) = 0 THEN NULL
        ELSE allowed_cost_categories
      END,
      notes = COALESCE(
        NULLIF(BTRIM(notes), ''),
        v_restriction_label || CASE WHEN v_report_due_date IS NOT NULL THEN ' - Report due ' || v_report_due_date::text ELSE '' END
      ),
      updated_at = NOW()
    WHERE id = v_app_id
      AND nonprofit_id = p_nonprofit_id
    RETURNING * INTO v_app;
  ELSE
    INSERT INTO public.nonprofit_grant_applications (
      id,
      nonprofit_id,
      status,
      funder_name,
      title,
      grant_name,
      amount_requested,
      amount_awarded,
      decision_date,
      restriction_type,
      fund_id,
      program_id,
      project_period_start,
      project_period_end,
      notes
    )
    VALUES (
      v_app_id,
      p_nonprofit_id,
      'awarded',
      v_funder_name,
      v_title,
      v_grant_name,
      v_amount,
      v_amount,
      v_award_date::timestamptz,
      v_grant_restriction,
      v_fund.id,
      v_program_id,
      v_period_start,
      v_period_end,
      v_restriction_label || CASE WHEN v_report_due_date IS NOT NULL THEN ' - Report due ' || v_report_due_date::text ELSE '' END
    )
    RETURNING * INTO v_app;
  END IF;

  IF p_award ? 'milestones' AND jsonb_typeof(p_award->'milestones') = 'array' AND jsonb_array_length(p_award->'milestones') > 0 THEN
    FOR v_ms_item IN SELECT value FROM jsonb_array_elements(p_award->'milestones')
    LOOP
      IF jsonb_typeof(v_ms_item) <> 'object' OR NULLIF(BTRIM(v_ms_item->>'title'), '') IS NULL THEN
        RAISE EXCEPTION 'Each award milestone must be an object with a non-empty title.'
          USING ERRCODE = '22023';
      END IF;
      v_ms_title := BTRIM(v_ms_item->>'title');
      v_ms_desc := COALESCE(NULLIF(BTRIM(v_ms_item->>'description'), ''), 'Restriction: ' || v_restriction_label);
      BEGIN
        v_ms_due := NULLIF(BTRIM(v_ms_item->>'due_date'), '')::date;
      EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow THEN
        RAISE EXCEPTION 'Award milestone due_date must be a valid calendar date.'
          USING ERRCODE = '22023';
      END;

      SELECT * INTO v_ms_row
      FROM public.grant_application_milestones
      WHERE application_id = v_app.id
        AND nonprofit_id = p_nonprofit_id
        AND title = v_ms_title
        AND due_date IS NOT DISTINCT FROM v_ms_due
      LIMIT 1;

      IF NOT FOUND THEN
        INSERT INTO public.grant_application_milestones (
          nonprofit_id,
          application_id,
          title,
          description,
          due_date,
          status,
          source,
          sort_order,
          created_by
        )
        VALUES (
          p_nonprofit_id,
          v_app.id,
          v_ms_title,
          v_ms_desc,
          v_ms_due,
          'pending',
          'human',
          v_ms_idx,
          v_actor_id
        )
        RETURNING * INTO v_ms_row;
      END IF;

      v_milestones_json := v_milestones_json || jsonb_build_array(to_jsonb(v_ms_row));
      v_ms_idx := v_ms_idx + 1;
    END LOOP;
  ELSIF v_report_due_date IS NOT NULL THEN
    v_ms_title := COALESCE(v_funder_name, v_title) || ' compliance report (' || v_restriction_label || ')';
    SELECT * INTO v_ms_row
    FROM public.grant_application_milestones
    WHERE application_id = v_app.id
      AND nonprofit_id = p_nonprofit_id
      AND title = v_ms_title
      AND due_date IS NOT DISTINCT FROM v_report_due_date
    LIMIT 1;

    IF NOT FOUND THEN
      INSERT INTO public.grant_application_milestones (
        nonprofit_id,
        application_id,
        title,
        description,
        due_date,
        status,
        source,
        sort_order,
        created_by
      )
      VALUES (
        p_nonprofit_id,
        v_app.id,
        v_ms_title,
        'Restriction: ' || v_restriction_label,
        v_report_due_date,
        'pending',
        'human',
        0,
        v_actor_id
      )
      RETURNING * INTO v_ms_row;
    END IF;

    v_milestones_json := jsonb_build_array(to_jsonb(v_ms_row));
  END IF;

  RETURN jsonb_build_object(
    'application', to_jsonb(v_app),
    'fund', to_jsonb(v_fund),
    'transaction', to_jsonb(v_tx),
    'milestones', v_milestones_json
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_grant_application(text, uuid, text, text, text, date) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_grant_application(text, uuid, text, text, text, date) TO authenticated;

REVOKE ALL ON FUNCTION public.on_grant_status_change() FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.record_grant_award(text, jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_grant_award(text, jsonb) TO authenticated;
