-- Slice 1 of the Financial Statement Engine: the trial balance spine.
--
-- Plan: .claude/plans/2026-07-28-financial-statement-engine (spec.md, Slice 1).
-- Risk tier RED (financial data + RLS).
--
-- WHY THESE TABLES EXIST
-- public.financial_transactions is single-sided: one signed `amount` plus a
-- transaction_type of income|expense. There is no debit/credit pairing and no
-- balancing constraint, so no balance sheet can be derived from it. Rather than
-- build a general ledger inside Mind Light, we read the one the org already
-- keeps: the QuickBooks Reports API TrialBalance endpoint returns account-level
-- debits and credits for any period, already balanced and already reconciled by
-- their bookkeeper. Crossed with public.chart_of_accounts (which carries the
-- function_type / fund_type classification QuickBooks does not have), that is
-- enough to derive Financial Position, Activities, and Functional Expenses.
--
-- fiscal_periods is the immutability spine. A statement is only reproducible if
-- the period it covers cannot move underneath it. This migration creates the
-- status column; the trigger that actually blocks writes into a closed period is
-- Slice 2 and is deliberately NOT in this file.
--
-- SCALE NOTE: amounts are numeric(16,2), not the numeric(12,2) used on
-- financial_transactions. A per-transaction cap near $100M is fine; an
-- account-level or period-level balance is not. The reference artifact for this
-- work carries $71.3M in total assets on a single line.
--
-- ADDITIVE / NET-NEW. Idempotent (create if not exists, do-guarded constraints,
-- drop-then-create policies). No destructive alter. Does not touch
-- public.nonprofits, so the prevent_mass_delete / tr_audit_nonprofits triggers
-- are not on this path.

begin;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. fiscal_periods
-- ────────────────────────────────────────────────────────────────────────────

create table if not exists public.fiscal_periods (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  -- Row-contract tenant key, shadowing nonprofit_id at zero write cost. Same
  -- pattern as chart_of_accounts and the Mission Ledger tables.
  tenant_id text not null generated always as (nonprofit_id) stored,

  period_start date not null,
  period_end   date not null,
  -- The fiscal year this period rolls into. Nonprofits are frequently not on a
  -- calendar year, so this is stored rather than derived from period_end.
  fiscal_year  integer,

  -- draft  : still syncing, figures may move
  -- closed : the org has closed the books; statements are reproducible
  -- locked : audited or filed; nothing may change without an explicit unlock
  status text not null default 'draft',

  closed_at timestamptz,
  closed_by uuid references auth.users(id) on delete set null,

  source text not null default 'quickbooks',

  -- Row-contract provenance for warehouse CDC. A period is normally derived from
  -- a connected accounting provider's report; one entered by hand carries
  -- source_system 'mindlight'.
  source_system text not null default 'quickbooks',
  source_record_id text,

  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

comment on table public.fiscal_periods is
  'Accounting periods for an org, and the immutability spine for the statement '
  'engine. A statement is only reproducible if its period cannot move underneath '
  'it. Writes are service-role / Edge only.';
comment on column public.fiscal_periods.status is
  'draft (figures may move) | closed (books closed, statements reproducible) | '
  'locked (audited or filed). The write-blocking trigger lands in Slice 2.';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'fiscal_periods_status_check'
      and conrelid = 'public.fiscal_periods'::regclass
  ) then
    alter table public.fiscal_periods
      add constraint fiscal_periods_status_check
      check (status in ('draft', 'closed', 'locked'));
  end if;
end$$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'fiscal_periods_range_check'
      and conrelid = 'public.fiscal_periods'::regclass
  ) then
    alter table public.fiscal_periods
      add constraint fiscal_periods_range_check
      check (period_end >= period_start);
  end if;
end$$;

-- One row per (org, period). The upsert key for repeated syncs of the same period.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'fiscal_periods_nonprofit_range_key'
      and conrelid = 'public.fiscal_periods'::regclass
  ) then
    alter table public.fiscal_periods
      add constraint fiscal_periods_nonprofit_range_key
      unique (nonprofit_id, period_start, period_end);
  end if;
end$$;

create index if not exists idx_fiscal_periods_nonprofit
  on public.fiscal_periods (nonprofit_id, period_end desc);

-- ────────────────────────────────────────────────────────────────────────────
-- 2. trial_balance_lines
-- ────────────────────────────────────────────────────────────────────────────

create table if not exists public.trial_balance_lines (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  tenant_id text not null generated always as (nonprofit_id) stored,

  period_id uuid not null references public.fiscal_periods(id) on delete cascade,

  -- The chart_of_accounts row this line classifies against. Nullable on purpose:
  -- a trial balance line whose account has not synced yet must still be stored,
  -- because dropping it would silently unbalance the statement. The engine
  -- surfaces unmatched lines as a gap rather than absorbing them.
  account_id uuid references public.chart_of_accounts(id) on delete set null,
  -- The provider's account id, always present. Survives a CoA resync and is what
  -- account_id is resolved from.
  account_external_id text not null,
  account_name text,

  -- Exactly as the provider reported them. Debits and credits are kept separate
  -- rather than netted into one signed figure: the sum of each side is the
  -- balance check, and netting destroys it.
  debit  numeric(16,2) not null default 0,
  credit numeric(16,2) not null default 0,

  source text not null default 'quickbooks',
  -- Hash of the canonicalized provider report this line came from. Two syncs of
  -- an unchanged closed period must produce the same hash; a changed hash on a
  -- closed period is the signal that something moved that should not have.
  source_report_hash text,

  last_sync_run_id uuid references public.integration_sync_runs(id) on delete set null,
  raw_data jsonb not null default '{}'::jsonb,

  -- Row-contract provenance for warehouse CDC. source_record_id mirrors the
  -- provider account id, kept for uniformity with chart_of_accounts.
  source_system text not null default 'quickbooks',
  source_record_id text,

  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

comment on table public.trial_balance_lines is
  'Account-level debits and credits for one fiscal period, read from the '
  'accounting provider''s trial balance report. The input the statement engine '
  'derives Financial Position, Activities, and Functional Expenses from. '
  'Writes are service-role / Edge only.';
comment on column public.trial_balance_lines.account_id is
  'Resolved chart_of_accounts row. NULL means the account has not synced yet; '
  'the line is still stored so the balance check stays honest.';

-- One line per account per period: the upsert key.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'trial_balance_lines_period_account_key'
      and conrelid = 'public.trial_balance_lines'::regclass
  ) then
    alter table public.trial_balance_lines
      add constraint trial_balance_lines_period_account_key
      unique (period_id, account_external_id);
  end if;
end$$;

-- A trial balance line carries a debit or a credit, never both.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'trial_balance_lines_one_side_check'
      and conrelid = 'public.trial_balance_lines'::regclass
  ) then
    alter table public.trial_balance_lines
      add constraint trial_balance_lines_one_side_check
      check (debit = 0 or credit = 0);
  end if;
end$$;

create index if not exists idx_trial_balance_lines_period
  on public.trial_balance_lines (period_id);
create index if not exists idx_trial_balance_lines_nonprofit
  on public.trial_balance_lines (nonprofit_id, period_id);
create index if not exists idx_trial_balance_lines_account
  on public.trial_balance_lines (account_id);

-- ────────────────────────────────────────────────────────────────────────────
-- 3. updated_at triggers (reuse the baseline helper)
-- ────────────────────────────────────────────────────────────────────────────

drop trigger if exists set_fiscal_periods_updated_at on public.fiscal_periods;
create trigger set_fiscal_periods_updated_at
  before update on public.fiscal_periods
  for each row execute function public.update_updated_at_column();

drop trigger if exists set_trial_balance_lines_updated_at on public.trial_balance_lines;
create trigger set_trial_balance_lines_updated_at
  before update on public.trial_balance_lines
  for each row execute function public.update_updated_at_column();

-- ────────────────────────────────────────────────────────────────────────────
-- 4. Row Level Security: DEFAULT DENY, mirroring chart_of_accounts.
--    READ  : members holding feature:financial_command_center for the org.
--    WRITE : no app-role policy. The sync adapters write via the service role,
--            so no browser client can hand-edit a trial balance. No anon access:
--            this is internal org accounting data and never a public surface.
-- ────────────────────────────────────────────────────────────────────────────

alter table public.fiscal_periods      enable row level security;
alter table public.trial_balance_lines enable row level security;

drop policy if exists "Fiscal periods viewable by users with capability"
  on public.fiscal_periods;
create policy "Fiscal periods viewable by users with capability"
  on public.fiscal_periods
  for select
  using (public.user_has_capability(nonprofit_id, 'feature:financial_command_center'::text));

drop policy if exists "Trial balance viewable by users with capability"
  on public.trial_balance_lines;
create policy "Trial balance viewable by users with capability"
  on public.trial_balance_lines
  for select
  using (public.user_has_capability(nonprofit_id, 'feature:financial_command_center'::text));

-- No INSERT / UPDATE / DELETE policy on either table: writes are service-role /
-- Edge only (the sync adapters).

commit;
