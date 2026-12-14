-- Add program_id to financial_transactions for program-level cost attribution.
-- Powers the mid-market operating dashboard: expense/income attribution to a
-- program, board money pack by program, and reporting readiness. The edge reads
-- (get_board_money_pack, get_reporting_readiness) and the client attribution
-- write already reference this column; it was never migrated.
--
-- Mirrors the program_id FK convention used by campaigns and nonprofit_events:
-- references nonprofit_programs, on delete set null so financial records survive
-- a program deletion. Additive and nullable; existing RLS on
-- financial_transactions already covers the new column (no policy change needed).

alter table public.financial_transactions
  add column if not exists program_id uuid references public.nonprofit_programs(id) on delete set null;

create index if not exists idx_financial_transactions_program_id
  on public.financial_transactions(program_id);
