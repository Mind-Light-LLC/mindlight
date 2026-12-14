/**
 * Spending to sort (`spending`) as a stencil card module: 1x1 to 2x2, 1x2 by default
 * (pages.md), in the Money totals group (access.md). Sorting a charge opens in the
 * in-place action-queue expanded stencil.
 */
import { CreditCard } from 'lucide-react';
import {
  cardSize as s,
  defineCard,
  emptyCardState,
  v8Usd,
  type ActionsModel,
  type CardEmptyCopy,
  type CardState,
  type StencilView,
} from '@features/widgets';
import { useFinanceCardData } from '../../financeCardData';
import type { FaceState, FinanceCardModule } from '../../financeCardData';
import { financeDoor, financeViewOnly, useWaitingForTools } from '../page/runwayCard';
import { buildSpendingFace } from './spendingFace';
import { useSpendingExpanded } from './spendingQueueExpanded';

function useSpendingActions(view: StencilView): ActionsModel {
  const data = useFinanceCardData();
  const face = buildSpendingFace(data, view.sizeClass === '1x1' ? 'wide' : view.sizeClass);
  if (face.state !== 'ready' || face.open === null) {
    return {
      total: 0,
      unit: 'charges',
      items: [],
      zeroLine: face.line || 'Every charge on record is sorted.',
    };
  }
  if (view.visibility === 'summary') {
    return {
      total: face.open,
      unit: face.unit,
      items: [],
      zeroLine: 'Every charge on record is sorted.',
      action: { label: 'Open spending' },
    };
  }
  return {
    total: face.open,
    unit: face.unit,
    items: face.charges.map((row) => ({
      id: row.key,
      title: row.label,
      detail: v8Usd(row.amount),
    })),
    zeroLine: face.line,
    action: { label: 'Open spending' },
  };
}

/** The frame's state from the face: a failed read offers a retry, an unlinked org is not-connected. */
function useSpendingState(): CardState {
  const data = useFinanceCardData();
  const waiting = useWaitingForTools();
  const face = buildSpendingFace(data, '1x1');
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'error') return { status: 'error', retry: () => void data.readiness.retry() };
  if (face.state === 'empty') {
    return waiting
      ? { status: 'not-connected', source: 'your bank and books' }
      : emptyCardState(
          financeDoor('Nothing to sort', face.line, 'Open spending', 'financials:spending'),
        );
  }
  return { status: 'ready' };
}

/** Maps a card face status and empty line onto a grid `CardState`. */
export function faceCardState(
  state: FaceState,
  line: string,
  retry: () => void,
  empty: CardEmptyCopy,
): CardState {
  if (state === 'loading') return { status: 'loading' };
  if (state === 'error') return { status: 'error', retry };
  if (state === 'empty') return emptyCardState(empty, line);
  return { status: 'ready' };
}

export const spendingCard: FinanceCardModule = {
  card: defineCard({
    key: 'spending',
    title: 'Spending to sort',
    page: 'finances',
    group: 'money-totals',
    size: {
      min: s(1, 1),
      max: s(2, 2),
      presets: [s(1, 1), s(1, 2), s(2, 2)],
      defaultSize: s(1, 2),
    },
  }),
  icon: CreditCard,
  popup: {
    size: 'full',
    sentence: 'Charges that still need a program, a fund, or a category.',
    source:
      'From your bank feed and the charges recorded here, counted the way the Inbox counts them.',
  },
  useCardState: useSpendingState,
  stencil: { kind: 'actions', useModel: useSpendingActions },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: useSpendingExpanded },
  viewOnly: financeViewOnly,
  reads: [],
};
