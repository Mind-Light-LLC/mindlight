BEGIN;

ALTER TABLE public.grant_allocations ADD COLUMN IF NOT EXISTS currency text;
ALTER TABLE public.grant_allocations ADD COLUMN IF NOT EXISTS currency_evidence jsonb;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.grant_allocations'::regclass AND conname='grant_allocation_currency_evidence_pair') THEN
    ALTER TABLE public.grant_allocations ADD CONSTRAINT grant_allocation_currency_evidence_pair CHECK (
      (currency IS NULL AND currency_evidence IS NULL) OR
      (currency IS NOT NULL AND currency_evidence IS NOT NULL AND currency ~ '^[A-Z]{3}$' AND jsonb_typeof(currency_evidence)='object')
    );
  END IF;
END $$;
COMMENT ON COLUMN public.grant_allocations.currency IS 'Explicit denomination for allocated_amount, stored as major numeric(14,2) units. NULL means unknown; no currency is inferred from amount_requested or existing expenses.';
COMMENT ON COLUMN public.grant_allocations.currency_evidence IS 'Server-stamped human currency evidence for the allocation scope. This is denomination evidence, not a legal allowability verdict or proof of award balance.';

CREATE OR REPLACE FUNCTION _internal.finance_currency_scale(p_currency text)
RETURNS integer LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $$
  -- SIX ISO 4217 List One, published 2026-01-01. Denomination is not provider support.
  SELECT CASE
    WHEN p_currency=ANY(string_to_array('BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF',' ')) THEN 0
    WHEN p_currency=ANY(string_to_array(
      'AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BMD BND BOB BOV BRL BSD BTN BWP BYN BZD CAD CDF CHE CHF CHW '||
      'CNY COP COU CRC CUP CVE CZK DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GTQ GYD HKD HNL HTG HUF '||
      'IDR ILS INR IRR JMD KES KGS KHR KPW KYD KZT LAK LBP LKR LRD LSL MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK '||
      'MXN MXV MYR MZN NAD NGN NIO NOK NPR NZD PAB PEN PGK PHP PKR PLN QAR RON RSD RUB SAR SBD SCR SDG SEK SGD SHP '||
      'SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TOP TRY TTD TWD TZS UAH USD USN UYU UZS VED VES WST XAD XCD XCG YER ZAR ZMW ZWG',' ')) THEN 2
    WHEN p_currency=ANY(string_to_array('BHD IQD JOD KWD LYD OMR TND',' ')) THEN 3
    WHEN p_currency=ANY(string_to_array('CLF UYW',' ')) THEN 4
    ELSE NULL
  END;
$$;

CREATE OR REPLACE FUNCTION _internal.finance_allocation_currency_scope(p_row jsonb)
RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $$
  SELECT encode(extensions.digest(coalesce(jsonb_object_agg(e.key,e.value),'{}'::jsonb)::text,'sha256'),'hex')
  FROM jsonb_each(p_row) e WHERE e.key=ANY(ARRAY[
    'id','nonprofit_id','grant_id','program_id','site_id','service_ref','allocated_amount','currency',
    'time_window_start','time_window_end','cost_category','cost_categories','restriction_basis','status','approved_by','approved_at'
  ]);
$$;

CREATE OR REPLACE FUNCTION _internal.finance_allocation_currency_is_current(p_row jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path='' AS $$
  SELECT coalesce(
    _internal.finance_currency_scale(p_row->>'currency') IS NOT NULL
    AND jsonb_typeof(p_row->'currency_evidence')='object'
    AND p_row->'currency_evidence'->>'version'='1'
    AND p_row->'currency_evidence'->>'kind'='manual_entry'
    AND nullif(btrim(p_row->'currency_evidence'->>'reference'),'') IS NOT NULL
    AND nullif(p_row->'currency_evidence'->>'actor_id','') IS NOT NULL
    AND nullif(p_row->'currency_evidence'->>'recorded_at','') IS NOT NULL
    AND p_row->'currency_evidence'->>'scope_hash'=_internal.finance_allocation_currency_scope(p_row),false);
$$;

CREATE OR REPLACE FUNCTION public.guard_finance_allocation_currency_evidence()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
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
  PERFORM 1 FROM public.nonprofit_grants g WHERE g.id=NEW.grant_id AND g.nonprofit_id=NEW.nonprofit_id FOR SHARE;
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
END $$;
DROP TRIGGER IF EXISTS guard_grant_allocation_currency_evidence ON public.grant_allocations;
CREATE TRIGGER guard_grant_allocation_currency_evidence BEFORE INSERT OR UPDATE ON public.grant_allocations
FOR EACH ROW EXECUTE FUNCTION public.guard_finance_allocation_currency_evidence();

CREATE OR REPLACE FUNCTION public.set_finance_allocation_currency(
  p_nonprofit_id text,p_allocation_id uuid,p_currency text,p_evidence_reference text,p_expected_updated_at timestamptz
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_allocation public.grant_allocations;
BEGIN
  PERFORM _internal.finance_approval_actor(p_nonprofit_id,true);
  SELECT * INTO v_allocation FROM public.grant_allocations
    WHERE id=p_allocation_id AND nonprofit_id=p_nonprofit_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Allocation was not found in this organization.' USING ERRCODE='P0002'; END IF;
  IF p_expected_updated_at IS NULL OR p_expected_updated_at IS DISTINCT FROM v_allocation.updated_at THEN
    RAISE EXCEPTION 'The allocation changed. Reload its current scope before recording currency evidence.' USING ERRCODE='40001';
  END IF;
  UPDATE public.grant_allocations SET currency=p_currency,currency_evidence=jsonb_build_object('reference',p_evidence_reference),updated_at=clock_timestamp()
    WHERE id=v_allocation.id RETURNING * INTO v_allocation;
  RETURN to_jsonb(v_allocation)||jsonb_build_object('currency_evidence_current',_internal.finance_allocation_currency_is_current(to_jsonb(v_allocation)));
END $$;

REVOKE ALL ON FUNCTION _internal.finance_currency_scale(text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION _internal.finance_allocation_currency_scope(jsonb) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION _internal.finance_allocation_currency_is_current(jsonb) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.guard_finance_allocation_currency_evidence() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.set_finance_allocation_currency(text,uuid,text,text,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.set_finance_allocation_currency(text,uuid,text,text,timestamptz) TO authenticated;

COMMIT;
