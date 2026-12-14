import { describe, expect, it, vi } from 'vitest';
import {
  clearZoneFormatterCacheForTests,
  detectVisitorTimeZone,
  formatSlotInZone,
  groupSlotsByDay,
  PAGE_DAYS,
  schedulerPage,
} from './schedulerTime';

describe('schedulerTime', () => {
  it('detects the visitor timezone and falls back to America/Los_Angeles when Intl throws', () => {
    const detected = detectVisitorTimeZone();
    expect(detected.timeZone.length).toBeGreaterThan(0);
    expect(detected.shortLabel.length).toBeGreaterThan(0);

    const spy = vi
      .spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions')
      .mockImplementation(() => {
        throw new Error('Intl unavailable');
      });
    const fallback = detectVisitorTimeZone();
    expect(fallback.timeZone).toBe('America/Los_Angeles');
    spy.mockRestore();
  });

  it('formats an ISO instant into zoned dateKey and readable labels', () => {
    const formatted = formatSlotInZone('2026-11-17T18:00:00.000Z', 'America/Los_Angeles');
    expect(formatted.dateKey).toBe('2026-11-17');
    expect(formatted.weekdayShort).toBe('Tue');
    expect(formatted.monthDayLabel).toBe('Nov 17');
    expect(formatted.timeLabel).toBe('10:00 AM');
  });

  it('groups slots onto local calendar days in order', () => {
    const groups = groupSlotsByDay(
      [
        {
          startTime: '2026-11-17T18:00:00.000Z',
          schedulingUrl: 'https://calendly.com/dishant-mindlight/30min',
        },
        {
          startTime: '2026-11-17T18:30:00.000Z',
          schedulingUrl: 'https://calendly.com/dishant-mindlight/30min',
        },
        {
          startTime: '2026-11-18T18:00:00.000Z',
          schedulingUrl: 'https://calendly.com/dishant-mindlight/30min',
        },
      ],
      'America/Los_Angeles',
    );

    expect(groups).toHaveLength(2);
    expect(groups[0]?.dateKey).toBe('2026-11-17');
    expect(groups[0]?.slots.map((s) => s.timeLabel)).toEqual(['10:00 AM', '10:30 AM']);
    expect(groups[1]?.dateKey).toBe('2026-11-18');
    expect(groups[1]?.slots).toHaveLength(1);
  });

  it('computes 7-day pages anchored at lead time for page 0 and local midnight for later pages', () => {
    const nowMs = Date.parse('2026-11-16T17:00:00.000Z'); // Mon Nov 16, 9:00 AM PST
    const page0 = schedulerPage(nowMs, 'America/Los_Angeles', 0);
    expect(PAGE_DAYS).toBe(7);
    expect(page0.startIso).toBe('2026-11-16T17:02:00.000Z');
    expect(page0.lastDateKey).toBe('2026-11-22');
    expect(page0.label).toBe('Nov 16 - Nov 22');

    const page1 = schedulerPage(nowMs, 'America/Los_Angeles', 7);
    // Midnight Nov 23 PST = 08:00 UTC
    expect(page1.startIso).toBe('2026-11-23T08:00:00.000Z');
    expect(page1.lastDateKey).toBe('2026-11-29');
    expect(page1.label).toBe('Nov 23 - Nov 29');
  });

  it('reuses cached Intl.DateTimeFormat instances instead of calling Date.prototype.toLocaleString per slot', () => {
    clearZoneFormatterCacheForTests();
    const toLocaleSpy = vi.spyOn(Date.prototype, 'toLocaleString');
    const baseMs = Date.parse('2026-11-16T17:00:00.000Z');
    const eightySlots = Array.from({ length: 80 }, (_, idx) => ({
      startTime: new Date(baseMs + idx * 30 * 60_000).toISOString(),
      schedulingUrl: 'https://calendly.com/dishant-mindlight/30min',
    }));

    const groups = groupSlotsByDay(eightySlots, 'America/Los_Angeles');
    expect(groups.length).toBeGreaterThan(0);
    expect(toLocaleSpy).not.toHaveBeenCalled();
    toLocaleSpy.mockRestore();
  });
});
