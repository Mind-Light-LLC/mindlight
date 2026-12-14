/**
 * Phil payroll_split typed io + pure helpers (Edge / Deno runtime).
 *
 * Answers "Show payroll split" with period × employee × program % × function.
 * Pure. No em dashes. Never invents allocations.
 */

import type { PhilV3Citation } from '../mod.ts';
import type { PhilV3Block } from '../envelope.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import type { PayrollAllocationRow } from './payrollSplit.port.ts';
import {
  buildFinanceSurfaceBlock,
  FINANCE_SPENDING_SURFACES,
  financeNavigateAction,
} from './financeWorkplace.io.ts';

const PAYROLL_CUES: readonly string[] = [
  'payroll split',
  'payroll allocation',
  'payroll allocations',
  'show payroll',
  'payroll by program',
  'how is payroll',
  'payroll breakdown',
  'allocate payroll',
];

export function matchesPayrollSplitIntent(text: string): boolean {
  const lower = text.toLowerCase();
  return PAYROLL_CUES.some((cue) => lower.includes(cue));
}

function pctLabel(pct: number | null): string {
  if (typeof pct !== 'number' || !Number.isFinite(pct)) return 'n/a';
  const asPercent = pct <= 1 ? pct * 100 : pct;
  return `${Math.round(asPercent * 10) / 10}%`;
}

function usd(amount: number): string {
  return `$${Math.round(Number.isFinite(amount) ? amount : 0).toLocaleString('en-US')}`;
}

export function buildPayrollSplitSurface(rows: readonly PayrollAllocationRow[]): {
  text: string;
  blocks: PhilV3Block[];
  taskActions: TaskActionV1[];
  citations: PhilV3Citation[];
} {
  const slice = rows.slice(0, 16);
  // Ledger citations are preferred; payroll rows cite as transaction-adjacent via id string.
  // Use a generic prose claim with empty citations when the citation kind is unavailable.
  const citations: PhilV3Citation[] = [];

  const list = slice.map((r) => ({
    label: `${(r.employeeRef || 'Staff').trim().slice(0, 40)} · ${r.periodStart}→${r.periodEnd}`,
    value: `${usd(r.grossAmount)} · ${pctLabel(r.allocationPct)} · ${r.functionType}`,
  }));

  const programTagged = slice.filter((r) => r.programId && String(r.programId).trim()).length;
  const totalGross = slice.reduce(
    (sum, r) => sum + (Number.isFinite(r.grossAmount) ? r.grossAmount : 0),
    0,
  );

  const text =
    slice.length === 0
      ? 'No payroll allocations are on record yet. Add periods under Spending › Overhead, then ask again.'
      : `Payroll split across ${slice.length} allocation row(s) totaling ${usd(totalGross)}. Open Spending › Overhead to edit.`;

  const blocks: PhilV3Block[] = [
    buildFinanceSurfaceBlock({
      title: 'Payroll split',
      prose: text,
      metrics: [
        {
          id: 'm_rows',
          label: 'Rows',
          binding: 'stats.rows',
          unit: 'lines',
          icon: 'chart',
        },
        {
          id: 'm_gross',
          label: 'Gross (shown)',
          binding: 'stats.gross',
          unit: 'USD',
          icon: 'dollar',
        },
        {
          id: 'm_tagged',
          label: 'Program-tagged',
          binding: 'stats.tagged',
          unit: 'rows',
          icon: 'check',
        },
      ],
      bars:
        totalGross > 0
          ? [
              {
                id: 'bar_tagged',
                label: 'Program-tagged share',
                valueBinding: 'stats.tagged',
                targetBinding: 'stats.rows',
              },
            ]
          : [],
      listBinding: 'split.items',
      listEmptyText: 'No payroll allocations on record yet.',
      data: {
        stats: {
          rows: slice.length,
          gross: Math.round(totalGross),
          tagged: programTagged,
        },
        split: { items: list },
      },
      citations,
    }),
  ];

  const taskActions = [
    financeNavigateAction(FINANCE_SPENDING_SURFACES.overhead, 'Open Spending › Overhead'),
  ];

  return { text, blocks, taskActions, citations };
}

export const PAYROLL_SPLIT_FAILED_TEXT =
  'I could not load payroll allocations right now. Please try again in a moment.';
