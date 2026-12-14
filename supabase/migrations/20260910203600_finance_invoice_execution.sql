-- Freeze the payable and provider company before a human confirms one bill dispatch.
-- Unknown provider outcomes retain their lease and block another bill until verified.
BEGIN;

CREATE TABLE public.finance_invoice_executions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits(id),
  invoice_id uuid NOT NULL REFERENCES public.vendor_invoices(id),
  invoice_revision bigint NOT NULL CHECK (invoice_revision>0),
  content_hash text NOT NULL CHECK (content_hash ~ '^[a-f0-9]{64}$'),
  policy_revision bigint NOT NULL CHECK (policy_revision>=0),
  policy_hash text NOT NULL CHECK (policy_hash ~ '^[a-f0-9]{64}$'),
  connector_id uuid NOT NULL REFERENCES public.integration_connectors(id),
  realm_id text NOT NULL CHECK (length(realm_id) BETWEEN 1 AND 64),
  vendor_ref text NOT NULL, account_ref text NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents BETWEEN 1 AND 9007199254740991),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'), invoice_date date NOT NULL,
  provider_body jsonb NOT NULL, approval_snapshot jsonb NOT NULL,
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[a-f0-9]{64}$'),
  client_request_id uuid NOT NULL, planned_by uuid NOT NULL,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','executing','written','rejected','unknown')),
  lease_token uuid, lease_expires_at timestamptz, confirmed_by uuid, confirmed_at timestamptz,
  provider_request_id text CHECK (provider_request_id ~ '^mlqbo_[a-f0-9]{40}$'),
  external_id text CHECK (external_id ~ '^[A-Za-z0-9_-]{1,200}$'),
  last_error text CHECK (length(last_error)<=2000),
  events jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(events)='array'),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (nonprofit_id,client_request_id),
  UNIQUE (realm_id,external_id),
  CHECK (status<>'written' OR external_id IS NOT NULL),
  CHECK (status='planned' OR (lease_token IS NOT NULL AND confirmed_by IS NOT NULL AND confirmed_at IS NOT NULL))
);
CREATE UNIQUE INDEX finance_invoice_one_dispatch ON public.finance_invoice_executions(invoice_id)
  WHERE status IN ('executing','unknown','written');
CREATE INDEX finance_invoice_receipt_lookup ON public.finance_invoice_executions(nonprofit_id,invoice_id,created_at DESC);
COMMENT ON TABLE public.finance_invoice_executions IS 'Durable immutable dispatch bindings and append-only status receipts. No soft deletion; canonical nonprofit_id supplies tenant scope.';
REVOKE ALL ON public.finance_invoice_executions FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT(id,nonprofit_id,invoice_id,invoice_revision,content_hash,policy_revision,policy_hash,
  connector_id,realm_id,vendor_ref,account_ref,amount_cents,currency,invoice_date,provider_body,
  approval_snapshot,fingerprint,client_request_id,planned_by,status,confirmed_by,confirmed_at,
  provider_request_id,external_id,last_error,events,created_at,updated_at)
  ON public.finance_invoice_executions TO authenticated;
ALTER TABLE public.finance_invoice_executions ENABLE ROW LEVEL SECURITY;
CREATE POLICY finance_invoice_receipt_read ON public.finance_invoice_executions FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.nonprofit_admins a WHERE a.nonprofit_id=finance_invoice_executions.nonprofit_id
    AND a.user_id=(SELECT auth.uid()) AND a.status='active'));

CREATE FUNCTION _internal.finance_invoice_execution_receipt(p_row public.finance_invoice_executions)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$ SELECT to_jsonb(p_row)-'lease_token'; $$;

CREATE FUNCTION _internal.finance_invoice_bill_matches(p_row public.finance_invoice_executions,p_external_id text,p_body jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
BEGIN
  IF jsonb_typeof(p_body) IS DISTINCT FROM 'object' OR jsonb_typeof(p_body->'Line') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
  RETURN coalesce(NOT (nullif(btrim(p_external_id),'') IS NULL
    OR p_body->>'Id' IS DISTINCT FROM p_external_id OR NOT coalesce(p_body @> p_row.provider_body,false)
    OR p_body->'TotalAmt' IS DISTINCT FROM to_jsonb(p_row.amount_cents::numeric/100)
    OR (p_body ? 'TxnTaxDetail' AND p_body#>'{TxnTaxDetail,TotalTax}' IS DISTINCT FROM '0'::jsonb)
    OR (p_body ? 'GlobalTaxCalculation' AND p_body->>'GlobalTaxCalculation' IS DISTINCT FROM 'NotApplicable')
    OR p_body ?| ARRAY['DiscountAmt','DiscountRate','TaxAmount']
    OR (p_body#>'{Line,0}') ?| ARRAY['DiscountAmt','DiscountRate','TaxAmount','TaxInclusiveAmt','Qty','UnitPrice']
    OR (p_body#>'{Line,0,AccountBasedExpenseLineDetail}') ?| ARRAY['DiscountAmt','DiscountRate','TaxAmount','TaxInclusiveAmt','Qty','UnitPrice','CustomerRef','ClassRef']
    OR (p_body#>'{Line,0,AccountBasedExpenseLineDetail}' ? 'BillableStatus'
      AND p_body#>>'{Line,0,AccountBasedExpenseLineDetail,BillableStatus}' IS DISTINCT FROM 'NotBillable')
    OR jsonb_array_length(p_body->'Line') IS DISTINCT FROM jsonb_array_length(p_row.provider_body->'Line')),false);
END $$;

CREATE FUNCTION public.plan_finance_invoice_execution(p_nonprofit_id text,p_invoice_id uuid,p_connector_id uuid,
  p_vendor_ref text,p_account_ref text,p_client_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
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
    PERFORM 1 FROM public.nonprofit_grants WHERE id=v_invoice.grant_id AND nonprofit_id=p_nonprofit_id FOR SHARE;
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
END $$;

CREATE FUNCTION public.get_finance_invoice_execution(p_nonprofit_id text,p_invoice_id uuid,p_execution_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_row public.finance_invoice_executions;
BEGIN
  PERFORM _internal.finance_approval_actor(p_nonprofit_id,false);
  SELECT * INTO v_row FROM public.finance_invoice_executions WHERE nonprofit_id=p_nonprofit_id AND invoice_id=p_invoice_id
    AND (p_execution_id IS NULL OR id=p_execution_id)
    ORDER BY (status IN ('executing','unknown','written')) DESC,created_at DESC,id DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'No execution receipt was found in this organization.' USING ERRCODE='P0002'; END IF;
  RETURN _internal.finance_invoice_execution_receipt(v_row);
END $$;

CREATE FUNCTION public.claim_finance_invoice_execution(p_nonprofit_id text,p_execution_id uuid,p_expected_fingerprint text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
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
    PERFORM 1 FROM public.nonprofit_grants WHERE id=v_invoice.grant_id AND nonprofit_id=p_nonprofit_id FOR SHARE;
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
END $$;

CREATE FUNCTION public.finish_finance_invoice_execution(p_nonprofit_id text,p_execution_id uuid,p_lease_token uuid,
  p_outcome text,p_request_id text,p_external_id text,p_error text,p_verified_body jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_row public.finance_invoice_executions;
BEGIN
  SELECT * INTO v_row FROM public.finance_invoice_executions WHERE id=p_execution_id AND nonprofit_id=p_nonprofit_id FOR UPDATE;
  IF NOT FOUND OR p_lease_token IS NULL OR p_lease_token IS DISTINCT FROM v_row.lease_token THEN
    RAISE EXCEPTION 'The held dispatch lease is required.' USING ERRCODE='42501';
  END IF;
  IF p_outcome IS NULL OR p_outcome NOT IN ('written','rejected','unknown') OR p_request_id IS NULL OR p_request_id !~ '^mlqbo_[a-f0-9]{40}$'
    OR (p_outcome='written' AND nullif(btrim(p_external_id),'') IS NULL)
    OR (p_outcome<>'written' AND p_external_id IS NOT NULL) THEN RAISE EXCEPTION 'Invalid provider completion.' USING ERRCODE='22023'; END IF;
  IF v_row.status=p_outcome AND v_row.provider_request_id=p_request_id AND v_row.external_id IS NOT DISTINCT FROM p_external_id THEN
    RETURN _internal.finance_invoice_execution_receipt(v_row);
  END IF;
  IF v_row.status NOT IN ('executing','unknown') OR (v_row.status='unknown' AND p_outcome<>'written')
    OR (v_row.provider_request_id IS NOT NULL AND v_row.provider_request_id<>p_request_id) THEN
    RAISE EXCEPTION 'The stored provider result cannot be rebound.' USING ERRCODE='40001';
  END IF;
  IF p_outcome='written' AND NOT _internal.finance_invoice_bill_matches(v_row,p_external_id,p_verified_body) THEN
    RAISE EXCEPTION 'The verified provider bill does not match this frozen plan.' USING ERRCODE='40001';
  END IF;
  UPDATE public.finance_invoice_executions SET status=p_outcome,provider_request_id=p_request_id,external_id=p_external_id,
    last_error=CASE WHEN p_outcome='written' THEN NULL ELSE left(p_error,2000) END,updated_at=now(),events=events||jsonb_build_array(jsonb_build_object(
      'status',p_outcome,'actor_kind','provider_transport','at',now(),'request_id',p_request_id,'external_id',p_external_id,
      'verified_total',CASE WHEN p_outcome='written' THEN p_verified_body->'TotalAmt' END,
      'verified_body_hash',CASE WHEN p_outcome='written' THEN encode(extensions.digest(p_verified_body::text,'sha256'),'hex') END))
    WHERE id=p_execution_id RETURNING * INTO v_row;
  RETURN _internal.finance_invoice_execution_receipt(v_row);
END $$;

CREATE FUNCTION public.recover_finance_invoice_execution(p_nonprofit_id text,p_execution_id uuid,p_expected_fingerprint text,
  p_external_id text,p_verified_body jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_row public.finance_invoice_executions;
BEGIN
  SELECT * INTO v_row FROM public.finance_invoice_executions WHERE id=p_execution_id AND nonprofit_id=p_nonprofit_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No execution receipt was found in this organization.' USING ERRCODE='P0002'; END IF;
  IF p_expected_fingerprint IS DISTINCT FROM v_row.fingerprint OR NOT _internal.finance_invoice_bill_matches(v_row,p_external_id,p_verified_body) THEN
    RAISE EXCEPTION 'The verified provider bill does not match this frozen plan.' USING ERRCODE='40001';
  END IF;
  IF v_row.status='written' AND v_row.external_id=p_external_id THEN RETURN _internal.finance_invoice_execution_receipt(v_row); END IF;
  IF v_row.status<>'unknown' THEN RAISE EXCEPTION 'Only an unknown dispatch can be recovered.' USING ERRCODE='40001'; END IF;
  UPDATE public.finance_invoice_executions SET status='written',external_id=p_external_id,last_error=NULL,updated_at=now(),
    events=events||jsonb_build_array(jsonb_build_object('status','written','actor_kind','provider_readback','at',now(),'external_id',p_external_id,
      'verified_total',p_verified_body->'TotalAmt','verified_body_hash',encode(extensions.digest(p_verified_body::text,'sha256'),'hex')))
    WHERE id=p_execution_id RETURNING * INTO v_row;
  RETURN _internal.finance_invoice_execution_receipt(v_row);
END $$;

CREATE FUNCTION public.guard_finance_invoice_execution()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE mutable text[]:=ARRAY['status','lease_token','lease_expires_at','confirmed_by','confirmed_at','provider_request_id','external_id','last_error','events','updated_at'];
BEGIN
  IF TG_OP IN ('DELETE','TRUNCATE') THEN RAISE EXCEPTION 'Execution receipts cannot be deleted.' USING ERRCODE='23000'; END IF;
  IF (to_jsonb(NEW)-mutable) IS DISTINCT FROM (to_jsonb(OLD)-mutable)
    OR jsonb_array_length(NEW.events)<>jsonb_array_length(OLD.events)+1
    OR NEW.events-(jsonb_array_length(NEW.events)-1) IS DISTINCT FROM OLD.events THEN
    RAISE EXCEPTION 'The execution binding and existing receipts are immutable.' USING ERRCODE='23000';
  END IF;
  IF (OLD.status='planned' AND NEW.status<>'executing')
    OR (OLD.status='executing' AND NEW.status NOT IN ('written','unknown','rejected'))
    OR (OLD.status='unknown' AND NEW.status<>'written') OR OLD.status IN ('written','rejected')
    OR (OLD.status<>'planned' AND (NEW.lease_token,NEW.lease_expires_at,NEW.confirmed_by,NEW.confirmed_at)
      IS DISTINCT FROM (OLD.lease_token,OLD.lease_expires_at,OLD.confirmed_by,OLD.confirmed_at)) THEN
    RAISE EXCEPTION 'Invalid execution receipt transition.' USING ERRCODE='23000';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER finance_execution_binding_guard BEFORE UPDATE OR DELETE ON public.finance_invoice_executions FOR EACH ROW EXECUTE FUNCTION public.guard_finance_invoice_execution();
CREATE TRIGGER finance_execution_no_truncate BEFORE TRUNCATE ON public.finance_invoice_executions FOR EACH STATEMENT EXECUTE FUNCTION public.guard_finance_invoice_execution();

CREATE FUNCTION public.guard_executed_finance_invoice()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.finance_invoice_executions WHERE invoice_id=OLD.id AND status IN ('executing','unknown','written'))
    AND (TG_OP='DELETE' OR public.finance_approval_content('invoice',to_jsonb(NEW)) IS DISTINCT FROM public.finance_approval_content('invoice',to_jsonb(OLD))) THEN
    RAISE EXCEPTION 'This payable has a dispatch receipt. Use an explicit correction workflow.' USING ERRCODE='42501';
  END IF;
  RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER finance_executed_invoice_guard BEFORE UPDATE OR DELETE ON public.vendor_invoices FOR EACH ROW EXECUTE FUNCTION public.guard_executed_finance_invoice();

REVOKE ALL ON FUNCTION _internal.finance_invoice_execution_receipt(public.finance_invoice_executions) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION _internal.finance_invoice_bill_matches(public.finance_invoice_executions,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.plan_finance_invoice_execution(text,uuid,uuid,text,text,uuid),public.get_finance_invoice_execution(text,uuid,uuid),public.claim_finance_invoice_execution(text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.plan_finance_invoice_execution(text,uuid,uuid,text,text,uuid),public.get_finance_invoice_execution(text,uuid,uuid),public.claim_finance_invoice_execution(text,uuid,text) TO authenticated;
REVOKE ALL ON FUNCTION public.finish_finance_invoice_execution(text,uuid,uuid,text,text,text,text,jsonb),public.recover_finance_invoice_execution(text,uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.finish_finance_invoice_execution(text,uuid,uuid,text,text,text,text,jsonb),public.recover_finance_invoice_execution(text,uuid,text,text,jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.guard_finance_invoice_execution(),public.guard_executed_finance_invoice() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
