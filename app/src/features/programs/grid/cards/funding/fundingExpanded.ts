/**
 * Pure expanded model builder for Funded through (`funding`, `graph-explorer` with a
 * 3-column Sankey money-flow chart). Keeps summary visibility strictly aggregate-only.
 */
import {
  clampStencilText,
  compactSlotMoney,
  type ExpandedAction,
  type ExpandedGraph,
  type GraphExplorerModel,
  type V8Flow,
} from '@features/widgets';
import type { ProgramsPageData, ProgramsPageProgram } from '../../data/programsPageData';
import { countOf, expandedReadState, wholeDollars } from '../expandedModelState';
import type { AllocationWindowProgram, AllocationWindowsRead } from './allocationWindowsRead';
import { compactUsd } from './fundingFace';
import { computeUncoveredGap } from './fundingWorkbenchModel';

export interface FundingExpandedInput {
  data: ProgramsPageData;
  windowsRead: AllocationWindowsRead;
  visibility: 'full' | 'summary';
  lensId: string;
  statusNote?: string | null;
  saving?: boolean;
}

const ZERO_LINE = 'No programs or funding allocations on record yet.';

interface ProgramFundingRow {
  program: ProgramsPageProgram;
  win: AllocationWindowProgram | undefined;
  allocated: number;
  campaigns: number;
  budget: number;
  spend: number;
  gap: number;
}

function buildRows(
  data: ProgramsPageData,
  byProgram: Readonly<Record<string, AllocationWindowProgram>>,
): ProgramFundingRow[] {
  return data.programs.map((program) => {
    const win = byProgram[program.id];
    const fin = data.financials[program.id];
    const allocated = Math.max(0, win?.approvedAmount ?? 0);
    const campaigns = Math.max(0, fin?.moneyIn ?? 0);
    const budget = typeof fin?.budget === 'number' && fin.budget > 0 ? fin.budget : 0;
    const spend = typeof fin?.spend === 'number' && fin.spend > 0 ? fin.spend : 0;
    const gap = computeUncoveredGap(fin?.budget, allocated, fin?.moneyIn) ?? 0;
    return { program, win, allocated, campaigns, budget, spend, gap };
  });
}

function buildSankey(rows: readonly ProgramFundingRow[], summary: boolean): ExpandedGraph | null {
  const active = rows
    .map((r) => {
      const inflow = r.allocated + r.campaigns + r.gap;
      const total = Math.max(inflow, r.spend);
      const remaining = Math.max(0, total - r.spend);
      return { ...r, total, remaining };
    })
    .filter((r) => r.total > 0);
  if (active.length === 0) return null;

  const totalGrants = active.reduce((s, r) => s + r.allocated, 0);
  const totalCampaigns = active.reduce((s, r) => s + r.campaigns, 0);
  const totalGap = active.reduce((s, r) => s + r.gap, 0);
  const totalSpend = active.reduce((s, r) => s + r.spend, 0);
  const totalRemaining = active.reduce((s, r) => s + r.remaining, 0);

  const srcList: Array<{ key: 'grants' | 'campaigns' | 'gap'; label: string; value: number }> = [
    { key: 'grants' as const, label: 'Approved grants', value: totalGrants },
    { key: 'campaigns' as const, label: 'Campaigns', value: totalCampaigns },
    { key: 'gap' as const, label: 'Uncovered gap', value: totalGap },
  ].filter((item) => item.value > 0);

  const dstList: Array<{ key: 'spend' | 'remaining'; label: string; value: number }> = [
    { key: 'spend' as const, label: '90-day spend', value: totalSpend },
    { key: 'remaining' as const, label: 'Remaining', value: totalRemaining },
  ].filter((item) => item.value > 0);

  if (srcList.length === 0 || dstList.length === 0) return null;

  const midItems = summary
    ? [
        {
          label: 'Program pool',
          total: active.reduce((s, r) => s + r.total, 0),
          allocated: totalGrants,
          campaigns: totalCampaigns,
          gap: totalGap,
          spend: totalSpend,
          remaining: totalRemaining,
        },
      ]
    : active.slice(0, 4).map((r) => ({
        label: clampStencilText(r.program.name, 'chip'),
        total: r.total,
        allocated: r.allocated,
        campaigns: r.campaigns,
        gap: r.gap,
        spend: r.spend,
        remaining: r.remaining,
      }));

  if (!summary && active.length > 4) {
    const rest = active.slice(4);
    midItems.push({
      label: 'Other programs',
      total: rest.reduce((s, r) => s + r.total, 0),
      allocated: rest.reduce((s, r) => s + r.allocated, 0),
      campaigns: rest.reduce((s, r) => s + r.campaigns, 0),
      gap: rest.reduce((s, r) => s + r.gap, 0),
      spend: rest.reduce((s, r) => s + r.spend, 0),
      remaining: rest.reduce((s, r) => s + r.remaining, 0),
    });
  }

  const a: Array<readonly [number, number, number]> = [];
  const b: Array<readonly [number, number, number]> = [];
  midItems.forEach((m, mi) => {
    srcList.forEach((s, si) => {
      const val = s.key === 'grants' ? m.allocated : s.key === 'campaigns' ? m.campaigns : m.gap;
      if (val > 0) a.push([si, mi, val]);
    });
    dstList.forEach((d, di) => {
      const val = d.key === 'spend' ? m.spend : m.remaining;
      if (val > 0) b.push([mi, di, val]);
    });
  });

  const flow: V8Flow = {
    src: srcList.map((s) => [s.label, s.value] as const),
    mid: midItems.map((m) => [m.label, m.total] as const),
    dst: dstList.map((d) => [d.label, d.value] as const),
    a,
    b,
  };
  return {
    kind: 'sankey',
    flow,
    colHeaders: summary ? ['Sources', 'Pool', 'Use'] : ['Funding source', 'Programs', 'Use'],
  };
}

export function pickTargetFundingProgram(
  data: ProgramsPageData,
  windowsRead: AllocationWindowsRead,
  lensId: string,
): ProgramsPageProgram | null {
  if (lensId !== 'all') {
    const exact = data.programs.find((p) => p.id === lensId);
    if (exact) return exact;
  }
  const byProgram = windowsRead.windows?.byProgram ?? {};
  const withGap = data.programs.find((p) => {
    const fin = data.financials[p.id];
    const gap = computeUncoveredGap(
      fin?.budget,
      byProgram[p.id]?.approvedAmount ?? 0,
      fin?.moneyIn,
    );
    return gap !== null && gap > 0;
  });
  return withGap ?? data.programs[0] ?? null;
}

export function buildFundingExpandedModel(input: FundingExpandedInput): GraphExplorerModel {
  const { data, windowsRead, visibility, lensId, statusNote, saving = false } = input;
  const readState = expandedReadState(data.reads.programs, data.reads.financials, {
    state: windowsRead.state,
    error: windowsRead.state === 'failed' ? 'Grant allocations could not load.' : null,
  });
  if (readState.loading || readState.error) {
    return {
      ...readState,
      zeroLine: ZERO_LINE,
      graph: null,
      callout: { eyebrow: 'Funding coverage', value: '$0', note: ZERO_LINE },
      metrics: [],
    };
  }
  if (data.programs.length === 0) {
    return {
      zeroLine: ZERO_LINE,
      graph: null,
      callout: { eyebrow: 'Funding coverage', value: '$0', note: ZERO_LINE },
      metrics: [],
    };
  }

  const byProgram = windowsRead.windows?.byProgram ?? {};
  const allRows = buildRows(data, byProgram);
  const summary = visibility === 'summary';
  const visibleRows =
    !summary && lensId !== 'all' ? allRows.filter((r) => r.program.id === lensId) : allRows;
  const rows = visibleRows.length > 0 ? visibleRows : allRows;

  const totalBudget = rows.reduce((s, r) => s + r.budget, 0);
  const totalAllocated = rows.reduce((s, r) => s + r.allocated, 0);
  const totalSpend = rows.reduce((s, r) => s + r.spend, 0);
  const totalGap = rows.reduce((s, r) => s + r.gap, 0);
  const fundedCount = rows.filter((r) => r.win?.latestEnd !== null && r.win?.latestEnd).length;

  const dated = rows
    .filter((r) => r.win?.latestEndMs !== null && r.win?.latestEndMs !== undefined)
    .sort((a, b) => (a.win?.latestEndMs ?? 0) - (b.win?.latestEndMs ?? 0));
  const earliest = dated[0] ?? null;
  const target = pickTargetFundingProgram(data, windowsRead, lensId);

  const callout = summary
    ? {
        eyebrow: 'Funding coverage',
        value: compactSlotMoney(totalAllocated, 'pill'),
        note: clampStencilText(
          `Totals only across ${countOf(rows.length, 'program')}. ${fundedCount} with approved grant end dates.`,
          'calloutNote',
        ),
      }
    : {
        eyebrow: clampStencilText(
          earliest ? `Next cliff: ${earliest.program.name}` : 'Grant coverage',
          'eyebrow',
        ),
        value: earliest?.win?.latestEnd ?? compactSlotMoney(totalGap, 'pill'),
        note: clampStencilText(
          statusNote ??
            (earliest
              ? `${earliest.win?.grantName ?? 'Approved grant'} covers ${compactUsd(earliest.allocated)} through ${earliest.win?.latestEnd}.`
              : `${compactUsd(totalGap)} uncovered across ${countOf(rows.length, 'program')}.`),
          'calloutNote',
        ),
      };

  const metrics = [
    { label: 'Program budgets', value: compactSlotMoney(totalBudget, 'pill') },
    { label: 'Grant allocated', value: compactSlotMoney(totalAllocated, 'pill') },
    { label: 'Uncovered gap', value: compactSlotMoney(totalGap, 'pill') },
    { label: '90-day spend', value: compactSlotMoney(totalSpend, 'pill') },
  ];

  const lens = summary
    ? undefined
    : {
        activeId: rows.length === 1 && lensId !== 'all' ? lensId : 'all',
        chips: [
          { id: 'all', label: 'All programs' },
          ...data.programs.slice(0, 4).map((p) => ({
            id: p.id,
            label: clampStencilText(p.name, 'chip'),
          })),
        ],
      };

  const headerActions: ExpandedAction[] = [];
  if (!summary && target) {
    const fin = data.financials[target.id];
    const targetGap = computeUncoveredGap(
      fin?.budget,
      byProgram[target.id]?.approvedAmount ?? 0,
      fin?.moneyIn,
    );
    const proposeAmt = targetGap && targetGap > 0 ? Math.round(targetGap) : 25000;
    headerActions.push(
      {
        id: 'propose-allocation',
        label: saving ? 'Saving...' : 'Propose allocation',
        tone: 'primary',
        disabled: saving,
        confirm: {
          prompt: `Propose a ${wholeDollars(proposeAmt)} grant allocation for ${clampStencilText(target.name, 'eyebrow')}?`,
          confirmLabel: 'Save allocation',
        },
      },
      {
        id: 'renewal-case',
        label: 'Renewal brief',
        tone: 'outline',
      },
      {
        id: 'open-templates',
        label: 'Browse templates',
        tone: 'quiet',
      },
    );
  }

  return {
    headline: compactSlotMoney(totalAllocated, 'header'),
    headlineDelta: `${fundedCount} of ${rows.length} dated`,
    statusPill: totalGap > 0 ? clampStencilText(`${compactUsd(totalGap)} gap`, 'chip') : 'Covered',
    lens,
    headerActions,
    graph: buildSankey(rows, summary),
    callout,
    metrics,
    zeroLine: ZERO_LINE,
  };
}
