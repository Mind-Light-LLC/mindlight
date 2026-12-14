/**
 * Funded through (`funding`, seeded 2x1 to 4x2, default 2x2) and Portfolio (`portfolio`,
 * gallery 2x1 to 4x2, default 2x2) in `money-totals` (pages.md, access.md).
 */
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarRange, LayoutGrid } from 'lucide-react';
import { grantAllocationsApi, grantsApi } from '@api';
import { cardSize as s, defineCard } from '@features/widgets';
import type {
  CardModule,
  CardState,
  ChartModel,
  ExpandedActionEvent,
  ExpandedStencilContext,
  GraphExplorerModel,
  MediaGalleryModel,
  RosterModel,
  StencilView,
} from '@features/widgets';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import { queryKeys } from '@lib/queryKeys';
import { useProgramsPageData } from '../../data/programsPageContext';
import type { ProgramsPageData } from '../../data/programsPageData';
import { faceState } from '../CardFace';
import { useAllocationWindows, useRereadAllocationWindows } from './allocationWindowsRead';
import { buildFundingExpandedModel, pickTargetFundingProgram } from './fundingExpanded';
import {
  compactUsd,
  fundingChartModel,
  fundingFace,
  portfolioFace,
  portfolioRosterModel,
} from './fundingFace';
import {
  buildPortfolioMatrixEntries,
  computeUncoveredGap,
  streamFundingRenewalCase,
  streamPortfolioExecutiveReview,
} from './fundingWorkbenchModel';
import {
  buildPortfolioExpandedModel,
  filterPortfolioEntries,
  type PortfolioLensId,
  type PortfolioViewMode,
} from './portfolioExpanded';
import { buildPortfolioMatrixCsv, triggerCsvDownload } from './programsPortalDraft';
import { awardedGrantsOf } from './reportsFace';

const WIDE_RANGE = {
  min: s(2, 1),
  max: s(4, 2),
  presets: [s(2, 1), s(2, 2), s(4, 2)],
  defaultSize: s(2, 2),
};

function emptyCreateDoor(data: ProgramsPageData) {
  const doors = data.bodies?.doors;
  return data.programs.length === 0 && doors
    ? { label: 'Create a program', onClick: doors.onCreate }
    : undefined;
}

function useFundingState(): CardState {
  const data = useProgramsPageData();
  const windows = useAllocationWindows(data.nonprofitId);
  return faceState(
    fundingFace(data, windows, '1x1'),
    () => {
      if (windows.state === 'failed') windows.retry();
      if (data.reads.programs.state === 'failed' || data.reads.financials.state === 'failed') {
        data.retry();
      }
    },
    emptyCreateDoor(data),
  );
}

function useFundingChart(view: StencilView): ChartModel {
  const data = useProgramsPageData();
  const windows = useAllocationWindows(data.nonprofitId);
  return fundingChartModel(data, windows, view);
}

function useFundingExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useProgramsPageData();
  const windowsRead = useAllocationWindows(data.nonprofitId);
  const rereadWindows = useRereadAllocationWindows(data.nonprofitId);
  useEffect(() => rereadWindows, [rereadWindows]);

  const awardsQuery = useQuery({
    queryKey: queryKeys.grants.applications(data.nonprofitId),
    queryFn: async () => {
      const res = await grantsApi.listApplicationsEnriched(data.nonprofitId);
      return res.error || !Array.isArray(res.data) ? [] : (res.data as unknown[]);
    },
    enabled: data.nonprofitId !== '',
    staleTime: 60_000,
    retry: false,
  });
  const awards = useMemo(() => awardedGrantsOf(awardsQuery.data ?? []) ?? [], [awardsQuery.data]);

  const [lensId, setLensId] = useState<string>(ctx.initialFilter?.item ?? 'all');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const model = buildFundingExpandedModel({
    data,
    windowsRead,
    visibility: ctx.visibility,
    lensId,
    statusNote,
    saving,
  });

  const handleAction = async (event: ExpandedActionEvent) => {
    const target = pickTargetFundingProgram(data, windowsRead, lensId);
    if (event.actionId === 'open-templates') {
      ctx.open('templates');
      return;
    }
    if (event.actionId === 'renewal-case' && target) {
      streamFundingRenewalCase(
        target,
        data,
        windowsRead.windows?.byProgram[target.id],
        undefined,
        ctx.collapse,
      );
      return;
    }
    if (event.actionId === 'propose-allocation' && target) {
      const fin = data.financials[target.id];
      const byProgram = windowsRead.windows?.byProgram ?? {};
      const gap = computeUncoveredGap(
        fin?.budget,
        byProgram[target.id]?.approvedAmount ?? 0,
        fin?.moneyIn,
      );
      const amount = gap && gap > 0 ? Math.round(gap) : 25000;
      const award = awards[0] ?? null;
      setSaving(true);
      try {
        const res = await grantAllocationsApi.propose(
          {
            nonprofit_id: data.nonprofitId,
            grant_id: award?.id ?? `grant-${target.id}`,
            program_id: target.id,
            allocated_amount: amount,
            time_window_end: '2027-06-30',
          },
          award?.awardedAmount ?? undefined,
        );
        if (res.error) throw new Error(res.error.message || 'Could not save grant allocation.');
        setStatusNote(`Proposed ${compactUsd(amount)} allocation for ${target.name}.`);
        rereadWindows();
        ctx.onDataMutated?.(['funding', 'portfolio']);
      } finally {
        setSaving(false);
      }
    }
  };

  return {
    ...model,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens') setLensId(chipId);
      },
      onAction: handleAction,
    },
  };
}

function usePortfolioState(): CardState {
  const data = useProgramsPageData();
  return faceState(portfolioFace(data, '1x1'), data.retry, emptyCreateDoor(data));
}

function usePortfolioRoster(view: StencilView): RosterModel {
  const data = useProgramsPageData();
  return portfolioRosterModel(data, view);
}

function usePortfolioExpanded(ctx: ExpandedStencilContext): MediaGalleryModel {
  const data = useProgramsPageData();
  const [lensId, setLensId] = useState<PortfolioLensId>('all');
  const [viewMode, setViewMode] = useState<PortfolioViewMode>('funding');
  const [focusedProgramId, setFocusedProgramId] = useState<string | null>(
    ctx.initialFilter?.item ?? null,
  );
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const entries = useMemo(() => buildPortfolioMatrixEntries(data), [data]);
  const filtered = useMemo(() => filterPortfolioEntries(entries, lensId), [entries, lensId]);
  const model = buildPortfolioExpandedModel({
    data,
    visibility: ctx.visibility,
    lensId,
    viewMode,
    focusedProgramId,
    statusNote,
  });

  const handleAction = async (event: ExpandedActionEvent) => {
    const targetId = event.itemId ?? focusedProgramId ?? filtered[0]?.programId ?? null;
    const program = targetId ? data.programs.find((p) => p.id === targetId) : undefined;
    switch (event.actionId) {
      case 'export-csv': {
        const csv = buildPortfolioMatrixCsv(filtered);
        triggerCsvDownload('programs-portfolio-matrix.csv', csv);
        setStatusNote(`Exported ${filtered.length}`);
        return;
      }
      case 'executive-review':
        streamPortfolioExecutiveReview(data, entries, ctx.collapse);
        return;
      case 'create-program':
        data.bodies?.doors?.onCreate();
        return;
      case 'open-programs':
        ctx.collapse();
        dispatchDashboardTabNavigation('programs:portfolio', 'Open Programs');
        return;
      case 'open-funding':
        ctx.open('funding');
        return;
      case 'edit-program':
        if (program) data.bodies?.doors?.onEdit(program);
        return;
      case 'archive-program':
        if (targetId && data.bodies?.onArchive) {
          await data.bodies.onArchive(targetId);
          ctx.onDataMutated?.(['portfolio', 'funding']);
          data.retry();
        }
        return;
      case 'delete-program':
        if (targetId && data.bodies?.onDelete) {
          await data.bodies.onDelete(targetId);
          ctx.onDataMutated?.(['portfolio', 'funding']);
          data.retry();
        }
        return;
      default:
        return;
    }
  };

  return {
    ...model,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens') {
          setFocusedProgramId(null);
          setLensId(chipId as PortfolioLensId);
          return;
        }
        if (groupId === 'view') {
          setViewMode(chipId as PortfolioViewMode);
        }
      },
      onAction: handleAction,
    },
  };
}

export const fundingCard: CardModule = {
  card: defineCard({
    key: 'funding',
    title: 'Funded through',
    page: 'programs',
    group: 'money-totals',
    hasSummaryFace: false,
    size: WIDE_RANGE,
  }),
  icon: CalendarRange,
  popup: {
    size: 'full',
    sentence:
      'How far approved grant allocations cover each program, alongside budgets and 90-day spending.',
    source:
      'End dates from approved grant allocations on each program; budgets, campaign money in and 90-day spending from your program and finance records.',
  },
  useCardState: useFundingState,
  stencil: { kind: 'chart', useModel: useFundingChart },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useFundingExpanded },
};

export const portfolioCard: CardModule = {
  card: defineCard({
    key: 'portfolio',
    title: 'Portfolio',
    page: 'programs',
    group: 'money-totals',
    hasSummaryFace: false,
    size: WIDE_RANGE,
  }),
  icon: LayoutGrid,
  popup: {
    size: 'full',
    sentence: 'Every program judged against its budget and 90-day spending.',
    source:
      'From your program budgets, campaign money in, grant coverage and 90-day program spending.',
  },
  useCardState: usePortfolioState,
  stencil: { kind: 'roster', useModel: usePortfolioRoster },
  expanded: { kind: 'media-gallery', shape: 'wide', useModel: usePortfolioExpanded },
};
