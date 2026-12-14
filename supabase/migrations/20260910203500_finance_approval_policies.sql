BEGIN;

ALTER TABLE public.vendor_invoices
  ADD COLUMN approval_revision bigint NOT NULL DEFAULT 1 CHECK (approval_revision > 0);
ALTER TABLE public.vendor_invoices ADD COLUMN invoice_date date;
ALTER TABLE public.vendor_invoices
  ADD COLUMN currency text CHECK (currency IS NULL OR currency ~ '^[A-Z]{3}$');
ALTER TABLE public.expense_requests
  ADD COLUMN approval_revision bigint NOT NULL DEFAULT 1 CHECK (approval_revision > 0);
ALTER TABLE public.expense_requests
  ADD COLUMN currency text CHECK (currency IS NULL OR currency ~ '^[A-Z]{3}$');
ALTER TABLE public.vendors
  ADD COLUMN finance_identity_revision bigint NOT NULL DEFAULT 1 CHECK (finance_identity_revision > 0);

CREATE TABLE public.finance_approval_policies (
  id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  nonprofit_id text NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (entity_type IN ('invoice','expense_request')),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  threshold_minor_units bigint NOT NULL CHECK (threshold_minor_units BETWEEN 0 AND 9007199254740991),
  required_approvals integer NOT NULL CHECK (required_approvals BETWEEN 1 AND 10),
  revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (nonprofit_id,entity_type)
);
CREATE TABLE public.finance_approval_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL,
  entity_type text NOT NULL CHECK (entity_type IN ('invoice','expense_request')),
  entity_id uuid NOT NULL,
  revision bigint NOT NULL CHECK (revision > 0),
  content_hash text NOT NULL CHECK (content_hash ~ '^[a-f0-9]{64}$'),
  policy_revision bigint NOT NULL CHECK (policy_revision >= 0),
  policy_hash text NOT NULL CHECK (policy_hash ~ '^[a-f0-9]{64}$'),
  policy_snapshot jsonb NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  currency text,
  actor_id uuid NOT NULL,
  decision text NOT NULL CHECK (decision IN ('approve','reject')),
  note text CHECK (length(note) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (decision <> 'reject' OR nullif(btrim(note),'') IS NOT NULL),
  UNIQUE (nonprofit_id,entity_type,entity_id,revision,content_hash,policy_revision,policy_hash,actor_id)
);
COMMENT ON TABLE public.finance_approval_events IS 'Immutable human decisions. Actor and tenant identifiers survive account or subject deletion; only guarded RPCs insert events.';
REVOKE ALL ON public.finance_approval_policies,public.finance_approval_events FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.finance_approval_policies,public.finance_approval_events TO authenticated;
ALTER TABLE public.finance_approval_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_approval_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY finance_approval_policy_read ON public.finance_approval_policies FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.nonprofit_admins a WHERE a.nonprofit_id=finance_approval_policies.nonprofit_id AND a.user_id=(SELECT auth.uid()) AND a.status='active'));
CREATE POLICY finance_approval_event_read ON public.finance_approval_events FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.nonprofit_admins a WHERE a.nonprofit_id=finance_approval_events.nonprofit_id AND a.user_id=(SELECT auth.uid()) AND a.status='active'));

CREATE FUNCTION public.finance_approval_content(p_entity_type text,p_record jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $$
  SELECT coalesce(jsonb_object_agg(e.key,e.value),'{}'::jsonb)
  FROM jsonb_each(p_record) e WHERE e.key=ANY(CASE p_entity_type
    WHEN 'invoice' THEN ARRAY['id','nonprofit_id','vendor_id','created_by','invoice_number','description','amount','invoice_date','due_date','currency','expense_category','fund_id','grant_id','notes','attachment_url','business_unit']
    WHEN 'expense_request' THEN ARRAY['id','nonprofit_id','submitted_by','description','amount','currency','category','expense_date','receipt_url','notes','business_unit']
    WHEN 'vendor' THEN ARRAY['id','nonprofit_id','name','category','contact_name','contact_email','contact_phone','payment_terms','w9_status','notes','is_active']
    ELSE ARRAY[]::text[] END);
$$;

CREATE FUNCTION _internal.finance_approval_actor(p_nonprofit_id text,p_write boolean)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid:=auth.uid();
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.nonprofit_admins a WHERE a.nonprofit_id=p_nonprofit_id AND a.user_id=v_actor AND a.status='active'
      AND (NOT p_write OR (a.role IN ('owner','admin') AND a.permissions->'can_access_financials'='true'::jsonb))
  ) THEN RAISE EXCEPTION 'Active finance authority is required for this organization.' USING ERRCODE='42501'; END IF;
  RETURN v_actor;
END $$;

CREATE FUNCTION _internal.finance_approval_policy(p_nonprofit_id text,p_entity_type text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_row public.finance_approval_policies; v_policy jsonb;
BEGIN
  IF p_entity_type IS NULL OR p_entity_type NOT IN ('invoice','expense_request') OR nullif(btrim(p_nonprofit_id),'') IS NULL THEN
    RAISE EXCEPTION 'Invalid finance approval subject.' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock_shared(hashtextextended('finance-approval-policy:'||jsonb_build_array(p_nonprofit_id,p_entity_type)::text,0));
  SELECT * INTO v_row FROM public.finance_approval_policies WHERE nonprofit_id=p_nonprofit_id AND entity_type=p_entity_type;
  v_policy:=jsonb_build_object('nonprofit_id',p_nonprofit_id,'entity_type',p_entity_type,
    'policy_revision',coalesce(v_row.revision,0),'currency',v_row.currency,
    'threshold_minor_units',coalesce(v_row.threshold_minor_units,0),'required_approvals',coalesce(v_row.required_approvals,1),'distinct_approvers',true);
  RETURN v_policy||jsonb_build_object('policy_hash',encode(extensions.digest(v_policy::text,'sha256'),'hex'));
END $$;

CREATE FUNCTION _internal.finance_approval_state(p_nonprofit_id text,p_entity_type text,p_entity_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_invoice public.vendor_invoices; v_expense public.expense_requests; v_vendor public.vendors;
  v_subject jsonb; v_content jsonb; v_policy jsonb; v_hash text; v_revision bigint; v_amount bigint; v_currency text;
  v_required integer; v_count integer; v_rejected boolean; v_block text; v_actor_decision text;
BEGIN
  IF p_entity_type='invoice' THEN
    SELECT * INTO v_invoice FROM public.vendor_invoices WHERE id=p_entity_id AND nonprofit_id=p_nonprofit_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Finance subject was not found in this organization.' USING ERRCODE='P0002'; END IF;
    SELECT * INTO v_vendor FROM public.vendors WHERE id=v_invoice.vendor_id AND nonprofit_id=p_nonprofit_id FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Invoice vendor must belong to the same organization.' USING ERRCODE='23514'; END IF;
    v_subject:=to_jsonb(v_invoice);
    v_content:=jsonb_build_object('vendor',public.finance_approval_content('vendor',to_jsonb(v_vendor)),'vendor_revision',v_vendor.finance_identity_revision);
  ELSIF p_entity_type='expense_request' THEN
    SELECT * INTO v_expense FROM public.expense_requests WHERE id=p_entity_id AND nonprofit_id=p_nonprofit_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Finance subject was not found in this organization.' USING ERRCODE='P0002'; END IF;
    v_subject:=to_jsonb(v_expense); v_content:='{}'::jsonb;
  ELSE RAISE EXCEPTION 'Invalid finance approval subject.' USING ERRCODE='22023'; END IF;
  v_revision:=(v_subject->>'approval_revision')::bigint;
  v_amount:=(v_subject->>'amount')::bigint; v_currency:=v_subject->>'currency';
  v_content:=v_content||jsonb_build_object('version',1,'entity_type',p_entity_type,'subject',public.finance_approval_content(p_entity_type,v_subject));
  v_hash:=encode(extensions.digest(v_content::text,'sha256'),'hex');
  v_policy:=_internal.finance_approval_policy(p_nonprofit_id,p_entity_type);
  v_required:=(v_policy->>'required_approvals')::integer;
  IF v_amount<=0 THEN v_block:='Amount must be positive.';
  ELSIF (v_policy->>'policy_revision')::bigint>0 AND v_currency IS NULL THEN v_block:='Set the record currency before approval.';
  ELSIF (v_policy->>'policy_revision')::bigint>0 AND v_currency IS DISTINCT FROM v_policy->>'currency' THEN v_block:='Record currency does not match the approval policy.';
  ELSIF v_amount<(v_policy->>'threshold_minor_units')::bigint THEN v_required:=1;
  END IF;
  SELECT count(DISTINCT e.actor_id) FILTER (WHERE e.decision='approve' AND EXISTS (
      SELECT 1 FROM public.nonprofit_admins a WHERE a.nonprofit_id=p_nonprofit_id AND a.user_id=e.actor_id AND a.status='active'
        AND a.role IN ('owner','admin') AND a.permissions->'can_access_financials'='true'::jsonb)),coalesce(bool_or(e.decision='reject'),false),max(e.decision) FILTER (WHERE e.actor_id=auth.uid())
    INTO v_count,v_rejected,v_actor_decision FROM public.finance_approval_events e
    WHERE e.nonprofit_id=p_nonprofit_id AND e.entity_type=p_entity_type AND e.entity_id=p_entity_id
      AND e.revision=v_revision AND e.content_hash=v_hash AND e.policy_revision=(v_policy->>'policy_revision')::bigint AND e.policy_hash=v_policy->>'policy_hash';
  RETURN v_policy||jsonb_build_object('entity_id',p_entity_id,'revision',v_revision,'content_hash',v_hash,'content',v_content,'amount_cents',v_amount,
    'currency',v_currency,'policy_currency',v_policy->>'currency','required_approvals',v_required,'approval_count',v_count,'actor_decision',v_actor_decision,'approved',v_block IS NULL AND NOT v_rejected AND v_count>=v_required,'rejected',v_rejected,'block_reason',v_block);
END $$;

CREATE FUNCTION public.get_finance_approval_state(p_nonprofit_id text,p_entity_type text,p_entity_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM _internal.finance_approval_actor(p_nonprofit_id,false);
  RETURN _internal.finance_approval_state(p_nonprofit_id,p_entity_type,p_entity_id);
END $$;
CREATE FUNCTION public.get_finance_approval_policy(p_nonprofit_id text,p_entity_type text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM _internal.finance_approval_actor(p_nonprofit_id,false);
  RETURN _internal.finance_approval_policy(p_nonprofit_id,p_entity_type);
END $$;

CREATE FUNCTION public.set_finance_approval_policy(p_nonprofit_id text,p_entity_type text,p_currency text,p_threshold_minor_units bigint,p_required_approvals integer,p_expected_policy_revision bigint)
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

CREATE FUNCTION public.record_finance_approval(p_nonprofit_id text,p_entity_type text,p_entity_id uuid,p_expected_revision bigint,p_expected_content_hash text,p_expected_policy_revision bigint,p_expected_policy_hash text,p_decision text,p_notes text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid; v_state jsonb; v_note text:=nullif(btrim(p_notes),'');
BEGIN
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  IF p_decision IS NULL OR p_decision NOT IN ('approve','reject') OR (p_decision='reject' AND v_note IS NULL) OR length(v_note)>2000 THEN
    RAISE EXCEPTION 'Choose approve or reject; rejection needs a reason of at most 2000 characters.' USING ERRCODE='23514';
  END IF;
  v_state:=_internal.finance_approval_state(p_nonprofit_id,p_entity_type,p_entity_id);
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

CREATE FUNCTION public.guard_finance_approval_record()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE v_kind text:=CASE WHEN TG_TABLE_NAME='vendor_invoices' THEN 'invoice' ELSE 'expense_request' END;
  v_new jsonb:=to_jsonb(NEW); v_old jsonb; v_owner boolean; v_protected text[]; v_changed boolean;
BEGIN
  SELECT current_user=pg_get_userbyid(c.relowner) INTO v_owner FROM pg_class c WHERE c.oid=TG_RELID;
  v_protected:=CASE WHEN v_kind='invoice' THEN ARRAY['approved_by','approved_at'] ELSE ARRAY['reviewed_by','reviewed_at','review_notes'] END;
  IF TG_OP='INSERT' THEN
    IF NOT v_owner AND (NEW.approval_revision<>1 OR NEW.status NOT IN ('draft','pending','submitted')
      OR EXISTS(SELECT 1 FROM unnest(v_protected) k WHERE v_new->>k IS NOT NULL)) THEN
      RAISE EXCEPTION 'Approval state is assigned only by the finance approval RPC.' USING ERRCODE='42501';
    END IF;
    NEW.approval_revision:=1;
  ELSE
    v_old:=to_jsonb(OLD);
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.nonprofit_id IS DISTINCT FROM OLD.nonprofit_id OR NEW.approval_revision IS DISTINCT FROM OLD.approval_revision
      OR v_new->>'created_by' IS DISTINCT FROM v_old->>'created_by' OR v_new->>'submitted_by' IS DISTINCT FROM v_old->>'submitted_by' THEN
      RAISE EXCEPTION 'Finance subject identity and revision cannot be overwritten.' USING ERRCODE='42501';
    END IF;
    IF NOT v_owner AND ((NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('approved','rejected'))
      OR EXISTS(SELECT 1 FROM unnest(v_protected) k WHERE v_new->k IS DISTINCT FROM v_old->k)) THEN
      RAISE EXCEPTION 'Approval state is assigned only by the finance approval RPC.' USING ERRCODE='42501';
    END IF;
    v_changed:=public.finance_approval_content(v_kind,v_new) IS DISTINCT FROM public.finance_approval_content(v_kind,v_old);
    IF v_changed THEN
      NEW.approval_revision:=OLD.approval_revision+1;
      IF v_kind='invoice' THEN
        NEW.approved_by:=NULL; NEW.approved_at:=NULL;
        IF OLD.status IN ('approved','rejected') THEN NEW.status:='pending'; END IF;
      ELSE
        NEW.reviewed_by:=NULL; NEW.reviewed_at:=NULL; NEW.review_notes:=NULL;
        IF OLD.status IN ('approved','rejected') THEN NEW.status:='submitted'; END IF;
      END IF;
    END IF;
  END IF;
  IF v_kind='invoice' THEN
    PERFORM 1 FROM public.vendors v WHERE v.id=NEW.vendor_id AND v.nonprofit_id=NEW.nonprofit_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Invoice vendor must belong to the same organization.' USING ERRCODE='23514'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_finance_approval_invoice BEFORE INSERT OR UPDATE ON public.vendor_invoices FOR EACH ROW EXECUTE FUNCTION public.guard_finance_approval_record();
CREATE TRIGGER guard_finance_approval_expense BEFORE INSERT OR UPDATE ON public.expense_requests FOR EACH ROW EXECUTE FUNCTION public.guard_finance_approval_record();

CREATE FUNCTION public.prevent_finance_approval_subject_reuse()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF EXISTS(SELECT 1 FROM public.finance_approval_events e WHERE e.nonprofit_id=NEW.nonprofit_id AND e.entity_id=NEW.id
    AND e.entity_type=CASE WHEN TG_TABLE_NAME='vendor_invoices' THEN 'invoice' ELSE 'expense_request' END) THEN
    RAISE EXCEPTION 'This finance record ID has approval history and cannot be reused.' USING ERRCODE='23505';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER finance_approval_invoice_identity BEFORE INSERT ON public.vendor_invoices FOR EACH ROW EXECUTE FUNCTION public.prevent_finance_approval_subject_reuse();
CREATE TRIGGER finance_approval_expense_identity BEFORE INSERT ON public.expense_requests FOR EACH ROW EXECUTE FUNCTION public.prevent_finance_approval_subject_reuse();

CREATE FUNCTION public.guard_finance_approval_vendor()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF TG_OP='INSERT' THEN NEW.finance_identity_revision:=1;
  ELSE
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.nonprofit_id IS DISTINCT FROM OLD.nonprofit_id OR NEW.finance_identity_revision IS DISTINCT FROM OLD.finance_identity_revision THEN
      RAISE EXCEPTION 'Vendor identity and revision cannot be overwritten.' USING ERRCODE='42501';
    END IF;
    IF public.finance_approval_content('vendor',to_jsonb(NEW)) IS DISTINCT FROM public.finance_approval_content('vendor',to_jsonb(OLD)) THEN
      NEW.finance_identity_revision:=OLD.finance_identity_revision+1;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_finance_approval_vendor BEFORE INSERT OR UPDATE ON public.vendors FOR EACH ROW EXECUTE FUNCTION public.guard_finance_approval_vendor();
CREATE FUNCTION public.prevent_finance_approval_event_change()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN RAISE EXCEPTION 'Finance approval events are immutable.' USING ERRCODE='23000'; END $$;
CREATE TRIGGER finance_approval_events_immutable BEFORE UPDATE OR DELETE ON public.finance_approval_events FOR EACH ROW EXECUTE FUNCTION public.prevent_finance_approval_event_change();
CREATE TRIGGER finance_approval_events_no_truncate BEFORE TRUNCATE ON public.finance_approval_events FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_finance_approval_event_change();

REVOKE ALL ON FUNCTION public.finance_approval_content(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.finance_approval_content(text,jsonb) TO authenticated,service_role;
REVOKE ALL ON FUNCTION _internal.finance_approval_actor(text,boolean),_internal.finance_approval_policy(text,text),_internal.finance_approval_state(text,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.get_finance_approval_state(text,text,uuid),public.get_finance_approval_policy(text,text),public.set_finance_approval_policy(text,text,text,bigint,integer,bigint),public.record_finance_approval(text,text,uuid,bigint,text,bigint,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_finance_approval_state(text,text,uuid),public.get_finance_approval_policy(text,text),public.set_finance_approval_policy(text,text,text,bigint,integer,bigint),public.record_finance_approval(text,text,uuid,bigint,text,bigint,text,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.guard_finance_approval_record(),public.guard_finance_approval_vendor(),public.prevent_finance_approval_event_change() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.prevent_finance_approval_subject_reuse() FROM PUBLIC,anon,authenticated,service_role;

COMMIT;
