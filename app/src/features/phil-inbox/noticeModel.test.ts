import { describe, expect, it } from 'vitest';
import type { PhilNotice } from '@api';
import {
  alertHeadline,
  deliveryLine,
  newestArrival,
  noticeLinkPath,
  openLabel,
  relativeTime,
  unreadCount,
} from './noticeModel';

const notice = (over: Partial<PhilNotice> = {}): PhilNotice => ({
  id: 'n1',
  sourceKind: 'task_run',
  title: 'Gifts matched',
  body: null,
  urgency: 'info',
  linkPath: '/dashboard',
  readAt: null,
  createdAt: '2026-10-19T12:00:00Z',
  sms: null,
  email: null,
  ...over,
});

describe('unreadCount', () => {
  it('counts only notices with no read_at', () => {
    expect(unreadCount([notice(), notice({ id: 'n2', readAt: '2026-10-19T13:00:00Z' })])).toBe(1);
  });
});

describe('relativeTime', () => {
  const now = new Date('2026-10-19T12:00:00Z');
  it.each([
    ['2026-10-19T11:59:30Z', 'just now'],
    ['2026-10-19T11:55:00Z', '5 min ago'],
    ['2026-10-19T09:00:00Z', '3 h ago'],
    ['2026-10-18T10:00:00Z', 'yesterday'],
  ])('%s reads as %s', (iso, expected) => {
    expect(relativeTime(iso, now)).toBe(expected);
  });

  it('falls back to a short date after two days', () => {
    expect(relativeTime('2026-10-12T12:00:00Z', now)).toBe('Oct 12');
  });

  it('says nothing for a timestamp it cannot read', () => {
    expect(relativeTime('not a date', now)).toBe('');
  });
});

describe('deliveryLine', () => {
  it('names only channels that were actually sent', () => {
    expect(
      deliveryLine(
        notice({ sms: { status: 'sent', at: null }, email: { status: 'sent', at: null } }),
      ),
    ).toBe('Also sent by text and email');
    expect(deliveryLine(notice({ sms: { status: 'skipped_quiet_hours', at: null } }))).toBeNull();
    expect(deliveryLine(notice({ email: { status: 'sent', at: null } }))).toBe(
      'Also sent by email',
    );
  });
});

describe('noticeLinkPath and openLabel', () => {
  it('follows in-app paths only', () => {
    expect(noticeLinkPath(notice({ linkPath: '/dashboard?tab=home' }))).toBe('/dashboard?tab=home');
    expect(noticeLinkPath(notice({ linkPath: null }))).toBeNull();
    expect(noticeLinkPath(notice({ linkPath: '//evil.example/x' }))).toBeNull();
    expect(noticeLinkPath(notice({ linkPath: 'https://evil.example' }))).toBeNull();
    expect(noticeLinkPath(notice({ linkPath: '/\\evil.example' }))).toBeNull();
  });

  it('names a task link "Open task" and any other page "Open"', () => {
    expect(openLabel(notice({ linkPath: '/dashboard?task=t-1' }))).toBe('Open task');
    expect(openLabel(notice({ linkPath: '/dashboard?tab=home&task=t-1' }))).toBe('Open task');
    expect(openLabel(notice({ linkPath: '/dashboard?tab=home' }))).toBe('Open');
  });
});

describe('alertHeadline', () => {
  it('says what kind of notice arrived', () => {
    expect(alertHeadline(notice({ sourceKind: 'task_run' }))).toBe('Phil finished a task');
    expect(alertHeadline(notice({ sourceKind: 'work_item' }))).toBe('Phil needs you');
    expect(alertHeadline(notice({ sourceKind: 'system' }))).toBe('From Phil');
  });
});

describe('newestArrival', () => {
  it('picks the newest unread notice not seen before', () => {
    const notices = [
      notice({ id: 'old', createdAt: '2026-10-19T11:00:00Z' }),
      notice({ id: 'a', createdAt: '2026-10-19T12:00:00Z' }),
      notice({ id: 'b', createdAt: '2026-10-19T12:05:00Z' }),
      notice({ id: 'read', createdAt: '2026-10-19T12:10:00Z', readAt: '2026-10-19T12:11:00Z' }),
    ];
    expect(newestArrival(notices, new Set(['old']))?.id).toBe('b');
    expect(newestArrival(notices, new Set(['old', 'a', 'b']))).toBeNull();
  });
});
