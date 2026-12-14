import { utcDateOnly } from '@lib/orgLocalDate';

export interface FinancialAccount {
  id: string;
  nonprofit_id: string;
  name: string;
  institution_name?: string | null;
  account_type?: string | null;
  balance: number;
  currency?: string | null;
  plaid_account_id?: string | null;
  is_active?: boolean;
  as_of?: string | null;
}

interface BankAccount {
  type?: unknown;
  subtype?: unknown;
  balance_current?: unknown;
  iso_currency_code?: unknown;
  last_balance_update?: unknown;
  is_hidden?: unknown;
}

export interface CashBalanceGroup {
  currency: string | null;
  source: 'manual' | 'bank';
  amount: number | null;
  count: number;
  asOf: string | null;
}

const currencyCode = (value: unknown): string | null =>
  typeof value === 'string' && /^[A-Z]{3}$/.test(value.trim().toUpperCase())
    ? value.trim().toUpperCase()
    : null;

export function cashBalanceDate(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? utcDateOnly(date) : null;
}

function sumBalances(values: unknown[]): number | null {
  let cents = 0;
  for (const value of values) {
    if (
      !['number', 'string'].includes(typeof value) ||
      (typeof value === 'string' && !value.trim()) ||
      !Number.isFinite(Number(value))
    ) {
      return null;
    }
    cents += Math.round(Number(value) * 100);
  }
  return cents / 100;
}

function oldestDate(values: unknown[]): string | null {
  const dates = values.map(cashBalanceDate);
  return dates.length && dates.every((date): date is string => date !== null)
    ? dates.sort()[0]
    : null;
}

export function summarizeAccountBalances(
  accounts: readonly FinancialAccount[],
): CashBalanceGroup[] {
  const groups = new Map<string, FinancialAccount[]>();
  for (const account of accounts.filter((row) => row.is_active !== false)) {
    const key = `${currencyCode(account.currency) ?? ''}:${account.plaid_account_id ? 'bank' : 'manual'}`;
    groups.set(key, [...(groups.get(key) ?? []), account]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, rows]) => ({
      currency: currencyCode(rows[0].currency),
      source: rows[0].plaid_account_id ? 'bank' : 'manual',
      amount: sumBalances(rows.map((row) => row.balance)),
      count: rows.length,
      asOf: oldestDate(rows.map((row) => row.as_of)),
    }));
}

export function formatCashBalance(amount: number | null, currency: string | null): string {
  if (amount === null) return 'Balance unavailable';
  const number = amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${currency ?? 'Currency unknown'} ${number}`;
}

export function buildCashPosition(
  accounts: readonly FinancialAccount[],
  bankAccounts: readonly BankAccount[],
) {
  const manual = accounts.filter((row) => row.is_active !== false && !row.plaid_account_id);
  const visible = bankAccounts.filter((row) => row.is_hidden !== true);
  const linked = visible.filter((row) => row.type === 'depository');
  const unknownType = visible.some(
    (row) => !['depository', 'credit', 'loan', 'investment'].includes(String(row.type)),
  );
  const currencies = [
    ...manual.map((row) => currencyCode(row.currency)),
    ...linked.map((row) => currencyCode(row.iso_currency_code)),
  ];
  const manualTotal = sumBalances(manual.map((row) => row.balance));
  const linkedTotal = sumBalances(linked.map((row) => row.balance_current));
  const issue =
    manualTotal === null || linkedTotal === null
      ? 'An account balance is unavailable. Read the individual account records before using a cash total.'
      : unknownType
        ? 'A bank account has no cash classification. Review its account type before combining balances.'
        : currencies.some((code) => code !== 'USD')
          ? 'Overview uses USD. Currency conversion or a missing currency must be resolved before cash can be combined.'
          : manual.length && linked.length
            ? 'Match manual accounts to linked bank accounts before combining balances; the same cash may appear in both.'
            : null;
  const subtypeBalance = (subtype: string) =>
    issue
      ? 0
      : (sumBalances(
          linked.filter((row) => row.subtype === subtype).map((row) => row.balance_current),
        ) ?? 0);
  return {
    currency: 'USD' as const,
    issue,
    known: issue === null && manual.length + linked.length > 0,
    asOf: oldestDate([
      ...manual.map((row) => row.as_of),
      ...linked.map((row) => row.last_balance_update),
    ]),
    manualTotal: issue ? 0 : (manualTotal ?? 0),
    linkedTotal: issue ? 0 : (linkedTotal ?? 0),
    total: issue ? 0 : ((manualTotal ?? 0) * 100 + (linkedTotal ?? 0) * 100) / 100,
    checking: subtypeBalance('checking'),
    savings: subtypeBalance('savings'),
    manualCount: manual.length,
    linkedCount: linked.length,
  };
}
