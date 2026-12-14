/**
 * Expense requests (`requests`) as a gallery card: one fact, so fixed at 1x1, in the
 * Money totals group (access.md). Not seeded: it is added from the gallery. The face
 * counts the requests still waiting for a decision, by the statuses the Requests body
 * still lets someone approve or deny (`REVIEWABLE_STATUSES`). Two things are not held:
 * who may approve each one (no batch approval read exists), so it never says "waiting
 * on you"; and when each started waiting, so it gives the oldest one's recorded date.
 * Approving is "Commit money", decided in the pop-up, today's Spending body on Requests.
 */
import { Send } from 'lucide-react';
import { defineCard, type CardState, type FigureModel, type StencilView } from '@features/widgets';
import { REVIEWABLE_STATUSES } from '../../../tabs/spending/expense-requests-section/helpers';
import { useFinanceCardData } from '../../financeCardData';
import type { FaceState, FinanceCardData, FinanceCardModule } from '../../financeCardData';
import { financeDoor, financeViewOnly, usd } from '../page/runwayCard';
import { useRequestsExpanded } from './requestsExpanded';
import { faceCardState } from './spendingCard';

type Requests = FinanceCardData['expenseRequests'];

export interface RequestsFace {
  state: FaceState;
  /** Requests waiting for a decision. Null until the requests are read. */
  waiting: number | null;
  unit: string;
  line: string;
  /** The oldest waiting request's recorded date, in one plain sentence. */
  note: string | null;
}

const NONE = { waiting: null, unit: 'requests', note: null };

/** The earliest recorded day among these requests, as "November 8", or null when none is. */
function oldestDay(rows: Requests['rows']): string | null {
  const times = rows.map((row) => new Date(row.created_at ?? '').getTime()).filter(Number.isFinite);
  if (times.length === 0) return null;
  return new Date(Math.min(...times)).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
  });
}

export function buildRequestsFace(input: { expenseRequests: Requests }): RequestsFace {
  const { status, rows } = input.expenseRequests;
  const isError = status === 'error';
  if (isError) return { ...NONE, state: 'error', line: 'Expense requests could not be loaded.' };
  if (status !== 'ready') return { ...NONE, state: 'loading', line: 'Loading expense requests.' };
  if (rows.length === 0)
    return { ...NONE, state: 'empty', line: 'No expense requests are recorded yet.' };
  const waiting = rows.filter((row) => REVIEWABLE_STATUSES.has(row.status));
  if (waiting.length === 0) {
    return { ...NONE, state: 'ready', waiting: 0, line: 'Nothing is waiting for an approval.' };
  }
  // Amounts are stored in cents, as the Requests body reads them.
  const cents = waiting.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  const oldest = oldestDay(waiting);
  const one = waiting.length === 1;
  return {
    state: 'ready',
    waiting: waiting.length,
    unit: one ? 'request' : 'requests',
    line: `${one ? 'is' : 'are'} waiting for an approval · ${usd(cents / 100)}`,
    note: oldest ? `The oldest was recorded on ${oldest}.` : null,
  };
}

/** How many requests wait, what they come to, and the oldest one's recorded date. */
function useRequestsFigure(view: StencilView): FigureModel {
  const face = buildRequestsFace(useFinanceCardData());
  if (face.state !== 'ready' || face.waiting === null) {
    return { value: { display: '0', zero: true, unit: 'requests' }, line: face.line };
  }
  const line =
    view.visibility === 'summary' ? face.line : [face.line, face.note].filter(Boolean).join(' · ');
  return {
    value: {
      display: String(face.waiting),
      zero: face.waiting === 0,
      unit: face.unit,
    },
    status:
      face.waiting === 0
        ? { label: 'All clear', tone: 'ok' }
        : { label: 'Needs approval', tone: 'warn' },
    line,
  };
}

/** The frame's state from the face: a failed read offers a retry, no requests says so. */
function useRequestsState(): CardState {
  const data = useFinanceCardData();
  const face = buildRequestsFace(data);
  return faceCardState(
    face.state,
    face.line,
    data.expenseRequests.retry,
    financeDoor(
      'No expense requests yet',
      face.line,
      'Open requests',
      'financials:spending:requests',
    ),
  );
}

export const requestsCard: FinanceCardModule = {
  card: defineCard({
    key: 'requests',
    title: 'Expense requests',
    page: 'finances',
    group: 'money-totals',
    size: 'fixed',
  }),
  icon: Send,
  popup: {
    size: 'wide',
    sentence: 'Reimbursements and purchases waiting for an approval.',
    source:
      'From the requests your team sent. Who may approve each one is checked as it is decided.',
  },
  useCardState: useRequestsState,
  stencil: { kind: 'figure', useModel: useRequestsFigure },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: useRequestsExpanded },
  viewOnly: financeViewOnly,
  reads: ['expenseRequests'],
};
