/**
 * The faces of the two fund register cards, from the register the page already reads
 * (`useFunds`: name, type, balance, spend-by date). Set aside means donor-restricted, the
 * `temporarily` and `permanently` funds, summed as the Funds body sums them. `funds` lists the
 * top restricted funds with visual bars; `spend-down` (fixed 1x1) sums the ones with a
 * spend-by date.
 */
import type { FaceSize, FaceState, FinanceCardData } from '../../financeCardData';

export type FundsFaceInput = Pick<FinanceCardData, 'readiness' | 'funds'>;
type Fund = FinanceCardData['funds'][number];
type Unread = { state: FaceState; line: string };

export interface FundLine {
  id: string;
  name: string;
  left: number;
  /** Whole days to its spend-by date, below zero once it has passed. Null with no date. */
  days: number | null;
  /** Recorded YYYY-MM-DD spend-by date, or null when undated. */
  expiresOn?: string | null;
  note: string;
}

export interface FundsFace {
  state: FaceState;
  setAside: number | null;
  line: string;
  split: { free: number; setAside: number } | null;
  rows: readonly FundLine[];
  hidden: number;
  flag: string | null;
  /** Kept null on card faces so multi-line prose never crowds visual bars. */
  missing: string | null;
}

export interface SpendDownFace {
  state: FaceState;
  left: number | null;
  line: string;
  flag: string | null;
}

export const NO_STARTING_AMOUNT =
  'Starting amounts are not recorded, so how much of each fund is spent is not shown.';
/** Off-cycle grant deadlines flag inside 30 days; standard Dec 31 fiscal year-ends wait until 14 days. */
const SOON_DAYS = 30;
const FISCAL_YEAR_END_SOON_DAYS = 14;
/** Rows each size has room for under its figure (a 1x2 or 2x2 body is about 288px tall). */
const ROOM: Record<FaceSize, number> = { '1x1': 0, wide: 2, tall: 3, large: 3 };
const DAY_MS = 86_400_000;
const NO_FUNDS = { setAside: null, split: null, rows: [], hidden: 0, flag: null, missing: null };

const balance = (fund: Fund): number => Number(fund?.balance) || 0;

/** The state before the register is read, or null once it is. A failed read is never empty. */
function unread(input: FundsFaceInput): Unread | null {
  if (input.readiness.state === 'error') {
    return { state: 'error', line: 'The fund register could not be loaded.' };
  }
  if (input.readiness.state === 'loading') return { state: 'loading', line: 'Loading funds.' };
  return null;
}

function dayName(at: number, now: Date): string {
  const options: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric', timeZone: 'UTC' };
  if (new Date(at).getUTCFullYear() !== now.getFullYear()) options.year = 'numeric';
  return new Date(at).toLocaleDateString('en-US', options);
}

/** Tooltip / detail note for a fund's spend-by schedule. */
function noteFor(fund: Fund, at: number | null, days: number | null, now: Date): string {
  if (at === null || days === null) {
    return fund?.type === 'permanently' ? 'Restricted permanently' : 'No spend-by date recorded';
  }
  if (days < 0) return `Spend-by date was ${dayName(at, now)}`;
  return `Spend by ${dayName(at, now)}${days === 0 ? ', today' : days === 1 ? ', tomorrow' : ''}`;
}

export function restrictedFunds(funds: readonly Fund[], now: Date): FundLine[] {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return funds
    .filter((fund) => fund?.type === 'temporarily' || fund?.type === 'permanently')
    .map((fund) => {
      const rawDay = typeof fund.expires_at === 'string' ? fund.expires_at.slice(0, 10) : '';
      const expiresOn = /^\d{4}-\d{2}-\d{2}$/.test(rawDay) ? rawDay : null;
      const at = expiresOn ? Date.parse(`${expiresOn}T00:00:00Z`) : null;
      const days = at === null ? null : Math.round((at - today) / DAY_MS);
      const name = typeof fund.name === 'string' && fund.name.trim() ? fund.name.trim() : 'Fund';
      const note = noteFor(fund, at, days, now);
      return { id: String(fund.id), name, left: balance(fund), days, expiresOn, note };
    })
    .sort((a, b) => (a.days ?? Infinity) - (b.days ?? Infinity) || b.left - a.left);
}

/**
 * Flags past-due funds immediately, off-cycle grant deadlines within 30 days, and standard
 * December 31 fiscal year-end dates (`-12-31`) only once within 14 days (or past due).
 */
export function spendByFlag(lines: readonly FundLine[]): string | null {
  const active = lines.filter((line) => line.left > 0 && line.days !== null);
  const passed = active.filter((line) => (line.days as number) < 0).length;
  if (passed === 1) return '1 fund is past its spend-by date';
  if (passed > 1) return `${passed} funds are past their spend-by date`;
  const soon = active
    .filter((line) => {
      const days = line.days as number;
      const limit = line.expiresOn?.endsWith('-12-31') ? FISCAL_YEAR_END_SOON_DAYS : SOON_DAYS;
      return days >= 0 && days <= limit;
    })
    .map((line) => line.days as number)
    .sort((a, b) => a - b);
  if (soon.length > 1) {
    const windowDays = soon.every((days) => days <= FISCAL_YEAR_END_SOON_DAYS)
      ? FISCAL_YEAR_END_SOON_DAYS
      : SOON_DAYS;
    return `${soon.length} funds to spend within ${windowDays} days`;
  }
  if (soon.length === 0) return null;
  const [days] = soon;
  return `1 fund to spend ${days === 0 ? 'today' : days === 1 ? 'by tomorrow' : `in ${days} days`}`;
}

export function buildFundsFace(
  input: FundsFaceInput,
  size: FaceSize,
  now: Date = new Date(),
): FundsFace {
  const before = unread(input);
  if (before) return { ...NO_FUNDS, ...before };
  if (input.funds.length === 0) {
    const line = 'No funds are recorded yet, so nothing shows as set aside.';
    return { ...NO_FUNDS, state: 'empty', line };
  }
  const lines = restrictedFunds(input.funds, now);
  const setAside = lines.reduce((sum, line) => sum + line.left, 0);
  const free = input.funds
    .filter((fund) => fund?.type === 'unrestricted')
    .reduce((sum, fund) => sum + balance(fund), 0);
  const rows = lines.slice(0, ROOM[size]);
  const count = lines.length;
  const hidden = rows.length ? count - rows.length : 0;
  const baseLine = `in ${count} restricted ${count === 1 ? 'fund' : 'funds'}`;
  return {
    state: 'ready',
    setAside,
    line: count
      ? hidden > 0
        ? `${baseLine} · top ${rows.length} shown`
        : baseLine
      : 'Every recorded fund is free to spend.',
    split: size === 'large' && free + setAside > 0 ? { free, setAside } : null,
    rows,
    hidden,
    flag: spendByFlag(lines),
    missing: null,
  };
}

export function buildSpendDownFace(input: FundsFaceInput, now: Date = new Date()): SpendDownFace {
  const before = unread(input);
  if (before) return { left: null, flag: null, ...before };
  const dated = restrictedFunds(input.funds, now).filter((line) => line.days !== null);
  if (dated.length === 0) {
    const line = 'No restricted fund has a spend-by date recorded.';
    return { state: 'empty', left: null, line, flag: null };
  }
  const open = dated.filter((line) => line.left > 0);
  return {
    state: 'ready',
    left: open.reduce((sum, line) => sum + line.left, 0),
    line: open.length
      ? `in ${open.length} ${open.length === 1 ? 'fund' : 'funds'} with a spend-by date`
      : 'Every fund with a spend-by date is spent down.',
    flag: spendByFlag(dated),
  };
}
