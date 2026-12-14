import { describe, expect, it } from 'vitest';
import {
  ACTIONS_SAMPLE,
  CALENDAR_SAMPLE,
  FEED_SAMPLE,
  ROSTER_SAMPLE,
} from './stencilGalleryListSamples';

describe('stencilGalleryListSamples', () => {
  it('provides complete gallery metadata on all four list samples', () => {
    for (const sample of [ACTIONS_SAMPLE, FEED_SAMPLE, ROSTER_SAMPLE, CALENDAR_SAMPLE]) {
      expect(sample.title.length).toBeGreaterThan(0);
      expect(sample.purpose.length).toBeGreaterThan(0);
      expect(sample.page.length).toBeGreaterThan(0);
      expect(sample.icon).toBeTruthy();
    }
  });

  it('defines ACTIONS_SAMPLE ready items with mixed tones/icons and zero state', () => {
    const { ready, zero } = ACTIONS_SAMPLE;
    expect(ready.total).toBe(5);
    expect(ready.items).toHaveLength(5);
    expect(ready.items.length).toBeLessThanOrEqual(ready.total);
    expect(new Set(ready.items.map((item) => item.id)).size).toBe(5);

    const tones = new Set(
      ready.items.map((item) => item.status?.tone).filter((t) => t !== undefined),
    );
    expect(tones).toEqual(new Set(['warn', 'danger', 'ok']));
    expect(ready.items.some((item) => item.status === undefined)).toBe(true);
    expect(ready.items.some((item) => item.icon === undefined)).toBe(true);
    expect(ready.unit.length).toBeGreaterThan(0);
    expect(ready.zeroLine.length).toBeGreaterThan(0);
    expect(ready.action?.label.length).toBeGreaterThan(0);

    expect(zero.total).toBe(0);
    expect(zero.items).toEqual([]);
    expect(zero.unit).toBe(ready.unit);
    expect(zero.zeroLine).toBe(ready.zeroLine);
  });

  it('defines FEED_SAMPLE entries newest-first with valid ISO timestamps', () => {
    const { ready, zero } = FEED_SAMPLE;
    expect(ready.entries).toHaveLength(5);
    expect(new Set(ready.entries.map((entry) => entry.id)).size).toBe(5);
    expect(ready.span.length).toBeGreaterThan(0);

    for (let i = 0; i < ready.entries.length; i += 1) {
      const entry = ready.entries[i];
      const ts = Date.parse(entry.at);
      expect(Number.isFinite(ts)).toBe(true);
      expect(entry.when.length).toBeGreaterThan(0);
      if (i > 0) {
        expect(Date.parse(ready.entries[i - 1].at)).toBeGreaterThanOrEqual(ts);
      }
    }

    expect(zero.entries).toEqual([]);
    expect(zero.span).toBe(ready.span);
    expect(zero.zeroLine).toBe(ready.zeroLine);
  });

  it('defines ROSTER_SAMPLE members, organization kind, and matching status counts', () => {
    const { ready, zero } = ROSTER_SAMPLE;
    expect(ready.total).toBe(24);
    expect(ready.members).toHaveLength(5);
    expect(new Set(ready.members.map((m) => m.id)).size).toBe(5);
    expect(
      ready.members.some((m) => m.kind === 'organization' && m.title === 'Northside Church'),
    ).toBe(true);
    expect(ready.members.some((m) => m.kind === undefined)).toBe(true);

    const tones = new Set(ready.members.map((m) => m.status.tone));
    expect(tones).toEqual(new Set(['ok', 'warn', 'quiet']));
    const statusSum = ready.byStatus.reduce((acc, s) => acc + s.count, 0);
    expect(statusSum).toBe(ready.total);

    expect(zero.total).toBe(0);
    expect(zero.members).toEqual([]);
    expect(zero.byStatus).toEqual([]);
    expect(zero.unit).toBe(ready.unit);
    expect(zero.zeroLine).toBe(ready.zeroLine);
  });

  it('defines CALENDAR_SAMPLE with a seven-day week matching entry counts', () => {
    const { ready, zero } = CALENDAR_SAMPLE;
    expect(ready.week).toHaveLength(7);
    expect(ready.week.map((d) => d.weekday)).toEqual([
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun',
    ]);
    expect(ready.week.map((d) => d.day)).toEqual([7, 8, 9, 10, 11, 12, 13]);
    expect(ready.week.filter((d) => d.today)).toHaveLength(1);
    expect(ready.week[0]?.date).toBe('2026-12-07');
    expect(ready.week[0]?.today).toBe(true);

    expect(ready.entries).toHaveLength(5);
    expect(new Set(ready.entries.map((e) => e.id)).size).toBe(5);
    for (let i = 0; i < ready.entries.length; i += 1) {
      expect(ready.entries[i].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      if (i > 0) {
        expect(ready.entries[i - 1].date <= ready.entries[i].date).toBe(true);
      }
    }

    for (const day of ready.week) {
      expect(day.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const matching = ready.entries.filter((entry) => entry.date === day.date).length;
      expect(day.count).toBe(matching);
    }

    expect(zero.week).toHaveLength(7);
    expect(zero.week.map((d) => [d.date, d.weekday, d.day, d.today])).toEqual(
      ready.week.map((d) => [d.date, d.weekday, d.day, d.today]),
    );
    for (const day of zero.week) {
      expect(day.count).toBe(0);
    }
    expect(zero.entries).toEqual([]);
    expect(zero.zeroLine).toBe(ready.zeroLine);
  });
});
