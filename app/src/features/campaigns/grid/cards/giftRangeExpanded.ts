/**
 * Expanded stencil model and hook for `gift-range` -> `graph-explorer` (`pyramid`, shape `wide`).
 */
import { useCallback, useState } from 'react';
import {
  clampStencilText,
  compactSlotMoney,
  type ExpandedAction,
  type ExpandedActionEvent,
  type ExpandedChipEvent,
  type ExpandedStencilContext,
  type GraphExplorerModel,
  type V8PyramidTier,
} from '@features/widgets';
import { commitmentsFor, type CampaignsPageData } from '../data/campaignsPageData';
import { useCampaignsPageData } from '../data/CampaignsPageDataProvider';
import { buildGiftPyramidBriefDraft } from '../workbench/campaignWorkbenchDrafts';
import { buildGiftPyramidTiers } from '../workbench/campaignWorkbenchModel';
import { openCampaignSidePortalDraft } from '../workbench/campaignSidePortalBridge';
import { useCampaignsCardHost } from './campaignsCardHost';
import { NO_CAMPAIGN, PLEDGES_FAILED, SUMMARY_LINE, percentOf, plural } from './faceModel';
import { NO_GIFT_TABLE, giftRangeFace } from './giftRangeFace';

const PYRAMID_WIDTHS: readonly number[] = [26, 48, 72, 100];

export function buildGiftRangeExpandedModel(
  data: CampaignsPageData,
  ctx: ExpandedStencilContext,
  lens: string,
  handlers: GraphExplorerModel['handlers'],
): GraphExplorerModel {
  const summary = ctx.visibility === 'summary';
  const face = giftRangeFace(data);
  const lensGroup = {
    chips: [
      { id: 'all', label: 'All tiers' },
      { id: 'lead', label: 'Lead tier' },
      { id: 'open', label: 'Open gaps' },
    ],
    activeId: lens,
  };

  if (face.state === 'loading') {
    return {
      loading: true,
      lens: lensGroup,
      graph: null,
      callout: { eyebrow: 'Gift pyramid', value: 'Loading', note: 'Reading campaign pledges.' },
      metrics: [],
      zeroLine: NO_GIFT_TABLE,
      handlers,
    };
  }
  if (face.state === 'failed') {
    return {
      error: PLEDGES_FAILED,
      lens: lensGroup,
      graph: null,
      callout: { eyebrow: 'Gift pyramid', value: 'Unavailable', note: face.sentence },
      metrics: [],
      zeroLine: NO_GIFT_TABLE,
      handlers,
    };
  }
  if (face.state === 'empty' || !data.campaign) {
    return {
      lens: lensGroup,
      graph: null,
      callout: { eyebrow: 'Gift pyramid', value: '$0', note: NO_GIFT_TABLE },
      metrics: [],
      zeroLine: data.campaign ? NO_GIFT_TABLE : NO_CAMPAIGN,
      handlers,
    };
  }

  const commits = commitmentsFor(data.pledges, data.campaign.name);
  const rawTiers = buildGiftPyramidTiers(data.campaign.goal, commits.amounts);
  const filteredTiers = rawTiers.filter((t) => {
    if (lens === 'lead') return t.key === 'anchor';
    if (lens === 'open') return t.securedCount < t.targetGifts;
    return true;
  });

  const pyramidTiers: V8PyramidTier[] = (filteredTiers.length > 0 ? filteredTiers : rawTiers).map(
    (tier, idx) => {
      const remaining = Math.max(0, tier.targetGifts - tier.securedCount);
      const tierLabel =
        tier.key === 'community'
          ? `Under ${compactSlotMoney(rawTiers[2]?.minGift ?? tier.minGift, 'pill')}`
          : `${compactSlotMoney(tier.minGift, 'pill')}+`;
      return {
        id: tier.key,
        tier: tierLabel,
        widthPct: PYRAMID_WIDTHS[idx] ?? 100,
        giftsLabel: `${tier.securedCount} of ${tier.targetGifts} gifts`,
        amountLabel: compactSlotMoney(tier.securedAmount, 'pill'),
        status: remaining === 0 ? 'Met' : `${remaining} to go`,
        active:
          ctx.initialFilter?.category === tier.key || (lens === 'lead' && tier.key === 'anchor'),
      };
    },
  );

  const leadTier = rawTiers[0];
  const leadMet = leadTier ? leadTier.securedCount >= leadTier.targetGifts : false;
  const pct = percentOf(commits.promised, data.campaign.goal);
  const headerActions: ExpandedAction[] = summary
    ? [{ id: 'open-quiet-phase', label: 'Open quiet phase', tone: 'outline' }]
    : [
        {
          id: 'record-pledge',
          label: 'Record pledge',
          tone: 'primary',
          confirm: {
            prompt: `Open Donors to record a new pledge for ${data.campaign.name}?`,
            confirmLabel: 'Open Donors',
          },
        },
        { id: 'open-quiet-phase', label: 'Open quiet phase', tone: 'outline' },
        { id: 'draft-brief', label: 'Draft pyramid brief', tone: 'quiet' },
      ];

  return {
    headline: compactSlotMoney(commits.promised, 'header'),
    headlineDelta:
      pct !== null ? `${pct}% of goal` : plural(commits.amounts.length, 'pledge', 'pledges'),
    statusPill:
      data.campaign.goal === null ? 'No goal set' : leadMet ? 'Lead gift met' : 'Lead gift needed',
    lens: lensGroup,
    headerActions,
    graph:
      data.campaign.goal !== null || commits.amounts.length > 0
        ? { kind: 'pyramid', tiers: pyramidTiers }
        : null,
    callout: {
      eyebrow: 'Gift pyramid',
      value: leadTier ? `${leadTier.securedCount} of ${leadTier.targetGifts} lead` : 'No goal set',
      note: clampStencilText(summary ? `${face.line} ${SUMMARY_LINE}` : face.line, 'calloutNote'),
    },
    metrics: [
      {
        label: 'Total pledged',
        value: compactSlotMoney(commits.promised, 'header'),
        delta: plural(commits.amounts.length, 'pledge', 'pledges'),
      },
      {
        label: 'Lead gift bar',
        value:
          leadTier && data.campaign.goal !== null
            ? compactSlotMoney(leadTier.minGift, 'header')
            : 'Not set',
      },
      {
        label: 'Unattributed pledges',
        value: String(commits.unattributedCount),
      },
    ],
    zeroLine: NO_GIFT_TABLE,
    handlers,
  };
}

export function useGiftRangeExpandedModel(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useCampaignsPageData();
  const host = useCampaignsCardHost();
  const [lens, setLens] = useState(ctx.initialFilter?.category === 'lead' ? 'lead' : 'all');

  const onSelectChip = useCallback((event: ExpandedChipEvent) => {
    if (event.groupId === 'lens') setLens(event.chipId);
  }, []);

  const onAction = useCallback(
    (event: ExpandedActionEvent) => {
      if (event.actionId === 'open-quiet-phase') {
        ctx.open('quiet-phase');
        return;
      }
      if (event.actionId === 'record-pledge') {
        ctx.collapse();
        host?.onRecordPledge();
        return;
      }
      if (event.actionId === 'draft-brief' && data.campaign) {
        const commits = commitmentsFor(data.pledges, data.campaign.name);
        const tiers = buildGiftPyramidTiers(data.campaign.goal, commits.amounts);
        openCampaignSidePortalDraft(
          buildGiftPyramidBriefDraft({
            campaign: data.campaign,
            goal: data.campaign.goal ?? 100_000,
            tiers,
            unattributedPledges: commits.unattributedCount,
          }),
        );
      }
    },
    [ctx, data, host],
  );

  return buildGiftRangeExpandedModel(data, ctx, lens, { onSelectChip, onAction });
}
