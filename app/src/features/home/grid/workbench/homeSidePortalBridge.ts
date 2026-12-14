/**
 * Shared Side Portal and standing-card bridge for Home card workbenches.
 * Routes Home live drafts into WorkspaceSidePortal with grounded fallbacks and citations,
 * keeping popups open when the side-by-side card workbench slot is mounted. No em dashes.
 */
import { isOpenMemberTask } from '@api';
import { openSidePortal, type SidePortalLiveDraftPayload } from '@features/phil';
import type { CardModule } from '@features/widgets';
import type { HomePageData } from '../data/HomePageDataProvider';

export const HOME_PORTAL_DOMAIN_LABEL = 'Home';
export const HOME_PORTAL_ACCENT_HEX = '#52525b';
export const SIDE_PORTAL_CARD_WORKBENCH_SLOT_ID = 'ml-side-portal-card-workbench-slot';
export const PHIL_CARD_COMMAND_EVENT = 'ml-phil-card-command';

export type HomeArtifactKind = 'workspace-draft' | 'stewardship-note';

export type HomeSidePortalDraftPayload = SidePortalLiveDraftPayload & {
  domainLabel?: string;
  accentHex?: string;
  artifactKind?: HomeArtifactKind;
  bodyLabel?: string;
};

export interface HomePhilCardCommandDetail {
  action: 'create';
  page: 'home';
  prompt: string;
}

export function openHomeSidePortalDraft(
  payload: HomeSidePortalDraftPayload,
  closePopup?: () => void,
): HomeSidePortalDraftPayload {
  const liveDraft: HomeSidePortalDraftPayload = {
    ...payload,
    domainLabel: HOME_PORTAL_DOMAIN_LABEL,
    accentHex: HOME_PORTAL_ACCENT_HEX,
  };
  openSidePortal({
    action: 'open',
    tab: 'live_draft',
    liveDraft,
  });
  const hasWorkbenchSlot =
    typeof document !== 'undefined' &&
    Boolean(document.getElementById(SIDE_PORTAL_CARD_WORKBENCH_SLOT_ID));
  if (!hasWorkbenchSlot) {
    closePopup?.();
  }
  return liveDraft;
}

export function pinHomeStandingCard(prompt: string): boolean {
  const trimmed = prompt.trim();
  if (!trimmed || typeof window === 'undefined') return false;
  const detail: HomePhilCardCommandDetail = {
    action: 'create',
    page: 'home',
    prompt: trimmed,
  };
  window.dispatchEvent(
    new CustomEvent<HomePhilCardCommandDetail>(PHIL_CARD_COMMAND_EVENT, { detail }),
  );
  return true;
}

function formatUsd(amount: number | null): string | null {
  if (amount === null || !Number.isFinite(amount)) return null;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function buildHomeExecutiveBriefDraft(
  module: CardModule,
  data: HomePageData,
): HomeSidePortalDraftPayload {
  const cardTitle = module.card.title;
  const decidableCount = data.ledger.approvals.filter((r) => r.canDecide || r.canRedraft).length;
  const totalApprovals = data.ledger.approvals.length;
  const openTasks = data.myTasks.filter(isOpenMemberTask);
  const dueItems = data.week.items;
  const runningCount = data.ledger.running.length;
  const recentRunCount = data.ledger.recent.length;
  const activityCount = data.activity.rows.length;

  const citations: string[] = [
    `Home card focus: ${cardTitle} (${module.card.key})`,
    `Approvals queue: ${decidableCount} decidable by viewer (${totalApprovals} total staged)`,
    `Assigned teammate tasks: ${openTasks.length} open`,
    `7-day schedule (${data.week.from} to ${data.week.to}): ${dueItems.length} due`,
    `Phil ledger: ${runningCount} running, ${recentRunCount} recent runs, ${activityCount} feed events`,
  ];

  const topDueLines =
    dueItems.length > 0
      ? dueItems.slice(0, 3).map((item) => {
          const usd = formatUsd(item.amount);
          return `- ${item.day}: ${item.title}${usd ? ` (${usd})` : ''}`;
        })
      : [
          '- Nothing due this week. Grant deadlines, bills, pledges, events, and tasks would show here.',
        ];

  const fallbackBody = [
    `Home Executive Brief · ${cardTitle}`,
    module.popup.sentence,
    '',
    'Verified workspace snapshot:',
    `- Waiting on you: ${decidableCount} Phil ${decidableCount === 1 ? 'draft' : 'drafts'} and ${openTasks.length} teammate ${openTasks.length === 1 ? 'task' : 'tasks'}.`,
    `- Next 7 days (${data.week.from} to ${data.week.to}): ${dueItems.length} scheduled ${dueItems.length === 1 ? 'item' : 'items'}.`,
    ...topDueLines,
    `- Phil activity: ${runningCount} active ${runningCount === 1 ? 'run' : 'runs'} and ${recentRunCount} completed or resolved ${recentRunCount === 1 ? 'entry' : 'entries'}.`,
  ].join('\n');

  return {
    id: `home-exec-brief-${data.nonprofitId}-${module.card.key}`,
    kind: 'donor_brief',
    artifactKind: 'workspace-draft',
    bodyLabel: 'Home Executive Brief',
    title: `Home Executive Brief · ${cardTitle}`,
    subject: `Home Executive Brief: ${cardTitle}`,
    fallbackBody,
    prompt: `Prepare a concise Home Executive Brief focused on "${cardTitle}" grounded strictly in our verified workspace approvals, assigned tasks, 7-day deadlines, and recent Phil activity. Cite recorded figures only and state clearly if any source is unrecorded.`,
    citations,
    autoStream: true,
  };
}
