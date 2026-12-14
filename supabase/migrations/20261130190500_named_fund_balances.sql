-- 20261130190500_named_fund_balances.sql
--
-- Named-fund ledger attribution and derived balances (ASC 958).
--
-- 1. Adds nullable fund_id FK and partial index to public.financial_transactions
--    so ledger revenue and expense lines can be attributed to a named fund.
-- 2. Creates public.v_named_fund_balances with security_invoker = on using
--    pre-aggregated subqueries per (nonprofit_id, fund_id) to avoid Cartesian
--    fan-out across donations, financial_transactions, and net_asset_releases.
-- 3. Updates public.record_net_asset_release to enforce the exact ledger-summed
--    remaining restricted fund balance ceiling.
--
-- Additive only. No em dashes.

ALTER TABLE public.financial_transactions
  ADD COLUMN IF NOT EXISTS fund_id uuid REFERENCES public.nonprofit_funds(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_financial_transactions_fund_id
  ON public.financial_transactions (fund_id)
  WHERE fund_id IS NOT NULL;

COMMENT ON COLUMN public.financial_transactions.fund_id IS
  'Optional FK to public.nonprofit_funds(id) attributing ledger income or expense rows to a named fund.';

CREATE OR REPLACE VIEW public.v_named_fund_balances
WITH (security_invoker = on)
AS
WITH donation_rollups AS (
  SELECT
    don.nonprofit_id,
    don.fund_id,
    SUM(don.amount)::numeric AS donation_inflows
  FROM public.donations don
  WHERE don.fund_id IS NOT NULL
    AND don.status = 'completed'
    AND NOT COALESCE(don.is_agency_transaction, false)
  GROUP BY don.nonprofit_id, don.fund_id
),
tx_rollups AS (
  SELECT
    ft.nonprofit_id,
    ft.fund_id,
    COALESCE(
      SUM(
        CASE
          WHEN ft.transaction_type IN ('income', 'revenue', 'deposit')
            AND COALESCE(ft.match_kind, '') <> 'donation'
            AND ft.matched_donation_id IS NULL
          THEN ABS(ft.amount)
          ELSE 0::numeric
        END
      ),
      0::numeric
    )::numeric AS ledger_inflows,
    COALESCE(
      SUM(
        CASE
          WHEN ft.transaction_type = 'expense'
          THEN ABS(ft.amount)
          ELSE 0::numeric
        END
      ),
      0::numeric
    )::numeric AS tagged_expenses
  FROM public.financial_transactions ft
  WHERE ft.fund_id IS NOT NULL
    AND NOT COALESCE(ft.is_agency_transaction, false)
    AND COALESCE(ft.status, '') NOT IN ('void', 'voided', 'cancelled', 'canceled', 'rejected')
  GROUP BY ft.nonprofit_id, ft.fund_id
),
release_rollups AS (
  SELECT
    nar.nonprofit_id,
    nar.fund_id,
    SUM(nar.amount)::numeric AS released_amount
  FROM public.net_asset_releases nar
  WHERE nar.fund_id IS NOT NULL
    AND nar.deleted_at IS NULL
  GROUP BY nar.nonprofit_id, nar.fund_id
)
SELECT
  f.id AS fund_id,
  f.nonprofit_id,
  f.name AS fund_name,
  f.type AS fund_type,
  f.status,
  f.expires_at,
  COALESCE(f.balance, 0)::numeric AS starting_balance,
  COALESCE(d.donation_inflows, 0)::numeric AS donation_inflows,
  COALESCE(tx.ledger_inflows, 0)::numeric AS ledger_inflows,
  COALESCE(tx.tagged_expenses, 0)::numeric AS tagged_expenses,
  COALESCE(rel.released_amount, 0)::numeric AS released_amount,
  (
    COALESCE(f.balance, 0)
    + COALESCE(d.donation_inflows, 0)
    + COALESCE(tx.ledger_inflows, 0)
  )::numeric AS opening_balance,
  (
    COALESCE(tx.tagged_expenses, 0)
    + COALESCE(rel.released_amount, 0)
  )::numeric AS spent_to_date,
  GREATEST(
    0::numeric,
    COALESCE(f.balance, 0)
    + COALESCE(d.donation_inflows, 0)
    + COALESCE(tx.ledger_inflows, 0)
    - COALESCE(tx.tagged_expenses, 0)
    - COALESCE(rel.released_amount, 0)
  )::numeric AS remaining_balance
FROM public.nonprofit_funds f
LEFT JOIN donation_rollups d
  ON d.nonprofit_id = f.nonprofit_id
  AND d.fund_id = f.id
LEFT JOIN tx_rollups tx
  ON tx.nonprofit_id = f.nonprofit_id
  AND tx.fund_id = f.id
LEFT JOIN release_rollups rel
  ON rel.nonprofit_id = f.nonprofit_id
  AND rel.fund_id = f.id;

REVOKE ALL ON TABLE public.v_named_fund_balances FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.v_named_fund_balances TO authenticated, service_role;

COMMENT ON VIEW public.v_named_fund_balances IS
  'Per-fund ledger-summed balances (security_invoker = on): starting fund balance plus completed non-agency donations and unmatched ledger inflows minus tagged expenses and recorded net asset releases.';

CREATE OR REPLACE FUNCTION public.list_named_fund_balances(p_nonprofit_id text)
RETURNS SETOF public.v_named_fund_balances
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT *
  FROM public.v_named_fund_balances
  WHERE nonprofit_id = p_nonprofit_id
  ORDER BY fund_name ASC;
$$;

REVOKE ALL ON FUNCTION public.list_named_fund_balances(text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_named_fund_balances(text)
  TO authenticated, service_role;

COMMENT ON FUNCTION public.list_named_fund_balances(text) IS
  'Tenant-scoped SECURITY INVOKER reader over public.v_named_fund_balances ordered by fund_name.';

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
  v_donation_inflows numeric;
  v_ledger_inflows numeric;
  v_tagged_expenses numeric;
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

  SELECT COALESCE(SUM(don.amount), 0)
  INTO v_donation_inflows
  FROM public.donations don
  WHERE don.nonprofit_id = p_nonprofit_id
    AND don.fund_id = p_fund_id
    AND don.status = 'completed'
    AND NOT COALESCE(don.is_agency_transaction, false);

  SELECT
    COALESCE(
      SUM(
        CASE
          WHEN ft.transaction_type IN ('income', 'revenue', 'deposit')
            AND COALESCE(ft.match_kind, '') <> 'donation'
            AND ft.matched_donation_id IS NULL
          THEN ABS(ft.amount)
          ELSE 0
        END
      ),
      0
    ),
    COALESCE(
      SUM(
        CASE
          WHEN ft.transaction_type = 'expense'
          THEN ABS(ft.amount)
          ELSE 0
        END
      ),
      0
    )
  INTO v_ledger_inflows, v_tagged_expenses
  FROM public.financial_transactions ft
  WHERE ft.nonprofit_id = p_nonprofit_id
    AND ft.fund_id = p_fund_id
    AND NOT COALESCE(ft.is_agency_transaction, false)
    AND COALESCE(ft.status, '') NOT IN ('void', 'voided', 'cancelled', 'canceled', 'rejected');

  SELECT COALESCE(SUM(nar.amount), 0)
  INTO v_prior_released
  FROM public.net_asset_releases nar
  WHERE nar.fund_id = p_fund_id
    AND nar.nonprofit_id = p_nonprofit_id
    AND nar.deleted_at IS NULL;

  v_remaining :=
    COALESCE(v_fund.balance, 0)
    + v_donation_inflows
    + v_ledger_inflows
    - v_tagged_expenses
    - v_prior_released;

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
  'Records an ASC 958 net asset release from donor restriction after capability, open fiscal period, fund restriction class, and ledger-summed remaining restricted balance checks.';
