import { describe, expect, it } from 'vitest';
import {
  buildWeekStrip,
  makeStencilNumber,
  makeStencilStatus,
  type StakeholderStencilPayload,
} from './stakeholderStencilModels';

describe('stakeholderStencilModels', () => {
  it('builds StencilNumber and StencilStatus cleanly without undefined clutter', () => {
    expect(makeStencilNumber('$42K')).toEqual({ display: '$42K' });
    expect(makeStencilNumber('0', 'pending', true)).toEqual({
      display: '0',
      unit: 'pending',
      zero: true,
    });
    expect(makeStencilStatus('Verified', 'ok')).toEqual({ label: 'Verified', tone: 'ok' });
  });

  it('builds a deterministic 7-day UTC week strip and counts matching dated items', () => {
    const week = buildWeekStrip('2026-12-08T12:00:00Z', [
      { date: '2026-12-08' },
      { date: '2026-12-08T18:00:00Z' },
      { date: '2026-12-10' },
    ]);
    expect(week).toHaveLength(7);
    expect(week[0]).toEqual({
      date: '2026-12-08',
      weekday: 'Tue',
      day: 8,
      count: 2,
      today: true,
    });
    expect(week[2]).toEqual({
      date: '2026-12-10',
      weekday: 'Thu',
      day: 10,
      count: 1,
    });
    expect(week[6]?.today).toBeUndefined();
  });

  it('type-checks all 10 discriminated StakeholderStencilPayload shapes', () => {
    const samples: StakeholderStencilPayload[] = [
      { kind: 'figure', value: makeStencilNumber('100%'), line: 'Zero PII' },
      { kind: 'actions', total: 1, unit: 'waiting', items: [], zeroLine: 'None' },
      { kind: 'feed', entries: [], span: 'this week', zeroLine: 'No entries' },
      { kind: 'pipeline', stages: [], line: '0 stages', zeroLine: 'Empty' },
      { kind: 'calendar', week: [], entries: [], zeroLine: 'Clear' },
      {
        kind: 'chart',
        headline: makeStencilNumber('84%'),
        plot: { variant: 'spark', points: [70, 75, 84] },
        plotLabel: 'Trend',
        zeroLine: 'No trend',
      },
      { kind: 'checklist', done: 2, total: 3, items: [], zeroLine: 'None' },
      { kind: 'roster', total: 4, unit: 'partners', members: [], byStatus: [], zeroLine: 'None' },
      { kind: 'goal', value: makeStencilNumber('$50K'), target: 'of $100K', pct: 50 },
      { kind: 'setup', title: 'Setup', message: 'Connect', startLabel: 'Start' },
    ];
    expect(samples.map((s) => s.kind)).toHaveLength(10);
  });
});
