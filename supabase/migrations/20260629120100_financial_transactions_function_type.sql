-- financial_transactions.function_type: the IRS Form 990 Part IX functional classification
-- (program | management | fundraising) for each ledger row, derived from the chart_of_accounts
-- map during sync (Phase 2c -> 2d). This is the column that lets the Form 990 functional
-- expense split be computed from real tagged transactions instead of the 75/15/10 heuristic.
--
-- Nullable on purpose: a transaction is null until it is tagged (untagged rows fall back to
-- the labeled estimate in src/features/financials/utils/form990Utils.ts when tagged coverage
-- is below threshold). No backfill here; the adapters populate it on the next sync, and a
-- separate backfill pass can re-tag historical rows against the synced CoA.
--
-- ADDITIVE column on an existing table. RLS already governs financial_transactions
-- (feature:financial_command_center) and is unchanged. Idempotent (add column if not exists,
-- do-guarded check constraint).

begin;

alter table public.financial_transactions
  add column if not exists function_type text;

comment on column public.financial_transactions.function_type is
  'IRS Form 990 Part IX functional class (program|management|fundraising), derived from the '
  'chart_of_accounts map during sync. Null = untagged (falls back to the labeled 75/15/10 '
  'estimate in form990Utils when tagged coverage is below threshold).';

-- function_type, when set, is one of the three IRS functional classes.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'financial_transactions_function_type_check'
      and conrelid = 'public.financial_transactions'::regclass
  ) then
    alter table public.financial_transactions
      add constraint financial_transactions_function_type_check
      check (function_type is null or function_type in ('program', 'management', 'fundraising'));
  end if;
end$$;

-- Coverage / functional-split aggregation reads tagged expense rows per org.
create index if not exists idx_financial_transactions_function_type
  on public.financial_transactions (nonprofit_id, function_type)
  where function_type is not null;

commit;
