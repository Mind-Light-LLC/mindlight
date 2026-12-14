import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CalendlyAvailabilityResponse } from '@api';

interface AvailabilityParams {
  calendlyUrl: string;
  startTime?: string;
  days?: number;
}

const getAvailabilityMock =
  vi.fn<(params: AvailabilityParams) => Promise<CalendlyAvailabilityResponse>>();

vi.mock('@api/domains/scheduling', () => ({
  schedulingApi: {
    getAvailability: (params: AvailabilityParams) => getAvailabilityMock(params),
  },
}));

import {
  AVAILABILITY_CACHE_TTL_MS,
  clearScheduleAvailabilityCache,
  invalidateScheduleAvailability,
  loadHydratedSchedulePage,
  prefetchScheduleAvailability,
  readCachedSchedulePage,
} from './schedulerAvailabilityCache';

const CALENDLY_URL = 'https://calendly.com/dishant-mindlight/30min';
const TIME_ZONE = 'America/Los_Angeles';
const NOW_MS = Date.parse('2026-11-25T20:00:00.000Z'); // Wed Nov 25, 12:00 PM PST

describe('schedulerAvailabilityCache', () => {
  beforeEach(() => {
    clearScheduleAvailabilityCache();
    getAvailabilityMock.mockReset();
  });

  it('warms cache via prefetchScheduleAvailability and hydrates synchronously as nowMs advances', async () => {
    expect(
      readCachedSchedulePage({
        calendlyUrl: CALENDLY_URL,
        timeZone: TIME_ZONE,
        windowOffsetDays: 0,
        nowMs: NOW_MS,
      }),
    ).toBeNull();

    getAvailabilityMock.mockResolvedValueOnce({
      ok: true,
      configured: true,
      calendlyUrl: CALENDLY_URL,
      eventType: {
        uri: 'https://api.calendly.com/event_types/et_1',
        name: 'Mind Light Discovery Call',
        durationMinutes: 30,
        locationLabel: 'Google Meet video call',
      },
      windowStart: '2026-11-25T20:02:00.000Z',
      windowEnd: '2026-12-02T20:01:00.000Z',
      slots: [
        { startTime: '2026-11-25T20:03:00.000Z', schedulingUrl: `${CALENDLY_URL}/soon` },
        { startTime: '2026-11-25T21:00:00.000Z', schedulingUrl: `${CALENDLY_URL}/later` },
      ],
    });

    await prefetchScheduleAvailability(CALENDLY_URL, {
      timeZone: TIME_ZONE,
      windowOffsetDays: 0,
      nowMs: NOW_MS,
    });

    expect(getAvailabilityMock).toHaveBeenCalledTimes(1);

    const immediate = readCachedSchedulePage({
      calendlyUrl: CALENDLY_URL,
      timeZone: TIME_ZONE,
      windowOffsetDays: 0,
      nowMs: NOW_MS + 10_000,
    });
    expect(immediate?.usingClientFallback).toBe(false);
    expect(immediate?.eventSummary?.name).toBe('Mind Light Discovery Call');
    expect(immediate?.days[0]?.slots.map((s) => s.startTime)).toEqual([
      '2026-11-25T20:03:00.000Z',
      '2026-11-25T21:00:00.000Z',
    ]);

    // 2 minutes later, the 20:03 slot falls inside the 2-minute lead window and is filtered out cleanly
    const twoMinutesLater = readCachedSchedulePage({
      calendlyUrl: CALENDLY_URL,
      timeZone: TIME_ZONE,
      windowOffsetDays: 0,
      nowMs: NOW_MS + 2 * 60_000,
    });
    expect(twoMinutesLater?.days[0]?.slots.map((s) => s.startTime)).toEqual([
      '2026-11-25T21:00:00.000Z',
    ]);

    // Past TTL -> cache misses
    const expired = readCachedSchedulePage({
      calendlyUrl: CALENDLY_URL,
      timeZone: TIME_ZONE,
      windowOffsetDays: 0,
      nowMs: NOW_MS + AVAILABILITY_CACHE_TTL_MS + 1,
    });
    expect(expired).toBeNull();
  });

  it('deduplicates concurrent in-flight availability requests for the same window', async () => {
    let resolveFetch!: (value: CalendlyAvailabilityResponse) => void;
    getAvailabilityMock.mockImplementationOnce(
      () =>
        new Promise<CalendlyAvailabilityResponse>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const p1 = prefetchScheduleAvailability(CALENDLY_URL, {
      timeZone: TIME_ZONE,
      windowOffsetDays: 0,
      nowMs: NOW_MS,
    });
    const p2 = loadHydratedSchedulePage({
      calendlyUrl: CALENDLY_URL,
      timeZone: TIME_ZONE,
      windowOffsetDays: 0,
      nowMs: NOW_MS + 250,
    });

    await vi.waitFor(() => expect(getAvailabilityMock).toHaveBeenCalledTimes(1));

    resolveFetch({
      ok: true,
      configured: true,
      calendlyUrl: CALENDLY_URL,
      windowStart: '2026-11-25T20:02:00.000Z',
      windowEnd: '2026-12-02T20:01:00.000Z',
      slots: [{ startTime: '2026-11-25T21:00:00.000Z', schedulingUrl: CALENDLY_URL }],
    });

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(getAvailabilityMock).toHaveBeenCalledTimes(1);
    expect(r1.days[0]?.slots).toHaveLength(1);
    expect(r2.days[0]?.slots).toHaveLength(1);
  });

  it('does not cache transient transport errors and supports explicit invalidation', async () => {
    getAvailabilityMock.mockResolvedValueOnce({
      ok: false,
      configured: false,
      reason: 'unavailable',
      calendlyUrl: CALENDLY_URL,
      slots: [],
    });

    const fallback = await loadHydratedSchedulePage({
      calendlyUrl: CALENDLY_URL,
      timeZone: TIME_ZONE,
      windowOffsetDays: 0,
      nowMs: NOW_MS,
    });
    expect(fallback.usingClientFallback).toBe(true);
    expect(
      readCachedSchedulePage({
        calendlyUrl: CALENDLY_URL,
        timeZone: TIME_ZONE,
        windowOffsetDays: 0,
        nowMs: NOW_MS + 1_000,
      }),
    ).toBeNull();

    getAvailabilityMock.mockResolvedValueOnce({
      ok: true,
      configured: true,
      calendlyUrl: CALENDLY_URL,
      windowStart: '2026-11-25T20:02:00.000Z',
      windowEnd: '2026-12-02T20:01:00.000Z',
      slots: [{ startTime: '2026-11-25T21:00:00.000Z', schedulingUrl: CALENDLY_URL }],
    });

    const live = await loadHydratedSchedulePage({
      calendlyUrl: CALENDLY_URL,
      timeZone: TIME_ZONE,
      windowOffsetDays: 0,
      nowMs: NOW_MS + 1_000,
    });
    expect(live.usingClientFallback).toBe(false);
    expect(
      readCachedSchedulePage({
        calendlyUrl: CALENDLY_URL,
        timeZone: TIME_ZONE,
        windowOffsetDays: 0,
        nowMs: NOW_MS + 2_000,
      }),
    ).not.toBeNull();

    invalidateScheduleAvailability(CALENDLY_URL);
    expect(
      readCachedSchedulePage({
        calendlyUrl: CALENDLY_URL,
        timeZone: TIME_ZONE,
        windowOffsetDays: 0,
        nowMs: NOW_MS + 2_000,
      }),
    ).toBeNull();
  });
});
