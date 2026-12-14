/**
 * Derive a monthly revenue series for the Overview chart from the financial
 * transactions the Finance hook already loads. Presentation-only: no fetch, no
 * hook change. Revenue is the sum of positive (income-direction) transaction
 * amounts per calendar month over the trailing `months` window, oldest first.
 *
 * Transactions are inflows when their `amount` is positive, or when an explicit
 * direction/type field marks them as income; expense rows (negative amounts or
 * a debit direction) are excluded. Rows without a usable date are ignored. The
 * caller treats an all-zero series as the honest empty state.
 */
import { parseLedgerDate } from '@lib/financial';

export type MonthlyRevenueSeries = { labels: string[]; values: number[] };

type TxLike = {
  amount?: number | string | null;
  transaction_date?: string | null;
  date?: string | null;
  created_at?: string | null;
  transaction_type?: string | null;
  classified_direction?: string | null;
  classifiedDirection?: string | null;
};

const MONTH_LABELS = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
];

function toNumber(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const n = Number.parseFloat(value);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

/** A day-only DATE string is a local calendar day, not UTC midnight (FIN-1). */
function txDate(tx: TxLike): Date | null {
  return parseLedgerDate(tx.transaction_date ?? tx.date ?? tx.created_at ?? null);
}

/** Revenue magnitude for an inflow row; 0 if the row is an expense / debit. */
function inflowAmount(tx: TxLike): number {
  const direction = (tx.classified_direction ?? tx.classifiedDirection ?? tx.transaction_type ?? '')
    .toString()
    .toLowerCase();
  const amount = toNumber(tx.amount);
  if (
    direction.includes('income') ||
    direction.includes('credit') ||
    direction.includes('deposit')
  ) {
    return Math.abs(amount);
  }
  if (
    direction.includes('expense') ||
    direction.includes('debit') ||
    direction.includes('payout')
  ) {
    return 0;
  }
  // No explicit direction: positive amount is treated as an inflow.
  return amount > 0 ? amount : 0;
}

export function buildMonthlyRevenueSeries(
  transactions: ReadonlyArray<TxLike> | null | undefined,
  months = 6,
  now: Date = new Date(),
): MonthlyRevenueSeries {
  const span = Math.max(1, months);
  const buckets: { key: string; label: string; total: number }[] = [];
  const indexByKey = new Map<string, number>();

  for (let i = span - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    indexByKey.set(key, buckets.length);
    buckets.push({ key, label: MONTH_LABELS[d.getMonth()], total: 0 });
  }

  for (const tx of transactions ?? []) {
    const d = txDate(tx);
    if (!d) continue;
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const idx = indexByKey.get(key);
    if (idx === undefined) continue;
    buckets[idx].total += inflowAmount(tx);
  }

  return {
    labels: buckets.map((b) => b.label),
    values: buckets.map((b) => Math.round(b.total)),
  };
}
