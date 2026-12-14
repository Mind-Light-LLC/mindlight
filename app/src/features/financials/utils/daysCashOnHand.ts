/**
 * Days cash on hand, the way a nonprofit board and an auditor mean it.
 *
 * Two corrections to the runway figure this replaces, and both of them change
 * the answer by more than a rounding.
 *
 * 1. THE NUMERATOR IS UNRESTRICTED CASH, NOT CASH.
 *    A balance with donor-restricted money inside it is not available to
 *    operate. `useFinancialsLogic` divided total `cashPosition` by burn, which
 *    counts money the organization is not allowed to spend on operations.
 *
 * 2. THE DENOMINATOR EXCLUDES NON-CASH EXPENSE.
 *    This is the one that bites hardest. The LA Regional Food Bank's FY2023
 *    expenses were $255,367,850, of which $196,833,924 was donated food being
 *    distributed. No cash moves for that line. Take the $45,228,106 that is
 *    actually available to operate and divide by TOTAL expense and you get 65
 *    days. Divide by CASH expense and you get 282. Same organization, same
 *    period, same bank balance. Sixty-five days reads as a board emergency;
 *    282 is a healthy reserve.
 *
 * "Runway" is deliberately not the word. It is startup vocabulary; the sector
 * standard, and what shows up in a Form 990 ratio pack, is days cash on hand.
 */

/** Nonprofit reserve guidance clusters here: 90 days is the common floor. */
export const DAYS_CASH_HEALTHY = 180;
export const DAYS_CASH_WATCH = 90;

export type DaysCashInput = {
  /** Every cash and cash-equivalent balance. */
  cashAndEquivalents: number;
  /** Cash carrying a donor restriction. Subtracted from the numerator. */
  donorRestrictedCash?: number;
  /** Total expense for the period, non-cash included. */
  totalExpenses: number;
  /**
   * Expense that moved no cash: donated goods distributed, contributed
   * services, depreciation. Zero is a MEANINGFUL value, not a missing one: a
   * small organization with no in-kind legitimately has none.
   */
  nonCashExpenses?: number;
  /** Days the expense figure covers. A full year unless stated. */
  periodDays?: number;
};

export type DaysCashResult = {
  /** Null when there is no expense history to divide by. */
  days: number | null;
  availableToOperate: number;
  cashOperatingExpense: number;
  dailyBurn: number;
  monthlyBurn: number;
  /** How the figure reads against sector reserve guidance. */
  band: 'healthy' | 'watch' | 'critical' | 'unknown';
  /** Share of expense that never touched cash. Drives the "and here is why" line. */
  nonCashShare: number;
};

const clampPositive = (n: number | undefined | null): number =>
  typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0;

export function bandFor(days: number | null): DaysCashResult['band'] {
  if (days === null) return 'unknown';
  if (days >= DAYS_CASH_HEALTHY) return 'healthy';
  if (days >= DAYS_CASH_WATCH) return 'watch';
  return 'critical';
}

export function deriveDaysCashOnHand(input: DaysCashInput): DaysCashResult {
  const periodDays = clampPositive(input.periodDays) || 365;
  const cash = clampPositive(input.cashAndEquivalents);
  const restricted = clampPositive(input.donorRestrictedCash);
  const total = clampPositive(input.totalExpenses);
  const nonCash = clampPositive(input.nonCashExpenses);

  // Restricted cash above the total would mean the two figures came from
  // different places. Floor at zero rather than report a negative reserve.
  const availableToOperate = Math.max(0, cash - restricted);

  // Same guard: a non-cash figure exceeding total expense is incoherent, and
  // subtracting it would invent a negative denominator that flips the result.
  const cashOperatingExpense = Math.max(0, total - Math.min(nonCash, total));

  const dailyBurn = cashOperatingExpense / periodDays;
  const monthlyBurn = (cashOperatingExpense / periodDays) * (365 / 12);

  // No expense history means no denominator. Report that rather than infinity,
  // and never fall back to a number the caller cannot stand behind.
  const days = dailyBurn > 0 ? Math.round(availableToOperate / dailyBurn) : null;

  return {
    days,
    availableToOperate,
    cashOperatingExpense,
    dailyBurn,
    monthlyBurn,
    band: bandFor(days),
    nonCashShare: total > 0 ? Math.min(nonCash, total) / total : 0,
  };
}

/**
 * Whether the days figure can be trusted yet.
 *
 * An organization that books in-kind REVENUE but has flagged no in-kind EXPENSE
 * has half a picture, and the half it is missing is the denominator. Silently
 * dividing by total expense there produces exactly the 65-day answer this
 * module exists to prevent, so the caller is told to withhold the number rather
 * than render it with a caveat nobody reads.
 */
export function daysCashIsTrustworthy(args: {
  hasExpenseHistory: boolean;
  nonCashRevenue: number;
  nonCashExpenses: number;
}): { trustworthy: boolean; reason: string | null } {
  if (!args.hasExpenseHistory) {
    return { trustworthy: false, reason: 'No expense history yet. Connect your books or a bank.' };
  }
  if (args.nonCashRevenue > 0 && args.nonCashExpenses <= 0) {
    return {
      trustworthy: false,
      reason:
        'In-kind revenue is recorded but no in-kind expense is, so the daily burn counts goods that never cost cash. Code the offsetting expense to see this figure.',
    };
  }
  return { trustworthy: true, reason: null };
}
