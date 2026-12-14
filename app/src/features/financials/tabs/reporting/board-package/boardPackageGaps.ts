import type { BoardPackDonation, BoardPackTxn } from '../../../utils/boardMoneyPackModel';
import { completedMonths, type ReportingMonth } from './period';

/**
 * What stands between a staged board package card and a package worth
 * preparing. Pure, so the Phil card and its tests read the same rule.
 *
 * The Studio door itself prepares with whatever is on file and records a
 * missing input as a gap inside the document. A card staged from chat is held
 * to a stricter bar (decision, Dishant, 2026-09-23): it names what is missing
 * in plain words and does not approve into an empty package. Two inputs block:
 *   - no bank balance on record (or one that cannot be combined, with the
 *     reason the cash model gives);
 *   - no transaction recorded in the month.
 * No gifts in a month is not a gap: a quiet month is a true figure.
 */
export interface BoardPackageInputs {
  transactions: readonly BoardPackTxn[];
  donations: readonly BoardPackDonation[];
  cash: { balance: number | null; asOf: string | null; currency: string | null };
  /** The cash model's reason a balance cannot be combined, when it has one. */
  cashIssue: string | null;
}

export const NO_BANK_BALANCE =
  'No bank balance is on record. Add an account or connect your bank in Finance, then stage the package again.';

function inMonth(date: string | null | undefined, month: ReportingMonth): boolean {
  if (!date) return false;
  const day = date.slice(0, 10);
  return day >= month.periodStart && day <= month.periodEnd;
}

/** Transactions dated inside the month. Counted, never summed here. */
export function transactionsInMonth(
  transactions: readonly BoardPackTxn[],
  month: ReportingMonth,
): number {
  return transactions.filter((t) => inMonth(t.transaction_date, month)).length;
}

/** Plain-language reasons the package cannot be prepared yet. Empty means ready. */
export function boardPackageGaps(month: ReportingMonth, inputs: BoardPackageInputs): string[] {
  const gaps: string[] = [];
  const balance = inputs.cash.balance;
  if (balance === null || !Number.isFinite(balance)) {
    gaps.push(inputs.cashIssue ?? NO_BANK_BALANCE);
  }
  if (transactionsInMonth(inputs.transactions, month) === 0) {
    gaps.push(`No transactions are recorded for ${month.label}.`);
  }
  return gaps;
}

/**
 * The staged month, re-checked on the client against the Studio's own list of
 * completed months. A key the Studio would not offer returns null, so a card
 * can never prepare a month the door could not.
 */
export function stagedReportingMonth(key: string, now: Date = new Date()): ReportingMonth | null {
  return completedMonths(now).find((m) => m.key === key) ?? null;
}
