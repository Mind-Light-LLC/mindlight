import { describe, it, expect } from 'vitest';
import type { DonorInteractionRow, DonorTaskRow } from '@api';
import {
  activityCounts,
  buildActivityEntries,
  dueLabel,
  filterActivity,
  isOverdue,
  relativeTime,
} from './donorActivityModel';

const NOW = new Date('2026-08-05T12:00:00.000Z').getTime();
const daysAgo = (n: number): string => new Date(NOW - n * 86_400_000).toISOString();
const inDays = (n: number): string => new Date(NOW + n * 86_400_000).toISOString();

const interaction = (over: Partial<DonorInteractionRow>): DonorInteractionRow => ({
  id: 'i1',
  nonprofit_id: 'np',
  donor_key: 'maria@x.org',
  crm_contact_id: null,
  donor_email: null,
  kind: 'note',
  occurred_at: daysAgo(2),
  subject: null,
  body: null,
  created_by: null,
  created_at: daysAgo(2),
  updated_at: daysAgo(2),
  ...over,
});

const task = (over: Partial<DonorTaskRow>): DonorTaskRow => ({
  id: 't1',
  nonprofit_id: 'np',
  assigner_profile_id: 'u1',
  assignee_profile_id: 'u1',
  title: 'Call about the gala',
  body: null,
  status: 'open',
  source: 'donor_followup',
  due_date: inDays(2),
  priority: 'medium',
  completed_at: null,
  created_at: daysAgo(1),
  updated_at: daysAgo(1),
  donor_key: 'maria@x.org',
  donor_label: 'Maria Reyes',
  ...over,
});

const donations = [
  {
    id: 1,
    donor_email: 'Maria@X.org',
    amount: '250',
    received_date: daysAgo(10),
    created_at: daysAgo(1),
    campaign: 'Spring Appeal',
  },
  { id: 2, donor_email: 'maria@x.org', amount: '100', received_date: daysAgo(400) },
  { id: 3, donor_email: 'someone-else@x.org', amount: '999', received_date: daysAgo(3) },
  { id: 4, donor_email: 'maria@x.org', amount: '75', received_date: null, created_at: null },
];

describe('buildActivityEntries', () => {
  it('merges gifts, interactions and tasks into one newest-first stream', () => {
    const entries = buildActivityEntries({
      donorKey: 'maria@x.org',
      donations,
      interactions: [interaction({ id: 'i1', subject: 'Coffee downtown', kind: 'meeting' })],
      tasks: [task({})],
      now: NOW,
    });
    expect(entries.map((e) => e.kind)).toEqual(['task', 'meeting', 'gift', 'gift']);
    expect(entries.map((e) => e.id)).toEqual(['task:t1', 'interaction:i1', 'gift:1', 'gift:2']);
  });

  it('uses received_date, not the row insert date, for a gift', () => {
    const entries = buildActivityEntries({ donorKey: 'maria@x.org', donations, now: NOW });
    expect(entries[0].at).toBe(daysAgo(10));
    expect(entries[0].title).toBe('Gift of $250');
    expect(entries[0].amount).toBe(250);
  });

  it('excludes other donors and gifts with no date at all', () => {
    const entries = buildActivityEntries({ donorKey: 'maria@x.org', donations, now: NOW });
    expect(entries).toHaveLength(2);
    expect(entries.some((e) => e.id === 'gift:3')).toBe(false);
    expect(entries.some((e) => e.id === 'gift:4')).toBe(false);
  });

  it('never invents an interaction from a gift row', () => {
    const entries = buildActivityEntries({ donorKey: 'maria@x.org', donations, now: NOW });
    expect(entries.every((e) => e.kind === 'gift')).toBe(true);
  });

  it('returns an empty stream for an unidentifiable donor', () => {
    expect(buildActivityEntries({ donorKey: '', donations, now: NOW })).toEqual([]);
  });

  it('titles an interaction by its subject and falls back to the kind label', () => {
    const entries = buildActivityEntries({
      donorKey: 'maria@x.org',
      interactions: [
        interaction({ id: 'a', subject: 'Left a voicemail', body: 'Will try again Friday' }),
        interaction({ id: 'b', kind: 'call', occurred_at: daysAgo(5) }),
      ],
      now: NOW,
    });
    expect(entries[0].title).toBe('Left a voicemail');
    expect(entries[0].detail).toBe('Will try again Friday');
    expect(entries[1].title).toBe('Call');
    expect(entries[1].detail).toBe('Call logged');
  });

  it('places an open task at its deadline and a completed one at its completion', () => {
    const entries = buildActivityEntries({
      donorKey: 'maria@x.org',
      tasks: [task({ id: 'open' }), task({ id: 'done', completed_at: daysAgo(3), status: 'done' })],
      now: NOW,
    });
    const open = entries.find((e) => e.id === 'task:open');
    const done = entries.find((e) => e.id === 'task:done');
    expect(open?.at).toBe(inDays(2));
    expect(open?.detail).toBe('Due in 2 days');
    expect(done?.at).toBe(daysAgo(3));
    expect(done?.detail).toBe('Follow-up completed 3 days ago');
  });
});

describe('filterActivity / activityCounts', () => {
  const entries = buildActivityEntries({
    donorKey: 'maria@x.org',
    donations,
    interactions: [interaction({ id: 'i1' }), interaction({ id: 'i2', kind: 'letter' })],
    tasks: [task({})],
    now: NOW,
  });

  it('groups every interaction kind under notes', () => {
    expect(filterActivity(entries, 'notes').map((e) => e.id)).toEqual([
      'interaction:i1',
      'interaction:i2',
    ]);
  });

  it('filters gifts and tasks, and passes everything through on all', () => {
    expect(filterActivity(entries, 'gifts')).toHaveLength(2);
    expect(filterActivity(entries, 'tasks')).toHaveLength(1);
    expect(filterActivity(entries, 'all')).toBe(entries);
  });

  it('counts each chip', () => {
    expect(activityCounts(entries)).toEqual({ all: 5, gifts: 2, notes: 2, tasks: 1 });
  });
});

describe('relativeTime', () => {
  it('reads both directions', () => {
    expect(relativeTime(daysAgo(0), NOW)).toBe('today');
    expect(relativeTime(daysAgo(1), NOW)).toBe('yesterday');
    expect(relativeTime(inDays(1), NOW)).toBe('tomorrow');
    expect(relativeTime(daysAgo(10), NOW)).toBe('10 days ago');
    expect(relativeTime(inDays(10), NOW)).toBe('in 10 days');
    expect(relativeTime(daysAgo(60), NOW)).toBe('2 months ago');
    expect(relativeTime(inDays(400), NOW)).toBe('in 1 year');
  });

  it('returns an empty string rather than guessing on missing input', () => {
    expect(relativeTime(null, NOW)).toBe('');
    expect(relativeTime('not a date', NOW)).toBe('');
  });
});

describe('dueLabel / isOverdue', () => {
  it('states the exact distance in both directions', () => {
    expect(dueLabel(inDays(0), NOW)).toBe('Due today');
    expect(dueLabel(daysAgo(1), NOW)).toBe('Overdue by 1 day');
    expect(dueLabel(daysAgo(3), NOW)).toBe('Overdue by 3 days');
    expect(dueLabel(inDays(2), NOW)).toBe('Due in 2 days');
  });

  it('says so plainly when there is no deadline', () => {
    expect(dueLabel(null, NOW)).toBe('No due date');
    expect(isOverdue(null, NOW)).toBe(false);
  });

  it('is not overdue on the due day itself', () => {
    expect(isOverdue(inDays(0), NOW)).toBe(false);
    expect(isOverdue(daysAgo(1), NOW)).toBe(true);
  });
});
