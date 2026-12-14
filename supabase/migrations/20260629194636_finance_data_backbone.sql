-- Finance data backbone: the tables the finance tab already queries but that do
-- not yet exist, plus program attribution on transactions and server-side
-- aggregates. Makes the finance feature (currently a shell that fails soft to
-- empty) real.
--
-- Plan: .claude/plans/2026-06-29-financial-integration-ingestor (depends-on:
-- the finance-data-backbone slice). Risk tier RED (RLS + financial data).
--
-- Deviations from the literal finance-data-backbone spec, made to MATCH the
-- existing live consumers (so the tab works without UI churn). Each is a
-- deliberate, flagged choice:
--   1. nonprofit_funds uses column `type` with the SHORT value space
--      ('unrestricted' | 'temporarily' | 'permanently'), not `restriction_type`
--      with '_restricted' suffixes. Reason: src/hooks/useFunds.ts filters
--      `f.type === 'temporarily'`. Matching the consumer avoids breaking the
--      fund split on the Overview and Funds tabs. Adds `expires_at` (useFunds
--      FundRecord) too.
--   2. nonprofit_goals carries `goal_type` (src/hooks/useGoals.ts GoalInput) and
--      status value space includes 'cancelled' (softDeleteGoal sets it).
--   3. The cash table is `financial_accounts` (what CashLiquidityTab queries via
--      queryFinancialAccounts, reading balance / institution_name /
--      account_type), NOT a new `bank_accounts`. The spec proposed consolidating
--      into bank_accounts; that would break the live CashLiquidityTab. We keep
--      the consumer's table name. Runway reads this table.
--   4. nonprofit_id is TEXT (public.nonprofits.id is TEXT); program FKs target
--      public.nonprofit_programs(id) (uuid). Mirrors 20260601030000_program_outcomes.sql.
--   5. RLS mirrors program_outcomes exactly: member read/write via
--      _internal.is_member_of_tenant(nonprofit_id), _internal.is_platform_admin()
--      override, dedicated service_role FOR ALL. No public/anon read (org-internal
--      financial data; fails closed).
--
-- Idempotent + forward-only. Additive only (new tables, one new nullable column,
-- new views/RPC). No destructive alter. Does NOT touch public.nonprofits, so the
-- prevent_mass_delete / tr_audit_nonprofits triggers are not on this path.

BEGIN;

-- ───────────────────────────────────────────────────────────────────────────
-- 1. nonprofit_funds (fund ledger) — matches useFunds FundRecord
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nonprofit_funds (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  -- Short value space to match the existing UI filter (useFunds).
  type         TEXT NOT NULL DEFAULT 'unrestricted'
                 CHECK (type IN ('unrestricted', 'temporarily', 'permanently')),
  balance      NUMERIC(14,2) NOT NULL DEFAULT 0,
  -- Optional link when a restricted fund maps to one program.
  program_id   UUID REFERENCES public.nonprofit_programs(id) ON DELETE SET NULL,
  description  TEXT,
  -- For temporarily restricted funds with a release date (useFunds FundRecord).
  expires_at   TIMESTAMPTZ,
  status       TEXT NOT NULL DEFAULT 'active'
                 CHECK (status IN ('active', 'closed')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_nonprofit_funds_nonprofit_id
  ON public.nonprofit_funds (nonprofit_id);

-- ───────────────────────────────────────────────────────────────────────────
-- 2. budgets + budget_line_items
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.budgets (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  fiscal_year  INTEGER,
  period_start DATE,
  period_end   DATE,
  status       TEXT NOT NULL DEFAULT 'draft'
                 CHECK (status IN ('draft', 'active', 'archived')),
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_budgets_nonprofit_status
  ON public.budgets (nonprofit_id, status);
-- getActiveBudget filters status='active' then .single(); guarantee at most one
-- active budget per org so .single() never throws on duplicates.
CREATE UNIQUE INDEX IF NOT EXISTS uniq_budgets_one_active_per_org
  ON public.budgets (nonprofit_id) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS public.budget_line_items (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id   TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  budget_id      UUID NOT NULL REFERENCES public.budgets(id) ON DELETE CASCADE,
  -- The per-program planned amount: the "separate senior food delivery from a
  -- lumped food budget" lever.
  program_id     UUID REFERENCES public.nonprofit_programs(id) ON DELETE SET NULL,
  category       TEXT,
  planned_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  notes          TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_budget_line_items_budget_id
  ON public.budget_line_items (budget_id);
CREATE INDEX IF NOT EXISTS idx_budget_line_items_nonprofit_id
  ON public.budget_line_items (nonprofit_id);
CREATE INDEX IF NOT EXISTS idx_budget_line_items_program_id
  ON public.budget_line_items (program_id);

-- ───────────────────────────────────────────────────────────────────────────
-- 3. financial_accounts (real cash for liquidity/runway) — matches
--    CashLiquidityTab/AccountList (balance, institution_name, account_type)
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.financial_accounts (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id     TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  name             TEXT NOT NULL,
  institution_name TEXT,
  account_type     TEXT,
  balance          NUMERIC(14,2) NOT NULL DEFAULT 0,
  currency         TEXT NOT NULL DEFAULT 'USD',
  -- Optional link to a Plaid-synced account; nullable so manual cash entry works.
  plaid_account_id TEXT,
  is_active        BOOLEAN NOT NULL DEFAULT true,
  as_of            TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_financial_accounts_nonprofit_id
  ON public.financial_accounts (nonprofit_id);

-- ───────────────────────────────────────────────────────────────────────────
-- 4. nonprofit_goals — matches useGoals GoalInput (goal_type, target/current,
--    target_date, status incl. 'cancelled')
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.nonprofit_goals (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id   TEXT NOT NULL REFERENCES public.nonprofits(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  goal_type      TEXT,
  target_amount  NUMERIC(14,2) NOT NULL DEFAULT 0,
  current_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  target_date    DATE,
  program_id     UUID REFERENCES public.nonprofit_programs(id) ON DELETE SET NULL,
  status         TEXT NOT NULL DEFAULT 'active'
                   CHECK (status IN ('active', 'cancelled', 'completed')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_nonprofit_goals_nonprofit_id
  ON public.nonprofit_goals (nonprofit_id);

-- ───────────────────────────────────────────────────────────────────────────
-- 5. financial_transactions.program_id (real FK attribution; keep program_area)
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.financial_transactions
  ADD COLUMN IF NOT EXISTS program_id UUID
    REFERENCES public.nonprofit_programs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_financial_transactions_program_id
  ON public.financial_transactions (program_id);

-- Backfill program_id from the free-text program_area where it matches exactly
-- one program name (case-insensitive, trimmed) for that org. Zero/multiple
-- matches leave program_id NULL (expected, not an error). Touches only
-- financial_transactions rows; does not write public.nonprofits.
UPDATE public.financial_transactions ft
SET program_id = m.program_id
FROM (
  -- HAVING below guarantees exactly one distinct p.id per group, so any picker
  -- works; array_agg avoids min()/max() which have no uuid overload in Postgres.
  SELECT t.id AS txn_id, (array_agg(p.id))[1] AS program_id
  FROM public.financial_transactions t
  JOIN public.nonprofit_programs p
    ON p.nonprofit_id = t.nonprofit_id
   AND lower(btrim(p.name)) = lower(btrim(t.program_area))
  WHERE t.program_id IS NULL
    AND t.program_area IS NOT NULL
    AND btrim(t.program_area) <> ''
  GROUP BY t.id
  HAVING count(DISTINCT p.id) = 1
) m
WHERE ft.id = m.txn_id;

-- ───────────────────────────────────────────────────────────────────────────
-- 6. updated_at triggers (existing baseline helper)
-- ───────────────────────────────────────────────────────────────────────────

DROP TRIGGER IF EXISTS trg_nonprofit_funds_updated_at ON public.nonprofit_funds;
CREATE TRIGGER trg_nonprofit_funds_updated_at
  BEFORE UPDATE ON public.nonprofit_funds
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_budgets_updated_at ON public.budgets;
CREATE TRIGGER trg_budgets_updated_at
  BEFORE UPDATE ON public.budgets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_budget_line_items_updated_at ON public.budget_line_items;
CREATE TRIGGER trg_budget_line_items_updated_at
  BEFORE UPDATE ON public.budget_line_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_financial_accounts_updated_at ON public.financial_accounts;
CREATE TRIGGER trg_financial_accounts_updated_at
  BEFORE UPDATE ON public.financial_accounts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_nonprofit_goals_updated_at ON public.nonprofit_goals;
CREATE TRIGGER trg_nonprofit_goals_updated_at
  BEFORE UPDATE ON public.nonprofit_goals
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ───────────────────────────────────────────────────────────────────────────
-- 7. Row Level Security (mirrors program_outcomes; fails closed, no anon read)
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.nonprofit_funds      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budgets              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_line_items    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_accounts   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nonprofit_goals      ENABLE ROW LEVEL SECURITY;

-- nonprofit_funds
DROP POLICY IF EXISTS nonprofit_funds_org_read ON public.nonprofit_funds;
CREATE POLICY nonprofit_funds_org_read ON public.nonprofit_funds
  FOR SELECT USING (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin());
DROP POLICY IF EXISTS nonprofit_funds_org_write ON public.nonprofit_funds;
CREATE POLICY nonprofit_funds_org_write ON public.nonprofit_funds
  FOR ALL USING (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin())
  WITH CHECK (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin());
DROP POLICY IF EXISTS nonprofit_funds_service_all ON public.nonprofit_funds;
CREATE POLICY nonprofit_funds_service_all ON public.nonprofit_funds
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- budgets
DROP POLICY IF EXISTS budgets_org_read ON public.budgets;
CREATE POLICY budgets_org_read ON public.budgets
  FOR SELECT USING (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin());
DROP POLICY IF EXISTS budgets_org_write ON public.budgets;
CREATE POLICY budgets_org_write ON public.budgets
  FOR ALL USING (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin())
  WITH CHECK (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin());
DROP POLICY IF EXISTS budgets_service_all ON public.budgets;
CREATE POLICY budgets_service_all ON public.budgets
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- budget_line_items
DROP POLICY IF EXISTS budget_line_items_org_read ON public.budget_line_items;
CREATE POLICY budget_line_items_org_read ON public.budget_line_items
  FOR SELECT USING (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin());
DROP POLICY IF EXISTS budget_line_items_org_write ON public.budget_line_items;
CREATE POLICY budget_line_items_org_write ON public.budget_line_items
  FOR ALL USING (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin())
  WITH CHECK (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin());
DROP POLICY IF EXISTS budget_line_items_service_all ON public.budget_line_items;
CREATE POLICY budget_line_items_service_all ON public.budget_line_items
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- financial_accounts
DROP POLICY IF EXISTS financial_accounts_org_read ON public.financial_accounts;
CREATE POLICY financial_accounts_org_read ON public.financial_accounts
  FOR SELECT USING (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin());
DROP POLICY IF EXISTS financial_accounts_org_write ON public.financial_accounts;
CREATE POLICY financial_accounts_org_write ON public.financial_accounts
  FOR ALL USING (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin())
  WITH CHECK (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin());
DROP POLICY IF EXISTS financial_accounts_service_all ON public.financial_accounts;
CREATE POLICY financial_accounts_service_all ON public.financial_accounts
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- nonprofit_goals
DROP POLICY IF EXISTS nonprofit_goals_org_read ON public.nonprofit_goals;
CREATE POLICY nonprofit_goals_org_read ON public.nonprofit_goals
  FOR SELECT USING (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin());
DROP POLICY IF EXISTS nonprofit_goals_org_write ON public.nonprofit_goals;
CREATE POLICY nonprofit_goals_org_write ON public.nonprofit_goals
  FOR ALL USING (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin())
  WITH CHECK (_internal.is_member_of_tenant(nonprofit_id) OR _internal.is_platform_admin());
DROP POLICY IF EXISTS nonprofit_goals_service_all ON public.nonprofit_goals;
CREATE POLICY nonprofit_goals_service_all ON public.nonprofit_goals
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ───────────────────────────────────────────────────────────────────────────
-- 8. Server-side aggregates (replace fragile client-side joins). Views run
--    security_invoker = on so the caller's RLS on the base tables applies.
-- ───────────────────────────────────────────────────────────────────────────

-- Per-program budget vs actual expense.
CREATE OR REPLACE VIEW public.v_program_budget_vs_actual
  WITH (security_invoker = on) AS
SELECT
  b.nonprofit_id,
  bli.program_id,
  p.name AS program_name,
  COALESCE(SUM(bli.planned_amount), 0) AS planned,
  COALESCE((
    SELECT SUM(ft.amount)
    FROM public.financial_transactions ft
    WHERE ft.nonprofit_id = b.nonprofit_id
      AND ft.program_id = bli.program_id
      AND ft.transaction_type = 'expense'
  ), 0) AS actual,
  COALESCE(SUM(bli.planned_amount), 0) - COALESCE((
    SELECT SUM(ft.amount)
    FROM public.financial_transactions ft
    WHERE ft.nonprofit_id = b.nonprofit_id
      AND ft.program_id = bli.program_id
      AND ft.transaction_type = 'expense'
  ), 0) AS variance
FROM public.budgets b
JOIN public.budget_line_items bli ON bli.budget_id = b.id
LEFT JOIN public.nonprofit_programs p ON p.id = bli.program_id
WHERE b.status = 'active'
GROUP BY b.nonprofit_id, bli.program_id, p.name;

-- Per-program money in / out / net.
CREATE OR REPLACE VIEW public.v_program_net
  WITH (security_invoker = on) AS
SELECT
  ft.nonprofit_id,
  ft.program_id,
  p.name AS program_name,
  COALESCE(SUM(ft.amount) FILTER (WHERE ft.transaction_type = 'income'), 0)  AS money_in,
  COALESCE(SUM(ft.amount) FILTER (WHERE ft.transaction_type = 'expense'), 0) AS money_out,
  COALESCE(SUM(ft.amount) FILTER (WHERE ft.transaction_type = 'income'), 0)
    - COALESCE(SUM(ft.amount) FILTER (WHERE ft.transaction_type = 'expense'), 0) AS net
FROM public.financial_transactions ft
LEFT JOIN public.nonprofit_programs p ON p.id = ft.program_id
WHERE ft.program_id IS NOT NULL
GROUP BY ft.nonprofit_id, ft.program_id, p.name;

-- Restricted vs unrestricted fund totals (matches the short type value space).
CREATE OR REPLACE VIEW public.v_fund_balances
  WITH (security_invoker = on) AS
SELECT
  nonprofit_id,
  type AS fund_type,
  COALESCE(SUM(balance), 0) AS total_balance
FROM public.nonprofit_funds
WHERE status = 'active'
GROUP BY nonprofit_id, type;

-- Runway from real cash (financial_accounts) and trailing-window burn.
-- security invoker + explicit tenant guard; revokes execute from anon.
CREATE OR REPLACE FUNCTION public.get_finance_runway(
  p_nonprofit_id TEXT,
  p_months       INTEGER DEFAULT 3
)
RETURNS TABLE (cash NUMERIC, avg_monthly_burn NUMERIC, runway_months NUMERIC)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH guard AS (
    -- Fails closed: non-members get ok=false, which excludes every base row
    -- below, so the function returns zeros and never another org's figures.
    SELECT (_internal.is_member_of_tenant(p_nonprofit_id)
            OR _internal.is_platform_admin()) AS ok
  ),
  cash_cte AS (
    SELECT COALESCE(SUM(fa.balance), 0) AS cash
    FROM public.financial_accounts fa, guard
    WHERE fa.nonprofit_id = p_nonprofit_id AND fa.is_active AND guard.ok
  ),
  burn_cte AS (
    SELECT COALESCE(SUM(ft.amount), 0) / GREATEST(p_months, 1) AS avg_monthly_burn
    FROM public.financial_transactions ft, guard
    WHERE ft.nonprofit_id = p_nonprofit_id
      AND ft.transaction_type = 'expense'
      AND ft.transaction_date >= (current_date - make_interval(months => GREATEST(p_months, 1)))
      AND guard.ok
  )
  SELECT
    cash_cte.cash,
    burn_cte.avg_monthly_burn,
    cash_cte.cash / NULLIF(burn_cte.avg_monthly_burn, 0) AS runway_months
  FROM cash_cte, burn_cte;
$$;

REVOKE ALL ON FUNCTION public.get_finance_runway(TEXT, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_finance_runway(TEXT, INTEGER) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_finance_runway(TEXT, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_finance_runway(TEXT, INTEGER) TO service_role;

COMMIT;

-- end of migration: finance_data_backbone
