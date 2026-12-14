-- Finance Wave B: Inbox match layer
-- Link financial_transactions to vendor invoices / recurring overhead / payroll periods.
-- Additive only. Existing RLS on financial_transactions covers the new columns.

ALTER TABLE public.financial_transactions
  ADD COLUMN IF NOT EXISTS match_kind text,
  ADD COLUMN IF NOT EXISTS matched_vendor_invoice_id uuid,
  ADD COLUMN IF NOT EXISTS matched_recurring_expense_id uuid,
  ADD COLUMN IF NOT EXISTS matched_payroll_period_start date,
  ADD COLUMN IF NOT EXISTS matched_payroll_period_end date,
  ADD COLUMN IF NOT EXISTS matched_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'financial_transactions_matched_vendor_invoice_id_fkey'
      AND conrelid = 'public.financial_transactions'::regclass
  ) THEN
    ALTER TABLE public.financial_transactions
      ADD CONSTRAINT financial_transactions_matched_vendor_invoice_id_fkey
      FOREIGN KEY (matched_vendor_invoice_id)
      REFERENCES public.vendor_invoices (id)
      ON DELETE SET NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'financial_transactions_matched_recurring_expense_id_fkey'
      AND conrelid = 'public.financial_transactions'::regclass
  ) THEN
    ALTER TABLE public.financial_transactions
      ADD CONSTRAINT financial_transactions_matched_recurring_expense_id_fkey
      FOREIGN KEY (matched_recurring_expense_id)
      REFERENCES public.recurring_expenses (id)
      ON DELETE SET NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'financial_transactions_match_kind_check'
      AND conrelid = 'public.financial_transactions'::regclass
  ) THEN
    ALTER TABLE public.financial_transactions
      ADD CONSTRAINT financial_transactions_match_kind_check
      CHECK (
        match_kind IS NULL
        OR match_kind = ANY (
          ARRAY['vendor_invoice'::text, 'recurring_expense'::text, 'payroll_period'::text]
        )
      );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'financial_transactions_match_target_check'
      AND conrelid = 'public.financial_transactions'::regclass
  ) THEN
    ALTER TABLE public.financial_transactions
      ADD CONSTRAINT financial_transactions_match_target_check
      CHECK (
        (
          match_kind IS NULL
          AND matched_vendor_invoice_id IS NULL
          AND matched_recurring_expense_id IS NULL
          AND matched_payroll_period_start IS NULL
          AND matched_payroll_period_end IS NULL
          AND matched_at IS NULL
        )
        OR (
          match_kind = 'vendor_invoice'
          AND matched_vendor_invoice_id IS NOT NULL
          AND matched_recurring_expense_id IS NULL
          AND matched_payroll_period_start IS NULL
          AND matched_payroll_period_end IS NULL
          AND matched_at IS NOT NULL
        )
        OR (
          match_kind = 'recurring_expense'
          AND matched_recurring_expense_id IS NOT NULL
          AND matched_vendor_invoice_id IS NULL
          AND matched_payroll_period_start IS NULL
          AND matched_payroll_period_end IS NULL
          AND matched_at IS NOT NULL
        )
        OR (
          match_kind = 'payroll_period'
          AND matched_payroll_period_start IS NOT NULL
          AND matched_payroll_period_end IS NOT NULL
          AND matched_payroll_period_end >= matched_payroll_period_start
          AND matched_vendor_invoice_id IS NULL
          AND matched_recurring_expense_id IS NULL
          AND matched_at IS NOT NULL
        )
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_financial_transactions_matched_vendor_invoice_id
  ON public.financial_transactions (matched_vendor_invoice_id)
  WHERE matched_vendor_invoice_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_financial_transactions_matched_recurring_expense_id
  ON public.financial_transactions (matched_recurring_expense_id)
  WHERE matched_recurring_expense_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_financial_transactions_unmatched_inbox
  ON public.financial_transactions (nonprofit_id, transaction_date DESC)
  WHERE match_kind IS NULL AND transaction_type = 'expense';

COMMENT ON COLUMN public.financial_transactions.match_kind IS
  'Wave B Inbox match: vendor_invoice | recurring_expense | payroll_period. Null means unmatched.';

COMMENT ON COLUMN public.financial_transactions.matched_vendor_invoice_id IS
  'FK to vendor_invoices when match_kind = vendor_invoice.';

COMMENT ON COLUMN public.financial_transactions.matched_recurring_expense_id IS
  'FK to recurring_expenses when match_kind = recurring_expense.';

COMMENT ON COLUMN public.financial_transactions.matched_payroll_period_start IS
  'Payroll period start when match_kind = payroll_period (pairs with end).';

COMMENT ON COLUMN public.financial_transactions.matched_payroll_period_end IS
  'Payroll period end when match_kind = payroll_period (pairs with start).';

COMMENT ON COLUMN public.financial_transactions.matched_at IS
  'When the Inbox match was recorded.';
