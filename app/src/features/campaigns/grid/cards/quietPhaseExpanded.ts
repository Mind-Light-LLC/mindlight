/**
 * Expanded stencil model and hook for `quiet-phase` -> `action-queue` (shape `ledger`).
 */
import { useCallback, useState } from 'react';
import { campaignsApi } from '@api';
import {
  clampStencilText,
  compactSlotMoney,
  type ActionQueueModel,
  type ExpandedAction,
  type ExpandedActionEvent,
  type ExpandedChipEvent,
  type ExpandedStencilContext,
} from '@features/widgets';
import { QUIET_PHASE_MILESTONES } from '../../quiet-phase-dashboard/constants';
import { commitmentsFor, type CampaignsPageData } from '../data/campaignsPageData';
import { useCampaignsPageData } from '../data/CampaignsPageDataProvider';
import {
  buildLeadershipAskEmailDraft,
  readVerifiedMoneyFigures,
} from '../workbench/campaignWorkbenchDrafts';
import { nextProspectStage, readStoredProspects } from '../workbench/campaignWorkbenchModel';
import { openCampaignSidePortalDraft } from '../workbench/campaignSidePortalBridge';
import { resolveActiveBodyCampaign, useCampaignsCardHost } from './campaignsCardHost';
import { NO_CAMPAIGN, PLEDGES_FAILED, SUMMARY_LINE } from './faceModel';
import { PROSPECTS_MISSING, quietPhaseFace } from './quietPhaseFace';

export function buildQuietPhaseExpandedModel(
  data: CampaignsPageData,
  rawCampaign: Record<string, unknown> | null,
  ctx: ExpandedStencilContext,
  lens: string,
  actionError: string | null,
  handlers: ActionQueueModel['handlers'],
): ActionQueueModel {
  const summary = ctx.visibility === 'summary';
  const face = quietPhaseFace(data);
  const lensGroup = {
    chips: [
      { id: 'all', label: 'All items' },
      { id: 'prospects', label: 'Prospects' },
      { id: 'readiness', label: 'Readiness' },
    ],
    activeId: lens,
  };

  if (face.state === 'loading') {
    return {
      loading: true,
      lens: lensGroup,
      kpis: [],
      rows: [],
      zeroLine: NO_CAMPAIGN,
      handlers,
    };
  }
  if (face.state === 'failed') {
    return {
      error: actionError ?? PLEDGES_FAILED,
      lens: lensGroup,
      kpis: [],
      rows: [],
      zeroLine: NO_CAMPAIGN,
      handlers,
    };
  }
  if (face.state === 'empty' || !data.campaign) {
    return {
      lens: lensGroup,
      kpis: [],
      rows: [],
      zeroLine: NO_CAMPAIGN,
      handlers,
    };
  }

  const storedProspects = readStoredProspects(rawCampaign);
  const commits = commitmentsFor(data.pledges, data.campaign.name);
  const rows: ActionQueueModel['rows'][number][] = [];

  if (!summary && (lens === 'all' || lens === 'prospects')) {
    for (const prospect of storedProspects) {
      const next = nextProspectStage(prospect.stage);
      const rowActions: ExpandedAction[] = [];
      if (next) {
        rowActions.push({
          id: 'advance-prospect',
          label: 'Advance stage',
          tone: 'primary',
          confirm: {
            prompt: `Move ${prospect.name} from ${prospect.stage} to ${next}?`,
            confirmLabel: `Move to ${next}`,
          },
        });
      }
      rowActions.push({ id: 'draft-ask', label: 'Draft ask', tone: 'outline' });
      rows.push({
        id: prospect.id,
        primary: prospect.name,
        secondary: prospect.email ? `${prospect.stage} | ${prospect.email}` : prospect.stage,
        chip: clampStencilText(prospect.stage, 'chip'),
        amount: compactSlotMoney(prospect.askAmount, 'pill'),
        actions: rowActions,
      });
    }
  }

  if (lens === 'all' || lens === 'readiness' || summary) {
    const goal = data.campaign.goal;
    for (const [idx, milestone] of QUIET_PHASE_MILESTONES.entries()) {
      const target = goal !== null ? Math.round(goal * milestone.percentage) : null;
      const met =
        target !== null && (idx === 0 ? (face.largest ?? 0) >= target : commits.promised >= target);
      rows.push({
        id: `milestone:${idx}`,
        primary: milestone.label,
        secondary: summary
          ? `${Math.round(milestone.percentage * 100)}% of goal. ${SUMMARY_LINE}`
          : `Target ${Math.round(milestone.percentage * 100)}% of campaign goal`,
        chip: met ? 'Met' : 'Needed',
        amount: target !== null ? compactSlotMoney(target, 'pill') : 'No goal',
        actions: summary
          ? []
          : [
              {
                id: 'record-pledge',
                label: 'Record pledge',
                tone: 'outline',
                confirm: {
                  prompt: `Open Donors to record a quiet-phase pledge for ${data.campaign.name}?`,
                  confirmLabel: 'Open Donors',
                },
              },
            ],
      });
    }
  }

  const headerActions: ExpandedAction[] = summary
    ? [{ id: 'open-gift-range', label: 'Open gift range', tone: 'outline' }]
    : [
        {
          id: 'record-pledge',
          label: 'Record pledge',
          tone: 'primary',
          confirm: {
            prompt: `Open Donors to record a quiet-phase pledge for ${data.campaign.name}?`,
            confirmLabel: 'Open Donors',
          },
        },
        { id: 'open-gift-range', label: 'Open gift range', tone: 'outline' },
      ];

  return {
    headline: face.headline,
    statusPill:
      face.leadGifts === null
        ? 'No goal set'
        : face.leadGifts.secured >= face.leadGifts.needed
          ? 'Lead gift met'
          : 'Lead gift needed',
    lens: lensGroup,
    headerActions,
    error: actionError ?? undefined,
    kpis: [
      {
        label: 'Lead gifts',
        value: face.leadGifts ? `${face.leadGifts.secured} of ${face.leadGifts.needed}` : 'No goal',
      },
      {
        label: 'Largest pledge',
        value: face.largest !== null ? compactSlotMoney(face.largest, 'header') : 'None',
      },
      {
        label: 'Prospects',
        value: storedProspects.length > 0 ? String(storedProspects.length) : 'Not tracked',
      },
    ],
    rows,
    zeroLine: PROSPECTS_MISSING,
    handlers,
  };
}

export function useQuietPhaseExpandedModel(ctx: ExpandedStencilContext): ActionQueueModel {
  const data = useCampaignsPageData();
  const host = useCampaignsCardHost();
  const [lens, setLens] = useState('all');
  const [actionError, setActionError] = useState<string | null>(null);
  const { active } = resolveActiveBodyCampaign(data, host);
  const rawRecord = (active as Record<string, unknown> | null) ?? null;

  const onSelectChip = useCallback((event: ExpandedChipEvent) => {
    if (event.groupId === 'lens') setLens(event.chipId);
  }, []);

  const onAction = useCallback(
    async (event: ExpandedActionEvent) => {
      if (event.actionId === 'open-gift-range') {
        ctx.open('gift-range');
        return;
      }
      if (event.actionId === 'record-pledge') {
        ctx.collapse();
        host?.onRecordPledge();
        return;
      }
      if (!data.campaign || !event.itemId) return;
      setActionError(null);
      const prospects = readStoredProspects(rawRecord);
      const target = prospects.find((p) => p.id === event.itemId);
      if (!target) return;

      if (event.actionId === 'advance-prospect') {
        const next = nextProspectStage(target.stage);
        if (!next) return;
        const updated = prospects.map((p) => (p.id === target.id ? { ...p, stage: next } : p));
        const existingCtx =
          typeof rawRecord?.creation_context === 'object' && rawRecord.creation_context !== null
            ? (rawRecord.creation_context as Record<string, unknown>)
            : {};
        const res = await campaignsApi.update(data.campaign.id, {
          creation_context: { ...existingCtx, quiet_phase_prospects: updated },
        });
        if (res.error) {
          setActionError(res.error.message || 'Could not update prospect stage.');
          return;
        }
        data.retry();
        ctx.onDataMutated?.(['quiet-phase']);
        return;
      }

      if (event.actionId === 'draft-ask') {
        const figures = readVerifiedMoneyFigures(data);
        openCampaignSidePortalDraft(
          buildLeadershipAskEmailDraft({
            campaign: data.campaign,
            figures,
            prospect: target,
          }),
        );
      }
    },
    [ctx, data, host, rawRecord],
  );

  return buildQuietPhaseExpandedModel(data, rawRecord, ctx, lens, actionError, {
    onSelectChip,
    onAction,
  });
}
