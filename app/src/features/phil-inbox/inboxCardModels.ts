import type { PhilNotice, PhilNotifyPrefs } from '@api';
import {
  STENCIL_TEXT_BUDGETS,
  clampStencilText,
  type ActionQueueModel,
  type ActionsModel,
  type ExpandedAction,
  type StencilStatus,
} from '@features/widgets';
import { deliveryLine, noticeLinkPath, openLabel, relativeTime } from './noticeModel';
import { quietWindowSummary } from './notifyPrefsModel';

export type UnreadLensId = 'unread' | 'all' | 'urgent';
export type ApprovalsLensId = 'open' | 'urgent' | 'all';

export function isDecisionNotice(notice: PhilNotice): boolean {
  return (
    notice.urgency === 'action' || notice.urgency === 'urgent' || notice.sourceKind === 'work_item'
  );
}

function urgencyStatus(urgency: PhilNotice['urgency']): StencilStatus | undefined {
  if (urgency === 'urgent') return { label: 'Urgent', tone: 'danger' };
  if (urgency === 'action') return { label: 'Needs you', tone: 'warn' };
  return undefined;
}

function urgencyChip(urgency: PhilNotice['urgency']): string {
  if (urgency === 'urgent') return 'Urgent';
  if (urgency === 'action') return 'Needs you';
  return 'Notice';
}

export function buildUnreadClosedModel(
  notices: readonly PhilNotice[],
  unread: number,
  visibility: 'full' | 'summary',
  at: Date,
): ActionsModel {
  const unreadItems = notices.filter((n) => n.readAt === null);
  return {
    total: unread,
    unit: 'unread',
    items:
      visibility === 'summary'
        ? []
        : unreadItems.map((n) => ({
            id: n.id,
            title: n.title,
            detail: relativeTime(n.createdAt, at),
            status: urgencyStatus(n.urgency),
          })),
    zeroLine: 'No unread notices right now.',
    action: unread > 0 ? { label: 'Review unread' } : undefined,
  };
}

export function buildApprovalsClosedModel(
  notices: readonly PhilNotice[],
  visibility: 'full' | 'summary',
  at: Date,
): ActionsModel {
  const waiting = notices.filter((n) => isDecisionNotice(n) && n.readAt === null);
  return {
    total: waiting.length,
    unit: 'waiting on you',
    items:
      visibility === 'summary'
        ? []
        : waiting.map((n) => ({
            id: n.id,
            title: n.title,
            detail: relativeTime(n.createdAt, at),
            status: urgencyStatus(n.urgency),
          })),
    zeroLine: 'Nothing needs your decision right now.',
    action: waiting.length > 0 ? { label: 'Review decisions' } : undefined,
  };
}

function noticeRow(
  notice: PhilNotice,
  at: Date,
  canOpen: boolean,
): ActionQueueModel['rows'][number] {
  const unread = notice.readAt === null;
  const delivered = deliveryLine(notice);
  const secondaryParts = [notice.body, delivered].filter((part): part is string => Boolean(part));
  const actions: ExpandedAction[] = [];
  if (canOpen && noticeLinkPath(notice)) {
    actions.push({ id: 'open', label: openLabel(notice), tone: 'primary' });
  }
  actions.push({
    id: unread ? 'mark-read' : 'mark-unread',
    label: unread ? 'Mark read' : 'Mark unread',
    tone: actions.length > 0 ? 'outline' : 'primary',
  });
  return {
    id: notice.id,
    primary: notice.title,
    secondary: secondaryParts.join(' ') || relativeTime(notice.createdAt, at),
    chip: urgencyChip(notice.urgency),
    amount: unread ? 'Unread' : 'Read',
    amountSub: relativeTime(notice.createdAt, at),
    actions,
  };
}

export function buildUnreadExpandedModel(params: {
  notices: readonly PhilNotice[];
  unread: number;
  prefs: PhilNotifyPrefs | null;
  lens: UnreadLensId;
  visibility: 'full' | 'summary';
  loading: boolean;
  error: boolean;
  canOpen: boolean;
  at: Date;
}): Omit<ActionQueueModel, 'handlers'> {
  const { notices, unread, prefs, lens, visibility, loading, error, canOpen, at } = params;
  const urgentCount = notices.filter((n) => n.urgency === 'urgent' && n.readAt === null).length;
  const decisionCount = notices.filter((n) => isDecisionNotice(n) && n.readAt === null).length;
  const filtered =
    lens === 'unread'
      ? notices.filter((n) => n.readAt === null)
      : lens === 'urgent'
        ? notices.filter((n) => n.urgency === 'urgent' || n.urgency === 'action')
        : notices;
  const headerActions: ExpandedAction[] =
    visibility !== 'full'
      ? []
      : error
        ? [{ id: 'retry-inbox', label: 'Retry', tone: 'primary' }]
        : unread > 0
          ? [{ id: 'mark-all-read', label: `Mark all ${unread} read`, tone: 'primary' }]
          : [{ id: 'open-delivery', label: 'Delivery settings', tone: 'outline' }];
  return {
    headline: `${unread} unread`,
    headlineDelta: prefs ? quietWindowSummary(prefs) : undefined,
    statusPill: urgentCount > 0 ? `${urgentCount} urgent` : undefined,
    lens: {
      activeId: lens,
      chips: [
        { id: 'unread', label: `Unread (${unread})` },
        { id: 'all', label: `All (${notices.length})` },
        { id: 'urgent', label: `Needs you (${decisionCount})` },
      ],
    },
    headerActions,
    kpis: [
      { label: 'Unread notices', value: String(unread), delta: `${notices.length} total` },
      {
        label: 'Needs decision',
        value: String(decisionCount),
        delta: urgentCount > 0 ? `${urgentCount} urgent` : 'None urgent',
      },
      {
        label: 'Daily cap',
        value: prefs ? `${prefs.dailyCap}/day` : 'Default',
        delta: prefs ? clampStencilText(prefs.timezone, STENCIL_TEXT_BUDGETS.chip) : undefined,
      },
    ],
    rows: visibility === 'summary' ? [] : filtered.map((n) => noticeRow(n, at, canOpen)),
    loading,
    error: error ? 'Your notices could not be loaded right now. Try again in a moment.' : undefined,
    zeroLine:
      visibility === 'summary'
        ? `${unread} unread notices. Summary view hides notice details.`
        : lens === 'unread'
          ? 'All caught up. No unread notices right now.'
          : 'Nothing yet. When Phil finishes background work, it lands here.',
  };
}

export function buildApprovalsExpandedModel(params: {
  notices: readonly PhilNotice[];
  lens: ApprovalsLensId;
  visibility: 'full' | 'summary';
  loading: boolean;
  error: boolean;
  canOpen: boolean;
  at: Date;
}): Omit<ActionQueueModel, 'handlers'> {
  const { notices, lens, visibility, loading, error, canOpen, at } = params;
  const allDecisions = notices.filter(isDecisionNotice);
  const openDecisions = allDecisions.filter((n) => n.readAt === null);
  const urgentDecisions = openDecisions.filter((n) => n.urgency === 'urgent');
  const filtered =
    lens === 'open' ? openDecisions : lens === 'urgent' ? urgentDecisions : allDecisions;
  const headerActions: ExpandedAction[] =
    visibility !== 'full'
      ? []
      : error
        ? [{ id: 'retry-inbox', label: 'Retry', tone: 'primary' }]
        : [{ id: 'open-unread', label: 'All unread', tone: 'outline' }];
  return {
    headline: `${openDecisions.length} waiting`,
    statusPill: urgentDecisions.length > 0 ? `${urgentDecisions.length} urgent` : undefined,
    lens: {
      activeId: lens,
      chips: [
        { id: 'open', label: `Waiting (${openDecisions.length})` },
        { id: 'urgent', label: `Urgent (${urgentDecisions.length})` },
        { id: 'all', label: `All (${allDecisions.length})` },
      ],
    },
    headerActions,
    kpis: [
      { label: 'Waiting on you', value: String(openDecisions.length) },
      { label: 'Urgent', value: String(urgentDecisions.length) },
    ],
    rows: visibility === 'summary' ? [] : filtered.map((n) => noticeRow(n, at, canOpen)),
    loading,
    error: error ? 'Your notices could not be loaded right now. Try again in a moment.' : undefined,
    zeroLine:
      visibility === 'summary'
        ? `${openDecisions.length} items waiting on you. Summary view hides notice details.`
        : 'Nothing needs your decision right now.',
  };
}
