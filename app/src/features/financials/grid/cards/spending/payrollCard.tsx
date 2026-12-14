/**
 * Payroll (`payroll`) as a resizable gallery card: 1x1 to 2x2 (1x1 by default), in the
 * stricter Bank accounts and payroll group (access.md), so only a person who sees
 * payroll in full is shown it. Scales annual staff budgets by the page's chosen period,
 * renders a stacked functional split bar (Program / M&G / Fundraising), and opens the
 * focused PayrollSection in its pop-up.
 */
import { Users } from 'lucide-react';
import {
  cardSize as s,
  defineCard,
  v8Usd,
  type CardState,
  type FigureModel,
  type StencilView,
} from '@features/widgets';
import {
  groupPayrollPeriods,
  parseEmployeeRef,
  toNumber,
} from '../../../tabs/spending/payroll/payrollPeriodModel';
import { useFinanceCardData } from '../../financeCardData';
import type { FaceState, FinanceCardData, FinanceCardModule } from '../../financeCardData';
import type { FinancePeriod } from '../../financePeriod';
import { financeDoor, financeViewOnly, useWaitingForTools } from '../page/runwayCard';
import { dueLabel } from './billsFace';
import { usePayrollExpanded } from './payrollExpanded';
import { faceCardState } from './spendingCard';

export interface PayrollFunctionalSplit {
  program: number;
  management: number;
  fundraising: number;
}

export interface PayrollStaffPreview {
  name: string;
  role: string;
  gross: number;
}

export interface PayrollFace {
  state: FaceState;
  /** Period-scaled gross pay in dollars. Null until the periods are read. */
  gross: number | null;
  unit: string;
  line: string;
  split: PayrollFunctionalSplit;
  staff: readonly PayrollStaffPreview[];
  /** Set when any group in the period does not sum to 100%. */
  flag: string | null;
}

const ZERO_SPLIT: PayrollFunctionalSplit = { program: 0, management: 0, fundraising: 0 };
const NONE = { gross: null, unit: 'gross', split: ZERO_SPLIT, staff: [], flag: null };

function periodSpanDays(start: string, end: string): number {
  const [sy, sm, sd] = start.slice(0, 10).split('-').map(Number);
  const [ey, em, ed] = end.slice(0, 10).split('-').map(Number);
  if (!Number.isFinite(sy) || !Number.isFinite(ey)) return 0;
  return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000) + 1;
}

function periodScale(isAnnual: boolean, period?: FinancePeriod): { divisor: number; unit: string } {
  if (!isAnnual) return { divisor: 1, unit: 'gross' };
  if (period === 'month') return { divisor: 12, unit: 'gross / mo' };
  if (period === 'quarter') return { divisor: 4, unit: 'gross / qtr' };
  return { divisor: 1, unit: 'gross' };
}

export type PayrollFaceInput = Pick<FinanceCardData, 'payrollAllocations'> & {
  period?: FinancePeriod;
};

export function buildPayrollFace(input: PayrollFaceInput): PayrollFace {
  const { status, rows } = input.payrollAllocations;
  const hasError = status === 'error';
  if (hasError) return { ...NONE, state: 'error', line: 'Pay periods could not be loaded.' };
  if (status !== 'ready') return { ...NONE, state: 'loading', line: 'Loading pay periods.' };
  const groups = groupPayrollPeriods(rows);
  if (groups.length === 0) {
    return { ...NONE, state: 'empty', line: 'No pay periods are recorded yet.' };
  }
  const [{ period_start: start, period_end: end }] = groups;
  const periodGroups = groups.filter(
    (group) => group.period_start === start && group.period_end === end,
  );
  const rawGross =
    Math.round(periodGroups.reduce((sum, group) => sum + group.totalGross, 0) * 100) / 100;
  const isAnnual = periodSpanDays(start, end) >= 300;
  const { divisor, unit } = periodScale(isAnnual, input.period);
  const gross = Math.round((rawGross / divisor) * 100) / 100;

  const allRows = periodGroups.flatMap((group) => group.rows);
  const sumFn = (fn: string) =>
    allRows
      .filter((row) => row.function_type === fn)
      .reduce((sum, row) => sum + toNumber(row.gross_amount), 0);

  const programGross = sumFn('program');
  const managementGross = sumFn('management');
  const fundraisingGross = sumFn('fundraising');

  const split: PayrollFunctionalSplit =
    rawGross > 0
      ? {
          program: Math.round((programGross / rawGross) * 100),
          management: Math.round((managementGross / rawGross) * 100),
          fundraising: Math.round((fundraisingGross / rawGross) * 100),
        }
      : ZERO_SPLIT;

  const programs = new Set(
    allRows
      .filter((row) => row.function_type === 'program')
      .map((row) => row.program_id)
      .filter(Boolean),
  ).size;
  const where = programs > 0 ? `${programs} program${programs === 1 ? '' : 's'}` : 'programs';
  const splitPhrase = rawGross > 0 ? ` · ${split.program}% to ${where}` : '';

  const staffGroups = periodGroups.filter((group) => Boolean(group.employee_ref));
  const lead =
    staffGroups.length > 0
      ? `${staffGroups.length} staff`
      : `${dueLabel(start, 'short')} to ${dueLabel(end, 'short')}`;

  const staff: PayrollStaffPreview[] = [...staffGroups]
    .sort((a, b) => b.totalGross - a.totalGross)
    .map((group) => {
      const parsed = parseEmployeeRef(group.employee_ref);
      return {
        name: parsed.displayName ?? 'Staff',
        role: parsed.roleLabel ?? `${Math.round(group.byFunction.program)}% program`,
        gross: Math.round((group.totalGross / divisor) * 100) / 100,
      };
    });

  return {
    state: 'ready',
    gross,
    unit,
    line: `${lead}${splitPhrase}`,
    split,
    staff,
    flag: periodGroups.some((group) => !group.isComplete) ? 'Split is not 100%' : null,
  };
}

function usePayrollFigure(view: StencilView): FigureModel {
  const face = buildPayrollFace(useFinanceCardData());
  if (face.state !== 'ready' || face.gross === null) {
    return {
      value: { display: '$0', zero: true, unit: face.unit },
      line: face.line,
    };
  }
  const summary = view.visibility === 'summary';
  const line =
    view.sizeClass === '1x1' || summary
      ? face.line
      : `${face.line} · M&G ${face.split.management}% · Fundraising ${face.split.fundraising}%`;
  return {
    value: {
      display: v8Usd(face.gross),
      zero: face.gross === 0,
      unit: face.unit,
    },
    status: face.flag ? { label: face.flag, tone: 'warn' } : undefined,
    line,
    action: { label: 'Open payroll' },
  };
}

/** The frame's state from the face: a failed read offers a retry, an unlinked org is not-connected. */
function usePayrollState(): CardState {
  const data = useFinanceCardData();
  const waiting = useWaitingForTools();
  const face = buildPayrollFace(data);
  if (face.state === 'empty' && waiting) {
    return { status: 'not-connected', source: 'your bank and books' };
  }
  return faceCardState(
    face.state,
    face.line,
    data.payrollAllocations.retry,
    financeDoor('No pay periods yet', face.line, 'Add a pay period', 'financials:spending'),
  );
}

export const payrollCard: FinanceCardModule = {
  card: defineCard({
    key: 'payroll',
    title: 'Payroll',
    page: 'finances',
    group: 'accounts-and-payroll',
    size: {
      min: s(1, 1),
      max: s(2, 2),
      presets: [s(1, 1), s(2, 1), s(1, 2), s(2, 2)],
      defaultSize: s(1, 1),
    },
  }),
  icon: Users,
  popup: {
    size: 'wide',
    sentence: 'Each pay period, split across the programs your staff work on.',
    source: 'Recorded staff pay and program allocations.',
  },
  useCardState: usePayrollState,
  stencil: { kind: 'figure', useModel: usePayrollFigure },
  expanded: { kind: 'dossier-split', shape: 'wide', useModel: usePayrollExpanded },
  viewOnly: financeViewOnly,
  reads: ['payrollAllocations'],
};
