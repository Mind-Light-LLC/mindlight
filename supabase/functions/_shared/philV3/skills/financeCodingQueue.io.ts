/**
 * Phil finance_coding_queue typed io + pure helpers (Edge / Deno runtime).
 *
 * Answers "What needs coding?" with Inbox rows that still need match or code.
 * Pure: no I/O. No em dashes. Copy uses "spending / coding", never casual "money".
 */

import type { PhilV3Citation } from '../mod.ts';
import type { CodingQueueTxnRow } from './financeCodingQueue.port.ts';
import {
  buildFinanceSurfaceBlock,
  FINANCE_SPENDING_SURFACES,
  financeNavigateAction,
} from './financeWorkplace.io.ts';
import type { PhilV3Block } from '../envelope.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';

const CODING_CUES: readonly string[] = [
  'needs coding',
  'need coding',
  'still needs coding',
  'uncoded',
  'needs matching',
  'need matching',
  'match queue',
  'coding queue',
  'spending inbox',
  'finance inbox',
  'what needs coding',
  'what still needs coding',
  'still needs matching',
];

export function matchesFinanceCodingQueueIntent(text: string): boolean {
  const lower = text.toLowerCase();
  return CODING_CUES.some((cue) => lower.includes(cue));
}

/** Matched or fully coded rows are not Inbox work. */
export function isCodingQueueRow(row: CodingQueueTxnRow): boolean {
  if (row.matchKind && String(row.matchKind).trim()) return false;
  const missingCategory = !row.category || !String(row.category).trim();
  const missingProgram = !row.programId || !String(row.programId).trim();
  return missingCategory || missingProgram;
}

export function formatUsdShort(amount: number | null): string {
  const n = typeof amount === 'number' && Number.isFinite(amount) ? Math.abs(amount) : 0;
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

export function buildCodingQueueSurface(rows: readonly CodingQueueTxnRow[]): {
  text: string;
  blocks: PhilV3Block[];
  taskActions: TaskActionV1[];
  citations: PhilV3Citation[];
} {
  const queue = rows.filter(isCodingQueueRow).slice(0, 12);
  const citations: PhilV3Citation[] = queue
    .filter((r) => r.id.trim().length > 0)
    .slice(0, 8)
    .map((r) => ({
      kind: 'transaction' as const,
      transactionId: r.id,
      field: 'amount',
    }));

  const list = queue.map((r) => ({
    label: (r.description || 'Expense').trim().slice(0, 64),
    value: `${formatUsdShort(r.amount)} · ${r.transactionDate || 'no date'}`,
  }));

  const text =
    queue.length === 0
      ? 'Inbox looks clear: nothing needs coding or matching right now. Open Spending › Inbox if you want to double-check.'
      : `${queue.length} spending row(s) still need coding or matching in Spending › Inbox.`;

  const blocks: PhilV3Block[] = [
    buildFinanceSurfaceBlock({
      title: 'Needs coding',
      prose: text,
      metrics: [
        {
          id: 'm_count',
          label: 'Inbox',
          binding: 'stats.count',
          unit: 'rows',
          icon: 'box',
        },
      ],
      listBinding: 'queue.items',
      listEmptyText: 'Inbox is clear.',
      data: {
        stats: { count: queue.length },
        queue: { items: list },
      },
      citations,
    }),
  ];

  const taskActions = [
    financeNavigateAction(FINANCE_SPENDING_SURFACES.inbox, 'Open Spending › Inbox'),
  ];

  return { text, blocks, taskActions, citations };
}

export const FINANCE_CODING_QUEUE_EMPTY_TEXT =
  'I do not see any expenses waiting to be coded. Connect a bank or books feed, or open Spending › Inbox to confirm.';

export const FINANCE_CODING_QUEUE_FAILED_TEXT =
  'I could not load the coding queue right now. Please try again in a moment.';
