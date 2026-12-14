import {
  classifyAttributionNeeds,
  type AttributionTxnLike,
} from '../../utils/operatingFinanceModel';

/**
 * Pure models for the Board 5 Finances Overview blocks:
 *   1. Dated obligations (next operating/payroll cycle, restricted fund spend-down,
 *      and period-end board pack assembly).
 *   2. Coding queue (matched charges ready to confirm, and uncoded charges
 *      waiting for a program or fund with Phil).
 *
 * Every input comes from the records `useFinancialsLogic` already loads on first
 * render, so rendering these blocks adds zero network fan-out.
 */

export type OverviewTxnLike = AttributionTxnLike & {
  amount?: number | string | null;
  transaction_date?: string | null;
  description?: string | null;
  vendor_name?: string | null;
};

export type OverviewFundLike = {
  id?: string | null;
  name?: string | null;
  type?: string | null;
  balance?: number | string | null;
  expires_at?: string | null;
};

export interface ObligationRow {
  key: 'operating' | 'restricted-spenddown' | 'board-pack';
  monthShort: string;
  dayNumber: string;
  tone: 'emerald' | 'amber' | 'neutral';
  dashed?: boolean;
  title: string;
  detail: string;
  statusLabel?: string;
  philPrompt?: string;
}

export interface ObligationsModel {
  rows: ObligationRow[];
  dueIn30DaysCount: number;
  totalCount: number;
}

export interface ObligationsInput {
  monthlyBurn: number;
  unrestrictedCash: number;
  restrictedCash: number;
  balancesKnown: boolean;
  hasExpenseHistory: boolean;
  funds?: readonly OverviewFundLike[] | null;
  asOf?: Date;
}

export interface CodingQueueModel {
  totalExpenseCount: number;
  uncodedCount: number;
  uncodedAmountUsd: number;
  matchedCount: number;
  matchedAmountUsd: number;
  firstUncoded: {
    id: string;
    description: string | null;
    vendorName: string | null;
  } | null;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const money = (n: number): string =>
  `$${Math.round(Math.max(0, n)).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

const toAmount = (raw: number | string | null | undefined): number => {
  if (typeof raw === 'number') return Number.isFinite(raw) ? Math.abs(raw) : 0;
  if (typeof raw === 'string') {
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) ? Math.abs(parsed) : 0;
  }
  return 0;
};

function isMatched(txn: OverviewTxnLike): boolean {
  return Boolean(
    (txn.match_kind && String(txn.match_kind).trim()) ||
    txn.matched_at ||
    txn.matched_vendor_invoice_id ||
    txn.matched_recurring_expense_id ||
    txn.matched_payroll_period_start,
  );
}

function formatBadgeDate(date: Date): { monthShort: string; dayNumber: string } {
  return {
    monthShort: MONTHS[date.getUTCMonth()] ?? 'JAN',
    dayNumber: String(date.getUTCDate()),
  };
}

function nextQuarterEnd(asOf: Date): { date: Date; quarterLabel: string } {
  const year = asOf.getUTCFullYear();
  const month = asOf.getUTCMonth();
  if (month <= 2) return { date: new Date(Date.UTC(year, 2, 31)), quarterLabel: 'Q1' };
  if (month <= 5) return { date: new Date(Date.UTC(year, 5, 30)), quarterLabel: 'Q2' };
  if (month <= 8) return { date: new Date(Date.UTC(year, 8, 30)), quarterLabel: 'Q3' };
  return { date: new Date(Date.UTC(year, 11, 31)), quarterLabel: 'Q4' };
}

export function buildObligationsModel(input: ObligationsInput): ObligationsModel {
  const asOf = input.asOf ?? new Date();
  const rows: ObligationRow[] = [];
  let dueIn30DaysCount = 0;

  const nextMonthStart = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth() + 1, 1));
  const midNextMonth = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth() + 1, 15));

  const burn = Math.max(0, Math.round(input.monthlyBurn));
  if (burn > 0) {
    const badge = formatBadgeDate(nextMonthStart);
    const ratio =
      input.balancesKnown && burn > 0
        ? Math.round((input.unrestrictedCash / burn) * 10) / 10
        : null;
    const covered = ratio !== null && ratio >= 1;
    const detail = !input.balancesKnown
      ? 'Unrestricted coverage fills in once cash balances are recorded.'
      : covered
        ? `Unrestricted. Covered ${ratio.toFixed(1)} times over.`
        : `Unrestricted cash covers ${(ratio ?? 0).toFixed(1)}x of one month's burn.`;

    rows.push({
      key: 'operating',
      monthShort: badge.monthShort,
      dayNumber: badge.dayNumber,
      tone: covered ? 'emerald' : 'amber',
      title: `Monthly operating cycle, ${money(burn)}`,
      detail,
      statusLabel: covered ? 'Covered' : undefined,
      philPrompt: covered
        ? undefined
        : 'Review our upcoming monthly operating obligations against unrestricted cash.',
    });
    dueIn30DaysCount += 1;
  }

  const restrictedFunds = (input.funds ?? []).filter((f) => {
    const t = String(f?.type ?? '').toLowerCase();
    return (
      t === 'temporarily' ||
      t === 'permanently' ||
      (t.includes('restricted') && t !== 'unrestricted')
    );
  });
  const firstNamedRestricted = restrictedFunds.find((f) => f?.name && String(f.name).trim());
  const restrictedTotal =
    input.restrictedCash > 0
      ? input.restrictedCash
      : restrictedFunds.reduce((sum, f) => sum + toAmount(f.balance), 0);

  if (restrictedTotal > 0 || firstNamedRestricted) {
    const expiryDate =
      firstNamedRestricted?.expires_at && !Number.isNaN(Date.parse(firstNamedRestricted.expires_at))
        ? new Date(firstNamedRestricted.expires_at)
        : midNextMonth;
    const badge = formatBadgeDate(expiryDate);
    const label = firstNamedRestricted?.name?.trim() || 'Restricted fund spend-down';
    const amountLabel = restrictedTotal > 0 ? `, ${money(restrictedTotal)} held` : '';

    rows.push({
      key: 'restricted-spenddown',
      monthShort: badge.monthShort,
      dayNumber: badge.dayNumber,
      tone: 'amber',
      title: `${label}${amountLabel}`,
      detail:
        restrictedFunds.length > 1
          ? `Donor-restricted across ${restrictedFunds.length} funds. Track eligible program spend before closeout.`
          : 'Donor-restricted balance. Track eligible program spend before closeout.',
      philPrompt: `Which expenses can we attribute to ${label} before the period closes?`,
    });
    dueIn30DaysCount += 1;
  }

  const { date: qEnd, quarterLabel } = nextQuarterEnd(asOf);
  const qBadge = formatBadgeDate(qEnd);
  rows.push({
    key: 'board-pack',
    monthShort: qBadge.monthShort,
    dayNumber: qBadge.dayNumber,
    tone: 'neutral',
    dashed: true,
    title: `${quarterLabel} board pack`,
    detail: 'Phil assembles it from statements once the period closes.',
  });

  return {
    rows,
    dueIn30DaysCount,
    totalCount: rows.length,
  };
}

export function buildCodingQueueModel(
  transactions: readonly OverviewTxnLike[] | null | undefined,
): CodingQueueModel {
  const expenses = (transactions ?? []).filter(
    (t) => (t?.transaction_type ?? 'expense') === 'expense',
  );

  let uncodedCount = 0;
  let uncodedAmountUsd = 0;
  let matchedCount = 0;
  let matchedAmountUsd = 0;
  let firstUncoded: CodingQueueModel['firstUncoded'] = null;

  for (const txn of expenses) {
    const amt = toAmount(txn.amount);
    const needs = classifyAttributionNeeds(txn);
    if (needs.needsAttention) {
      uncodedCount += 1;
      uncodedAmountUsd += amt;
      if (!firstUncoded && txn.id && String(txn.id).trim()) {
        firstUncoded = {
          id: String(txn.id).trim(),
          description: txn.description ?? null,
          vendorName: txn.vendor_name ?? null,
        };
      }
    }
    if (isMatched(txn)) {
      matchedCount += 1;
      matchedAmountUsd += amt;
    }
  }

  return {
    totalExpenseCount: expenses.length,
    uncodedCount,
    uncodedAmountUsd,
    matchedCount,
    matchedAmountUsd,
    firstUncoded,
  };
}
