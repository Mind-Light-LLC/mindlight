-- Recheck actual finance authority after policy and subject lock waits.
-- Existing policy identity, no-op responses and approval rules stay unchanged.
BEGIN;

CREATE OR REPLACE FUNCTION public.set_finance_approval_policy(p_nonprofit_id text,p_entity_type text,p_currency text,p_threshold_minor_units bigint,p_required_approvals integer,p_expected_policy_revision bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid; v_current jsonb;
BEGIN
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  IF p_currency IS NULL OR p_currency !~ '^[A-Z]{3}$' OR p_threshold_minor_units IS NULL OR p_threshold_minor_units NOT BETWEEN 0 AND 9007199254740991
    OR p_required_approvals IS NULL OR p_required_approvals NOT BETWEEN 1 AND 10 THEN
    RAISE EXCEPTION 'Set an explicit currency, nonnegative threshold and one to ten approvers.' USING ERRCODE='23514';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('finance-approval-policy:'||jsonb_build_array(p_nonprofit_id,p_entity_type)::text,0));
  v_current:=_internal.finance_approval_policy(p_nonprofit_id,p_entity_type);
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  IF p_expected_policy_revision IS DISTINCT FROM (v_current->>'policy_revision')::bigint THEN
    RAISE EXCEPTION 'The approval policy changed. Reload before saving.' USING ERRCODE='40001';
  END IF;
  IF v_current->>'currency'=p_currency AND (v_current->>'threshold_minor_units')::bigint=p_threshold_minor_units AND (v_current->>'required_approvals')::integer=p_required_approvals THEN RETURN v_current; END IF;
  INSERT INTO public.finance_approval_policies(nonprofit_id,entity_type,currency,threshold_minor_units,required_approvals,updated_by)
    VALUES(p_nonprofit_id,p_entity_type,p_currency,p_threshold_minor_units,p_required_approvals,v_actor)
    ON CONFLICT(nonprofit_id,entity_type) DO UPDATE SET currency=excluded.currency,threshold_minor_units=excluded.threshold_minor_units,
      required_approvals=excluded.required_approvals,revision=finance_approval_policies.revision+1,updated_by=v_actor,updated_at=now();
  RETURN _internal.finance_approval_policy(p_nonprofit_id,p_entity_type);
END $$;
CREATE OR REPLACE FUNCTION public.record_finance_approval(p_nonprofit_id text,p_entity_type text,p_entity_id uuid,p_expected_revision bigint,p_expected_content_hash text,p_expected_policy_revision bigint,p_expected_policy_hash text,p_decision text,p_notes text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid; v_state jsonb; v_note text:=nullif(btrim(p_notes),'');
BEGIN
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  IF p_decision IS NULL OR p_decision NOT IN ('approve','reject') OR (p_decision='reject' AND v_note IS NULL) OR length(v_note)>2000 THEN
    RAISE EXCEPTION 'Choose approve or reject; rejection needs a reason of at most 2000 characters.' USING ERRCODE='23514';
  END IF;
  v_state:=_internal.finance_approval_state(p_nonprofit_id,p_entity_type,p_entity_id);
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  IF p_expected_revision IS DISTINCT FROM (v_state->>'revision')::bigint OR p_expected_content_hash IS DISTINCT FROM v_state->>'content_hash'
    OR p_expected_policy_revision IS DISTINCT FROM (v_state->>'policy_revision')::bigint OR p_expected_policy_hash IS DISTINCT FROM v_state->>'policy_hash' THEN
    RAISE EXCEPTION 'The record or approval policy changed. Reload and review it again.' USING ERRCODE='40001';
  END IF;
  IF v_state->>'block_reason' IS NOT NULL THEN RAISE EXCEPTION '%',v_state->>'block_reason' USING ERRCODE='23514'; END IF;
  INSERT INTO public.finance_approval_events(nonprofit_id,entity_type,entity_id,revision,content_hash,policy_revision,policy_hash,policy_snapshot,amount_cents,currency,actor_id,decision,note)
    VALUES(p_nonprofit_id,p_entity_type,p_entity_id,p_expected_revision,p_expected_content_hash,p_expected_policy_revision,p_expected_policy_hash,
      _internal.finance_approval_policy(p_nonprofit_id,p_entity_type),(v_state->>'amount_cents')::bigint,v_state->>'currency',v_actor,p_decision,v_note);
  v_state:=_internal.finance_approval_state(p_nonprofit_id,p_entity_type,p_entity_id);
  IF p_entity_type='invoice' THEN
    UPDATE public.vendor_invoices SET status=CASE WHEN (v_state->>'approved')::boolean THEN 'approved' ELSE 'pending' END,
      approved_by=CASE WHEN (v_state->>'approved')::boolean THEN v_actor END,approved_at=CASE WHEN (v_state->>'approved')::boolean THEN now() END,updated_at=now()
      WHERE id=p_entity_id AND nonprofit_id=p_nonprofit_id;
  ELSE
    UPDATE public.expense_requests SET status=CASE WHEN (v_state->>'rejected')::boolean THEN 'rejected' WHEN (v_state->>'approved')::boolean THEN 'approved' ELSE 'submitted' END,
      reviewed_by=v_actor,reviewed_at=now(),review_notes=v_note,updated_at=now() WHERE id=p_entity_id AND nonprofit_id=p_nonprofit_id;
  END IF;
  RETURN v_state;
END $$;

CREATE OR REPLACE FUNCTION public.get_finance_approval_state(p_nonprofit_id text,p_entity_type text,p_entity_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_state jsonb;
BEGIN
  PERFORM _internal.finance_approval_actor(p_nonprofit_id,false);
  v_state:=_internal.finance_approval_state(p_nonprofit_id,p_entity_type,p_entity_id);
  PERFORM _internal.finance_approval_actor(p_nonprofit_id,false);
  RETURN v_state;
END $$;

CREATE OR REPLACE FUNCTION public.get_finance_approval_policy(p_nonprofit_id text,p_entity_type text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_policy jsonb; v_can_manage boolean:=false;
BEGIN
  PERFORM _internal.finance_approval_actor(p_nonprofit_id,false);
  v_policy:=_internal.finance_approval_policy(p_nonprofit_id,p_entity_type);
  PERFORM _internal.finance_approval_actor(p_nonprofit_id,false);
  BEGIN
    PERFORM _internal.finance_approval_actor(p_nonprofit_id,true);
    v_can_manage:=true;
  EXCEPTION WHEN insufficient_privilege THEN
    v_can_manage:=false;
  END;
  RETURN v_policy||jsonb_build_object('can_manage_policy',v_can_manage);
END $$;

REVOKE ALL ON FUNCTION public.get_finance_approval_state(text,text,uuid),public.get_finance_approval_policy(text,text),public.set_finance_approval_policy(text,text,text,bigint,integer,bigint),public.record_finance_approval(text,text,uuid,bigint,text,bigint,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_finance_approval_state(text,text,uuid),public.get_finance_approval_policy(text,text),public.set_finance_approval_policy(text,text,text,bigint,integer,bigint),public.record_finance_approval(text,text,uuid,bigint,text,bigint,text,text,text) TO authenticated;

COMMIT;
