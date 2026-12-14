/**
 * Allocation bases (`allocation-bases`): standalone gallery card (1x1 to 2x2, 1x1 default)
 * in the `accounts-and-payroll` group. Shows active basis count, primary functional split bar
 * (Program % / M&G % / Fundraising %), and opens `AllocationBasesPanel` directly.
 */
import { useContext } from 'react';
import { QueryClient, QueryClientContext, useQuery } from '@tanstack/react-query';
import { PieChart } from 'lucide-react';
import { costAllocationBasesApi } from '@api';
import {
  cardSize as s,
  defineCard,
  type CardState,
  type ChartModel,
  type StencilView,
} from '@features/widgets';
import type { AllocationBasisRow } from '../../../tabs/spending/rent-facilities-section/allocationBasisModel';
import { useFinanceCardData } from '../../financeCardData';
import type {
  FaceState,
  FinanceCardData,
  FinanceCardModule,
  FinanceRowsRead,
} from '../../financeCardData';
import { financeDoor, financeViewOnly, useWaitingForTools } from '../page/runwayCard';
import { useAllocationBasesExpanded } from './recurringBasesExpanded';
import { faceCardState } from './spendingCard';

const fallbackClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

export interface AllocationBasisFaceRow {
  id: string;
  name: string;
  programPct: number;
  managementPct: number;
  fundraisingPct: number;
}

export interface AllocationBasesFace {
  state: FaceState;
  count: number | null;
  unit: string;
  line: string;
  primary: AllocationBasisFaceRow | null;
  rows: readonly AllocationBasisFaceRow[];
}

const NONE = { count: null, unit: 'bases', primary: null, rows: [] };

export function buildAllocationBasesFace(input: {
  costAllocationBases: FinanceRowsRead<AllocationBasisRow>;
}): AllocationBasesFace {
  const { status, rows } = input.costAllocationBases;
  if (status === 'error') {
    return { ...NONE, state: 'error', line: 'Allocation bases could not be loaded.' };
  }
  if (status !== 'ready') {
    return { ...NONE, state: 'loading', line: 'Loading allocation bases.' };
  }
  if (rows.length === 0) {
    return { ...NONE, state: 'empty', line: 'No allocation bases are recorded yet.' };
  }

  const mapped: AllocationBasisFaceRow[] = rows.map((row) => ({
    id: row.id,
    name: row.name || 'Basis',
    programPct: Math.round(Number(row.program_pct) || 0),
    managementPct: Math.round(Number(row.management_pct) || 0),
    fundraisingPct: Math.round(Number(row.fundraising_pct) || 0),
  }));
  const primary = mapped[0] ?? null;
  const line = primary
    ? `${primary.name} · ${primary.programPct}% program · ${primary.managementPct}% M&G`
    : `${mapped.length} active`;

  return {
    state: 'ready',
    count: mapped.length,
    unit: mapped.length === 1 ? 'basis' : 'bases',
    line,
    primary,
    rows: mapped,
  };
}

export function useAllocationBasesRead(data: FinanceCardData): FinanceRowsRead<AllocationBasisRow> {
  const ctxClient = useContext(QueryClientContext);
  const providerRead = (
    data as unknown as { costAllocationBases?: FinanceRowsRead<AllocationBasisRow> }
  ).costAllocationBases;
  const hasProvider = Boolean(providerRead && providerRead.status !== 'idle');
  const orgId =
    typeof data.nonprofitId === 'string' && data.nonprofitId.trim() ? data.nonprofitId : null;

  const query = useQuery(
    {
      queryKey: ['financials', 'card-grid', 'costAllocationBases', orgId],
      queryFn: async () => {
        const { data: rows, error } = await costAllocationBasesApi.listCostAllocationBases(
          orgId as string,
        );
        if (error) throw error;
        return Array.isArray(rows) ? (rows as AllocationBasisRow[]) : [];
      },
      enabled: !hasProvider && orgId !== null,
      staleTime: 5 * 60 * 1000,
      retry: false,
    },
    ctxClient ?? fallbackClient,
  );

  if (hasProvider && providerRead) return providerRead;
  if (!orgId) return { status: 'loading', rows: [], retry: () => undefined };
  const status = query.isError ? 'error' : query.isPending ? 'loading' : 'ready';
  return {
    status,
    rows: query.data ?? [],
    retry: () => void query.refetch(),
  };
}

function useAllocationBasesChart(view: StencilView): ChartModel {
  const data = useFinanceCardData();
  const costAllocationBases = useAllocationBasesRead(data);
  const face = buildAllocationBasesFace({ costAllocationBases });
  if (face.state !== 'ready' || face.count === null || !face.primary) {
    return {
      headline: { display: '0', zero: true, unit: 'bases' },
      plot: { variant: 'strip', parts: [] },
      plotLabel: 'Allocation bases.',
      zeroLine: face.line || 'No allocation bases are recorded yet.',
    };
  }
  const summary = view.visibility === 'summary';
  const parts = [
    {
      id: 'program',
      label: 'Program',
      display: `${face.primary.programPct}%`,
      value: face.primary.programPct,
    },
    {
      id: 'management',
      label: 'Management & General',
      display: `${face.primary.managementPct}%`,
      value: face.primary.managementPct,
    },
    {
      id: 'fundraising',
      label: 'Fundraising',
      display: `${face.primary.fundraisingPct}%`,
      value: face.primary.fundraisingPct,
    },
  ].filter((part) => part.value > 0);
  const line = summary
    ? 'Primary functional cost split'
    : face.count > 1
      ? `${face.line} · +${face.count - 1} more`
      : face.line;
  const plotLabel = summary
    ? 'Primary functional cost split.'
    : `${face.primary.name}: Program ${face.primary.programPct}%, Management and General ${face.primary.managementPct}%, Fundraising ${face.primary.fundraisingPct}%.`;
  return {
    headline: {
      display: String(face.count),
      zero: face.count === 0,
      unit: face.unit,
    },
    line,
    plot: { variant: 'strip', parts },
    plotLabel,
    zeroLine: 'No allocation bases are recorded yet.',
    action: { label: 'Open allocation bases' },
  };
}

function useAllocationBasesState(): CardState {
  const data = useFinanceCardData();
  const waiting = useWaitingForTools();
  const read = useAllocationBasesRead(data);
  const face = buildAllocationBasesFace({ costAllocationBases: read });
  if (face.state === 'empty' && waiting) {
    return { status: 'not-connected', source: 'your bank and books' };
  }
  return faceCardState(
    face.state,
    face.line,
    read.retry,
    financeDoor(
      'No allocation bases yet',
      face.line,
      'Add an allocation basis',
      'financials:spending:bases',
    ),
  );
}

export const allocationBasesCard: FinanceCardModule = {
  card: defineCard({
    key: 'allocation-bases',
    title: 'Allocation bases',
    page: 'finances',
    group: 'accounts-and-payroll',
    size: {
      min: s(1, 1),
      max: s(2, 2),
      presets: [s(1, 1), s(2, 1), s(1, 2), s(2, 2)],
      defaultSize: s(1, 1),
    },
  }),
  icon: PieChart,
  popup: {
    size: 'wide',
    sentence: 'Shared-cost recipes that divide rent, utilities, and overhead across functions.',
    source: 'Recorded square footage, FTE, and percentage allocation bases.',
  },
  useCardState: useAllocationBasesState,
  stencil: { kind: 'chart', useModel: useAllocationBasesChart },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useAllocationBasesExpanded },
  viewOnly: financeViewOnly,
  reads: ['costAllocationBases'],
};
