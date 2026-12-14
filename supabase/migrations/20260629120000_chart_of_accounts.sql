-- chart_of_accounts: the synced Chart of Accounts from connected accounting providers
-- (QuickBooks first). One row = one source account, mapped to the IRS functional
-- classification (function_type: program | management | fundraising) and the net-asset
-- fund classification (fund_type: restricted | unrestricted) derived from the provider's
-- AccountType + account metadata in the adapter (see _shared/adapters/QuickBooksAdapter.ts).
--
-- This is the classification map that retires the 75/15/10 functional-expense heuristic:
-- financial_transactions.function_type is populated by joining each transaction's source
-- account against this table during sync (Phase 2c -> 2d).
--
-- RLS is org-membership scoped via the same capability gate as financial_transactions
-- (feature:financial_command_center) so the CoA is visible to exactly the people who can
-- see the ledger it classifies. Writes are service-role / Edge only (the sync adapters),
-- so there is intentionally NO app-role INSERT/UPDATE/DELETE policy. No anon access: this
-- is internal org accounting data, never a public surface.
--
-- ADDITIVE / NET-NEW table. Idempotent (create table if not exists, do-guarded checks,
-- create index if not exists, drop-then-create policy).

begin;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. Table
-- ────────────────────────────────────────────────────────────────────────────

create table if not exists public.chart_of_accounts (
  id uuid primary key default gen_random_uuid(),
  nonprofit_id text not null references public.nonprofits(id) on delete cascade,
  -- Row-contract tenant key. Shadows nonprofit_id (text) at zero write cost; becomes the
  -- authoritative key after the planned uuid tenant migration. Same pattern as
  -- nonprofit_field_facts and the Mission Ledger tables.
  tenant_id text not null generated always as (nonprofit_id) stored,
  connector_id uuid references public.integration_connectors(id) on delete set null,

  -- Provider + the account's id in that provider (e.g. QuickBooks Account.Id). The
  -- (nonprofit_id, source, external_id) tuple is the upsert key, mirroring the
  -- financial_transactions dedup contract.
  source text not null default 'quickbooks',
  external_id text not null,

  -- Human-readable account name and the provider's account-number, when present.
  name text not null,
  account_number text,

  -- The provider's native classification, kept verbatim for re-derivation / audit.
  -- For QuickBooks: AccountType (e.g. 'Expense', 'Income', 'Bank') and the finer
  -- AccountSubType (e.g. 'Office/General Administrative Expenses').
  account_type text,
  account_sub_type text,
  classification text,

  -- The derived IRS Form 990 Part IX functional classification. Nullable: only expense
  -- accounts carry a meaningful function_type; income/asset/liability accounts stay null.
  function_type text,

  -- The derived net-asset fund classification. Defaults to unrestricted, matching the
  -- financial_transactions default; the adapter overrides to 'restricted' when the
  -- account metadata indicates a donor-restricted fund.
  fund_type text not null default 'unrestricted',

  -- Whether the account is active in the source ledger (inactive accounts are retained
  -- for historical transaction classification but excluded from pickers).
  is_active boolean not null default true,

  -- Raw provider payload for re-derivation when the mapping logic improves.
  raw_data jsonb not null default '{}'::jsonb,

  last_sync_run_id uuid references public.integration_sync_runs(id) on delete set null,

  -- Provenance of the row for warehouse CDC. The CoA is always imported from a connected
  -- accounting provider, so source_system records the provider and source_record_id the
  -- account id within it (mirrors external_id, kept for row-contract uniformity).
  source_system text not null default 'quickbooks',
  source_record_id text,

  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  -- Row-contract soft-delete column. The CoA lifecycle is upsert + is_active (the provider
  -- toggles accounts inactive rather than deleting), so deleted_at stays NULL in normal
  -- operation; it exists for uniform soft-delete / audit / warehouse CDC.
  deleted_at timestamptz
);

comment on table public.chart_of_accounts is
  'Synced Chart of Accounts from connected accounting providers (QuickBooks first). One row '
  '= one source account mapped to function_type (program|management|fundraising) and fund_type '
  '(restricted|unrestricted). The classification map that retires the 75/15/10 functional-expense '
  'heuristic. RLS: feature:financial_command_center members read; service-role / Edge writes only.';
comment on column public.chart_of_accounts.function_type is
  'Derived IRS Form 990 Part IX functional class (program|management|fundraising). Null for '
  'non-expense accounts (income/asset/liability).';
comment on column public.chart_of_accounts.fund_type is
  'Derived net-asset fund class (restricted|unrestricted). Defaults to unrestricted.';

-- ────────────────────────────────────────────────────────────────────────────
-- 2. Constraints (do-guarded so the migration is idempotent)
-- ────────────────────────────────────────────────────────────────────────────

-- One row per (nonprofit, source, external account id): the upsert key.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chart_of_accounts_nonprofit_source_external_key'
      and conrelid = 'public.chart_of_accounts'::regclass
  ) then
    alter table public.chart_of_accounts
      add constraint chart_of_accounts_nonprofit_source_external_key
      unique (nonprofit_id, source, external_id);
  end if;
end$$;

-- function_type, when set, is one of the three IRS functional classes.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chart_of_accounts_function_type_check'
      and conrelid = 'public.chart_of_accounts'::regclass
  ) then
    alter table public.chart_of_accounts
      add constraint chart_of_accounts_function_type_check
      check (function_type is null or function_type in ('program', 'management', 'fundraising'));
  end if;
end$$;

-- fund_type matches the financial_transactions fund classification.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chart_of_accounts_fund_type_check'
      and conrelid = 'public.chart_of_accounts'::regclass
  ) then
    alter table public.chart_of_accounts
      add constraint chart_of_accounts_fund_type_check
      check (fund_type in ('restricted', 'unrestricted'));
  end if;
end$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 3. Indexes
-- ────────────────────────────────────────────────────────────────────────────

create index if not exists idx_chart_of_accounts_nonprofit
  on public.chart_of_accounts (nonprofit_id, source);

-- The classification join performed during functional tagging: look up an account by
-- its provider id to resolve function_type / fund_type for a transaction.
create index if not exists idx_chart_of_accounts_lookup
  on public.chart_of_accounts (nonprofit_id, source, external_id);

create index if not exists idx_chart_of_accounts_connector
  on public.chart_of_accounts (connector_id);

-- ────────────────────────────────────────────────────────────────────────────
-- 4. updated_at trigger (reuses the baseline function)
-- ────────────────────────────────────────────────────────────────────────────

drop trigger if exists set_chart_of_accounts_updated_at on public.chart_of_accounts;
create trigger set_chart_of_accounts_updated_at
  before update on public.chart_of_accounts
  for each row execute function public.update_updated_at_column();

-- ────────────────────────────────────────────────────────────────────────────
-- 5. Row Level Security: DEFAULT-DENY, mirroring financial_transactions.
--   - READ  : members holding feature:financial_command_center for the org.
--   - WRITE : no app-role policy. The sync adapters write via the service role
--             (which bypasses RLS), so app roles cannot hand-edit the CoA from the
--             browser client. No anon access.
-- ────────────────────────────────────────────────────────────────────────────

alter table public.chart_of_accounts enable row level security;

drop policy if exists "Chart of accounts viewable by users with capability"
  on public.chart_of_accounts;
create policy "Chart of accounts viewable by users with capability"
  on public.chart_of_accounts
  for select
  using (public.user_has_capability(nonprofit_id, 'feature:financial_command_center'::text));

-- No INSERT / UPDATE / DELETE policy: writes are service-role / Edge only (sync adapters).

commit;
