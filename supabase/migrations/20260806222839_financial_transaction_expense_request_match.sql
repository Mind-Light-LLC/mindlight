-- Finance Wave E: Inbox can match a payment to an approved expense request.
-- Additive only. Extends Wave B match_kind / match_target checks.
-- Already applied on prod (schema_migrations 20260806222839); committed for history.

ALTER TABLE public.financial_transactions
  ADD COLUMN IF NOT EXISTS matched_expense_request_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'financial_transactions_matched_expense_request_id_fkey'
      AND conrelid = 'public.financial_transactions'::regclass
  ) THEN
    ALTER TABLE public.financial_transactions
      ADD CONSTRAINT financial_transactions_matched_expense_request_id_fkey
      FOREIGN KEY (matched_expense_request_id)
      REFERENCES public.expense_requests (id)
      ON DELETE SET NULL;
  END IF;
END $$;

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
        'expense_request'::text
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
      AND matched_at IS NULL
    )
    OR (
      match_kind = 'vendor_invoice'
      AND matched_vendor_invoice_id IS NOT NULL
      AND matched_recurring_expense_id IS NULL
      AND matched_payroll_period_start IS NULL
      AND matched_payroll_period_end IS NULL
      AND matched_expense_request_id IS NULL
      AND matched_at IS NOT NULL
    )
    OR (
      match_kind = 'recurring_expense'
      AND matched_recurring_expense_id IS NOT NULL
      AND matched_vendor_invoice_id IS NULL
      AND matched_payroll_period_start IS NULL
      AND matched_payroll_period_end IS NULL
      AND matched_expense_request_id IS NULL
      AND matched_at IS NOT NULL
    )
    OR (
      match_kind = 'payroll_period'
      AND matched_payroll_period_start IS NOT NULL
      AND matched_payroll_period_end IS NOT NULL
      AND matched_payroll_period_end >= matched_payroll_period_start
      AND matched_vendor_invoice_id IS NULL
      AND matched_recurring_expense_id IS NULL
      AND matched_expense_request_id IS NULL
      AND matched_at IS NOT NULL
    )
    OR (
      match_kind = 'expense_request'
      AND matched_expense_request_id IS NOT NULL
      AND matched_vendor_invoice_id IS NULL
      AND matched_recurring_expense_id IS NULL
      AND matched_payroll_period_start IS NULL
      AND matched_payroll_period_end IS NULL
      AND matched_at IS NOT NULL
    )
  );

CREATE INDEX IF NOT EXISTS idx_financial_transactions_matched_expense_request_id
  ON public.financial_transactions (matched_expense_request_id)
  WHERE matched_expense_request_id IS NOT NULL;

COMMENT ON COLUMN public.financial_transactions.match_kind IS
  'Inbox match: vendor_invoice | recurring_expense | payroll_period | expense_request. Null means unmatched.';

COMMENT ON COLUMN public.financial_transactions.matched_expense_request_id IS
  'FK to expense_requests when match_kind = expense_request.';
