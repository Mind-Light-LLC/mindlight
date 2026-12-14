/**
 * Phil Finance workplace helpers (Edge / Deno runtime).
 *
 * Pure builders for Wave H: Finance-green surface blocks (`accent: financials`)
 * and read-only navigate TaskActions that deep-link into Spending pills / Tax.
 * No I/O. No em dashes.
 */

import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import { TASK_ACTION_SCHEMA_VERSION } from '../../lam/taskActionVersion.ts';
import type { PhilV3Block, PhilV3SurfaceBlock } from '../envelope.ts';

/** Finance navigation accent shared with the Finance rail / Phil orb. */
export const FINANCE_ACCENT = 'financials' as const;

/** Nested Spending workplace addresses (ExpenseTab pills). */
export const FINANCE_SPENDING_SURFACES = {
  inbox: 'financials:spending:inbox',
  vendors: 'financials:spending:vendors',
  overhead: 'financials:spending:overhead',
  requests: 'financials:spending:requests',
} as const;

export type FinanceSpendingSurfaceId =
  (typeof FINANCE_SPENDING_SURFACES)[keyof typeof FINANCE_SPENDING_SURFACES];

/** Stage a dashboard navigation. Client auto-safe path executes read_only navigate. */
export function financeNavigateAction(target: string, intent: string, stepIndex = 0): TaskActionV1 {
  return {
    taskActionVersion: TASK_ACTION_SCHEMA_VERSION,
    stepIndex,
    intent,
    actionKind: 'navigate',
    target,
    args: { label: intent },
    risk: 'read_only',
  };
}

type SurfaceNode = {
  id: string;
  component: string;
  props?: Record<string, unknown>;
  children?: string[];
};

/** Build a `surface` block with Finance-green MetricTiles / ProgressRows / RecordList. */
export function buildFinanceSurfaceBlock(args: {
  title: string;
  prose: string;
  metrics: ReadonlyArray<{
    id: string;
    label: string;
    binding: string;
    unit: string;
    icon: 'dollar' | 'chart' | 'check' | 'box';
    subValue?: string;
  }>;
  bars?: ReadonlyArray<{
    id: string;
    label: string;
    valueBinding: string;
    targetBinding: string;
  }>;
  listBinding?: string;
  listEmptyText?: string;
  data: Record<string, unknown>;
  citations?: PhilV3SurfaceBlock['citations'];
}): PhilV3Block {
  const childIds = ['prose', ...args.metrics.map((m) => m.id)];
  if (args.bars?.length) childIds.push(...args.bars.map((b) => b.id));
  if (args.listBinding) childIds.push('list');

  const nodes: SurfaceNode[] = [
    {
      id: 'root',
      component: 'Stack',
      props: { gap: 'normal' },
      children: childIds,
    },
    {
      id: 'prose',
      component: 'Prose',
      props: { text: args.prose, tone: 'muted' },
    },
  ];

  for (const metric of args.metrics) {
    nodes.push({
      id: metric.id,
      component: 'MetricTile',
      props: {
        label: metric.label,
        value: metric.binding,
        unit: metric.unit,
        icon: metric.icon,
        accent: FINANCE_ACCENT,
        ...(metric.subValue ? { subValue: metric.subValue } : {}),
      },
    });
  }

  for (const bar of args.bars ?? []) {
    nodes.push({
      id: bar.id,
      component: 'ProgressRow',
      props: {
        label: bar.label,
        value: bar.valueBinding,
        target: bar.targetBinding,
        accent: FINANCE_ACCENT,
      },
    });
  }

  if (args.listBinding) {
    nodes.push({
      id: 'list',
      component: 'RecordList',
      props: {
        items: args.listBinding,
        emptyText: args.listEmptyText ?? 'Nothing on record yet.',
      },
    });
  }

  const block: PhilV3SurfaceBlock = {
    kind: 'surface',
    title: args.title,
    surface: {
      version: 1,
      root: 'root',
      nodes,
      data: args.data,
    },
  };
  if (args.citations?.length) block.citations = args.citations;
  return block;
}
