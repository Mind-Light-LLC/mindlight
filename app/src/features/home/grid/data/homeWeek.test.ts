import { describe, expect, it } from 'vitest';
import type { NonprofitMemberTaskRow, PledgeWithInstallments } from '@api';
import { buildHomeWeek, dayOf, weekWindow } from './homeWeek';

/** Local noon, so every assertion holds in any time zone. */
const NOW = new Date(2026, 10, 10, 12, 0);

const task = (id: string, status: string, due_date: string | null) =>
  ({ id, status, due_date, title: `Task ${id}` }) as NonprofitMemberTaskRow;

type Part = [id: string, due_date: string, amount: number, received_amount: number, status?: string];
const pledge = (status: string, parts: Part[]) =>
  ({
    status,
    installments: parts.map(([id, due_date, amount, received_amount, partStatus]) => {
      return { id, due_date, amount, received_amount, status: partStatus ?? 'scheduled' };
    }),
  }) as unknown as PledgeWithInstallments;

describe('weekWindow and dayOf', () => {
  it('runs from today through the sixth day after it, across a month end', () => {
    expect(weekWindow(NOW)).toEqual({ from: '2026-11-10', to: '2026-11-16' });
    expect(weekWindow(new Date(2026, 10, 28, 9))).toEqual({ from: '2026-11-28', to: '2026-12-04' });
  });

  it('keeps a bare date as its day, reads a timestamp in local time, and skips the rest', () => {
    expect(dayOf('2026-11-12')).toBe('2026-11-12');
    expect(dayOf(new Date(2026, 10, 12, 21, 30).toISOString())).toBe('2026-11-12');
    expect(dayOf(new Date(2026, 10, 13, 0, 15).toISOString())).toBe('2026-11-13');
    for (const value of [null, undefined, '', '   ', 'soon', 42]) expect(dayOf(value)).toBeNull();
  });
});

describe('buildHomeWeek', () => {
  const opportunity = (title: string | null, deadline: string | null, funder_name?: string) => ({
    title,
    deadline,
    funder_name,
  });
  const applications = [
    {
      id: 'a1',
      status: 'in_progress',
      reminder_date: '2026-11-12',
      grant_opportunity: opportunity('City Youth Fund', '2026-11-20'),
    },
    { id: 'a2', status: 'saved', grant_opportunity: opportunity(null, '2026-11-14', 'Arroyo Fund') },
    { id: 'a3', status: 'submitted', reminder_date: '2026-11-11' },
    { id: 'a4', status: 'in_progress', grant_opportunity: opportunity('Late', '2026-11-09') },
    { id: 'a5', status: 'in_progress', grant_opportunity: opportunity('Far', '2026-11-30') },
    { status: 'in_progress', reminder_date: '2026-11-12' },
    'not a row',
  ];
  const bills = [
    { id: 'b1', status: 'pending', due_date: '2026-11-13', amount: 4200, vendors: { name: 'Pacific' } },
    { id: 'b2', status: 'paid', due_date: '2026-11-13', amount: 90 },
    { id: 'b3', status: 'draft', due_date: '2026-11-15', amount: null, description: 'Canva' },
  ];
  const pledges = [
    pledge('active', [
      ['i1', '2026-11-13', 500, 200],
      ['i2', '2026-11-14', 500, 500],
      ['i3', '2026-11-15', 500, 0, 'written_off'],
    ]),
    pledge('cancelled', [['i4', '2026-11-12', 100, 0]]),
  ];
  const events = [
    { id: 'e1', title: 'Board meeting', event_date: new Date(2026, 10, 12, 19).toISOString() },
    { id: 'e2', title: 'Gala', status: 'cancelled', event_date: '2026-11-12' },
  ];
  const tasks = [task('t1', 'open', '2026-11-10'), task('t2', 'done', '2026-11-11'), task('t3', 'open', null)];

  it('lists what is still owed this week from every page, nearest first', () => {
    const week = buildHomeWeek({ applications, bills, pledges, events, tasks }, NOW);
    expect([week.from, week.to]).toEqual(['2026-11-10', '2026-11-16']);
    expect(week.items.map((dated) => [dated.id, dated.title, dated.day, dated.amount])).toEqual([
      ['task:t1', 'Task t1', '2026-11-10', null],
      ['event:e1', 'Board meeting', '2026-11-12', null],
      // Its own reminder date wins over the funder's later deadline.
      ['grant:a1', 'City Youth Fund', '2026-11-12', null],
      ['bill:b1', 'Pacific', '2026-11-13', 4200],
      ['pledge:i1', 'Pledge payment', '2026-11-13', 300],
      ['grant:a2', 'Arroyo Fund', '2026-11-14', null],
      // No amount on record stays none, never a zero.
      ['bill:b3', 'Canva', '2026-11-15', null],
    ]);
    expect(week.items.map((dated) => dated.kind)).toEqual(
      ['task', 'event', 'grant', 'bill', 'pledge', 'grant', 'bill'],
    );
  });

  it('is an empty list when nothing falls in the week', () => {
    const none = { applications: [], bills: [], pledges: [], events: [], tasks: [] };
    expect(buildHomeWeek(none, NOW)).toEqual({ from: '2026-11-10', to: '2026-11-16', items: [] });
  });
});
