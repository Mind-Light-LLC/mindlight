/**
 * The outreach cards (pages.md, Donors; maps/donors.md, `donors-cards-outreach`): Outreach
 * and Thank-you notes on the page, Automations in the gallery. Each declares a closed
 * stencil (`actions` or `figure`) and an expanded stencil (`creator-studio` or
 * `action-queue`). All three sit in `donor-detail` and withhold donor names at `summary`
 * visibility.
 */
import { HandHeart, Send, Zap } from 'lucide-react';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { cardSize as s, defineCard, emptyCardState, tabDoor } from '@features/widgets';
import type {
  ActionsModel,
  CardModule,
  CardState,
  FigureModel,
  StencilView,
} from '@features/widgets';
import { formatRelativeTime } from '../../../donor-outreach-log/outreachTime';
import { useDonorCardData } from '../../data/DonorCardData';
import { useDonorPeople, useDonorsPage } from '../../data/cardHost';
import { useAutomationsExpanded, useOutreachExpanded, useThanksExpanded } from './expanded';
import {
  AUTOMATIONS_POPUP,
  NONE_TO_THANK,
  OUTREACH_POPUP,
  THANKS_POPUP,
  WAITING_ON_YOU,
  automationsFace,
  outreachFace,
  thanksFace,
} from './faces';
import type { OutreachFace, Viewer } from './faces';

/** The person looking, by the rule the Outreach queue approves by, and the page's clock. */
function useViewer(): Viewer {
  const { asOf } = useDonorCardData();
  const workspace = useWorkspace();
  return { canApprove: Boolean(workspace.isAdminOrFounder), asOf };
}

function frameState(
  face: OutreachFace,
  retry: () => void,
  importGiving: (() => void) | undefined,
  title: string,
): CardState {
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'error') return { status: 'error', retry };
  if (face.state === 'ready') return { status: 'ready' };
  const action = importGiving
    ? { label: 'Import giving history', onClick: importGiving }
    : tabDoor('donors', 'Import giving history');
  return emptyCardState({ title, message: face.line, action });
}

function useOutreachState(): CardState {
  const { outreach } = useDonorCardData();
  const { retry } = useDonorPeople();
  const viewer = useViewer();
  return frameState(
    outreachFace(outreach, '1x1', viewer),
    retry,
    undefined,
    'No outreach on record',
  );
}

function useThanksState(): CardState {
  const { people, donations } = useDonorCardData();
  const { retry } = useDonorPeople();
  const { importGiving } = useDonorsPage();
  return frameState(
    thanksFace(people, donations.length),
    retry,
    importGiving,
    'No thank-you notes',
  );
}

function useAutomationsState(): CardState {
  const { outreach, donations } = useDonorCardData();
  const { retry } = useDonorPeople();
  const { importGiving } = useDonorsPage();
  const viewer = useViewer();
  return frameState(
    automationsFace(outreach, donations.length, '1x1', viewer),
    retry,
    importGiving,
    'No automations on record',
  );
}

function useOutreachActions(view: StencilView): ActionsModel {
  const { outreach } = useDonorCardData();
  const viewer = useViewer();
  const waiting = outreach.waiting.items;
  const total = waiting.length;
  const nowMs = viewer.asOf.getTime();
  return {
    total,
    unit: total === 1 ? 'draft waiting on approval' : 'drafts waiting on approval',
    items:
      view.visibility === 'summary'
        ? []
        : waiting.map((item) => {
            const parts = [
              item.audienceLabel ?? item.recipient,
              formatRelativeTime(item.createdAt, nowMs),
            ].filter(Boolean);
            return {
              id: item.id,
              title: item.subject ?? item.title,
              detail: parts.length > 0 ? parts.join(' · ') : undefined,
              status: { label: viewer.canApprove ? 'Approve' : 'Review', tone: 'warn' as const },
            };
          }),
    zeroLine: 'Nothing is waiting on approval.',
    action: { label: 'Open outreach' },
  };
}

function useThanksFigure(): FigureModel {
  const { people } = useDonorCardData();
  const count = people.thankYousOpen.length;
  return {
    value: { display: count.toLocaleString('en-US'), zero: count === 0 },
    status:
      count === 0
        ? { label: 'Thanked in Mind Light', tone: 'ok' }
        : { label: WAITING_ON_YOU, tone: 'warn' },
    line:
      count === 0
        ? NONE_TO_THANK
        : `recent ${count === 1 ? 'giver' : 'givers'} not yet thanked in Mind Light`,
  };
}

function useAutomationsActions(view: StencilView): ActionsModel {
  const { outreach } = useDonorCardData();
  const viewer = useViewer();
  const fromRules = outreach.waiting.items.filter((item) => item.origin?.kind === 'automation');
  const total = fromRules.length;
  return {
    total,
    unit: `${total === 1 ? 'draft' : 'drafts'} from your rules, waiting on approval`,
    items:
      view.visibility === 'summary'
        ? []
        : fromRules.map((item) => ({
            id: item.id,
            title: item.subject ?? item.title,
            detail: item.origin?.label ?? undefined,
            status: { label: viewer.canApprove ? 'Approve' : 'Review', tone: 'warn' as const },
          })),
    zeroLine: 'Nothing from your rules is waiting on approval.',
    action: { label: 'Open automations' },
  };
}

export const outreachCard: CardModule = {
  card: defineCard({
    key: 'outreach',
    title: 'Outreach',
    page: 'donors',
    group: 'donor-detail',
    size: { min: s(2, 1), max: s(2, 2), presets: [s(2, 1), s(2, 2)], defaultSize: s(2, 2) },
  }),
  icon: Send,
  popup: { size: 'wide', ...OUTREACH_POPUP },
  useCardState: useOutreachState,
  stencil: { kind: 'actions', useModel: useOutreachActions },
  expanded: { kind: 'creator-studio', shape: 'wide', useModel: useOutreachExpanded },
};

export const thanksCard: CardModule = {
  card: defineCard({
    key: 'thanks',
    title: 'Thank-you notes',
    page: 'donors',
    group: 'donor-detail',
    size: 'fixed',
  }),
  icon: HandHeart,
  popup: { size: 'lg', ...THANKS_POPUP },
  useCardState: useThanksState,
  stencil: { kind: 'figure', useModel: useThanksFigure },
  expanded: { kind: 'action-queue', shape: 'compact', useModel: useThanksExpanded },
};

export const automationsCard: CardModule = {
  card: defineCard({
    key: 'automations',
    title: 'Automations',
    page: 'donors',
    group: 'donor-detail',
    size: { min: s(1, 1), max: s(2, 1), presets: [s(1, 1), s(2, 1)], defaultSize: s(1, 1) },
  }),
  icon: Zap,
  popup: { size: 'wide', ...AUTOMATIONS_POPUP },
  useCardState: useAutomationsState,
  stencil: { kind: 'actions', useModel: useAutomationsActions },
  expanded: { kind: 'creator-studio', shape: 'wide', useModel: useAutomationsExpanded },
};
