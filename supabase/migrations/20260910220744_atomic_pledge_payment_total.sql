BEGIN;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_attribute WHERE attrelid = 'public.pledges'::regclass
    AND attname = 'currency' AND atttypid = 'text'::regtype AND NOT attisdropped) THEN
    RAISE EXCEPTION 'Apply the manual pledge creation currency migration before payment totals' USING ERRCODE = '55000';
  END IF;
END $$;

ALTER TABLE public.pledge_installments
  ADD COLUMN IF NOT EXISTS payment_revision bigint NOT NULL DEFAULT 0
  CHECK (payment_revision BETWEEN 0 AND 9007199254740991);

CREATE OR REPLACE FUNCTION public.bump_pledge_payment_revision()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.payment_revision := 0;
  ELSE
    IF OLD.payment_revision >= 9007199254740991 THEN
      RAISE EXCEPTION 'Installment revision range exhausted' USING ERRCODE = '23514';
    END IF;
    NEW.payment_revision := OLD.payment_revision + 1;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER bump_pledge_payment_revision
  BEFORE INSERT OR UPDATE ON public.pledge_installments
  FOR EACH ROW EXECUTE FUNCTION public.bump_pledge_payment_revision();
REVOKE ALL ON FUNCTION public.bump_pledge_payment_revision() FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.pledge_payment_operations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits(id) ON DELETE RESTRICT,
  operation_id uuid NOT NULL,
  pledge_id uuid NOT NULL REFERENCES public.pledges(id) ON DELETE RESTRICT,
  installment_id uuid NOT NULL REFERENCES public.pledge_installments(id) ON DELETE RESTRICT,
  expected_revision bigint NOT NULL CHECK (expected_revision >= 0),
  recorded_revision bigint NOT NULL CHECK (
    recorded_revision = expected_revision + 1 AND recorded_revision <= 9007199254740991
  ),
  total_received numeric(16,2) NOT NULL CHECK (
    total_received >= 0 AND total_received * 100 <= 9007199254740991
  ),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  received_on date,
  recorded_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz GENERATED ALWAYS AS (created_at) STORED NOT NULL,
  UNIQUE (nonprofit_id, operation_id),
  UNIQUE (installment_id, recorded_revision),
  CHECK ((total_received = 0 AND received_on IS NULL) OR (total_received > 0 AND received_on IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS pledge_payment_operations_pledge_idx ON public.pledge_payment_operations(pledge_id);
ALTER TABLE public.pledge_payment_operations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pledge_payment_operations FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.pledge_payment_operations TO authenticated;
CREATE POLICY pledge_payment_operations_select ON public.pledge_payment_operations
  FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL AND (
    _internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin()
  ));

CREATE OR REPLACE FUNCTION public.reject_pledge_payment_operation_mutation()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Pledge payment operation receipts are immutable' USING ERRCODE = '23514';
END $$;
CREATE TRIGGER reject_pledge_payment_operation_mutation
  BEFORE UPDATE OR DELETE ON public.pledge_payment_operations
  FOR EACH ROW EXECUTE FUNCTION public.reject_pledge_payment_operation_mutation();
CREATE TRIGGER reject_pledge_payment_operation_truncate
  BEFORE TRUNCATE ON public.pledge_payment_operations
  FOR EACH STATEMENT EXECUTE FUNCTION public.reject_pledge_payment_operation_mutation();
REVOKE ALL ON FUNCTION public.reject_pledge_payment_operation_mutation() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.record_pledge_payment_total(
  p_nonprofit_id text,
  p_operation_id uuid,
  p_pledge_id uuid,
  p_installment_id uuid,
  p_expected_revision bigint,
  p_total_received numeric,
  p_received_on date,
  p_expected_currency text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET timezone = 'UTC' AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_pledge public.pledges%ROWTYPE;
  v_installment public.pledge_installments%ROWTYPE;
  v_operation public.pledge_payment_operations%ROWTYPE;
  v_received_on date;
  v_received_total numeric;
  v_replayed boolean;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Sign in to record a received pledge total' USING ERRCODE = '42501';
  END IF;
  IF p_nonprofit_id IS NULL OR btrim(p_nonprofit_id) = '' OR p_operation_id IS NULL
    OR p_pledge_id IS NULL OR p_installment_id IS NULL OR p_expected_revision IS NULL
    OR p_expected_revision NOT BETWEEN 0 AND 9007199254740991
    OR p_total_received IS NULL OR p_total_received::text IN ('NaN','Infinity','-Infinity')
    OR p_total_received < 0 OR p_total_received * 100 > 9007199254740991
    OR coalesce(p_expected_currency, '') !~ '^[A-Z]{3}$'
    OR p_total_received * 100 <> trunc(p_total_received * 100) THEN
    RAISE EXCEPTION 'Invalid pledge payment total or operation identity' USING ERRCODE = '22023';
  END IF;
  IF NOT (coalesce(_internal.is_member_of_tenant(p_nonprofit_id), false)
    OR coalesce(_internal.is_platform_admin(), false)) THEN
    RAISE EXCEPTION 'Organization membership is required' USING ERRCODE = '42501';
  END IF;
  v_received_on := CASE WHEN p_total_received > 0 THEN p_received_on ELSE NULL END;
  IF p_total_received > 0 AND (v_received_on IS NULL OR NOT isfinite(v_received_on) OR v_received_on > current_date) THEN
    RAISE EXCEPTION 'Enter a valid received date no later than today' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_pledge FROM public.pledges
    WHERE id = p_pledge_id AND nonprofit_id = p_nonprofit_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The pledge is unavailable in this organization' USING ERRCODE = '22023';
  END IF;
  PERFORM id FROM public.pledge_installments
    WHERE pledge_id = p_pledge_id ORDER BY id FOR UPDATE;
  IF NOT (coalesce(_internal.is_member_of_tenant(p_nonprofit_id), false)
    OR coalesce(_internal.is_platform_admin(), false)) THEN
    RAISE EXCEPTION 'Organization membership is required' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_operation FROM public.pledge_payment_operations
    WHERE nonprofit_id = p_nonprofit_id AND operation_id = p_operation_id;
  v_replayed := FOUND;
  IF v_replayed THEN
    IF v_operation.recorded_by IS DISTINCT FROM v_actor
      OR v_operation.pledge_id IS DISTINCT FROM p_pledge_id
      OR v_operation.installment_id IS DISTINCT FROM p_installment_id
      OR v_operation.expected_revision IS DISTINCT FROM p_expected_revision
      OR v_operation.total_received IS DISTINCT FROM p_total_received
      OR v_operation.currency IS DISTINCT FROM p_expected_currency
      OR v_operation.received_on IS DISTINCT FROM v_received_on THEN
      RAISE EXCEPTION 'The operation id belongs to a different received-total request' USING ERRCODE = '23505';
    END IF;
  ELSE
    IF v_pledge.currency IS NULL OR v_pledge.currency !~ '^[A-Z]{3}$' THEN
      RAISE EXCEPTION 'Record an explicit pledge currency before recording a received total' USING ERRCODE = '22023';
    END IF;
    IF v_pledge.currency IS DISTINCT FROM p_expected_currency THEN
      RAISE EXCEPTION 'The pledge currency changed. Refresh before recording a received total' USING ERRCODE = '40001';
    END IF;
    IF v_pledge.deleted_at IS NOT NULL OR v_pledge.status IN ('cancelled','written_off') THEN
      RAISE EXCEPTION 'The pledge is no longer open for received-total recording' USING ERRCODE = '22023';
    END IF;
    IF v_pledge.total_amount * 100 > 9007199254740991 OR EXISTS (
      SELECT 1 FROM public.pledge_installments
      WHERE pledge_id = p_pledge_id AND deleted_at IS NULL
        AND (nonprofit_id <> p_nonprofit_id OR amount < 0 OR received_amount < 0
          OR amount * 100 > 9007199254740991 OR received_amount * 100 > 9007199254740991)
    ) THEN
      RAISE EXCEPTION 'The pledge schedule has inconsistent organization or amount data' USING ERRCODE = '23514';
    END IF;
    SELECT * INTO v_installment FROM public.pledge_installments
      WHERE id = p_installment_id AND pledge_id = p_pledge_id AND nonprofit_id = p_nonprofit_id
        AND deleted_at IS NULL AND status <> 'written_off';
    IF NOT FOUND THEN
      RAISE EXCEPTION 'The installment is unavailable for this pledge' USING ERRCODE = '22023';
    END IF;
    IF v_installment.payment_revision <> p_expected_revision THEN
      RAISE EXCEPTION 'The installment changed. Refresh before recording another total' USING ERRCODE = '40001';
    END IF;

    UPDATE public.pledge_installments SET
      received_amount = p_total_received,
      received_at = v_received_on,
      status = CASE WHEN p_total_received >= amount THEN 'received' ELSE 'scheduled' END
      WHERE id = p_installment_id AND pledge_id = p_pledge_id AND nonprofit_id = p_nonprofit_id
      RETURNING * INTO v_installment;
    SELECT coalesce(sum(received_amount), 0) INTO v_received_total FROM public.pledge_installments
      WHERE pledge_id = p_pledge_id AND nonprofit_id = p_nonprofit_id AND deleted_at IS NULL;
    IF v_received_total * 100 > 9007199254740991 THEN
      RAISE EXCEPTION 'The received total exceeds the supported range' USING ERRCODE = '23514';
    END IF;
    UPDATE public.pledges SET
      received_amount = v_received_total,
      status = CASE WHEN total_amount > 0 AND v_received_total >= total_amount THEN 'fulfilled' ELSE 'active' END
      WHERE id = p_pledge_id AND nonprofit_id = p_nonprofit_id
      RETURNING * INTO v_pledge;
    INSERT INTO public.pledge_payment_operations (
      nonprofit_id, operation_id, pledge_id, installment_id, expected_revision,
      recorded_revision, total_received, currency, received_on, recorded_by
    ) VALUES (
      p_nonprofit_id, p_operation_id, p_pledge_id, p_installment_id, p_expected_revision,
      v_installment.payment_revision, p_total_received, v_pledge.currency, v_received_on, v_actor
    ) RETURNING * INTO v_operation;
  END IF;
  RETURN jsonb_build_object(
    'operation', to_jsonb(v_operation),
    'replayed', v_replayed,
    'pledge', to_jsonb(v_pledge),
    'installments', (SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.sequence_number, i.id), '[]'::jsonb)
      FROM public.pledge_installments i
      WHERE i.pledge_id = p_pledge_id AND i.nonprofit_id = p_nonprofit_id AND i.deleted_at IS NULL)
  );
END $$;
REVOKE ALL ON FUNCTION public.record_pledge_payment_total(text,uuid,uuid,uuid,bigint,numeric,date,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_pledge_payment_total(text,uuid,uuid,uuid,bigint,numeric,date,text) TO authenticated;

COMMIT;
