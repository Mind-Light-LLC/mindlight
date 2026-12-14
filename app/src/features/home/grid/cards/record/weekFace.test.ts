import { describe, expect, it } from 'vitest';
import type { HomeDatedItem } from '../../data/homeWeek';
import { homePageFixture } from '../../data/homePageFixture';
import { weekFace } from './weekFace';

const NOW = new Date(2026, 10, 10, 12, 0);

const ITEMS: HomeDatedItem[] = [
  { id: 'task:t1', kind: 'task', title: 'Approve Narika budget', day: '2026-11-10', amount: null },
  { id: 'grant:g1', kind: 'grant', title: 'City Youth Fund', day: '2026-11-11', amount: null },
  { id: 'bill:b1', kind: 'bill', title: 'Pacific Printing', day: '2026-11-13', amount: 4200 },
  { id: 'pledge:p1', kind: 'pledge', title: 'Pledge payment', day: '2026-11-13', amount: 250.5 },
];

describe('weekFace', () => {
  it('reports loading and single or multi-source failures without drawing an empty week', () => {
    const loading = homePageFixture(
      { reads: { ...homePageFixture().reads, bills: { state: 'loading', error: null } } },
      NOW,
    );
    expect(weekFace(loading, 2)).toEqual({ state: 'loading' });

    const oneFailed = homePageFixture(
      { reads: { ...homePageFixture().reads, grants: { state: 'failed', error: 'err' } } },
      NOW,
    );
    expect(weekFace(oneFailed, 2)).toEqual({
      state: 'failed',
      sentence: 'Could not load grants for this week.',
    });

    const twoFailed = homePageFixture(
      {
        reads: {
          ...homePageFixture().reads,
          bills: { state: 'failed', error: 'err' },
          pledges: { state: 'failed', error: 'err' },
        },
      },
      NOW,
    );
    expect(weekFace(twoFailed, 2)).toEqual({
      state: 'failed',
      sentence: "Could not load all of this week's dates.",
    });
  });

  it('is empty when all five reads succeeded and nothing falls in the seven-day window', () => {
    expect(weekFace(homePageFixture({}, NOW), 2)).toEqual({
      state: 'empty',
      sentence:
        'Grant deadlines, unpaid bills, pledge payments, events, and tasks given to you show up here.',
    });
  });

  it('marks items due today, builds the seven-day strip, and grows from 2x1 to 4x1', () => {
    const data = homePageFixture(
      { week: { from: '2026-11-10', to: '2026-11-16', items: ITEMS } },
      NOW,
    );

    const twoCol = weekFace(data, 2);
    expect(twoCol.state).toBe('ready');
    if (twoCol.state !== 'ready') return;
    expect(twoCol.figure).toEqual({ value: 4, unit: 'due this week' });
    expect(twoCol.needsPerson).toBe(true);
    expect(twoCol.line).toBe('1 due today · Approve Narika budget');
    expect(twoCol.rows).toHaveLength(2);
    expect(twoCol.allRows).toHaveLength(4);
    expect(twoCol.hiddenCount).toBe(2);
    expect(twoCol.days.map((d) => [d.day, d.count, d.isToday])).toEqual([
      ['2026-11-10', 1, true],
      ['2026-11-11', 1, false],
      ['2026-11-12', 0, false],
      ['2026-11-13', 2, false],
      ['2026-11-14', 0, false],
      ['2026-11-15', 0, false],
      ['2026-11-16', 0, false],
    ]);

    const fourCol = weekFace(data, 4);
    if (fourCol.state !== 'ready') return;
    expect(fourCol.rows).toHaveLength(3);
    expect(fourCol.hiddenCount).toBe(1);
    expect(fourCol.rows[2].meta).toBe('Fri · $4,200');
    expect(fourCol.byDay).toHaveLength(3);
    expect(fourCol.byDay[2].items[1].meta).toBe('Fri · $250.50');
    expect(fourCol.note).toBe('Payroll dates are not recorded yet.');
  });

  it('does not mark needsPerson when the nearest item is after today', () => {
    const later = homePageFixture(
      { week: { from: '2026-11-10', to: '2026-11-16', items: ITEMS.slice(1) } },
      NOW,
    );
    const face = weekFace(later, 2);
    expect(face).toMatchObject({
      state: 'ready',
      needsPerson: false,
      line: 'Next due tomorrow · City Youth Fund',
    });
  });
});
