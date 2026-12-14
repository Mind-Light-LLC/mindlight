-- FC1: preserve unknown denominations instead of assigning an assumed currency.
BEGIN;

ALTER TABLE public.financial_transactions ADD COLUMN IF NOT EXISTS currency text;
ALTER TABLE public.payroll_allocations ADD COLUMN IF NOT EXISTS currency text;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint
      WHERE conrelid = 'public.financial_transactions'::regclass
        AND conname = 'financial_transactions_currency_format') THEN
    ALTER TABLE public.financial_transactions
      ADD CONSTRAINT financial_transactions_currency_format
      CHECK (currency IS NULL OR currency ~ '^[A-Z]{3}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint
      WHERE conrelid = 'public.payroll_allocations'::regclass
        AND conname = 'payroll_allocations_currency_format') THEN
    ALTER TABLE public.payroll_allocations
      ADD CONSTRAINT payroll_allocations_currency_format
      CHECK (currency IS NULL OR currency ~ '^[A-Z]{3}$');
  END IF;
END $$;

COMMENT ON COLUMN public.financial_transactions.currency IS
  'Record currency as an uppercase three-letter code. NULL means unknown; no historical denomination is inferred. Format alone does not establish a supported currency or exchange rate.';
COMMENT ON COLUMN public.financial_transactions.amount IS
  'Signed amount in major units of the record currency. Currency and source basis must be established before aggregation; a synced record is not proof of settlement.';
COMMENT ON COLUMN public.payroll_allocations.currency IS
  'Currency of the allocated payroll share. NULL means unknown; no historical denomination is inferred. Format alone does not establish a supported currency or exchange rate.';
COMMENT ON COLUMN public.payroll_allocations.gross_amount IS
  'Already allocated payroll share in major currency units. Do not multiply by allocation_pct again or add this attribution to cash spending.';

COMMIT;
