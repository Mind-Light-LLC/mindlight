/**
 * Expanded stencil model and hook for `raised` -> `graph-explorer` (`sankey`, shape `wide`).
 */
import { useCallback, useState } from 'react';
import { campaignsApi } from '@api';
import {
  clampStencilText,
  compactSlotMoney,
  type ExpandedAction,
  type ExpandedActionEvent,
  type ExpandedChipEvent,
  type ExpandedStencilContext,
  type GraphExplorerModel,
  type V8Flow,
} from '@features/widgets';
import { commitmentsFor, type CampaignsPageData } from '../data/campaignsPageData';
import { useCampaignsPageData } from '../data/CampaignsPageDataProvider';
import {
  buildProgressUpdateEmailDraft,
  readVerifiedMoneyFigures,
} from '../workbench/campaignWorkbenchDrafts';
import {
  buildCampaignProgressCsv,
  dbStatusFromUi,
  downloadCampaignProgressCsv,
  labelForWorkbenchStatus,
  slugifyCampaignFilename,
  uiStatusFromCampaign,
} from '../workbench/campaignWorkbenchModel';
import { openCampaignSidePortalDraft } from '../workbench/campaignSidePortalBridge';
import { resolveActiveBodyCampaign, useCampaignsCardHost } from './campaignsCardHost';
import { CAMPAIGNS_FAILED, NO_CAMPAIGN, SUMMARY_LINE, plural } from './faceModel';
import { raisedFace } from './raisedFace';

function buildRaisedSankey(data: CampaignsPageData, lens: string, summary: boolean): V8Flow | null {
  const targets =
    lens === 'all' && data.campaigns.length > 1
      ? data.campaigns.slice(0, 4)
      : data.campaign
        ? [data.campaign]
        : [];
  if (targets.length === 0) return null;

  let totalGifts = 0;
  let totalPaidPledges = 0;
  let totalOpenPledges = 0;
  const perCampaign: Array<{
    label: string;
    gifts: number;
    paid: number;
    open: number;
    total: number;
  }> = [];

  for (const [idx, camp] of targets.entries()) {
    const gifts = data.giftTotals[camp.id]?.received ?? 0;
    const commits = commitmentsFor(data.pledges, camp.name);
    const paid = Math.min(commits.promised, commits.paid);
    const open = Math.max(0, commits.promised - paid);
    const total = gifts + commits.promised;
    totalGifts += gifts;
    totalPaidPledges += paid;
    totalOpenPledges += open;
    if (total > 0) {
      const rawLabel = summary ? `Campaign ${idx + 1}` : camp.name;
      perCampaign.push({
        label: clampStencilText(rawLabel, 'chip'),
        gifts,
        paid,
        open,
        total,
      });
    }
  }

  if (perCampaign.length === 0) return null;

  const src: Array<readonly [string, number]> = [];
  const srcIndex = { gifts: -1, paid: -1, open: -1 };
  if (totalGifts > 0) {
    srcIndex.gifts = src.length;
    src.push(['Gifts received', totalGifts]);
  }
  if (totalPaidPledges > 0) {
    srcIndex.paid = src.length;
    src.push(['Pledges paid', totalPaidPledges]);
  }
  if (totalOpenPledges > 0) {
    srcIndex.open = src.length;
    src.push(['Pledges open', totalOpenPledges]);
  }
  if (src.length === 0) return null;

  const mid: Array<readonly [string, number]> = perCampaign.map((c) => [c.label, c.total]);
  const cashInHand = totalGifts + totalPaidPledges;
  const dst: Array<readonly [string, number]> = [];
  const dstIndex = { cash: -1, open: -1 };
  if (cashInHand > 0) {
    dstIndex.cash = dst.length;
    dst.push(['In hand', cashInHand]);
  }
  if (totalOpenPledges > 0) {
    dstIndex.open = dst.length;
    dst.push(['Open balance', totalOpenPledges]);
  }

  const a: Array<readonly [number, number, number]> = [];
  const b: Array<readonly [number, number, number]> = [];
  perCampaign.forEach((c, midIdx) => {
    if (c.gifts > 0 && srcIndex.gifts >= 0) a.push([srcIndex.gifts, midIdx, c.gifts]);
    if (c.paid > 0 && srcIndex.paid >= 0) a.push([srcIndex.paid, midIdx, c.paid]);
    if (c.open > 0 && srcIndex.open >= 0) a.push([srcIndex.open, midIdx, c.open]);
    if (c.gifts + c.paid > 0 && dstIndex.cash >= 0) {
      b.push([midIdx, dstIndex.cash, c.gifts + c.paid]);
    }
    if (c.open > 0 && dstIndex.open >= 0) b.push([midIdx, dstIndex.open, c.open]);
  });

  return {
    src,
    mid,
    dst,
    a,
    b,
    colors: {
      'Gifts received': 'var(--wg-s1)',
      'Pledges paid': 'var(--wg-s2)',
      'Pledges open': 'var(--wg-s3)',
    },
  };
}

export function buildRaisedExpandedModel(
  data: CampaignsPageData,
  ctx: ExpandedStencilContext,
  lens: string,
  actionError: string | null,
  handlers: GraphExplorerModel['handlers'],
): GraphExplorerModel {
  const summary = ctx.visibility === 'summary';
  const face = raisedFace(data);
  const lensGroup = {
    chips: [
      { id: 'active', label: 'Active campaign' },
      { id: 'all', label: 'All campaigns' },
    ],
    activeId: lens,
  };

  if (face.state === 'loading') {
    return {
      loading: true,
      lens: lensGroup,
      graph: null,
      callout: { eyebrow: 'Goal progress', value: 'Loading', note: 'Reading campaign totals.' },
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
      callout: { eyebrow: 'Goal progress', value: 'Unavailable', note: face.sentence },
      metrics: [],
      zeroLine: NO_CAMPAIGN,
      handlers,
    };
  }
  if (face.state === 'empty' || !data.campaign) {
    return {
      lens: lensGroup,
      graph: null,
      callout: { eyebrow: 'Goal progress', value: '$0', note: NO_CAMPAIGN },
      metrics: [],
      zeroLine: NO_CAMPAIGN,
      handlers,
    };
  }

  const uiStatus = uiStatusFromCampaign(data.campaign.status);
  const nextStatus = uiStatus === 'active' ? 'quiet_phase' : 'active';
  const nextLabel = nextStatus === 'active' ? 'Mark active' : 'Move to quiet phase';
  const remaining =
    face.goal !== null && face.raised !== null ? Math.max(0, face.goal - face.raised) : null;
  const flow = buildRaisedSankey(data, lens, summary);

  const headerActions: ExpandedAction[] = summary
    ? []
    : [
        { id: 'draft-update', label: 'Draft update', tone: 'primary' },
        {
          id: 'toggle-status',
          label: nextLabel,
          tone: 'outline',
          confirm: {
            prompt: `Change ${data.campaign.name} status to ${labelForWorkbenchStatus(nextStatus)}?`,
            confirmLabel: nextLabel,
          },
        },
        { id: 'export-csv', label: 'Export CSV', tone: 'quiet' },
      ];

  return {
    headline: face.raised !== null ? compactSlotMoney(face.raised, 'header') : 'Total unavailable',
    headlineDelta:
      face.percent !== null
        ? `${face.percent}% of goal`
        : face.goal !== null
          ? `Goal ${compactSlotMoney(face.goal, 'pill')}`
          : 'No goal set',
    statusPill:
      face.received === null || face.pledged === null
        ? 'Partial read'
        : labelForWorkbenchStatus(uiStatus),
    lens: lensGroup,
    headerActions,
    error: actionError ?? undefined,
    graph: flow ? { kind: 'sankey', flow, colHeaders: ['Source', 'Campaign', 'Settlement'] } : null,
    callout: {
      eyebrow: summary ? 'Campaign totals' : clampStencilText(data.campaign.name, 'eyebrow'),
      value: face.percent !== null ? `${face.percent}% of goal` : 'No goal set',
      note: clampStencilText(summary ? `${face.line} ${SUMMARY_LINE}` : face.line, 'calloutNote'),
    },
    metrics: [
      {
        label: 'Gifts received',
        value:
          face.received !== null ? compactSlotMoney(face.received.amount, 'header') : 'Unavailable',
        delta: face.received ? face.received.detail : undefined,
      },
      {
        label: 'Open pledges',
        value:
          face.pledged !== null ? compactSlotMoney(face.pledged.amount, 'header') : 'Unavailable',
        delta: face.pledged ? plural(face.pledged.count, 'pledge', 'pledges') : undefined,
      },
      {
        label: remaining !== null ? 'Remaining to goal' : 'Campaign goal',
        value:
          remaining !== null
            ? compactSlotMoney(remaining, 'header')
            : face.goal !== null
              ? compactSlotMoney(face.goal, 'header')
              : 'Not set',
      },
    ],
    zeroLine: 'No gifts or open pledges recorded for this campaign yet.',
    handlers,
  };
}

export function useRaisedExpandedModel(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useCampaignsPageData();
  const host = useCampaignsCardHost();
  const [lens, setLens] = useState('active');
  const [actionError, setActionError] = useState<string | null>(null);

  const onSelectChip = useCallback((event: ExpandedChipEvent) => {
    if (event.groupId === 'lens') setLens(event.chipId);
  }, []);

  const onAction = useCallback(
    async (event: ExpandedActionEvent) => {
      if (!data.campaign) return;
      setActionError(null);
      if (event.actionId === 'toggle-status') {
        const current = uiStatusFromCampaign(data.campaign.status);
        const next = current === 'active' ? 'quiet_phase' : 'active';
        const res = await campaignsApi.update(data.campaign.id, { status: dbStatusFromUi(next) });
        if (res.error) {
          setActionError(res.error.message || 'Could not update campaign status.');
          return;
        }
        data.retry();
        ctx.onDataMutated?.(['raised', 'quiet-phase']);
        return;
      }
      if (event.actionId === 'draft-update') {
        const figures = readVerifiedMoneyFigures(data);
        openCampaignSidePortalDraft(
          buildProgressUpdateEmailDraft({ campaign: data.campaign, figures }),
        );
        return;
      }
      if (event.actionId === 'export-csv') {
        const csv = buildCampaignProgressCsv(data);
        downloadCampaignProgressCsv(
          csv,
          `${slugifyCampaignFilename(data.campaign.name)}-progress.csv`,
        );
        return;
      }
      if (event.actionId === 'edit-campaign' && host) {
        const { active } = resolveActiveBodyCampaign(data, host);
        if (active) host.onEditCampaign(active);
      }
    },
    [ctx, data, host],
  );

  return buildRaisedExpandedModel(data, ctx, lens, actionError, { onSelectChip, onAction });
}
