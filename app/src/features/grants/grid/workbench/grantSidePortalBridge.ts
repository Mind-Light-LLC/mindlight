/**
 * Shared Grants Side Portal bridge. Routes inline card workbenches and the
 * "Ask Phil about this" card footer into WorkspaceSidePortal with grounded
 * record citations, Grants purple (#9b59b6), and slot-aware popup closing.
 * No em dashes.
 */
import { openSidePortal, type SidePortalLiveDraftPayload } from '@features/phil';
import type { CardModule } from '@features/widgets';
import type { GrantsPageData } from '../data/GrantsPageDataProvider';
import {
  applicationFunder,
  applicationTitle,
  eligibilitySummary,
  type EnrichedApplicationRow,
} from '../../workspace-v2/portfolio/applicationDisplay';
import { resolveApplicationDeadline } from '../../workspace-v2/portfolio/deadlineModel';
import {
  answerProgress,
  formatCompactAmount,
  isOpenStatus,
  toDisplayStatus,
} from '../../workspace-v2/portfolio/statusModel';

const GRANTS_DOMAIN_LABEL = 'Grants' as const;
const GRANTS_ACCENT_HEX = '#9b59b6' as const;
const SIDE_PORTAL_WORKBENCH_SLOT_ID = 'ml-side-portal-card-workbench-slot' as const;

export type GrantSidePortalDraftInput = SidePortalLiveDraftPayload & {
  domainLabel?: 'Grants';
  accentHex?: string;
  artifactKind?: 'grant-section';
  eyebrowLabel?: string;
  bodyLabel?: string;
};

type GrantSidePortalEnrichedDraft = SidePortalLiveDraftPayload & {
  domainLabel: 'Grants';
  accentHex: string;
  artifactKind?: 'grant-section';
  eyebrowLabel?: string;
  bodyLabel?: string;
};

/**
 * Opens the Workspace Side Portal on the live draft tab with Grants branding.
 * Closes the modal popup only when the inline Side Portal workbench slot is absent.
 */
export function openGrantSidePortalDraft(
  payload: GrantSidePortalDraftInput,
  closePopup?: (() => void) | null,
): GrantSidePortalEnrichedDraft {
  const enriched: GrantSidePortalEnrichedDraft = {
    ...payload,
    domainLabel: GRANTS_DOMAIN_LABEL,
    accentHex: GRANTS_ACCENT_HEX,
  };
  openSidePortal({
    action: 'open',
    tab: 'live_draft',
    liveDraft: enriched,
  });
  const hasDockedWorkbenchSlot =
    typeof document !== 'undefined' &&
    Boolean(document.getElementById(SIDE_PORTAL_WORKBENCH_SLOT_ID));
  if (!hasDockedWorkbenchSlot) {
    closePopup?.();
  }
  return enriched;
}

/**
 * Builds deterministic, zero-hallucination citations from an enriched grant application row.
 */
export function buildGrantCitations(
  app: EnrichedApplicationRow,
  extra: readonly string[] = [],
  now: Date = new Date(),
): string[] {
  const citations: string[] = [];
  const title = applicationTitle(app);
  const funder = applicationFunder(app);
  citations.push(
    funder !== 'Funder not specified'
      ? `Grant record: ${title} (${funder})`
      : `Grant record: ${title}`,
  );
  const status = toDisplayStatus(app.status);
  citations.push(`Pipeline stage: ${status.label}`);
  const deadline = resolveApplicationDeadline(app, now);
  if (!deadline.none) {
    citations.push(`Recorded deadline: ${deadline.label}`);
  }
  if (typeof app.amount_requested === 'number' && app.amount_requested > 0) {
    citations.push(`Requested amount: ${formatCompactAmount(app.amount_requested)}`);
  }
  const progress = answerProgress(app.question_answers, app.writing_progress);
  if (progress.total > 0) {
    citations.push(`Drafted sections: ${progress.answered} of ${progress.total}`);
  }
  const fitReason = eligibilitySummary(app);
  if (fitReason) {
    citations.push(`Recorded fit signal: ${fitReason}`);
  }
  for (const item of extra) {
    if (item.trim().length > 0) citations.push(item.trim());
  }
  return citations;
}

/**
 * Builds a grounded Grants brief for WorkspaceCardPage's `onAskPhil` callback.
 * Tolerates partial page data in lightweight tests without throwing.
 */
export function buildGrantAskPhilDraft(
  module: CardModule,
  data: Partial<GrantsPageData> | null | undefined,
  now: Date = new Date(),
): GrantSidePortalDraftInput {
  const apps = Array.isArray(data?.applications) ? data.applications : [];
  const milestones = Array.isArray(data?.milestones) ? data.milestones : [];
  const openApps = apps.filter((row) => isOpenStatus(row.status));
  const waitingSignOff = apps.filter(
    (row) =>
      typeof row.phil_drafted_at === 'string' &&
      row.phil_drafted_at.length > 0 &&
      !(typeof row.approved_at === 'string' && row.approved_at.length > 0),
  );
  const savedMatches = apps.filter((row) => toDisplayStatus(row.status).key === 'researching');
  const awarded = apps.filter((row) => toDisplayStatus(row.status).key === 'awarded');
  const openMilestones = milestones.filter(
    (ms) => ms.status === 'pending' || ms.status === 'in_progress',
  );

  const dueSoonLines = openApps
    .map((row) => ({ row, dl: resolveApplicationDeadline(row, now) }))
    .filter(({ dl }) => !dl.none && !dl.windowClosed)
    .sort((a, b) => (a.dl.days ?? 0) - (b.dl.days ?? 0))
    .slice(0, 3)
    .map(({ row, dl }) => `- ${applicationTitle(row)} (${applicationFunder(row)}): ${dl.label}`);

  const citations: string[] = [
    `Grants card: ${module.card.title} (${module.popup.sentence})`,
    `Grants portfolio ledger: ${openApps.length} open, ${awarded.length} awarded, ${savedMatches.length} saved matches`,
  ];
  if (waitingSignOff.length > 0) {
    citations.push(`Sign-off queue: ${waitingSignOff.length} Phil draft(s) awaiting review`);
  }
  if (openMilestones.length > 0) {
    citations.push(`Open grant milestones: ${openMilestones.length} active item(s)`);
  }
  if (module.popup.source) {
    citations.push(`Source: ${module.popup.source}`);
  }

  const fallbackLines = [
    `${module.card.title} · Grounded Grants Brief`,
    module.popup.sentence,
    '',
    `Recorded portfolio snapshot: ${openApps.length} open application(s), ${savedMatches.length} saved match(es), ${waitingSignOff.length} awaiting human sign-off, and ${awarded.length} awarded grant(s).`,
    ...(dueSoonLines.length > 0
      ? ['', 'Nearest recorded deadlines:', ...dueSoonLines]
      : ['', 'No upcoming application deadlines are currently recorded on open pursuits.']),
    '',
    'Recommended next operator moves:',
    '1. Verify nearest deadlines and open milestones so nothing slips past a funder window.',
    '2. Route completed narrative drafts through named leadership sign-off before submission.',
  ];

  return {
    id: `grants-ask-phil-${module.card.key}`,
    kind: 'donor_brief',
    artifactKind: 'grant-section',
    eyebrowLabel: 'Grants Intelligence Brief',
    bodyLabel: 'Grounded Grants Brief',
    title: `${module.card.title} · Grants Brief`,
    subject: `Grants brief: ${module.card.title}`,
    fallbackBody: fallbackLines.join('\n'),
    prompt: `Prepare a concise, strictly grounded Grants operator brief for "${module.card.title}" (${module.popup.sentence}). Cite recorded applications, deadlines, milestones, and sign-off status from our Grants record without inventing unrecorded funders or dates.`,
    citations,
    autoStream: true,
  };
}
