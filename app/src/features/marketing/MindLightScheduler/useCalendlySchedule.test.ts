import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  CalendlyAvailabilityResponse,
  CalendlyAvailableSlot,
  CalendlyBookParams,
  CalendlyBookResponse,
  ContactInquiryParams,
} from '@api';

interface AvailabilityParams {
  calendlyUrl: string;
  startTime: string;
  days: number;
}

const getAvailabilityMock =
  vi.fn<(params: AvailabilityParams) => Promise<CalendlyAvailabilityResponse>>();
const bookSlotMock = vi.fn<(params: CalendlyBookParams) => Promise<CalendlyBookResponse>>();
const sendContactInquiryMock =
  vi.fn<(params: ContactInquiryParams) => Promise<{ data: unknown; error: unknown }>>();

vi.mock('@api/domains/scheduling', () => ({
  schedulingApi: {
    getAvailability: (params: AvailabilityParams) => getAvailabilityMock(params),
    bookSlot: (params: CalendlyBookParams) => bookSlotMock(params),
  },
}));

vi.mock('@api/domains/email', () => ({
  emailApi: {
    sendContactInquiry: (params: ContactInquiryParams) => sendContactInquiryMock(params),
  },
}));

import {
  clearScheduleAvailabilityCache,
  prefetchScheduleAvailability,
} from './schedulerAvailabilityCache';
import { groupSlotsByDay, useCalendlySchedule } from './useCalendlySchedule';

const CALENDLY_URL = 'https://calendly.com/dishant-mindlight/30min';
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * Thursday 15 October 2026, 09:00 UTC. The five pages from here cross the end of
 * summer time in London (25 October) and in Los Angeles (1 November).
 */
const NOW = Date.UTC(2026, 9, 15, 9);

/** An open time at half past every hour for six weeks, so every day has some. */
const OPEN_TIMES: CalendlyAvailableSlot[] = Array.from({ length: 42 * 24 }, (_, hour) => ({
  startTime: new Date(NOW + hour * HOUR_MS + HOUR_MS / 2).toISOString(),
  schedulingUrl: `${CALENDLY_URL}/${hour}`,
}));

function calendly({
  calendlyUrl,
  startTime,
  days,
}: AvailabilityParams): CalendlyAvailabilityResponse {
  const from = Math.max(Date.parse(startTime), NOW + 90_000);
  const to = from + Math.min(7, days) * DAY_MS - 60_000;
  return {
    ok: true,
    configured: true,
    calendlyUrl,
    windowStart: new Date(from).toISOString(),
    windowEnd: new Date(to).toISOString(),
    slots: OPEN_TIMES.filter((slot) => {
      const at = Date.parse(slot.startTime);
      return at >= from && at < to;
    }),
  };
}

const localDate = (ms: number, timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ms);

const plusDays = (dateKey: string, days: number) =>
  new Date(Date.parse(`${dateKey}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

const shortDate = (dateKey: string) =>
  new Date(`${dateKey}T12:00:00Z`).toLocaleString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  });

function visitFrom(timeZone: string) {
  const real = Intl.DateTimeFormat.prototype.resolvedOptions;
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function (
    this: Intl.DateTimeFormat,
  ) {
    return { ...real.call(this), timeZone };
  });
}

async function openScheduler(timeZone: string) {
  visitFrom(timeZone);
  const { result } = renderHook(() => useCalendlySchedule(CALENDLY_URL));
  await waitFor(() => expect(result.current.status).toBe('ready'));
  return result;
}

type Scheduler = Awaited<ReturnType<typeof openScheduler>>;

async function nextPage(result: Scheduler) {
  act(() => result.current.stepWeek(7));
  await waitFor(() => expect(result.current.status).not.toBe('loading'));
}

beforeEach(() => {
  clearScheduleAvailabilityCache();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  getAvailabilityMock.mockReset();
  bookSlotMock.mockReset();
  sendContactInquiryMock.mockReset();
  getAvailabilityMock.mockImplementation((params) => Promise.resolve(calendly(params)));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('when calendly-schedule is unconfigured or unreachable', () => {
  it('populates client-side native Mind Light slots instead of falling back to an iframe', async () => {
    visitFrom('America/Los_Angeles');
    getAvailabilityMock.mockResolvedValue({
      ok: true,
      configured: false,
      reason: 'missing_token',
      calendlyUrl: CALENDLY_URL,
      slots: [],
    });

    const { result } = renderHook(() => useCalendlySchedule(CALENDLY_URL));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    expect(result.current.eventSummary).toEqual({
      uri: 'mindlight://discovery/30min',
      name: 'Mind Light Discovery Call',
      durationMinutes: 30,
      locationLabel: 'Video call',
    });
    expect(result.current.days.length).toBeGreaterThan(0);

    act(() => result.current.retry());
    await waitFor(() => expect(getAvailabilityMock).toHaveBeenCalledTimes(2));
  });

  it('confirms booking via emailApi.sendContactInquiry when calendly-schedule booking is unconfigured', async () => {
    visitFrom('America/Los_Angeles');
    getAvailabilityMock.mockResolvedValue({
      ok: true,
      configured: false,
      reason: 'missing_token',
      calendlyUrl: CALENDLY_URL,
      slots: [],
    });
    bookSlotMock.mockResolvedValueOnce({
      ok: false,
      configured: false,
      reason: 'missing_token',
    });
    sendContactInquiryMock.mockResolvedValueOnce({ data: { id: 'em_1' }, error: null });

    const { result } = renderHook(() => useCalendlySchedule(CALENDLY_URL));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    await act(async () => {
      await result.current.bookSelectedSlot({
        name: 'Jordan Rivera',
        email: 'jordan@bayareaorg.org',
        organization: 'Bay Area Community Org',
        notes: 'Grants workflow',
      });
    });

    expect(sendContactInquiryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Jordan Rivera',
        email: 'jordan@bayareaorg.org',
        organization: 'Bay Area Community Org',
        subject: expect.stringContaining('Meeting request:'),
        message: expect.stringContaining('Notes: Grants workflow'),
      }),
    );
    expect(result.current.status).toBe('confirmed');
    expect(result.current.receipt?.eventName).toBe('Mind Light Discovery Call');
    expect(result.current.receipt?.durationMinutes).toBe(30);
  });

  it('surfaces a clean submitError and stays ready if sendContactInquiry fails', async () => {
    visitFrom('America/Los_Angeles');
    getAvailabilityMock.mockRejectedValue(new Error('offline'));
    bookSlotMock.mockResolvedValueOnce({
      ok: false,
      configured: true,
      reason: 'transport_error',
      error: 'FunctionsFetchError',
    });
    sendContactInquiryMock.mockResolvedValueOnce({
      data: null,
      error: new Error('Email service unavailable'),
    });

    const { result } = renderHook(() => useCalendlySchedule(CALENDLY_URL));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    await act(async () => {
      await result.current.bookSelectedSlot({
        name: 'Jordan Rivera',
        email: 'jordan@bayareaorg.org',
      });
    });

    expect(result.current.status).toBe('ready');
    expect(result.current.submitError).toBe(
      'Could not confirm your meeting right now. Please try again.',
    );
  });
});

describe('groupSlotsByDay', () => {
  it('keeps every day it is given', () => {
    const eightDays = Array.from({ length: 8 }, (_, day) => OPEN_TIMES[day * 24 + 3]);
    expect(groupSlotsByDay(eightDays, 'UTC').map((day) => day.dateKey)).toEqual(
      Array.from({ length: 8 }, (_, day) => plusDays('2026-10-15', day)),
    );
  });
});

describe.each([
  'America/Los_Angeles',
  'Europe/London',
  'Asia/Kolkata',
  'Australia/Sydney',
  'Pacific/Kiritimati',
  'Pacific/Pago_Pago',
])('stepping through the weeks from %s', (timeZone) => {
  it('shows every open time exactly once, seven whole days to a page', async () => {
    const result = await openScheduler(timeZone);
    const today = localDate(NOW, timeZone);
    const shown: string[] = [];

    for (let page = 0; page < 5; page += 1) {
      if (page > 0) await nextPage(result);
      const first = plusDays(today, page * 7);
      expect(result.current.rangeLabel).toBe(
        `${shortDate(first)} - ${shortDate(plusDays(first, 6))}`,
      );
      expect(result.current.days.map((day) => day.dateKey)).toEqual(
        Array.from({ length: 7 }, (_, day) => plusDays(first, day)),
      );
      shown.push(...result.current.days.flatMap((day) => day.slots.map((slot) => slot.startTime)));
    }

    const lastDay = plusDays(today, 34);
    expect(shown).toEqual(
      OPEN_TIMES.map((slot) => slot.startTime).filter(
        (at) => Date.parse(at) >= NOW + 120_000 && localDate(Date.parse(at), timeZone) <= lastDay,
      ),
    );
  });
});

describe('an ordinary week', () => {
  it("asks Calendly once, from the visitor's midnight", async () => {
    const result = await openScheduler('Asia/Kolkata');
    getAvailabilityMock.mockClear();

    await nextPage(result);

    expect(getAvailabilityMock.mock.calls.map(([params]) => params.startTime)).toEqual([
      '2026-10-21T18:30:00.000Z',
    ]);
  });
});

describe('the week the clocks go back in London', () => {
  it('asks again from where the first answer stopped, so the last evening keeps its times', async () => {
    const result = await openScheduler('Europe/London');
    getAvailabilityMock.mockClear();

    await nextPage(result);

    expect(getAvailabilityMock.mock.calls.map(([params]) => params.startTime)).toEqual([
      '2026-10-21T23:00:00.000Z',
      '2026-10-28T22:59:00.000Z',
    ]);
    const lastDay = result.current.days.find((day) => day.dateKey === '2026-10-28');
    expect(lastDay?.slots.map((slot) => slot.timeLabel).slice(-2)).toEqual([
      '10:30 PM',
      '11:30 PM',
    ]);
  });

  it('replaces a partial week answer with complete client native slots rather than dropping an hour', async () => {
    const result = await openScheduler('Europe/London');
    getAvailabilityMock.mockImplementation((params) =>
      Promise.resolve(
        params.startTime === '2026-10-28T22:59:00.000Z'
          ? { ...calendly(params), ok: false, configured: false, slots: [] }
          : calendly(params),
      ),
    );

    await nextPage(result);

    expect(result.current.status).toBe('ready');
    expect(result.current.eventSummary?.uri).toBe('mindlight://discovery/30min');
  });
});

describe('prefetched availability cache hydration', () => {
  it('hydrates synchronously in ready status on frame 1 without re-fetching when prefetched', async () => {
    visitFrom('America/Los_Angeles');
    await prefetchScheduleAvailability(CALENDLY_URL);
    expect(getAvailabilityMock).toHaveBeenCalledTimes(1);

    vi.setSystemTime(NOW + 15_000);
    const { result } = renderHook(() => useCalendlySchedule(CALENDLY_URL));

    // Ready synchronously on initial render with zero loading skeleton state
    expect(result.current.status).toBe('ready');
    expect(result.current.days.length).toBeGreaterThan(0);
    expect(getAvailabilityMock).toHaveBeenCalledTimes(1);
  });

  it('invalidates cached availability after booking a slot so subsequent opens refresh', async () => {
    visitFrom('America/Los_Angeles');
    await prefetchScheduleAvailability(CALENDLY_URL);
    expect(getAvailabilityMock).toHaveBeenCalledTimes(1);

    bookSlotMock.mockResolvedValueOnce({
      ok: true,
      configured: true,
      booked: true,
      booking: {
        uri: 'https://api.calendly.com/scheduled_events/ev_1/invitees/inv_1',
        startTime: OPEN_TIMES[0]!.startTime,
        endTime: OPEN_TIMES[1]!.startTime,
        cancelUrl: null,
        rescheduleUrl: null,
        status: 'active',
        eventName: 'Mind Light Discovery Call',
        durationMinutes: 30,
        locationLabel: 'Video call',
      },
    });

    const { result, unmount } = renderHook(() => useCalendlySchedule(CALENDLY_URL));
    expect(result.current.status).toBe('ready');

    await act(async () => {
      await result.current.bookSelectedSlot({
        name: 'Jordan Rivera',
        email: 'jordan@bayareaorg.org',
      });
    });
    expect(result.current.status).toBe('confirmed');
    unmount();

    const reopened = renderHook(() => useCalendlySchedule(CALENDLY_URL));
    await waitFor(() => expect(reopened.result.current.status).toBe('ready'));
    expect(getAvailabilityMock).toHaveBeenCalledTimes(2);
  });
});
