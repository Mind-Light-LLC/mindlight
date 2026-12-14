/**
 * Compact builders and shared stencil payloads for Mind Light Test Nonprofit sample bundles.
 * Zero `any`, zero em dashes, zero personal names or private case notes.
 */
import type { CatalogIconName } from '@api';
import type { CalendarModel, ChecklistState, RosterModel, StencilStatus } from '../grid/stencils';
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import {
  buildWeekStrip,
  makeStencilNumber,
  type StakeholderChartPlotPayload,
  type StakeholderStencilPayload,
} from './stakeholderStencilModels';

export const SAMPLE_WEEK_ANCHOR_ISO = '2026-12-08T00:00:00Z';

export const okChip = (label: string): StencilStatus => ({ label, tone: 'ok' });
export const warnChip = (label: string): StencilStatus => ({ label, tone: 'warn' });
export const mutedChip = (label: string): StencilStatus => ({ label, tone: 'quiet' });

export function sFig(
  display: string,
  unit: string | undefined,
  line: string,
  opts?: { readonly status?: StencilStatus; readonly actionLabel?: string },
): StakeholderStencilPayload {
  return {
    kind: 'figure',
    value: makeStencilNumber(display, unit),
    status: opts?.status,
    line,
    actionLabel: opts?.actionLabel,
  };
}

export function sAct(
  total: number,
  unit: string,
  items: ReadonlyArray<{
    readonly id: string;
    readonly title: string;
    readonly detail?: string;
    readonly status?: StencilStatus;
    readonly iconName?: CatalogIconName;
  }>,
  zeroLine: string,
  actionLabel?: string,
): StakeholderStencilPayload {
  return { kind: 'actions', total, unit, items, zeroLine, actionLabel };
}

export function sFeed(
  entries: ReadonlyArray<{
    readonly id: string;
    readonly title: string;
    readonly detail?: string;
    readonly at: string;
    readonly when: string;
  }>,
  span: string,
  zeroLine: string,
  actionLabel?: string,
): StakeholderStencilPayload {
  return { kind: 'feed', entries, span, zeroLine, actionLabel };
}

export function sPipe(
  stages: ReadonlyArray<{
    readonly id: string;
    readonly label: string;
    readonly count: number;
    readonly amount?: string;
  }>,
  line: string,
  zeroLine: string,
  actionLabel?: string,
): StakeholderStencilPayload {
  return { kind: 'pipeline', stages, line, zeroLine, actionLabel };
}

export function sCal(
  entries: CalendarModel['entries'],
  zeroLine: string,
  actionLabel?: string,
): StakeholderStencilPayload {
  return {
    kind: 'calendar',
    week: buildWeekStrip(SAMPLE_WEEK_ANCHOR_ISO, entries),
    entries,
    zeroLine,
    actionLabel,
  };
}

export function sChk(
  done: number,
  total: number,
  items: ReadonlyArray<{
    readonly id: string;
    readonly title: string;
    readonly detail?: string;
    readonly state: ChecklistState;
    readonly due?: string;
    readonly status?: StencilStatus;
  }>,
  zeroLine: string,
  actionLabel?: string,
): StakeholderStencilPayload {
  return { kind: 'checklist', done, total, items, zeroLine, actionLabel };
}

export function sRost(
  total: number,
  unit: string,
  members: RosterModel['members'],
  byStatus: RosterModel['byStatus'],
  zeroLine: string,
  actionLabel?: string,
): StakeholderStencilPayload {
  return { kind: 'roster', total, unit, members, byStatus, zeroLine, actionLabel };
}

export function sGoal(
  display: string,
  unit: string | undefined,
  target: string,
  pct: number,
  line: string,
  opts?: { readonly status?: StencilStatus; readonly actionLabel?: string },
): StakeholderStencilPayload {
  return {
    kind: 'goal',
    value: makeStencilNumber(display, unit),
    target,
    pct,
    line,
    status: opts?.status,
    actionLabel: opts?.actionLabel,
  };
}

export function sSetup(
  title: string,
  message: string,
  startLabel: string,
  actionTarget: string,
  steps?: ReadonlyArray<{ readonly label: string; readonly done: boolean }>,
): StakeholderStencilPayload {
  return { kind: 'setup', title, message, startLabel, actionTarget, steps };
}

export function sChart(
  display: string,
  unit: string | undefined,
  plot: StakeholderChartPlotPayload,
  plotLabel: string,
  zeroLine: string,
  opts?: {
    readonly line?: string;
    readonly status?: StencilStatus;
    readonly actionLabel?: string;
  },
): StakeholderStencilPayload {
  return {
    kind: 'chart',
    headline: makeStencilNumber(display, unit),
    status: opts?.status,
    line: opts?.line,
    plot,
    plotLabel,
    zeroLine,
    actionLabel: opts?.actionLabel,
  };
}

export const SHARED_SAMPLE_STENCILS: Readonly<Record<string, StakeholderStencilPayload>> = {
  'needs-you': sAct(
    2,
    'items awaiting',
    [
      {
        id: 'ny-1',
        title: 'Tranche 3 release packet',
        detail: 'Program Officer sign-off',
        status: warnChip('Sign-off'),
        iconName: 'DollarSign',
      },
      {
        id: 'ny-2',
        title: 'Q4 pantry clarification',
        detail: 'Cold-chain voucher cited',
        status: okChip('Cited'),
        iconName: 'ShieldCheck',
      },
    ],
    'No pending approvals on your desk.',
    'Review queue',
  ),
  connections: sRost(
    2,
    'active rooms',
    [
      {
        id: 'conn-1',
        title: 'Pacific Horizon Foundation',
        detail: 'Grantee room · 3 scopes',
        kind: 'organization',
        status: okChip('Active'),
      },
      {
        id: 'conn-2',
        title: 'Bay Area Civic Partners',
        detail: 'CSR matching partner',
        kind: 'organization',
        status: okChip('Active'),
      },
    ],
    [{ label: 'Active', tone: 'ok', count: 2 }],
    'No active partner rooms connected yet.',
    'Manage rooms',
  ),
  'custom-workspaces': sSetup(
    'Custom workspaces',
    'Compose scope-isolated cards from verified records or CSV uploads.',
    'Describe a workspace',
    'genesis:describe',
    [
      { label: 'Q4 operating brief active', done: true },
      { label: '2 custom cards confirmed', done: true },
      { label: 'Publish descriptor without org data', done: false },
    ],
  ),
  people: sRost(
    2,
    'seats',
    [
      {
        id: 'seat-1',
        title: 'Account Steward',
        detail: 'Owner role · Full governance',
        kind: 'person',
        status: okChip('Owner'),
      },
      {
        id: 'seat-2',
        title: 'Compliance Reviewer',
        detail: 'Approver role · Dual-control',
        kind: 'person',
        status: okChip('Approver'),
      },
    ],
    [
      { label: 'Owner', tone: 'ok', count: 1 },
      { label: 'Approver', tone: 'ok', count: 1 },
    ],
    'No workspace team seats invited yet.',
    'Manage seats',
  ),
};

export function attachSampleStencilPayloads(
  metrics: Readonly<Record<string, StakeholderCardResolvedData>>,
  stencils: Readonly<Record<string, StakeholderStencilPayload>>,
): Readonly<Record<string, StakeholderCardResolvedData>> {
  const merged: Record<string, StakeholderCardResolvedData> = { ...metrics };
  for (const [key, stencilPayload] of Object.entries(stencils)) {
    const existing = merged[key];
    if (existing) {
      merged[key] = { ...existing, stencilPayload };
    }
  }
  return merged;
}
