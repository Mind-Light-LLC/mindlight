-- 20260805170204_finance_spine_noncash_netassets.sql
--
-- Finance spine: non-cash revenue, modern net asset classes, and the objects a
-- federally funded organization needs to close its books.
--
-- WHY, in one number. The LA Regional Food Bank reports $261.1M of support, of
-- which $196.7M (75.3%) never touches a bank account: it is contributed food
-- and contributed services. Every ingestion path this product has (Plaid,
-- Stripe, QuickBooks) reads cash. Before this migration there was nowhere in
-- the schema to put a non-cash contribution: no column, no table, no field. A
-- fully synced organization of that shape would have seen a quarter of its own
-- finances with nothing on screen saying the rest was missing.
--
-- SAFETY. Everything here is additive. No column is dropped, no constraint is
-- loosened, no existing policy is altered. `nonprofit_funds.type` keeps its
-- CHECK and its data; the new class columns are derived from it, never instead
-- of it, because unlanded peer code still reads the old column.
--
-- The one UPDATE is a backfill of `nonprofit_funds`, which was measured at
-- ZERO rows on prod before this was written, so its blast radius is nil today
-- and it exists so the column is correct for the first row ever inserted.
--
-- RLS NEEDS A HUMAN READ. Financials are RED tier. Every table below enables
-- and FORCEs RLS and grants SELECT only, to callers holding
-- `feature:financial_command_center` on that nonprofit. That predicate was
-- copied from the live `chart_of_accounts` policy after introspecting it, not
-- from memory. No new grant reaches `anon`, and no table grants INSERT, UPDATE
-- or DELETE to `authenticated`, so SEC-06 cannot move. Sync and confirm writes
-- run in edge functions on the service role.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Non-cash contributions (ASU 2020-07)
-- ─────────────────────────────────────────────────────────────────────────────
-- ASU 2020-07 requires contributed nonfinancial assets to be presented apart
-- from cash contributions and disaggregated by category, with the valuation
-- technique and inputs disclosed, plus the organization's policy on monetizing
-- versus using them. Each column answers one required disclosure.

-- 🔴 FOUND BY TESTING THIS MIGRATION AGAINST PROD, AND DELIBERATELY NOT FIXED HERE.
--
-- `donations.amount` is numeric(10,2), which hard-caps a single row at
-- $99,999,999.99. Inserting LARFB's $195,290,761 contributed food line fails
-- with "numeric field overflow". Food banks book contributed food as periodic
-- aggregate rows, so a nine-figure contribution row is the normal case for that
-- customer, and the failure is a hard error rather than a rounding problem.
--
-- The widening is one line and cannot lose data. It is not here because
-- `donations.amount` is referenced by THREE views (campaign_totals,
-- financial_ledger, nonprofit_snapshot), so ALTER COLUMN TYPE refuses until all
-- three are dropped and recreated. financial_ledger is what the entire finance
-- workspace reads. Dropping and rebuilding it belongs in its own cell with its
-- own verification, not bolted onto an otherwise purely additive migration
-- whose whole safety argument is that it adds and never alters.
--
-- Carried as its own unit of work. Until it lands, an in-kind row above $100M
-- must be split, and nothing in the product should imply otherwise.

ALTER TABLE public.donations
  ADD COLUMN IF NOT EXISTS is_noncash boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS noncash_category text,
  ADD COLUMN IF NOT EXISTS valuation_technique text,
  ADD COLUMN IF NOT EXISTS valuation_basis text,
  ADD COLUMN IF NOT EXISTS quantity numeric(18, 4),
  ADD COLUMN IF NOT EXISTS unit_of_measure text,
  ADD COLUMN IF NOT EXISTS unit_value numeric(18, 6),
  ADD COLUMN IF NOT EXISTS monetization_policy text,
  -- Agency transactions are held FOR a third party and are not revenue. LARFB
  -- carries $3.26M held and $3.26M due. Booking these as income overstates the
  -- organization, so every rollup must be able to exclude them.
  ADD COLUMN IF NOT EXISTS is_agency_transaction boolean NOT NULL DEFAULT false;

DO $$ BEGIN
  ALTER TABLE public.donations ADD CONSTRAINT donations_noncash_category_check
    CHECK (noncash_category IS NULL OR noncash_category = ANY (ARRAY[
      'food', 'pharmaceuticals', 'medical_supplies', 'clothing', 'vehicles',
      'equipment', 'securities', 'real_estate', 'services', 'use_of_facilities', 'other'
    ]));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.donations ADD CONSTRAINT donations_monetization_policy_check
    CHECK (monetization_policy IS NULL OR monetization_policy = ANY (ARRAY['monetized', 'utilized']));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- A non-cash gift with no stated category or technique cannot be disclosed, so
-- the pair is enforced rather than hoped for.
DO $$ BEGIN
  ALTER TABLE public.donations ADD CONSTRAINT donations_noncash_requires_disclosure
    CHECK (NOT is_noncash OR (noncash_category IS NOT NULL AND valuation_technique IS NOT NULL));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS donations_noncash_idx
  ON public.donations (nonprofit_id, is_noncash) WHERE is_noncash;

-- Contributed inventory is a BALANCE SHEET asset, not a revenue row. LARFB
-- held $7,857,509 of contributed food at 2023 year end and runs a dedicated
-- net asset class for it. It moves independently of gifts received, so it is
-- its own table rather than a sum over donations.
CREATE TABLE IF NOT EXISTS public.contributed_inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits (id) ON DELETE CASCADE,
  tenant_id text NOT NULL,
  as_of_date date NOT NULL,
  category text NOT NULL,
  quantity numeric(18, 4),
  unit_of_measure text,
  unit_value numeric(18, 6),
  total_value numeric(18, 2) NOT NULL,
  valuation_basis text,
  source_system text,
  source_record_id text,
  external_id text,
  connector_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS contributed_inventory_org_date_idx
  ON public.contributed_inventory (nonprofit_id, as_of_date DESC);

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Net asset classes (ASU 2016-14)
-- ─────────────────────────────────────────────────────────────────────────────
-- `nonprofit_funds.type` is CHECK (unrestricted | temporarily | permanently),
-- which is the PRE-2016 vocabulary. ASU 2016-14 collapsed three classes into
-- two and was effective for FY2018, so every audited statement this product
-- will ever read, LARFB's included, uses the two-class presentation. A fund
-- table speaking the retired vocabulary cannot be mapped onto one without
-- guessing, which is why this is a correction and not a nice-to-have.

ALTER TABLE public.nonprofit_funds
  ADD COLUMN IF NOT EXISTS net_asset_class text,
  ADD COLUMN IF NOT EXISTS restriction_type text,
  ADD COLUMN IF NOT EXISTS is_board_designated boolean NOT NULL DEFAULT false,
  -- Agency funds are held for others and are not the organization's net assets.
  ADD COLUMN IF NOT EXISTS is_agency_fund boolean NOT NULL DEFAULT false,
  -- LARFB presents "Undesignated - contributed food" as its own line inside net
  -- assets without donor restrictions. A free label lets an organization
  -- reproduce its own statement without an enum entry per customer.
  ADD COLUMN IF NOT EXISTS designation_label text;

DO $$ BEGIN
  ALTER TABLE public.nonprofit_funds ADD CONSTRAINT nonprofit_funds_net_asset_class_check
    CHECK (net_asset_class IS NULL OR net_asset_class = ANY (ARRAY[
      'without_donor_restrictions', 'with_donor_restrictions'
    ]));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.nonprofit_funds ADD CONSTRAINT nonprofit_funds_restriction_type_check
    CHECK (restriction_type IS NULL OR restriction_type = ANY (ARRAY[
      'time', 'purpose', 'time_and_purpose', 'perpetual'
    ]));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- A restriction type only means something on a restricted fund, and a
-- restricted fund without one cannot be released correctly.
DO $$ BEGIN
  ALTER TABLE public.nonprofit_funds ADD CONSTRAINT nonprofit_funds_restriction_coherent
    CHECK (
      net_asset_class IS NULL
      OR (net_asset_class = 'with_donor_restrictions' AND restriction_type IS NOT NULL)
      OR (net_asset_class = 'without_donor_restrictions' AND restriction_type IS NULL)
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Zero rows on prod when this was written. 'temporarily' carried no
-- time-versus-purpose distinction, so it lands on 'purpose', the commoner case,
-- which a human can correct rather than being silently wrong both ways.
UPDATE public.nonprofit_funds
SET net_asset_class = CASE
      WHEN type = 'unrestricted' THEN 'without_donor_restrictions'
      ELSE 'with_donor_restrictions'
    END,
    restriction_type = CASE
      WHEN type = 'temporarily' THEN 'purpose'
      WHEN type = 'permanently' THEN 'perpetual'
      ELSE NULL
    END
WHERE net_asset_class IS NULL;

-- Releases from restriction are events, not a derivable difference. LARFB
-- released $5,162,156 in FY2023 and it appears in both columns of the
-- statement of activities.
CREATE TABLE IF NOT EXISTS public.net_asset_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits (id) ON DELETE CASCADE,
  tenant_id text NOT NULL,
  fund_id uuid REFERENCES public.nonprofit_funds (id) ON DELETE SET NULL,
  released_on date NOT NULL,
  amount numeric(18, 2) NOT NULL,
  satisfied_by text NOT NULL,
  note text,
  source_system text,
  source_record_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT net_asset_releases_satisfied_by_check
    CHECK (satisfied_by = ANY (ARRAY['time', 'purpose', 'time_and_purpose', 'perpetual_spending_policy']))
);

CREATE INDEX IF NOT EXISTS net_asset_releases_org_date_idx
  ON public.net_asset_releases (nonprofit_id, released_on DESC);

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Non-cash and agency on the expense side
-- ─────────────────────────────────────────────────────────────────────────────
-- The mirror of section 1. LARFB's single largest expense is $196,833,924 of
-- donated food DISTRIBUTED, allocated 100% to program. Without this flag their
-- 96.5% program ratio cannot be reproduced, and a ratio recomputed from cash
-- alone would contradict the audited statements and their own donor marketing.
ALTER TABLE public.financial_transactions
  ADD COLUMN IF NOT EXISTS is_agency_transaction boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_noncash boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS noncash_category text;

CREATE INDEX IF NOT EXISTS financial_transactions_noncash_idx
  ON public.financial_transactions (nonprofit_id, is_noncash) WHERE is_noncash;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Payroll, effort and cost allocation
-- ─────────────────────────────────────────────────────────────────────────────
-- $20.3M of salaries split across three functions. The statement of functional
-- expenses cannot be produced without the split, and on federal awards the
-- effort must be supported rather than estimated (2 CFR 200.430(i)).
CREATE TABLE IF NOT EXISTS public.payroll_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits (id) ON DELETE CASCADE,
  tenant_id text NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  employee_ref text,
  gross_amount numeric(18, 2) NOT NULL,
  function_type text NOT NULL,
  program_id uuid,
  allocation_pct numeric(7, 4),
  basis text,
  source_system text,
  source_record_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT payroll_allocations_function_check
    CHECK (function_type = ANY (ARRAY['program', 'management', 'fundraising'])),
  CONSTRAINT payroll_allocations_period_check CHECK (period_end >= period_start)
);

CREATE INDEX IF NOT EXISTS payroll_allocations_org_period_idx
  ON public.payroll_allocations (nonprofit_id, period_start DESC);

-- How shared costs get split. Occupancy by square footage is a different
-- defensible answer from occupancy by headcount, and an auditor asks which.
CREATE TABLE IF NOT EXISTS public.cost_allocation_bases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits (id) ON DELETE CASCADE,
  tenant_id text NOT NULL,
  name text NOT NULL,
  basis_type text NOT NULL,
  program_pct numeric(7, 4) NOT NULL DEFAULT 0,
  management_pct numeric(7, 4) NOT NULL DEFAULT 0,
  fundraising_pct numeric(7, 4) NOT NULL DEFAULT 0,
  effective_from date NOT NULL,
  effective_to date,
  note text,
  source_system text,
  source_record_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT cost_allocation_bases_basis_check
    CHECK (basis_type = ANY (ARRAY[
      'square_footage', 'fte', 'direct_labor_cost', 'headcount', 'usage', 'direct_cost', 'manual'
    ])),
  -- Percentages that do not total 100 silently lose or duplicate money.
  CONSTRAINT cost_allocation_bases_sums_to_100
    CHECK (round(program_pct + management_pct + fundraising_pct, 2) = 100.00)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Fixed assets and debt
-- ─────────────────────────────────────────────────────────────────────────────
-- $85.5M of property, $32.4M of bonds, $3.0M of depreciation, $0.8M of
-- interest. Depreciation lands on the functional expense statement, so it
-- belongs in the same model as everything else that reaches it.
CREATE TABLE IF NOT EXISTS public.fixed_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits (id) ON DELETE CASCADE,
  tenant_id text NOT NULL,
  name text NOT NULL,
  category text,
  acquired_on date,
  cost numeric(18, 2) NOT NULL,
  accumulated_depreciation numeric(18, 2) NOT NULL DEFAULT 0,
  useful_life_years numeric(6, 2),
  depreciation_method text,
  function_type text,
  disposed_on date,
  source_system text,
  source_record_id text,
  external_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT fixed_assets_method_check
    CHECK (depreciation_method IS NULL OR depreciation_method = ANY (ARRAY[
      'straight_line', 'declining_balance', 'units_of_production'
    ])),
  CONSTRAINT fixed_assets_function_check
    CHECK (function_type IS NULL OR function_type = ANY (ARRAY['program', 'management', 'fundraising']))
);

CREATE TABLE IF NOT EXISTS public.debt_instruments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits (id) ON DELETE CASCADE,
  tenant_id text NOT NULL,
  name text NOT NULL,
  kind text NOT NULL,
  principal_original numeric(18, 2) NOT NULL,
  principal_outstanding numeric(18, 2) NOT NULL,
  interest_rate numeric(9, 6),
  issued_on date,
  matures_on date,
  -- Covenants are why a CFO cares. A ratio breach is a board event.
  covenant_note text,
  next_payment_on date,
  source_system text,
  source_record_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT debt_instruments_kind_check
    CHECK (kind = ANY (ARRAY['bond', 'loan', 'line_of_credit', 'capital_lease', 'note_payable']))
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Federal awards, the SEFA, and cost reimbursement
-- ─────────────────────────────────────────────────────────────────────────────
-- LARFB's opinion is issued under Government Auditing Standards. Spending
-- $750,000 or more of federal awards in a year triggers a Single Audit under
-- 2 CFR 200 Subpart F, whose centrepiece is the Schedule of Expenditures of
-- Federal Awards. The SEFA is per award and per ALN, which no cash ledger
-- carries, so it needs its own objects.
CREATE TABLE IF NOT EXISTS public.federal_awards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits (id) ON DELETE CASCADE,
  tenant_id text NOT NULL,
  -- Assistance Listing Number, formerly CFDA.
  aln text NOT NULL,
  program_name text NOT NULL,
  awarding_agency text,
  -- Federal money often arrives through a state or a larger nonprofit, and the
  -- SEFA must name the pass-through entity and its identifying number.
  pass_through_entity text,
  pass_through_identifying_number text,
  award_number text,
  period_start date,
  period_end date,
  awarded_amount numeric(18, 2),
  expended_amount numeric(18, 2) NOT NULL DEFAULT 0,
  passed_through_to_subrecipients numeric(18, 2) NOT NULL DEFAULT 0,
  cluster_name text,
  is_major_program boolean NOT NULL DEFAULT false,
  fiscal_year integer,
  source_system text,
  source_record_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT federal_awards_aln_format CHECK (aln ~ '^[0-9]{2}\.[0-9]{3}[A-Z]?$')
);

CREATE INDEX IF NOT EXISTS federal_awards_org_year_idx
  ON public.federal_awards (nonprofit_id, fiscal_year DESC);

-- Cost reimbursement is not a gift: you spend, then you request. LARFB carried
-- $6.7M of receivables from government agencies against $31.3M of
-- reimbursement revenue. That is a drawdown pipeline, not a pledge.
CREATE TABLE IF NOT EXISTS public.award_drawdowns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits (id) ON DELETE CASCADE,
  tenant_id text NOT NULL,
  award_id uuid REFERENCES public.federal_awards (id) ON DELETE SET NULL,
  requested_on date NOT NULL,
  amount numeric(18, 2) NOT NULL,
  status text NOT NULL DEFAULT 'requested',
  received_on date,
  reference text,
  note text,
  source_system text,
  source_record_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT award_drawdowns_status_check
    CHECK (status = ANY (ARRAY['draft', 'requested', 'approved', 'received', 'rejected']))
);

CREATE INDEX IF NOT EXISTS award_drawdowns_org_status_idx
  ON public.award_drawdowns (nonprofit_id, status, requested_on DESC);

-- The indirect cost rate decides how much overhead an award will pay.
-- 2 CFR 200.414 gives a 10% de minimis rate to organizations without a
-- negotiated agreement, and which one applies changes the recoverable number,
-- so the type is recorded rather than assumed.
CREATE TABLE IF NOT EXISTS public.indirect_cost_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits (id) ON DELETE CASCADE,
  tenant_id text NOT NULL,
  rate_pct numeric(7, 4) NOT NULL,
  rate_type text NOT NULL,
  base text NOT NULL,
  effective_from date NOT NULL,
  effective_to date,
  agreement_reference text,
  cognizant_agency text,
  source_system text,
  source_record_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT indirect_cost_rates_type_check
    CHECK (rate_type = ANY (ARRAY['federally_negotiated', 'de_minimis', 'internal'])),
  CONSTRAINT indirect_cost_rates_base_check
    CHECK (base = ANY (ARRAY['modified_total_direct_cost', 'salaries_and_wages', 'total_direct_cost']))
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 7. RLS
-- ─────────────────────────────────────────────────────────────────────────────
-- Predicate copied from the live `chart_of_accounts` SELECT policy after
-- introspecting it. SELECT only: no verb here can write, so SEC-06 holds.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'contributed_inventory', 'net_asset_releases', 'payroll_allocations',
    'cost_allocation_bases', 'fixed_assets', 'debt_instruments',
    'federal_awards', 'award_drawdowns', 'indirect_cost_rates'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_select_with_capability', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated '
      'USING (user_has_capability(nonprofit_id, ''feature:financial_command_center''))',
      t || '_select_with_capability', t
    );
  END LOOP;
END $$;

COMMENT ON TABLE public.contributed_inventory IS
  'Contributed goods held at a point in time (ASU 2020-07). A balance sheet asset, not revenue.';
COMMENT ON TABLE public.net_asset_releases IS
  'Releases from donor restriction (ASU 2016-14). Appears in both columns of the statement of activities.';
COMMENT ON TABLE public.federal_awards IS
  'One row per award per ALN per year. The source of the SEFA under 2 CFR 200 Subpart F.';
COMMENT ON COLUMN public.donations.is_noncash IS
  'Contributed nonfinancial asset. MUST be excluded from any cash, deposit or bank figure.';
COMMENT ON COLUMN public.nonprofit_funds.net_asset_class IS
  'ASU 2016-14 two-class presentation. Supersedes `type`, which uses retired pre-2018 vocabulary.';
