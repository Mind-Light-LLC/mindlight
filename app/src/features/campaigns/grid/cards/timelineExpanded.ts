/**
 * Expanded stencil model and hook for `timeline` -> `graph-explorer` (`gantt`, shape `wide`).
 */
import { useCallback, useState } from 'react';
import { campaignsApi } from '@api';
import {
  clampStencilText,
  type ExpandedAction,
  type ExpandedActionEvent,
  type ExpandedChipEvent,
  type ExpandedStencilContext,
  type GanttLaneDatum,
  type GraphExplorerModel,
} from '@features/widgets';
import type { CampaignsPageData } from '../data/campaignsPageData';
import { useCampaignsPageData } from '../data/CampaignsPageDataProvider';
import {
  buildLaunchReadinessBriefDraft,
  readVerifiedMoneyFigures,
} from '../workbench/campaignWorkbenchDrafts';
import {
  milestoneProgressPercent,
  seedCampaignMilestones,
} from '../workbench/campaignWorkbenchModel';
import { openCampaignSidePortalDraft } from '../workbench/campaignSidePortalBridge';
import { resolveActiveBodyCampaign, useCampaignsCardHost } from './campaignsCardHost';
import { CAMPAIGNS_FAILED, NO_CAMPAIGN, SUMMARY_LINE } from './faceModel';
import { NO_DATES, timelineFace } from './timelineFace';

const GANTT_TONES: readonly GanttLaneDatum['tone'][] = ['s1', 's2', 's3', 's4'];

function formatAxisDate(raw: string | null, fallback: string): string {
  if (!raw) return fallback;
  const ts = Date.parse(raw);
  if (Number.isNaN(ts)) return fallback;
  return new Date(ts).toLocaleDateString('en-US', {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  });
}

export function buildTimelineExpandedModel(
  data: CampaignsPageData,
  rawCampaign: Record<string, unknown> | null,
  now: Date,
  ctx: ExpandedStencilContext,
  lens: string,
  actionError: string | null,
  handlers: GraphExplorerModel['handlers'],
): GraphExplorerModel {
  const summary = ctx.visibility === 'summary';
  const face = timelineFace(data, now);
  const lensGroup = {
    chips: [
      { id: 'phases', label: 'All phases' },
      { id: 'milestones', label: 'Milestones' },
    ],
    activeId: lens,
  };

  if (face.state === 'loading') {
    return {
      loading: true,
      lens: lensGroup,
      graph: null,
      callout: {
        eyebrow: 'Campaign timeline',
        value: 'Loading',
        note: 'Reading campaign schedule.',
      },
      metrics: [],
      zeroLine: NO_CAMPAIGN,
      handlers,
    };
  }
  if (face.state === 'failed') {
    return {
      error: actionError ?? CAMPAIGNS_FAILED,
      lens: lensGroup,
      graph: null,
      callout: { eyebrow: 'Campaign timeline', value: 'Unavailable', note: face.sentence },
      metrics: [],
      zeroLine: NO_CAMPAIGN,
      handlers,
    };
  }
  if (face.state === 'empty' || !data.campaign) {
    return {
      lens: lensGroup,
      graph: null,
      callout: { eyebrow: 'Campaign timeline', value: 'No dates', note: NO_CAMPAIGN },
      metrics: [],
      zeroLine: NO_CAMPAIGN,
      handlers,
    };
  }

  const milestones = seedCampaignMilestones(rawCampaign);
  const doneCount = milestones.filter((m) => m.completed).length;
  const progressPct = milestoneProgressPercent(milestones);
  const nextMilestone = milestones.find((m) => !m.completed) ?? null;

  const lanes: GanttLaneDatum[] =
    lens === 'milestones'
      ? milestones.map((item, idx) => ({
          id: item.id,
          label: summary ? `Milestone ${idx + 1}` : clampStencilText(item.title, 'chip'),
          sublabel: clampStencilText(item.phaseName, 'chip'),
          startPct: Math.min(82, Math.round((idx / Math.max(1, milestones.length)) * 78)),
          widthPct: Math.max(16, Math.round(92 / Math.max(1, milestones.length))),
          tone: GANTT_TONES[idx % GANTT_TONES.length] ?? 's1',
          amountLabel: item.completed ? 'Done' : 'Open',
          warn: !item.completed && idx === doneCount,
        }))
      : face.phases.map((phase, idx) => ({
          id: phase.id,
          label: clampStencilText(phase.name, 'chip'),
          sublabel: clampStencilText(phase.duration, 'chip'),
          startPct: Math.min(84, Math.round((idx / face.phases.length) * 84)),
          widthPct: Math.max(14, Math.round(100 / face.phases.length)),
          tone: GANTT_TONES[idx % GANTT_TONES.length] ?? 's1',
          amountLabel:
            phase.state === 'done'
              ? 'Done'
              : phase.state === 'current'
                ? 'Now'
                : phase.state === 'upcoming'
                  ? 'Next'
                  : 'Unrecorded',
          warn: phase.state === 'current',
        }));

  const axis: readonly [string, string, string] = [
    formatAxisDate(data.campaign.startDate, 'Start'),
    face.span ? `Mo ${face.span.month}/${face.span.months}` : 'Midpoint',
    formatAxisDate(data.campaign.endDate, 'End'),
  ];
  const todayPct = face.span
    ? Math.max(4, Math.min(96, Math.round((face.span.month / face.span.months) * 100)))
    : undefined;

  const headerActions: ExpandedAction[] = summary
    ? []
    : [
        ...(nextMilestone
          ? [
              {
                id: 'complete-next',
                label: 'Complete milestone',
                tone: 'primary' as const,
                confirm: {
                  prompt: `Mark "${nextMilestone.title}" complete and save to ${data.campaign.name}?`,
                  confirmLabel: 'Save milestone',
                },
              },
            ]
          : []),
        { id: 'draft-readiness', label: 'Readiness brief', tone: 'outline' },
      ];

  return {
    headline: face.span ? `Month ${face.span.month} of ${face.span.months}` : 'Dates not set',
    statusPill: face.currentPhaseId ? 'Phase tracked' : 'Phase unrecorded',
    lens: lensGroup,
    headerActions,
    error: actionError ?? undefined,
    graph: { kind: 'gantt', lanes, axis, todayPct },
    callout: {
      eyebrow: 'Campaign schedule',
      value: `${progressPct}% milestones`,
      note: clampStencilText(
        summary ? `${face.spanLine} ${SUMMARY_LINE}` : `${face.spanLine} ${face.phaseLine}`,
        'calloutNote',
      ),
    },
    metrics: [
      { label: 'Start date', value: formatAxisDate(data.campaign.startDate, 'Not set') },
      { label: 'End date', value: formatAxisDate(data.campaign.endDate, 'Not set') },
      { label: 'Milestones', value: `${doneCount} of ${milestones.length}` },
    ],
    zeroLine: NO_DATES,
    handlers,
  };
}

export function useTimelineExpandedModel(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useCampaignsPageData();
  const host = useCampaignsCardHost();
  const [lens, setLens] = useState('phases');
  const [actionError, setActionError] = useState<string | null>(null);
  const { active } = resolveActiveBodyCampaign(data, host);
  const rawRecord = (active as Record<string, unknown> | null) ?? null;

  const onSelectChip = useCallback((event: ExpandedChipEvent) => {
    if (event.groupId === 'lens') setLens(event.chipId);
  }, []);

  const onAction = useCallback(
    async (event: ExpandedActionEvent) => {
      if (!data.campaign) return;
      setActionError(null);
      const milestones = seedCampaignMilestones(rawRecord);
      if (event.actionId === 'complete-next') {
        const nextIdx = milestones.findIndex((m) => !m.completed);
        if (nextIdx < 0) return;
        const updated = milestones.map((item, idx) =>
          idx === nextIdx ? { ...item, completed: true } : item,
        );
        const res = await campaignsApi.update(data.campaign.id, { checklist: updated });
        if (res.error) {
          setActionError(res.error.message || 'Could not save milestone update.');
          return;
        }
        data.retry();
        ctx.onDataMutated?.(['timeline']);
        return;
      }
      if (event.actionId === 'draft-readiness') {
        const figures = readVerifiedMoneyFigures(data);
        const face = timelineFace(data, host?.now ?? new Date());
        openCampaignSidePortalDraft(
          buildLaunchReadinessBriefDraft({
            campaign: data.campaign,
            figures,
            milestones,
            spanLine: face.state === 'ready' ? face.spanLine : NO_DATES,
          }),
        );
      }
    },
    [ctx, data, host, rawRecord],
  );

  return buildTimelineExpandedModel(
    data,
    rawRecord,
    host?.now ?? new Date(),
    ctx,
    lens,
    actionError,
    { onSelectChip, onAction },
  );
}
