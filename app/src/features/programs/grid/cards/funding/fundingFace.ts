/**
 * Pure face models for Funded through (`funding`) and Portfolio (`portfolio`).
 * Funded through states how each program's date is derived (latest approved grant
 * allocation end date on that program) and never treats proposed allocations as committed.
 */
import type { ChartModel, RosterModel, StencilTone, StencilView } from '@features/widgets';
import type { ProgramFinancialsEntry } from '../../../programs-view/useProgramFinancials';
import type { ProgramHealth } from '../../../utils/programFinancialHealth';
import type { ProgramsPageData, ProgramsPageProgram } from '../../data/programsPageData';
import { plural, readNotReady, type FaceFigure, type FaceModel, type FaceSize } from '../faceModel';
import type { AllocationWindowProgram, AllocationWindowsRead } from './allocationWindowsRead';

export interface FundingFaceRow {
  programId: string;
  name: string;
  detail: string;
}

export interface FundingFaceReady {
  figure: FaceFigure | null;
  line: string;
  rows: FundingFaceRow[];
  hiddenCount: number;
}

export type FundingInput = Pick<ProgramsPageData, 'programs' | 'financials' | 'reads'>;

const ROWS: Record<FaceSize, number> = { '1x1': 0, wide: 2, tall: 4, large: 5 };
const RANK: Record<ProgramHealth, number> = { risk: 0, watch: 1, good: 2, unknown: 3 };
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const WORDS: Record<ProgramHealth, string> = {
  risk: 'At risk',
  watch: 'Watch',
  good: 'On track',
  unknown: 'No health score',
};
const HEALTH_LABEL: Record<ProgramHealth, string> = {
  good: 'On track',
  watch: 'Watch',
  risk: 'At risk',
  unknown: 'Needs budget',
};
const HEALTH_TONE: Record<ProgramHealth, StencilTone> = {
  good: 'ok',
  watch: 'warn',
  risk: 'danger',
  unknown: 'quiet',
};

export function timelineBarSpec(
  win: AllocationWindowProgram | undefined,
  data: Pick<ProgramsPageData, 'financials'>,
  programId: string,
  nowMs: number,
): { share: number; isGap: boolean; subLabel: string | null } {
  const fin = data.financials[programId];
  const subLabel =
    win?.grantName ??
    (typeof fin?.budget === 'number' && fin.budget > 0 ? `${compactUsd(fin.budget)} budget` : null);
  if (win?.latestEndMs !== null && win?.latestEndMs !== undefined) {
    const ratio = Math.max(0, Math.min(1, (win.latestEndMs - nowMs) / YEAR_MS));
    return {
      share: Number(Math.max(0.08, ratio * 0.66).toFixed(2)),
      isGap: win.latestEndMs < nowMs || fin?.health === 'risk',
      subLabel,
    };
  }
  if ((win?.approvedCount ?? 0) > 0) {
    return { share: 0.35, isGap: fin?.health === 'risk', subLabel };
  }
  if (typeof fin?.coverage === 'number' && fin.coverage > 0) {
    return {
      share: Number(Math.max(0.08, Math.min(0.66, (fin.coverage / 100) * 0.66)).toFixed(2)),
      isGap: fin.health === 'risk',
      subLabel,
    };
  }
  return { share: 0.06, isGap: true, subLabel };
}

export function compactUsd(amount: number): string {
  if (!Number.isFinite(amount)) return '$0';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 10_000) return `${sign}$${Math.round(abs / 1_000)}K`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
}

const joinParts = (p: string[]): string =>
  p.length <= 1 ? (p[0] ?? '') : `${p.slice(0, -1).join(', ')} and ${p[p.length - 1]}`;

const hasMoney = (e: ProgramFinancialsEntry | undefined): boolean =>
  Boolean(e && [e.budget, e.spend, e.moneyIn, e.coverage].some((v) => typeof v === 'number'));

function moneyDetail(e: ProgramFinancialsEntry | undefined, empty: string): string {
  if (typeof e?.spend === 'number' && typeof e?.budget === 'number') {
    return `${compactUsd(e.spend)} of ${compactUsd(e.budget)}`;
  }
  if (typeof e?.budget === 'number') return `${compactUsd(e.budget)} budget`;
  if (typeof e?.spend === 'number') return `${compactUsd(e.spend)} spent (90d)`;
  if (typeof e?.moneyIn === 'number') return `${compactUsd(e.moneyIn)} raised`;
  return empty;
}

function packReady(
  figure: FaceFigure | null,
  line: string,
  ordered: ProgramsPageProgram[],
  size: FaceSize,
  detailOf: (p: ProgramsPageProgram) => string,
): FaceModel<FundingFaceReady> {
  const limit = ROWS[size];
  const rows = ordered
    .slice(0, limit)
    .map((p) => ({ programId: p.id, name: p.name, detail: detailOf(p) }));
  const hiddenCount = limit === 0 ? 0 : Math.max(0, ordered.length - rows.length);
  return { state: 'ready', figure, line, rows, hiddenCount };
}

function orderFundingPrograms(
  programs: readonly ProgramsPageProgram[],
  financials: ProgramsPageData['financials'],
  byProgram: Record<string, AllocationWindowProgram>,
): ProgramsPageProgram[] {
  return [...programs].sort((a, b) => {
    const [ma, mb] = [byProgram[a.id]?.latestEndMs ?? null, byProgram[b.id]?.latestEndMs ?? null];
    if (ma !== null && mb !== null) return ma - mb;
    if (ma !== null || mb !== null) return ma !== null ? -1 : 1;
    const diff = (byProgram[b.id]?.approvedCount ?? 0) - (byProgram[a.id]?.approvedCount ?? 0);
    return diff !== 0
      ? diff
      : RANK[financials[a.id]?.health ?? 'unknown'] - RANK[financials[b.id]?.health ?? 'unknown'];
  });
}

function fundingDetailOf(
  p: ProgramsPageProgram,
  financials: ProgramsPageData['financials'],
  byProgram: Record<string, AllocationWindowProgram>,
): string {
  const w = byProgram[p.id];
  if (w?.latestEnd) return `Through ${w.latestEnd}`;
  if ((w?.approvedCount ?? 0) > 0) return 'Allocated, no end date';
  if ((w?.proposedCount ?? 0) > 0) return 'Proposed allocation';
  return moneyDetail(financials[p.id], 'No funding recorded');
}

export function fundingFace(
  input: FundingInput,
  windowsRead: Pick<AllocationWindowsRead, 'state' | 'windows'>,
  size: FaceSize,
): FaceModel<FundingFaceReady> {
  const waiting =
    readNotReady(input.reads.programs, 'Your programs could not be read.') ??
    readNotReady(input.reads.financials, 'Program funding could not be read.');
  if (waiting) return waiting;
  if (windowsRead.state === 'loading') return { state: 'loading' };
  if (windowsRead.state === 'failed' || !windowsRead.windows) {
    return { state: 'failed', sentence: 'Grant allocations could not be read.' };
  }
  const { programs, financials } = input;
  if (programs.length === 0) {
    return { state: 'empty', sentence: 'No programs yet, so no funding is tracked.' };
  }
  const { byProgram } = windowsRead.windows;
  const tracked = programs.some((p) => {
    const w = byProgram[p.id];
    return (w?.approvedCount ?? 0) > 0 || (w?.proposedCount ?? 0) > 0 || hasMoney(financials[p.id]);
  });
  if (!tracked) {
    return {
      state: 'empty',
      sentence: 'No grant allocations, budgets or spending recorded for your programs yet.',
    };
  }

  const ordered = orderFundingPrograms(programs, financials, byProgram);
  const dated = ordered
    .map((p) => byProgram[p.id])
    .filter((w): w is AllocationWindowProgram & { latestEnd: string; latestEndMs: number } =>
      Boolean(w?.latestEnd && w.latestEndMs !== null),
    );

  let figure: FaceFigure | null = null;
  let line: string;
  if (dated.length > 0) {
    const unit =
      programs.length === 1 ? 'with an end date' : `of ${programs.length} with end dates`;
    figure = { value: dated.length, unit };
    line =
      size === '1x1'
        ? 'Latest approved grant allocation end date per program.'
        : `Soonest end is ${dated[0].latestEnd}; each date is the latest approved grant allocation on that program.`;
  } else if (programs.some((p) => (byProgram[p.id]?.approvedCount ?? 0) > 0)) {
    line = 'Approved grant allocations have no end date recorded.';
  } else if (programs.some((p) => (byProgram[p.id]?.proposedCount ?? 0) > 0)) {
    line = 'Grant allocations are still proposed, so no approved end date applies yet.';
  } else {
    line =
      size === '1x1'
        ? 'No grant allocation end dates recorded yet.'
        : 'No grant allocation end dates recorded; program budgets and 90-day spend are below.';
  }

  return packReady(figure, line, ordered, size, (p) => fundingDetailOf(p, financials, byProgram));
}

/** Stencil chart:gantt model for Funded through (`funding`). */
export function fundingChartModel(
  input: FundingInput,
  windowsRead: Pick<AllocationWindowsRead, 'state' | 'windows'>,
  view: Pick<StencilView, 'visibility' | 'sizeClass'>,
  nowMs = Date.now(),
): ChartModel {
  const plotLabel = 'Program grant coverage timeline';
  const axis = ['Today', '6 months', '12 months'] as const;
  const face = fundingFace(input, windowsRead, view.sizeClass);
  if (face.state !== 'ready' || !windowsRead.windows || view.visibility === 'summary') {
    return {
      headline: { display: '0' },
      plot: { variant: 'gantt', lanes: [], axis },
      plotLabel,
      zeroLine:
        view.visibility === 'summary' ? 'Totals only.' : 'No grant allocations recorded yet.',
    };
  }
  const { byProgram } = windowsRead.windows;
  const ordered = orderFundingPrograms(input.programs, input.financials, byProgram);
  const dated = ordered
    .map((p) => byProgram[p.id])
    .filter((w): w is AllocationWindowProgram & { latestEnd: string; latestEndMs: number } =>
      Boolean(w?.latestEnd && w.latestEndMs !== null),
    );
  const soonest = dated[0] ?? null;
  const lanes = ordered.map((p) => {
    const detail = fundingDetailOf(p, input.financials, byProgram);
    const spec = timelineBarSpec(byProgram[p.id], input, p.id, nowMs);
    return {
      id: p.id,
      label: p.name,
      sublabel: spec.subLabel ?? detail,
      startPct: 0,
      widthPct: Math.round(spec.share * 100),
      tone: (spec.isGap ? 's3' : 's1') as 's1' | 's3',
      amountLabel: detail,
      warn: spec.isGap,
    };
  });
  return {
    headline: { display: soonest ? soonest.latestEnd : 'No end dates' },
    status: face.figure
      ? {
          label: `${face.figure.value.toLocaleString('en-US')} ${face.figure.unit}`,
          tone: dated.length === input.programs.length ? 'ok' : 'warn',
        }
      : { label: 'No approved end dates', tone: 'warn' },
    line: face.line,
    plot: { variant: 'gantt', lanes, axis },
    plotLabel,
    zeroLine: face.line,
    action: { label: 'Open funding cliff' },
  };
}

export function portfolioFace(input: FundingInput, size: FaceSize): FaceModel<FundingFaceReady> {
  const waiting =
    readNotReady(input.reads.programs, 'Your programs could not be read.') ??
    readNotReady(input.reads.financials, 'Program finances could not be read.');
  if (waiting) return waiting;
  const { programs, financials } = input;
  if (programs.length === 0) {
    return { state: 'empty', sentence: 'No programs yet, so there is no portfolio to show.' };
  }
  if (!programs.some((p) => hasMoney(financials[p.id]))) {
    return { state: 'empty', sentence: 'No program budgets or spending recorded yet.' };
  }

  const c = { good: 0, watch: 0, risk: 0, unknown: 0 };
  for (const p of programs) c[financials[p.id]?.health ?? 'unknown'] += 1;

  let figure: FaceFigure | null = null;
  let line = 'Health needs both a program budget and 90-day spending.';
  if (c.good + c.watch + c.risk > 0) {
    figure = { value: c.good, unit: `of ${programs.length} on track` };
    const parts = [
      c.risk > 0 ? `${c.risk} at risk` : null,
      c.watch > 0 ? `${c.watch} to watch` : null,
      c.unknown > 0 ? `${c.unknown} without enough data` : null,
    ].filter((x): x is string => Boolean(x));
    line = parts.length > 0 ? `${joinParts(parts)}.` : 'Every program is within 85% of budget.';
  }

  const ordered = [...programs].sort(
    (a, b) =>
      RANK[financials[a.id]?.health ?? 'unknown'] - RANK[financials[b.id]?.health ?? 'unknown'],
  );
  return packReady(figure, line, ordered, size, (p) => {
    const e = financials[p.id];
    const h = e?.health ?? 'unknown';
    return h !== 'unknown' && typeof e?.spend === 'number' && typeof e?.budget === 'number'
      ? `${WORDS[h]}, ${compactUsd(e.spend)} of ${compactUsd(e.budget)}`
      : moneyDetail(e, 'No finance data');
  });
}

/** Stencil roster model for Portfolio (`portfolio`), using `programs.length` for `total`. */
export function portfolioRosterModel(
  input: FundingInput,
  view: Pick<StencilView, 'visibility'>,
): RosterModel {
  const zeroLine = 'No program budgets or spending recorded yet.';
  const face = portfolioFace(input, '1x1');
  if (face.state !== 'ready') {
    return { total: 0, unit: 'programs', members: [], byStatus: [], zeroLine };
  }
  const { programs, financials } = input;
  const c: Record<ProgramHealth, number> = { good: 0, watch: 0, risk: 0, unknown: 0 };
  for (const p of programs) c[financials[p.id]?.health ?? 'unknown'] += 1;
  const byStatus = (['good', 'watch', 'risk', 'unknown'] as const)
    .filter((health) => c[health] > 0)
    .map((health) => ({
      label: HEALTH_LABEL[health],
      tone: HEALTH_TONE[health],
      count: c[health],
    }));
  const unit = plural(programs.length, 'program', 'programs');
  if (view.visibility === 'summary') {
    return { total: programs.length, unit, members: [], byStatus, zeroLine };
  }
  const ordered = [...programs].sort(
    (a, b) =>
      RANK[financials[a.id]?.health ?? 'unknown'] - RANK[financials[b.id]?.health ?? 'unknown'],
  );
  const members = ordered.map((p) => {
    const e = financials[p.id];
    const h = e?.health ?? 'unknown';
    return {
      id: p.id,
      title: p.name,
      kind: 'organization' as const,
      detail: moneyDetail(e, 'No finance data'),
      status: { label: HEALTH_LABEL[h], tone: HEALTH_TONE[h] },
    };
  });
  return {
    total: programs.length,
    unit,
    members,
    byStatus,
    zeroLine,
    action: { label: 'Open portfolio matrix' },
  };
}
