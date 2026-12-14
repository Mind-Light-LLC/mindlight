/**
 * Shared Campaigns -> WorkspaceSidePortal live artifact bridge.
 * Stamps Campaigns domain metadata (`domainLabel: 'Campaigns'`, `accentHex: '#2563eb'`),
 * opens the `live_draft` tab in the Side Portal, and keeps the card popup open when the
 * inline workbench slot (`#ml-side-portal-card-workbench-slot`) is mounted. No em dashes.
 */
import {
  OPEN_SIDE_PORTAL_EVENT,
  openSidePortal,
  type OpenSidePortalDetail,
  type SidePortalLiveDraftPayload,
} from '@features/phil';
import type { CardModule } from '@features/widgets';
import { commitmentsFor, type CampaignsPageData } from '../data/campaignsPageData';
import { usd } from '../cards/faceModel';

const CAMPAIGNS_DOMAIN_LABEL = 'Campaigns' as const;
export const CAMPAIGNS_ACCENT_HEX = '#2563eb' as const;
const SIDE_PORTAL_CARD_WORKBENCH_SLOT_ID = 'ml-side-portal-card-workbench-slot' as const;

export type CampaignSidePortalDraftInput = Omit<
  SidePortalLiveDraftPayload,
  'domainLabel' | 'accentHex' | 'artifactKind' | 'bodyLabel'
> & {
  domainLabel?: string;
  accentHex?: string;
  artifactKind?: 'campaign-case';
  bodyLabel?: string;
};

function isSidePortalWorkbenchSlotMounted(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.getElementById(SIDE_PORTAL_CARD_WORKBENCH_SLOT_ID));
}

export function openCampaignSidePortalDraft(
  payload: CampaignSidePortalDraftInput,
  closePopup?: () => void,
): SidePortalLiveDraftPayload {
  const enriched = {
    ...payload,
    domainLabel: payload.domainLabel ?? CAMPAIGNS_DOMAIN_LABEL,
    accentHex: payload.accentHex ?? CAMPAIGNS_ACCENT_HEX,
  };
  const liveDraft: SidePortalLiveDraftPayload = enriched;
  const detail: OpenSidePortalDetail = {
    action: 'open',
    tab: 'live_draft',
    liveDraft,
  };

  if (typeof openSidePortal === 'function') {
    openSidePortal(detail);
  } else if (typeof window !== 'undefined') {
    const fallbackEventName = OPEN_SIDE_PORTAL_EVENT ?? 'ml-open-side-portal';
    window.dispatchEvent(new CustomEvent<OpenSidePortalDetail>(fallbackEventName, { detail }));
  }

  if (!isSidePortalWorkbenchSlotMounted()) {
    closePopup?.();
  }

  return liveDraft;
}

export function buildCampaignCardAskPhilDraft(
  module: CardModule,
  data?: CampaignsPageData | null,
): CampaignSidePortalDraftInput {
  const cardKey = module.card.key;
  const cardTitle = module.card.title;
  const campaign = data?.campaign ?? null;
  const prompt = campaign
    ? `Where does ${campaign.name} stand on ${cardTitle}, and what needs operator attention next? Ground every figure in verified gifts, open pledges, and campaign dates.`
    : `Where does our campaign stand on ${cardTitle}, and what needs attention next?`;

  if (!campaign || !data) {
    return {
      id: `campaign-ask-phil-${cardKey}`,
      kind: 'donor_brief',
      artifactKind: 'campaign-case',
      title: `${cardTitle} · Campaign Brief`,
      subject: `Campaign brief: ${cardTitle}`,
      fallbackBody: [
        `Campaign Brief · ${cardTitle}`,
        'Status: Waiting on an active campaign selection or verified campaign totals.',
        '',
        'Next operator steps:',
        `1. Confirm the active campaign goal and dates before publishing outward updates for ${cardTitle}.`,
        '2. Attribute incoming gifts and open pledges directly to the campaign record.',
        '3. Review leadership prospects and milestone readiness before public launch.',
      ].join('\n'),
      prompt,
      citations: [`Workspace card: ${cardTitle}`],
      autoStream: true,
    };
  }

  const gifts = data.reads.giftTotals.state === 'ready' ? data.giftTotals[campaign.id] : undefined;
  const pledgesReady = data.reads.pledges.state === 'ready';
  const commitments = commitmentsFor(data.pledges, campaign.name);
  const citations: string[] = [`Campaign record: ${campaign.name} (${campaign.status ?? 'draft'})`];

  if (campaign.goal !== null) {
    citations.push(`Campaign goal: ${usd(campaign.goal)}`);
  }
  if (gifts) {
    citations.push(`Verified gifts received: ${usd(gifts.received)} across ${gifts.gifts} gifts`);
  }
  if (pledgesReady) {
    citations.push(
      `Open pledges: ${usd(commitments.promised)} across ${commitments.amounts.length} pledges (${usd(commitments.paid)} paid)`,
    );
  }
  if (campaign.document) {
    citations.push(`Saved case draft: ${campaign.document.words.toLocaleString('en-US')} words`);
  }

  const combined = gifts && pledgesReady ? gifts.received + commitments.promised : null;
  const progressLine =
    combined !== null && campaign.goal
      ? `${usd(combined)} combined of ${usd(campaign.goal)} (${Math.round((combined / campaign.goal) * 100)}%)`
      : combined !== null
        ? `${usd(combined)} combined (no goal set yet)`
        : 'Combined total pending gift or pledge read';

  return {
    id: `campaign-ask-phil-${campaign.id}-${cardKey}`,
    kind: 'donor_brief',
    artifactKind: 'campaign-case',
    title: `${campaign.name} · ${cardTitle} Brief`,
    subject: `${campaign.name}: ${cardTitle} brief`,
    fallbackBody: [
      `${campaign.name} · ${cardTitle} Brief`,
      `Progress snapshot: ${progressLine}.`,
      gifts
        ? `Received gifts: ${usd(gifts.received)} (${gifts.gifts} recorded gifts).`
        : 'Received gifts: Not available from the gift view right now.',
      pledgesReady
        ? `Open pledges: ${usd(commitments.promised)} across ${commitments.amounts.length} pledges (${usd(commitments.paid)} collected).`
        : 'Open pledges: Not available right now.',
      '',
      `Recommended operator focus on ${cardTitle}:`,
      '1. Reconcile any unattributed pledges so campaign totals reflect every committed dollar.',
      '2. Confirm quiet-phase lead gift coverage (at least 20% of goal) before widening public outreach.',
      '3. Route external donor notes and launch copy through human review before sending.',
    ].join('\n'),
    prompt,
    citations,
    autoStream: true,
  };
}
