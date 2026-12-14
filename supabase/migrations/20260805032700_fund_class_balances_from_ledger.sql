-- 20260805032700_fund_class_balances_from_ledger.sql
--
-- Allocated by: npm run migrations:new -- fund_class_balances_from_ledger
--
-- Derive restriction-class balances from the ledger, so a runway answer is
-- answerable from data that actually exists.
--
-- THE DEFECT, measured against prod 2026-08-05. Fund restriction is modelled in
-- two places that do not connect:
--
--   1. public.nonprofit_funds  -- the REGISTER of named funds (name, type,
--      balance, program_id, expires_at). Right as a concept. 0 rows, 0 active.
--   2. financial_transactions.fund_type  -- a restriction CLASS label on each
--      transaction. Populated on 7 of 7 rows, correct FASB vocabulary
--      ('temporarily_restricted' 4, 'unrestricted' 3).
--
-- public.v_fund_balances reads ONLY the register, so it returns 0 rows and will
-- keep returning 0 rows until someone hand-enters funds, while the ledger holds
-- real restriction data the view never looks at. There is no fund_id on
-- financial_transactions and no foreign key to nonprofit_funds, so a transaction
-- cannot be attributed to a named fund even in principle today.
--
-- A view that exists and silently returns nothing is worse than no view: it
-- looks answerable right up until it answers zero, and a model reading it
-- reports "no restricted funds" rather than "I cannot tell".
--
-- WHAT THIS DOES, AND WHAT IT DELIBERATELY DOES NOT. It adds a SECOND view that
-- sums the ledger by restriction class. It does not touch nonprofit_funds, does
-- not repoint v_fund_balances, and does not add a fund_id column. The register
-- stays the right long-term model for NAMED funds with expiries; this answers
-- the narrower question that is answerable now, from data already present.
--
-- Naming is deliberate: `class` not `fund`, so no reader mistakes it for the
-- register. Additive and non-destructive.

create or replace view public.v_fund_class_balances as
  select
    ft.nonprofit_id,
    coalesce(ft.fund_type, 'unclassified') as fund_class,
    sum(ft.amount)                         as total_amount,
    count(*)                               as transaction_count,
    max(ft.created_at)                     as last_transaction_at
  from public.financial_transactions ft
  group by ft.nonprofit_id, coalesce(ft.fund_type, 'unclassified');

comment on view public.v_fund_class_balances is
  'Restriction-class balances summed from the financial_transactions ledger. Distinct from v_fund_balances, which rolls up the nonprofit_funds REGISTER of named funds and returns 0 rows while that register is empty. Use this to answer "how much is unrestricted"; use the register for named-fund questions. A NULL fund_type sums into an explicit unclassified bucket so an unlabelled transaction stays visible rather than silently dropped.';

-- Created WITHOUT security definer, so the view executes as the caller and the
-- querying role's RLS on financial_transactions continues to apply. It adds no
-- reachability: a role that cannot read the ledger cannot read this either.
grant select on public.v_fund_class_balances to authenticated;
grant select on public.v_fund_class_balances to service_role;
