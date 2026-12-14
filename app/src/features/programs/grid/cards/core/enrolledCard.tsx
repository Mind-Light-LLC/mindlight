/**
 * People enrolled (`enrolled`), the Programs page's primary card (pages.md: 1x1 to 2x2,
 * default 2x2). Its closed stencil is `chart: meters` backed by `enrolledChartModel`; its
 * expanded stencil is `graph-explorer` (donut, wide). Borrowed on Home (`data.bodies` null),
 * it shows totals only and an action to open Programs.
 */
import { useCallback, useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import { programsApi } from '@api';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { cardSize, defineCard } from '@features/widgets';
import type {
  CardModule,
  CardState,
  ChartModel,
  ExpandedActionEvent,
  ExpandedChipEvent,
  ExpandedStencilContext,
  GraphExplorerModel,
  StencilView,
} from '@features/widgets';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import { useProgramsPageData } from '../../data/programsPageContext';
import { faceState } from '../CardFace';
import { buildEnrolledExpandedModel } from './enrolledExpanded';
import { enrolledChartModel, enrolledFace } from './enrolledFace';

function useEnrolledState(): CardState {
  const data = useProgramsPageData();
  if (data.reads.programs.error) return { status: 'error', retry: data.retry };
  const doors = data.bodies?.doors;
  const create = doors ? { label: 'Create a program', onClick: doors.onCreate } : undefined;
  return faceState(enrolledFace(data, '1x1'), data.retry, create);
}

function useEnrolledChart(view: StencilView): ChartModel {
  const data = useProgramsPageData();
  return enrolledChartModel(data, view);
}

function useEnrolledExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useProgramsPageData();
  const { isFree } = useWorkspace();
  const requested = ctx.initialFilter?.category ?? ctx.initialFilter?.item ?? null;
  const validInitial =
    requested && data.programs.some((program) => program.id === requested) ? requested : 'all';
  const [selectedProgramId, setSelectedProgramId] = useState<string>(validInitial);
  const [sessionCount, setSessionCount] = useState(0);

  useEffect(() => {
    setSelectedProgramId(validInitial);
  }, [validInitial]);

  const onSelectChip = useCallback(
    (event: ExpandedChipEvent) => {
      if (event.groupId !== 'lens') return;
      setSelectedProgramId(event.chipId);
      if (event.chipId !== 'all') {
        data.bodies?.bene?.setSelectedProgramId?.(event.chipId);
      }
    },
    [data.bodies?.bene],
  );

  const onAction = useCallback(
    async (event: ExpandedActionEvent) => {
      if (event.actionId === 'open-programs') {
        ctx.collapse();
        dispatchDashboardTabNavigation('programs:enrolled', 'Open Programs');
        return;
      }
      if (event.actionId === 'open-directory') {
        ctx.open('directory');
        return;
      }
      if (event.actionId === 'create-program') {
        data.bodies?.doors?.onCreate();
        return;
      }
      if (event.actionId === 'log-session') {
        const filtered = data.bodies?.bene?.filtered ?? [];
        const match =
          selectedProgramId === 'all'
            ? filtered[0]
            : (filtered.find((row) => row.program_id === selectedProgramId) ?? filtered[0]);
        if (data.nonprofitId && match?.id) {
          await programsApi.recordService(data.nonprofitId, {
            enrollmentId: match.id,
            serviceId: 'session',
            quantity: 1,
            occurredAt: new Date().toISOString(),
          });
          setSessionCount((prev) => prev + 1);
          ctx.onDataMutated?.(['enrolled']);
          data.retry();
          return;
        }
        ctx.open('people');
      }
    },
    [ctx, data, selectedProgramId],
  );

  return buildEnrolledExpandedModel({
    data,
    visibility: ctx.visibility,
    selectedProgramId,
    sessionCount,
    canLogSession: !isFree && Boolean(data.bodies),
    handlers: { onSelectChip, onAction },
  });
}

export const enrolledCard: CardModule = {
  card: defineCard({
    key: 'enrolled',
    title: 'People enrolled',
    page: 'programs',
    group: 'programs',
    hasSummaryFace: true,
    size: {
      min: cardSize(1, 1),
      max: cardSize(2, 2),
      presets: [cardSize(1, 1), cardSize(2, 1), cardSize(2, 2)],
      defaultSize: cardSize(2, 2),
    },
  }),
  icon: Users,
  popup: {
    size: 'wide',
    sentence: 'Who is enrolled in each program, and the people served in the last 30 days.',
    source: 'From your program enrollments and the people served count.',
  },
  useCardState: useEnrolledState,
  stencil: { kind: 'chart', useModel: useEnrolledChart },
  expanded: {
    kind: 'graph-explorer',
    shape: 'wide',
    useModel: useEnrolledExpanded,
  },
};
