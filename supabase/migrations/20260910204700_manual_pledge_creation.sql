-- F2.4a: one member-scoped creation transaction for the approved manual pledge schedule.
BEGIN;

DO $$
DECLARE writer pg_catalog.pg_roles%ROWTYPE;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'finance_pledge_creator') THEN
    CREATE ROLE finance_pledge_creator NOLOGIN INHERIT NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION;
  END IF;
  SELECT * INTO writer FROM pg_roles WHERE rolname = 'finance_pledge_creator';
  IF writer.rolcanlogin OR writer.rolsuper OR writer.rolbypassrls OR writer.rolcreaterole
    OR writer.rolcreatedb OR writer.rolreplication OR NOT writer.rolinherit
    OR EXISTS (SELECT 1 FROM pg_auth_members WHERE member = writer.oid AND roleid <> 'authenticated'::regrole)
    OR EXISTS (SELECT 1 FROM pg_class WHERE relowner = writer.oid AND oid IN (
      'public.pledges'::regclass, 'public.pledge_installments'::regclass, 'public.crm_contacts'::regclass))
    OR pg_has_role('authenticated', writer.oid, 'MEMBER') OR pg_has_role('anon', writer.oid, 'MEMBER')
    OR pg_has_role('service_role', writer.oid, 'MEMBER') THEN
    RAISE EXCEPTION 'The pledge creation role must preserve authenticated RLS without caller inheritance' USING ERRCODE = '42501';
  END IF;
  EXECUTE format('GRANT finance_pledge_creator TO %I', current_user);
END $$;
GRANT authenticated TO finance_pledge_creator;
GRANT USAGE ON SCHEMA _internal TO finance_pledge_creator;

CREATE TABLE _internal.pledge_creation_operations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits(id) ON DELETE RESTRICT,
  request_id uuid NOT NULL,
  pledge_id uuid NOT NULL UNIQUE REFERENCES public.pledges(id) ON DELETE RESTRICT,
  created_by uuid NOT NULL,
  approved_input jsonb NOT NULL CHECK (jsonb_typeof(approved_input) = 'object'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (nonprofit_id, request_id)
);
ALTER TABLE _internal.pledge_creation_operations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON _internal.pledge_creation_operations FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON _internal.pledge_creation_operations TO finance_pledge_creator;
CREATE POLICY pledge_creation_operations_read ON _internal.pledge_creation_operations
  FOR SELECT TO finance_pledge_creator
  USING (created_by = auth.uid() AND (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin()));
CREATE POLICY pledge_creation_operations_insert ON _internal.pledge_creation_operations
  FOR INSERT TO finance_pledge_creator
  WITH CHECK (created_by = auth.uid() AND (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin()));
CREATE OR REPLACE FUNCTION _internal.reject_pledge_creation_operation_mutation()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Pledge creation operation receipts are immutable' USING ERRCODE = '23514';
END $$;
REVOKE ALL ON FUNCTION _internal.reject_pledge_creation_operation_mutation() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER reject_pledge_creation_operation_mutation
  BEFORE UPDATE OR DELETE ON _internal.pledge_creation_operations
  FOR EACH ROW EXECUTE FUNCTION _internal.reject_pledge_creation_operation_mutation();
CREATE TRIGGER reject_pledge_creation_operation_truncate
  BEFORE TRUNCATE ON _internal.pledge_creation_operations
  FOR EACH STATEMENT EXECUTE FUNCTION _internal.reject_pledge_creation_operation_mutation();

ALTER TABLE public.pledges ADD COLUMN IF NOT EXISTS currency text;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.pledges'::regclass AND conname = 'pledges_currency_code_check') THEN
    ALTER TABLE public.pledges ADD CONSTRAINT pledges_currency_code_check
      CHECK (currency IS NULL OR currency ~ '^[A-Z]{3}$');
  END IF;
END $$;
COMMENT ON COLUMN public.pledges.currency IS 'Recorded currency code. NULL means unknown; legacy amounts are not inferred to be USD.';

CREATE OR REPLACE FUNCTION public.guard_manual_pledge_creation_binding()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM _internal.pledge_creation_operations WHERE pledge_id = OLD.id) THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Archive this pledge; its creation receipt must remain available for retries.' USING ERRCODE = '23514';
    END IF;
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.nonprofit_id IS DISTINCT FROM OLD.nonprofit_id
      OR NEW.source IS DISTINCT FROM OLD.source OR NEW.external_id IS DISTINCT FROM OLD.external_id
      OR NEW.source_record_id IS DISTINCT FROM OLD.source_record_id
      OR NEW.source_system IS DISTINCT FROM OLD.source_system OR NEW.connector_id IS DISTINCT FROM OLD.connector_id
      OR NEW.created_at IS DISTINCT FROM OLD.created_at
      OR NEW.raw_data->'manual_creation' IS DISTINCT FROM OLD.raw_data->'manual_creation'
      OR NEW.raw_data->'created_by' IS DISTINCT FROM OLD.raw_data->'created_by' THEN
      RAISE EXCEPTION 'The manual pledge creation binding is immutable.' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
REVOKE ALL ON FUNCTION public.guard_manual_pledge_creation_binding() FROM PUBLIC, anon, authenticated, service_role;
DROP TRIGGER IF EXISTS guard_manual_pledge_creation_binding ON public.pledges;
CREATE TRIGGER guard_manual_pledge_creation_binding BEFORE UPDATE OR DELETE ON public.pledges
  FOR EACH ROW EXECUTE FUNCTION public.guard_manual_pledge_creation_binding();

CREATE OR REPLACE FUNCTION public.create_manual_pledge(
  p_nonprofit_id text, p_request_id uuid, p_pledge jsonb, p_installments jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_new boolean;
  v_operation _internal.pledge_creation_operations%ROWTYPE;
  v_pledge public.pledges;
  v_total numeric;
  v_sum numeric := 0;
  v_amount numeric;
  v_sequence integer := 0;
  v_line jsonb;
  v_schedule jsonb := '[]'::jsonb;
  v_input jsonb;
  v_request jsonb;
  v_date date;
  v_final_date date;
  v_promised_at date;
  v_contact uuid;
  v_conditional boolean;
  v_restriction text;
BEGIN
  IF v_actor IS NULL OR NOT (
    coalesce(_internal.is_member_of_tenant(p_nonprofit_id), false)
    OR coalesce(_internal.is_platform_admin(), false)
  ) THEN
    RAISE EXCEPTION 'You cannot create pledges for this organization.' USING ERRCODE = '42501';
  END IF;
  IF p_nonprofit_id IS NULL OR btrim(p_nonprofit_id) = '' OR p_request_id IS NULL
    OR jsonb_typeof(p_pledge) IS DISTINCT FROM 'object'
    OR jsonb_typeof(p_installments) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Supply an organization, request ID, pledge and schedule.' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_installments) NOT BETWEEN 1 AND 600 THEN
    RAISE EXCEPTION 'A pledge needs between 1 and 600 installments.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_object_keys(p_pledge) AS k(key) WHERE key <> ALL (ARRAY[
    'donor_name', 'crm_contact_id', 'promised_at', 'total_amount', 'currency', 'is_conditional',
    'condition_description', 'restriction_type', 'restriction_purpose', 'fund', 'campaign'
  ])) THEN
    RAISE EXCEPTION 'Unsupported pledge field.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_each(p_pledge) AS f(key, value)
    WHERE key NOT IN ('total_amount', 'is_conditional') AND value <> 'null'::jsonb AND jsonb_typeof(value) <> 'string')
    OR jsonb_typeof(p_pledge->'donor_name') IS DISTINCT FROM 'string'
    OR coalesce(btrim(p_pledge->>'donor_name'), '') = ''
    OR coalesce(p_pledge->>'currency', '') !~ '^[A-Z]{3}$'
    OR coalesce(p_pledge->>'promised_at', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    OR jsonb_typeof(p_pledge->'total_amount') IS DISTINCT FROM 'number'
    OR NOT (p_pledge ? 'is_conditional')
    OR jsonb_typeof(p_pledge->'is_conditional') NOT IN ('boolean', 'null')
    OR NOT (p_pledge ? 'restriction_type') THEN
    RAISE EXCEPTION 'Enter a donor, amount, currency, promise date and explicit classifications.' USING ERRCODE = '22023';
  END IF;
  v_total := (p_pledge->>'total_amount')::numeric;
  IF NOT (v_total > 0 AND v_total * 100 <= 9007199254740991) OR trunc(v_total, 2) <> v_total THEN
    RAISE EXCEPTION 'Pledge amount must be positive whole cents within the supported range.' USING ERRCODE = '22023';
  END IF;
  v_promised_at := (p_pledge->>'promised_at')::date;
  IF to_char(v_promised_at, 'YYYY-MM-DD') <> p_pledge->>'promised_at' THEN
    RAISE EXCEPTION 'Enter a valid promise date.' USING ERRCODE = '22023';
  END IF;
  v_conditional := (p_pledge->>'is_conditional')::boolean;
  v_restriction := p_pledge->>'restriction_type';
  IF v_restriction IS NOT NULL AND v_restriction NOT IN ('unrestricted', 'temporarily', 'permanently') THEN
    RAISE EXCEPTION 'Unsupported restriction classification.' USING ERRCODE = '22023';
  END IF;
  IF v_conditional AND coalesce(btrim(p_pledge->>'condition_description'), '') = '' THEN
    RAISE EXCEPTION 'Describe the condition on this promise.' USING ERRCODE = '22023';
  END IF;
  v_contact := nullif(p_pledge->>'crm_contact_id', '')::uuid;
  IF v_contact IS NOT NULL THEN
    PERFORM 1 FROM public.crm_contacts WHERE id = v_contact AND nonprofit_id = p_nonprofit_id FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'The selected donor contact is unavailable for this organization.' USING ERRCODE = '42501';
    END IF;
  END IF;

  FOR v_line IN SELECT value FROM jsonb_array_elements(p_installments)
    ORDER BY (value->>'sequence_number')::numeric
  LOOP
    v_sequence := v_sequence + 1;
    IF jsonb_typeof(v_line) IS DISTINCT FROM 'object'
      OR jsonb_typeof(v_line->'sequence_number') IS DISTINCT FROM 'number'
      OR (v_line->>'sequence_number')::numeric IS DISTINCT FROM v_sequence::numeric
      OR jsonb_typeof(v_line->'amount') IS DISTINCT FROM 'number'
      OR jsonb_typeof(v_line->'due_date') IS DISTINCT FROM 'string'
      OR coalesce(v_line->>'due_date', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      OR EXISTS (SELECT 1 FROM jsonb_object_keys(v_line) AS k(key) WHERE key NOT IN ('sequence_number', 'due_date', 'amount')) THEN
      RAISE EXCEPTION 'Every installment needs a unique consecutive sequence, amount and due date.' USING ERRCODE = '22023';
    END IF;
    v_amount := (v_line->>'amount')::numeric;
    v_date := (v_line->>'due_date')::date;
    IF NOT (v_amount > 0 AND v_amount * 100 <= 9007199254740991) OR trunc(v_amount, 2) <> v_amount
      OR to_char(v_date, 'YYYY-MM-DD') <> v_line->>'due_date' OR v_date < v_final_date THEN
      RAISE EXCEPTION 'Installments need positive whole-cent amounts and dates in sequence.' USING ERRCODE = '22023';
    END IF;
    v_sum := v_sum + v_amount;
    v_final_date := v_date;
    v_schedule := v_schedule || jsonb_build_array(jsonb_build_object(
      'sequence_number', v_sequence, 'due_date', v_date, 'amount', v_amount));
  END LOOP;
  IF v_sum <> v_total THEN
    RAISE EXCEPTION 'The installments do not add up to the pledge total.' USING ERRCODE = '22023';
  END IF;
  v_input := jsonb_build_object(
    'donor_name', btrim(p_pledge->>'donor_name'), 'crm_contact_id', v_contact,
    'promised_at', v_promised_at, 'total_amount', v_total, 'currency', p_pledge->>'currency',
    'is_conditional', v_conditional, 'condition_description', nullif(btrim(p_pledge->>'condition_description'), ''),
    'restriction_type', v_restriction, 'restriction_purpose', nullif(btrim(p_pledge->>'restriction_purpose'), ''),
    'fund', nullif(btrim(p_pledge->>'fund'), ''), 'campaign', nullif(btrim(p_pledge->>'campaign'), ''));
  v_request := jsonb_build_object('pledge', v_input, 'installments', v_schedule);

  INSERT INTO public.pledges (
    nonprofit_id, source, external_id, donor_name, crm_contact_id, promised_at, total_amount,
    currency, is_conditional, condition_description, restriction_type, restriction_purpose,
    fund, campaign, expected_final_date, source_system, source_record_id, raw_data
  ) VALUES (
    p_nonprofit_id, 'manual', p_request_id::text, v_input->>'donor_name', v_contact, v_promised_at, v_total,
    v_input->>'currency', v_conditional, v_input->>'condition_description', v_restriction, v_input->>'restriction_purpose',
    v_input->>'fund', v_input->>'campaign', v_final_date, 'mindlight', p_request_id::text,
    jsonb_build_object('manual_creation', v_request, 'created_by', v_actor)
  ) ON CONFLICT (nonprofit_id, source, external_id) DO NOTHING RETURNING * INTO v_pledge;

  v_new := FOUND;
  IF v_new THEN
    INSERT INTO public.pledge_installments (nonprofit_id, pledge_id, sequence_number, due_date, amount, source_system, source_record_id)
      SELECT p_nonprofit_id, v_pledge.id, (line->>'sequence_number')::integer,
        (line->>'due_date')::date, (line->>'amount')::numeric, 'mindlight',
        p_request_id::text || ':' || (line->>'sequence_number')
      FROM jsonb_array_elements(v_schedule) AS s(line);
  ELSE
    SELECT * INTO v_pledge FROM public.pledges
      WHERE nonprofit_id = p_nonprofit_id AND source = 'manual' AND external_id = p_request_id::text FOR UPDATE;
  END IF;
  IF NOT (coalesce(_internal.is_member_of_tenant(p_nonprofit_id), false)
    OR coalesce(_internal.is_platform_admin(), false)) THEN
    RAISE EXCEPTION 'Organization membership is required after creation waits' USING ERRCODE = '42501';
  END IF;
  IF v_new THEN
    INSERT INTO _internal.pledge_creation_operations (nonprofit_id, request_id, pledge_id, created_by, approved_input)
      VALUES (p_nonprofit_id, p_request_id, v_pledge.id, v_actor, v_request) RETURNING * INTO v_operation;
  ELSE
    SELECT * INTO v_operation FROM _internal.pledge_creation_operations
      WHERE nonprofit_id = p_nonprofit_id AND request_id = p_request_id AND pledge_id = v_pledge.id;
    IF NOT FOUND OR v_pledge.deleted_at IS NOT NULL OR v_pledge.connector_id IS NOT NULL
      OR v_operation.created_by IS DISTINCT FROM v_actor OR v_operation.approved_input IS DISTINCT FROM v_request THEN
      RAISE EXCEPTION 'This request ID has already been used for a different pledge or actor. Review the existing record.' USING ERRCODE = '23505';
    END IF;
  END IF;
  IF NOT (coalesce(_internal.is_member_of_tenant(p_nonprofit_id), false)
    OR coalesce(_internal.is_platform_admin(), false)) THEN
    RAISE EXCEPTION 'Organization membership is required to return this creation receipt' USING ERRCODE = '42501';
  END IF;
  RETURN to_jsonb(v_pledge) || jsonb_build_object('creation_operation', to_jsonb(v_operation), 'installments', (
    SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.sequence_number), '[]'::jsonb)
    FROM public.pledge_installments i WHERE i.pledge_id = v_pledge.id AND i.nonprofit_id = p_nonprofit_id AND i.deleted_at IS NULL
  ));
END $$;
REVOKE ALL ON FUNCTION public.create_manual_pledge(text, uuid, jsonb, jsonb) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.create_manual_pledge(text, uuid, jsonb, jsonb) TO authenticated;
GRANT CREATE ON SCHEMA public TO finance_pledge_creator;
ALTER FUNCTION public.create_manual_pledge(text, uuid, jsonb, jsonb) OWNER TO finance_pledge_creator;
REVOKE CREATE ON SCHEMA public FROM finance_pledge_creator;

CREATE OR REPLACE VIEW public.v_contributions_receivable_maturity WITH (security_invoker = on) AS
  SELECT p.nonprofit_id, extract(year FROM i.due_date)::integer AS due_year,
    count(*) AS installment_count, sum(i.amount - i.received_amount) AS amount_outstanding, p.currency
  FROM public.pledge_installments i
  JOIN public.pledges p ON p.id = i.pledge_id AND p.nonprofit_id = i.nonprofit_id
  WHERE p.deleted_at IS NULL AND i.deleted_at IS NULL AND p.status = 'active'
    AND p.is_conditional IS FALSE AND i.status IN ('scheduled', 'past_due')
    AND i.due_date IS NOT NULL AND i.amount - i.received_amount > 0
  GROUP BY p.nonprofit_id, extract(year FROM i.due_date), p.currency;

COMMIT;
