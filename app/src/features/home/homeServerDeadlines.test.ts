import { describe, expect, it } from 'vitest';
import { deriveEventDeadlines, deriveMemberTaskDeadlines } from './homeServerDeadlines';
import type { EventDeadlineRow, MemberTaskDeadlineRow } from './homeServerDeadlines';

/**
 * The server-deadline mappers turn raw member-task / event rows into DeadlineItems
 * with the same today-or-later rule as `deriveHomeDeadlines`. They are pure and
 * deterministic (injected clock), drop closed/cancelled rows, skip unusable dates,
 * and never read tier/payment signals.
 */

const NOW = new Date('2026-06-16T12:00:00Z');

describe('deriveMemberTaskDeadlines', () => {
  function task(partial: Partial<MemberTaskDeadlineRow> & { id: string }): MemberTaskDeadlineRow {
    return { title: 'Task', status: 'open', due_date: '2026-07-01T00:00:00Z', ...partial };
  }

  it('maps an open, dated, upcoming task to a deadline with no deep link', () => {
    const items = deriveMemberTaskDeadlines(
      [task({ id: 't1', title: 'File the report', due_date: '2026-07-01T00:00:00Z' })],
      { now: NOW },
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: 'member_task:t1',
      title: 'File the report',
      dueAt: '2026-07-01T00:00:00Z',
      targetTab: null,
    });
  });

  it('keeps a task due later today but drops a past-due one', () => {
    const items = deriveMemberTaskDeadlines(
      [
        task({ id: 'today', due_date: '2026-06-16T23:00:00Z' }),
        task({ id: 'past', due_date: '2020-01-01T00:00:00Z' }),
      ],
      { now: NOW },
    );
    expect(items.map((i) => i.id)).toEqual(['member_task:today']);
  });

  it('drops closed tasks and rows with no usable due date', () => {
    const items = deriveMemberTaskDeadlines(
      [
        task({ id: 'done', status: 'done' }),
        task({ id: 'cancelled', status: 'cancelled' }),
        task({ id: 'nodate', due_date: null }),
        task({ id: 'baddate', due_date: 'not-a-date' }),
      ],
      { now: NOW },
    );
    expect(items).toHaveLength(0);
  });

  it('sorts soonest due first and falls back on a blank title', () => {
    const items = deriveMemberTaskDeadlines(
      [
        task({ id: 'late', title: 'B', due_date: '2026-09-01T00:00:00Z' }),
        task({ id: 'soon', title: '  ', due_date: '2026-06-20T00:00:00Z' }),
      ],
      { now: NOW },
    );
    expect(items.map((i) => i.id)).toEqual(['member_task:soon', 'member_task:late']);
    expect(items[0].title).toBe('Assigned task');
  });

  it('empty input yields an empty list', () => {
    expect(deriveMemberTaskDeadlines([], { now: NOW })).toEqual([]);
  });
});

describe('deriveEventDeadlines', () => {
  function event(partial: Partial<EventDeadlineRow> & { id: string }): EventDeadlineRow {
    return { title: 'Event', event_date: '2026-07-01T00:00:00Z', ...partial };
  }

  it('maps an upcoming event to a deadline deep-linking to the events tab', () => {
    const items = deriveEventDeadlines(
      [event({ id: 'e1', title: 'Gala', event_date: '2026-07-01T00:00:00Z' })],
      { now: NOW },
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: 'event:e1',
      title: 'Gala',
      dueAt: '2026-07-01T00:00:00Z',
      targetTab: 'events',
    });
  });

  it('excludes past and cancelled events, and skips unusable dates', () => {
    const items = deriveEventDeadlines(
      [
        event({ id: 'past', event_date: '2020-01-01T00:00:00Z' }),
        event({ id: 'cancelled', status: 'cancelled' }),
        event({ id: 'nodate', event_date: null }),
      ],
      { now: NOW },
    );
    expect(items).toHaveLength(0);
  });

  it('keeps an event later today, sorts soonest first, falls back on a blank title', () => {
    const items = deriveEventDeadlines(
      [
        event({ id: 'late', title: 'Later', event_date: '2026-08-01T00:00:00Z' }),
        event({ id: 'today', title: '', event_date: '2026-06-16T20:00:00Z' }),
      ],
      { now: NOW },
    );
    expect(items.map((i) => i.id)).toEqual(['event:today', 'event:late']);
    expect(items[0].title).toBe('Upcoming event');
  });

  it('empty input yields an empty list', () => {
    expect(deriveEventDeadlines([], { now: NOW })).toEqual([]);
  });
});
