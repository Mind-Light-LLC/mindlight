/**
 * Waiting on you (`waiting`, fixed 1x1): today's "Needs you" counts as one face.
 *
 * Thin on purpose (README.md, open question 4). It counts what `buildNeedsYou`
 * already counts for the Overview, by the same rules Phil uses, so the face, its
 * pop-up and Phil never disagree. Two things the prototype shows are not held: a
 * list of only what this person may approve (no batch approval read exists), and
 * how long each item has waited (nothing records when an item started waiting).
 */
import type { FaceState, FinanceCardData } from '../../financeCardData';
import { buildNeedsYou, type NeedsYouItem } from '../../../components/overview/needsYouModel';

export type WaitingFaceInput = Pick<
  FinanceCardData,
  'readiness' | 'readFailures' | 'cash' | 'transactions' | 'donations' | 'canOpenDonors'
>;

export interface WaitingSegment {
  key: NeedsYouItem['key'];
  count: number;
  label: string;
}

export interface WaitingFace {
  state: FaceState;
  /** Everything waiting, summed. Null until the counts are read. */
  count: number | null;
  /** One per kind of work, in the order the Overview lists them. */
  segments: readonly WaitingSegment[];
  line: string;
  /** The figure this face cannot show yet, in one plain sentence. */
  note: string | null;
}

const NOT_TIMED = 'How long each item has waited is not recorded yet.';

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

function label(item: NeedsYouItem): string {
  if (item.key === 'balances') return 'cash balances to record';
  if (item.key === 'coding') {
    return `${item.count} ${plural(item.count, 'transaction', 'transactions')} to code`;
  }
  return `${item.count} ${plural(item.count, 'gift', 'gifts')} to thank`;
}

export function buildWaitingFace(input: WaitingFaceInput, asOf?: Date): WaitingFace {
  const none = { count: null, segments: [], note: null };
  if (input.readFailures.transactions || input.readFailures.revenueMix) {
    return { ...none, state: 'error', line: 'The counts could not be loaded.' };
  }
  if (input.readiness.state === 'error') {
    return { ...none, state: 'error', line: 'Some finance records could not be loaded.' };
  }
  if (input.readiness.state === 'loading') {
    return { ...none, state: 'loading', line: 'Counting what is waiting.' };
  }
  const model = buildNeedsYou({
    transactions: input.transactions,
    gifts: input.donations,
    balancesKnown: input.cash.cashKnown,
    canOpenDonors: input.canOpenDonors,
    asOf,
  });
  const segments = model.items.map((item) => ({
    key: item.key,
    count: item.count,
    label: label(item),
  }));
  return {
    state: 'ready',
    count: model.openCount,
    segments,
    line: segments.length
      ? segments.map((segment) => segment.label).join(' · ')
      : 'Nothing is waiting on you.',
    note: segments.length ? NOT_TIMED : null,
  };
}
