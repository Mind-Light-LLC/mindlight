-- 20261130190400_net_asset_release_rpc.sql
--
-- Governed restriction release write path for public.net_asset_releases (ASC 958).
--
-- Attaches public.finance_operating_audit() to public.net_asset_releases so every
-- insert, update, and delete writes a tamper-evident finance audit receipt, and
-- adds public.record_net_asset_release(...) as the sole browser-callable writer.
--
-- Additive only. Verifies caller authentication and feature:financial_command_center
-- capability, refuses closed or locked fiscal periods, locks the active restricted
-- fund row FOR UPDATE, enforces perpetual endowment spending-policy rules and the
-- remaining restricted fund balance ceiling, passes tenant_id explicitly, and
-- revokes PUBLIC and anon EXECUTE per the post-lockdown definer contract.

DROP TRIGGER IF EXISTS audit_finance_net_asset_releases ON public.net_asset_releases;
CREATE TRIGGER audit_finance_net_asset_releases
  AFTER INSERT OR UPDATE OR DELETE ON public.net_asset_releases
  FOR EACH ROW EXECUTE FUNCTION public.finance_operating_audit();

CREATE OR REPLACE FUNCTION public.record_net_asset_release(
  p_nonprofit_id text,
  p_fund_id uuid,
  p_amount numeric,
  p_released_on date,
  p_satisfied_by text,
  p_note text DEFAULT NULL
)
RETURNS public.net_asset_releases
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_fund public.nonprofit_funds%ROWTYPE;
  v_amount numeric;
  v_prior_released numeric;
  v_remaining numeric;
  v_clean_note text;
  v_inserted public.net_asset_releases%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL
    OR p_nonprofit_id IS NULL
    OR btrim(p_nonprofit_id) = ''
    OR public.user_has_capability(p_nonprofit_id, 'feature:financial_command_center') IS NOT TRUE THEN
    RAISE EXCEPTION 'Insufficient privilege to record a restriction release for this organization'
      USING ERRCODE = '42501';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 OR round(p_amount, 2) <= 0 THEN
    RAISE EXCEPTION 'Release amount must be greater than zero'
      USING ERRCODE = '23514';
  END IF;

  v_amount := round(p_amount, 2);

  IF p_released_on IS NULL THEN
    RAISE EXCEPTION 'Release date is required'
      USING ERRCODE = '23514';
  END IF;

  IF p_satisfied_by IS NULL
    OR p_satisfied_by NOT IN ('time', 'purpose', 'time_and_purpose', 'perpetual_spending_policy') THEN
    RAISE EXCEPTION 'Invalid satisfaction basis for restriction release'
      USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.fiscal_periods fp
    WHERE fp.nonprofit_id = p_nonprofit_id
      AND fp.deleted_at IS NULL
      AND fp.period_start <= p_released_on
      AND fp.period_end >= p_released_on
      AND fp.status <> 'draft'
  ) THEN
    RAISE EXCEPTION 'Cannot record restriction release in a closed or locked fiscal period'
      USING ERRCODE = '23514';
  END IF;

  IF p_fund_id IS NULL THEN
    RAISE EXCEPTION 'Active restricted fund not found for this organization'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT *
  INTO v_fund
  FROM public.nonprofit_funds
  WHERE id = p_fund_id
    AND nonprofit_id = p_nonprofit_id
    AND status = 'active'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active restricted fund not found for this organization'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_fund.type = 'unrestricted' THEN
    RAISE EXCEPTION 'Cannot record a restriction release against an unrestricted fund'
      USING ERRCODE = '23514';
  END IF;

  IF v_fund.type = 'permanently' AND p_satisfied_by <> 'perpetual_spending_policy' THEN
    RAISE EXCEPTION 'Permanently restricted funds require perpetual_spending_policy satisfaction basis'
      USING ERRCODE = '23514';
  END IF;

  v_prior_released := COALESCE(
    (
      SELECT SUM(nar.amount)
      FROM public.net_asset_releases nar
      WHERE nar.fund_id = p_fund_id
        AND nar.nonprofit_id = p_nonprofit_id
        AND nar.deleted_at IS NULL
    ),
    0
  );
  v_remaining := COALESCE(v_fund.balance, 0) - v_prior_released;

  IF v_amount > v_remaining THEN
    RAISE EXCEPTION 'Release amount exceeds remaining restricted fund balance'
      USING ERRCODE = '23514';
  END IF;

  v_clean_note := NULLIF(btrim(COALESCE(p_note, '')), '');

  INSERT INTO public.net_asset_releases (
    nonprofit_id,
    tenant_id,
    fund_id,
    released_on,
    amount,
    satisfied_by,
    note,
    source_system
  )
  VALUES (
    p_nonprofit_id,
    p_nonprofit_id,
    p_fund_id,
    p_released_on,
    v_amount,
    p_satisfied_by,
    v_clean_note,
    'manual'
  )
  RETURNING * INTO v_inserted;

  RETURN v_inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.record_net_asset_release(text, uuid, numeric, date, text, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_net_asset_release(text, uuid, numeric, date, text, text)
  TO authenticated, service_role;

COMMENT ON FUNCTION public.record_net_asset_release(text, uuid, numeric, date, text, text) IS
  'Records an ASC 958 net asset release from donor restriction after capability, open fiscal period, fund restriction class, and remaining restricted balance checks.';
