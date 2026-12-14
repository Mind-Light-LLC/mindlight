import { describe, expect, it } from 'vitest';
import { PHIL_NOTIFY_PREFS_DEFAULTS, type PhilNotice } from '@api';
import {
  buildApprovalsClosedModel,
  buildApprovalsExpandedModel,
  buildUnreadClosedModel,
  buildUnreadExpandedModel,
  isDecisionNotice,
} from './inboxCardModels';

const AT = new Date('2026-10-19T12:00:00Z');

const makeNotice = (over: Partial<PhilNotice> = {}): PhilNotice => ({
  id: 'n1',
  sourceKind: 'task_run',
  title: 'Gifts matched',
  body: 'Three gifts matched.',
  urgency: 'action',
  linkPath: '/dashboard?task=t-1',
  readAt: null,
  createdAt: '2026-10-19T11:55:00Z',
  sms: null,
  email: null,
  ...over,
});

describe('inboxCardModels', () => {
  it('identifies decision notices and builds closed models respecting summary visibility', () => {
    const notices = [
      makeNotice({ id: 'a', urgency: 'urgent' }),
      makeNotice({ id: 'b', urgency: 'info', sourceKind: 'system' }),
    ];
    expect(isDecisionNotice(notices[0])).toBe(true);
    expect(isDecisionNotice(notices[1])).toBe(false);

    const fullUnread = buildUnreadClosedModel(notices, 2, 'full', AT);
    expect(fullUnread.items).toHaveLength(2);
    const summaryUnread = buildUnreadClosedModel(notices, 2, 'summary', AT);
    expect(summaryUnread.items).toEqual([]);

    const approvals = buildApprovalsClosedModel(notices, 'full', AT);
    expect(approvals.total).toBe(1);
    expect(approvals.items[0].id).toBe('a');
  });

  it('builds expanded unread and approvals models with lens filtering and summary redaction', () => {
    const notices = [
      makeNotice({ id: 'u1', urgency: 'urgent', readAt: null }),
      makeNotice({ id: 'r1', urgency: 'info', readAt: '2026-10-19T10:00:00Z' }),
    ];
    const unreadModel = buildUnreadExpandedModel({
      notices,
      unread: 1,
      prefs: { ...PHIL_NOTIFY_PREFS_DEFAULTS },
      lens: 'unread',
      visibility: 'full',
      loading: false,
      error: false,
      canOpen: true,
      at: AT,
    });
    expect(unreadModel.rows).toHaveLength(1);
    expect(unreadModel.headerActions).toHaveLength(1);

    const summaryApprovals = buildApprovalsExpandedModel({
      notices,
      lens: 'open',
      visibility: 'summary',
      loading: false,
      error: false,
      canOpen: false,
      at: AT,
    });
    expect(summaryApprovals.rows).toEqual([]);
    expect(summaryApprovals.zeroLine).toMatch(/Summary view/);
  });
});
