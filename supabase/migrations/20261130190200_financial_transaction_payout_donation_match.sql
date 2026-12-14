-- 20261130190200_financial_transaction_payout_donation_match.sql
--
-- Extend public.financial_transactions match_kind and match_target checks so bank
-- deposits can be reconciled to Stripe processor payouts (stripe_payout) and
-- donor gifts (donation) on the governed ledger record.
--
-- Additive only. Every existing match_kind and match_target branch verified live
-- against public.financial_transactions on 2026-12-01 is preserved.

ALTER TABLE public.financial_transactions
  ADD COLUMN IF NOT EXISTS matched_payout_id text,
  ADD COLUMN IF NOT EXISTS matched_donation_id uuid REFERENCES public.donations(id) ON DELETE SET NULL;

ALTER TABLE public.financial_transactions
  DROP CONSTRAINT IF EXISTS financial_transactions_match_kind_check;

ALTER TABLE public.financial_transactions
  ADD CONSTRAINT financial_transactions_match_kind_check
  CHECK (
    match_kind IS NULL
    OR match_kind = ANY (
      ARRAY[
        'vendor_invoice'::text,
        'recurring_expense'::text,
        'payroll_period'::text,
        'expense_request'::text,
        'stripe_payout'::text,
        'donation'::text
      ]
    )
  );

ALTER TABLE public.financial_transactions
  DROP CONSTRAINT IF EXISTS financial_transactions_match_target_check;

ALTER TABLE public.financial_transactions
  ADD CONSTRAINT financial_transactions_match_target_check
  CHECK (
    (
      match_kind IS NULL
      AND matched_vendor_invoice_id IS NULL
      AND matched_recurring_expense_id IS NULL
      AND matched_payroll_period_start IS NULL
      AND matched_payroll_period_end IS NULL
      AND matched_expense_request_id IS NULL
      AND matched_payout_id IS NULL
      AND matched_donation_id IS NULL
      AND matched_at IS NULL
    )
    OR (
      match_kind = 'vendor_invoice'::text
      AND matched_vendor_invoice_id IS NOT NULL
      AND matched_recurring_expense_id IS NULL
      AND matched_payroll_period_start IS NULL
      AND matched_payroll_period_end IS NULL
      AND matched_expense_request_id IS NULL
      AND matched_payout_id IS NULL
      AND matched_donation_id IS NULL
      AND matched_at IS NOT NULL
    )
    OR (
      match_kind = 'recurring_expense'::text
      AND matched_recurring_expense_id IS NOT NULL
      AND matched_vendor_invoice_id IS NULL
      AND matched_payroll_period_start IS NULL
      AND matched_payroll_period_end IS NULL
      AND matched_expense_request_id IS NULL
      AND matched_payout_id IS NULL
      AND matched_donation_id IS NULL
      AND matched_at IS NOT NULL
    )
    OR (
      match_kind = 'payroll_period'::text
      AND matched_payroll_period_start IS NOT NULL
      AND matched_payroll_period_end IS NOT NULL
      AND matched_payroll_period_end >= matched_payroll_period_start
      AND matched_vendor_invoice_id IS NULL
      AND matched_recurring_expense_id IS NULL
      AND matched_expense_request_id IS NULL
      AND matched_payout_id IS NULL
      AND matched_donation_id IS NULL
      AND matched_at IS NOT NULL
    )
    OR (
      match_kind = 'expense_request'::text
      AND matched_expense_request_id IS NOT NULL
      AND matched_vendor_invoice_id IS NULL
      AND matched_recurring_expense_id IS NULL
      AND matched_payroll_period_start IS NULL
      AND matched_payroll_period_end IS NULL
      AND matched_payout_id IS NULL
      AND matched_donation_id IS NULL
      AND matched_at IS NOT NULL
    )
    OR (
      match_kind = 'stripe_payout'::text
      AND matched_payout_id IS NOT NULL
      AND btrim(matched_payout_id) <> ''
      AND matched_vendor_invoice_id IS NULL
      AND matched_recurring_expense_id IS NULL
      AND matched_payroll_period_start IS NULL
      AND matched_payroll_period_end IS NULL
      AND matched_expense_request_id IS NULL
      AND matched_donation_id IS NULL
      AND matched_at IS NOT NULL
    )
    OR (
      match_kind = 'donation'::text
      AND matched_donation_id IS NOT NULL
      AND matched_vendor_invoice_id IS NULL
      AND matched_recurring_expense_id IS NULL
      AND matched_payroll_period_start IS NULL
      AND matched_payroll_period_end IS NULL
      AND matched_expense_request_id IS NULL
      AND matched_payout_id IS NULL
      AND matched_at IS NOT NULL
    )
  );

CREATE INDEX IF NOT EXISTS idx_financial_transactions_matched_payout_id
  ON public.financial_transactions (nonprofit_id, matched_payout_id)
  WHERE matched_payout_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_financial_transactions_matched_donation_id
  ON public.financial_transactions (matched_donation_id)
  WHERE matched_donation_id IS NOT NULL;

COMMENT ON COLUMN public.financial_transactions.match_kind IS
  'Ledger match kind: vendor_invoice | recurring_expense | payroll_period | expense_request | stripe_payout | donation. Null means unmatched.';

COMMENT ON COLUMN public.financial_transactions.matched_payout_id IS
  'Stripe payout identifier when match_kind = stripe_payout.';

COMMENT ON COLUMN public.financial_transactions.matched_donation_id IS
  'FK to public.donations(id) when match_kind = donation.';
