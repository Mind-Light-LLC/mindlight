import { describe, expect, it } from 'vitest';
import { buildClientNativeSlots, NATIVE_DISCOVERY_EVENT_SUMMARY } from './nativeSlotFallback';

describe('buildClientNativeSlots', () => {
  it('generates 16 thirty-minute slots per weekday from 9:00 AM to 4:30 PM America/Los_Angeles and skips weekends', () => {
    // Saturday Nov 14 2026 08:00 UTC (midnight PST) through Saturday Nov 21 2026 08:00 UTC
    const startIso = '2026-11-14T08:00:00.000Z';
    const endMs = Date.parse('2026-11-21T08:00:00.000Z');
    const slots = buildClientNativeSlots(startIso, endMs);

    // 5 weekdays * 16 slots = 80 slots; Saturday + Sunday produce zero slots
    expect(slots).toHaveLength(80);
    // First slot: Monday Nov 16 2026 at 9:00 AM PST = 17:00 UTC
    expect(slots[0]?.startTime).toBe('2026-11-16T17:00:00.000Z');
    // Last slot on Monday Nov 16 2026 at 4:30 PM PST = Tuesday 00:30 UTC
    expect(slots[15]?.startTime).toBe('2026-11-17T00:30:00.000Z');
  });

  it('adjusts cleanly across the US Pacific DST transition', () => {
    // Friday Oct 30 2026 (PDT, UTC-7) vs Monday Nov 2 2026 (PST, UTC-8)
    const friSlots = buildClientNativeSlots(
      '2026-10-30T07:00:00.000Z',
      Date.parse('2026-10-31T07:00:00.000Z'),
    );
    const monSlots = buildClientNativeSlots(
      '2026-11-02T08:00:00.000Z',
      Date.parse('2026-11-03T08:00:00.000Z'),
    );

    expect(friSlots).toHaveLength(16);
    expect(friSlots[0]?.startTime).toBe('2026-10-30T16:00:00.000Z'); // 9:00 AM PDT
    expect(monSlots).toHaveLength(16);
    expect(monSlots[0]?.startTime).toBe('2026-11-02T17:00:00.000Z'); // 9:00 AM PST
  });

  it('returns an empty list for invalid or inverted time windows', () => {
    expect(buildClientNativeSlots('not-a-date', Date.now())).toEqual([]);
    expect(
      buildClientNativeSlots('2026-11-16T18:00:00.000Z', Date.parse('2026-11-16T17:00:00.000Z')),
    ).toEqual([]);
    expect(NATIVE_DISCOVERY_EVENT_SUMMARY.durationMinutes).toBe(30);
  });
});
