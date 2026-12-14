/**
 * Expanded `kanban-board` model for the Pipeline card (`applications`).
 * Groups applications across Researching, LOI, Drafting, Submitted, and Awarded lanes,
 * keeps human sign-off mandatory before submission (clicking a card opens the 7-stage
 * GrantScreen at the matching stage, never silently submits), and streams a Pipeline
 * Status Brief in the Side Portal. No em dashes.
 */
import { useMemo, useState } from 'react';
import {
  compactSlotMoney,
  type ExpandedStencilContext,
  type KanbanBoardModel,
} from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { useGrantsOpenLink } from '../../openLink';
import type { GrantStage } from '../../../workspace-v2/grant/grantStageModel';
import {
  applicationFunder,
  applicationTitle,
  type EnrichedApplicationRow,
} from '../../../workspace-v2/portfolio/applicationDisplay';
import { resolveApplicationDeadline } from '../../../workspace-v2/portfolio/deadlineModel';
import { openGrantSidePortalDraft } from '../../workbench/grantSidePortalBridge';
import {
  PIPELINE_STAGES,
  buildPipelineBriefDraft,
  nextStageOf,
  resolvePipelineStage,
  type PipelineStageKey,
} from '../../workbench/workbenchModels';

type PipelineLens = 'all' | 'open' | 'decided';

const INITIAL_STAGE_BY_CATEGORY: Record<string, PipelineStageKey> = {
  requirements: 'Researching',
  write: 'Drafting',
  'green-light': 'Drafting',
  'submit-export': 'Submitted',
  'hear-back': 'Submitted',
};

const GRANT_STAGE_BY_LANE: Readonly<Record<PipelineStageKey, GrantStage>> = {
  Researching: 'requirements',
  LOI: 'answers',
  Drafting: 'draft',
  Submitted: 'export',
  Awarded: 'export',
};

function visibleStagesFor(lens: PipelineLens): readonly PipelineStageKey[] {
  if (lens === 'open') return ['Researching', 'LOI', 'Drafting'];
  if (lens === 'decided') return ['Submitted', 'Awarded'];
  return PIPELINE_STAGES;
}

export function useApplicationsExpandedModel(ctx: ExpandedStencilContext): KanbanBoardModel {
  const data = useGrantsPageData();
  const { onOpenGrant } = useGrantsOpenLink();
  const summaryOnly = ctx.visibility === 'summary';
  const now = useMemo(() => new Date(), []);
  const [lens, setLens] = useState<PipelineLens>('all');

  const activeCategoryStage = ctx.initialFilter?.category
    ? INITIAL_STAGE_BY_CATEGORY[ctx.initialFilter.category]
    : undefined;

  const stagedRows = useMemo(() => {
    return data.applications
      .map((row) => {
        const stage = resolvePipelineStage(row.status);
        return stage ? { row, stage } : null;
      })
      .filter((entry): entry is { row: EnrichedApplicationRow; stage: PipelineStageKey } =>
        Boolean(entry),
      );
  }, [data.applications]);

  const counts = useMemo(() => {
    const map: Record<PipelineStageKey, number> = {
      Researching: 0,
      LOI: 0,
      Drafting: 0,
      Submitted: 0,
      Awarded: 0,
    };
    for (const entry of stagedRows) map[entry.stage] += 1;
    return map;
  }, [stagedRows]);

  const totalAsk = useMemo(
    () =>
      stagedRows.reduce(
        (sum, { row }) =>
          sum +
          (typeof row.amount_requested === 'number' && row.amount_requested > 0
            ? row.amount_requested
            : 0),
        0,
      ),
    [stagedRows],
  );

  const entryById = useMemo(
    () => new Map(stagedRows.map((entry) => [entry.row.id, entry])),
    [stagedRows],
  );
  const leadEntry = stagedRows[0] ?? null;

  const stages = visibleStagesFor(lens);
  const lanes: KanbanBoardModel['lanes'] = stages.map((stage) => {
    const entries = stagedRows.filter((entry) => entry.stage === stage);
    const laneAsk = entries.reduce(
      (sum, { row }) =>
        sum +
        (typeof row.amount_requested === 'number' && row.amount_requested > 0
          ? row.amount_requested
          : 0),
      0,
    );
    const next = nextStageOf(stage);
    return {
      id: stage,
      title: stage,
      totalLabel:
        laneAsk > 0
          ? `${entries.length} · ${compactSlotMoney(laneAsk, 'pill')}`
          : `${entries.length}`,
      active: activeCategoryStage === stage,
      cards: entries.map(({ row }) => {
        const deadline = resolveApplicationDeadline(row, now);
        const amount =
          typeof row.amount_requested === 'number' && row.amount_requested > 0
            ? compactSlotMoney(row.amount_requested, 'pill')
            : 'TBD';
        return {
          id: row.id,
          title: summaryOnly ? 'Grant application' : applicationTitle(row),
          subtitle: summaryOnly
            ? deadline.none
              ? 'No date set'
              : deadline.label
            : [applicationFunder(row), deadline.none ? null : deadline.label]
                .filter(Boolean)
                .join(' · '),
          amount,
          tag: next ? `Next: ${next}` : stage,
        };
      }),
    };
  });

  return {
    headline: `${stagedRows.length} grants`,
    headlineDelta: totalAsk > 0 ? compactSlotMoney(totalAsk, 'header') : undefined,
    statusPill: counts.Awarded > 0 ? `${counts.Awarded} awarded` : `${counts.Drafting} drafting`,
    loading: data.reads.applications.state === 'loading',
    error:
      data.reads.applications.state === 'failed'
        ? (data.reads.applications.error ?? 'Could not load your grant pipeline.')
        : undefined,
    zeroLine: 'No grant applications in your pipeline yet.',
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All stages' },
        { id: 'open', label: 'Open work' },
        { id: 'decided', label: 'Submitted & won' },
      ],
    },
    headerActions: [
      ...(leadEntry && !summaryOnly
        ? [
            {
              id: 'open-grant-workspace',
              label: 'Open grant workspace',
              tone: 'primary' as const,
            },
          ]
        : []),
      ...(!summaryOnly
        ? [{ id: 'pipeline-brief', label: 'Pipeline brief', tone: 'outline' as const }]
        : []),
      { id: 'open-approvals', label: 'Sign-off queue', tone: 'quiet' },
    ],
    lanes,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens') setLens(chipId as PipelineLens);
      },
      onSelectItem: (itemId) => {
        if (summaryOnly) return;
        const entry = entryById.get(itemId);
        if (!entry) return;
        ctx.collapse();
        onOpenGrant(entry.row.id, GRANT_STAGE_BY_LANE[entry.stage]);
      },
      onAction: ({ actionId }) => {
        if (actionId === 'open-grant-workspace' && leadEntry && !summaryOnly) {
          ctx.collapse();
          onOpenGrant(leadEntry.row.id, GRANT_STAGE_BY_LANE[leadEntry.stage]);
          return;
        }
        if (actionId === 'open-approvals') {
          ctx.open('approvals');
          return;
        }
        if (actionId === 'pipeline-brief' && !summaryOnly) {
          openGrantSidePortalDraft(
            buildPipelineBriefDraft(data.nonprofitId, counts, stagedRows),
            ctx.collapse,
          );
        }
      },
    },
  };
}
