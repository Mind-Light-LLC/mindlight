/**
 * Spending to sort (`spending`): what its face shows at each size, from the page's
 * charges. A charge needs sorting by the Inbox's own rule (`classifyAttributionNeeds`:
 * an expense with no program or no category that is not matched to a bill, a pay
 * period or a request), counted by `buildCodingQueueModel` as the Overview counts it,
 * so the face, the Inbox in its pop-up and the Overview never disagree. The list keeps
 * the Inbox's order. Large adds where the money went, by the program each charge was
 * sorted to, beside what is not sorted yet.
 */
import type { FaceSize, FaceState, FinanceCardData } from '../../financeCardData';
import { buildCodingQueueModel } from '../../../components/overview/overviewBoardModel';
import {
  classifyAttributionNeeds,
  selectNeedsAttentionTransactions,
} from '../../../utils/operatingFinanceModel';

export type SpendingFaceInput = Pick<
  FinanceCardData,
  'readiness' | 'readFailures' | 'transactions'
>;
type Charge = SpendingFaceInput['transactions'][number];

/** One row of a face list: a charge, or where some of the money went. */
export interface SpendingRow {
  key: string;
  label: string;
  /** Dollars, as the charges record them. */
  amount: number;
}

export interface SpendingFace {
  state: FaceState;
  /** Charges that still need sorting. Null until the charges are read. */
  open: number | null;
  unit: string;
  /** The sentence under the number, or the one sentence saying why there is none. */
  line: string;
  /** How many of the charges on record are sorted. */
  progress: string | null;
  /** Wide and up: the charges to sort, in the Inbox's order. */
  charges: readonly SpendingRow[];
  /** Charges to sort that the list leaves out. */
  more: number;
  /** Large: where the money went, by program, then what is not sorted yet. */
  uses: readonly SpendingRow[];
}

const LISTED: Record<FaceSize, number> = { '1x1': 0, wide: 2, tall: 3, large: 5 };
const PROGRAMS_SHOWN = 3;
const NONE = { open: null, unit: 'charges', progress: null, charges: [], more: 0, uses: [] };

const usd = (n: number): string => `$${Math.round(n).toLocaleString('en-US')}`;
const isExpense = (charge: Charge): boolean =>
  (charge?.transaction_type ?? 'expense') === 'expense';
const amountOf = (charge: Charge): number => {
  const value = Math.abs(Number(charge?.amount));
  return Number.isFinite(value) ? value : 0;
};

function chargeRow(charge: Charge, index: number): SpendingRow {
  const name = String(charge.vendor_name ?? '').trim() || String(charge.description ?? '').trim();
  return {
    key: charge.id ? String(charge.id) : `charge-${index}`,
    label: name || 'No description recorded',
    amount: amountOf(charge),
  };
}

/** Sorted money by the program it was sorted to, the largest few, then the rest and what is left. */
function usesOf(charges: readonly Charge[]): SpendingRow[] {
  const byProgram = new Map<string, number>();
  let rest = 0;
  let open = 0;
  for (const charge of charges) {
    if (!isExpense(charge)) continue;
    const amount = amountOf(charge);
    const program = String(charge.program_area ?? '').trim();
    if (classifyAttributionNeeds(charge).needsAttention) open += amount;
    else if (program) byProgram.set(program, (byProgram.get(program) ?? 0) + amount);
    else rest += amount;
  }
  const ranked = [...byProgram].sort((a, b) => b[1] - a[1]);
  for (const [, amount] of ranked.slice(PROGRAMS_SHOWN)) rest += amount;
  const rows: SpendingRow[] = ranked
    .slice(0, PROGRAMS_SHOWN)
    .map(([label, amount]) => ({ key: `program:${label}`, label, amount }));
  if (rest > 0) rows.push({ key: 'rest', label: 'Other sorted spending', amount: rest });
  if (open > 0) rows.push({ key: 'open', label: 'Not yet sorted', amount: open });
  return rows;
}

export function buildSpendingFace(input: SpendingFaceInput, size: FaceSize): SpendingFace {
  if (input.readFailures.transactions) {
    return { ...NONE, state: 'error', line: 'Your charges could not be loaded.' };
  }
  if (input.readiness.state === 'error') {
    return { ...NONE, state: 'error', line: 'Some finance records could not be loaded.' };
  }
  if (input.readiness.state === 'loading') {
    return { ...NONE, state: 'loading', line: 'Loading your charges.' };
  }
  const queue = buildCodingQueueModel(input.transactions);
  if (queue.totalExpenseCount === 0) {
    const line = 'No spending is recorded yet, so there is nothing to sort.';
    return { ...NONE, state: 'empty', line };
  }
  const open = queue.uncodedCount;
  const listed = selectNeedsAttentionTransactions(input.transactions, LISTED[size]);
  const one = open === 1;
  return {
    state: 'ready',
    open,
    unit: one ? 'charge' : 'charges',
    line:
      open > 0
        ? `${one ? 'needs' : 'need'} a program or category · ${usd(queue.uncodedAmountUsd)}`
        : 'Every charge on record is sorted.',
    progress: `${queue.totalExpenseCount - open} of ${queue.totalExpenseCount} sorted`,
    charges: listed.map(chargeRow),
    more: listed.length > 0 ? open - listed.length : 0,
    uses: size === 'large' ? usesOf(input.transactions) : [],
  };
}
