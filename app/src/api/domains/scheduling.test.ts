import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.fn();

vi.mock('@api/client', () => ({
  default: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

import {
  MINDLIGHT_CALENDLY_URLS,
  schedulingApi,
  type CalendlyAvailabilityResponse,
  type CalendlyAvailableSlot,
  type CalendlyBookParams,
  type CalendlyBookResponse,
  type CalendlyBookingReceipt,
  type CalendlyEventSummary,
} from '@api';

describe('schedulingApi', () => {
  beforeEach(() => {
    invokeMock.mockReset();
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('unifies enterprise, discovery, and support URLs on the live 30min link', () => {
    expect(MINDLIGHT_CALENDLY_URLS).toEqual({
      enterprise: 'https://calendly.com/dishant-mindlight/30min',
      discovery: 'https://calendly.com/dishant-mindlight/30min',
      support: 'https://calendly.com/dishant-mindlight/30min',
    });
  });

  it('invokes calendly-schedule availability with a fast timeout and normalizes slots', async () => {
    const mockEvent: CalendlyEventSummary = {
      uri: 'https://api.calendly.com/event_types/et_1',
      name: 'Mind Light Introductory Call',
      durationMinutes: 30,
      locationLabel: 'Google Meet video call',
    };
    const mockSlot: CalendlyAvailableSlot = {
      startTime: '2026-11-17T18:00:00.000Z',
      schedulingUrl: 'https://calendly.com/dishant-mindlight/30min/2026-11-17T18:00:00Z',
    };

    invokeMock.mockResolvedValueOnce({
      data: {
        ok: true,
        configured: true,
        calendlyUrl: MINDLIGHT_CALENDLY_URLS.enterprise,
        eventType: mockEvent,
        slots: [mockSlot],
      } satisfies CalendlyAvailabilityResponse,
      error: null,
    });

    const result = await schedulingApi.getAvailability({
      calendlyUrl: MINDLIGHT_CALENDLY_URLS.enterprise,
      days: 7,
    });

    expect(invokeMock).toHaveBeenCalledWith(
      'calendly-schedule',
      expect.objectContaining({
        action: 'availability',
        calendlyUrl: MINDLIGHT_CALENDLY_URLS.enterprise,
        days: 7,
      }),
      { timeoutMs: 4500 },
    );
    expect(result.configured).toBe(true);
    expect(result.slots).toHaveLength(1);
    expect(result.eventType?.durationMinutes).toBe(30);
  });

  it('passes VITE_SUPABASE_ANON_KEY as accessToken so public scheduling skips session polling', async () => {
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-public-jwt');
    invokeMock.mockResolvedValue({
      data: {
        ok: true,
        configured: true,
        calendlyUrl: MINDLIGHT_CALENDLY_URLS.discovery,
        slots: [],
      },
      error: null,
    });

    await schedulingApi.getAvailability({
      calendlyUrl: MINDLIGHT_CALENDLY_URLS.discovery,
    });
    expect(invokeMock).toHaveBeenLastCalledWith(
      'calendly-schedule',
      expect.objectContaining({ action: 'availability' }),
      { timeoutMs: 4500, accessToken: 'anon-public-jwt' },
    );

    await schedulingApi.bookSlot({
      calendlyUrl: MINDLIGHT_CALENDLY_URLS.discovery,
      startTime: '2026-11-17T18:00:00.000Z',
      name: 'Jordan Rivera',
      email: 'jordan@bayareaorg.org',
      timezone: 'America/Los_Angeles',
    });
    expect(invokeMock).toHaveBeenLastCalledWith(
      'calendly-schedule',
      expect.objectContaining({ action: 'book' }),
      { timeoutMs: 12000, accessToken: 'anon-public-jwt' },
    );
  });

  it('degrades gracefully when invoke returns a transport error', async () => {
    invokeMock.mockResolvedValueOnce({
      data: null,
      error: new Error('Network offline'),
    });

    const result = await schedulingApi.getAvailability({
      calendlyUrl: MINDLIGHT_CALENDLY_URLS.discovery,
    });

    expect(result.ok).toBe(false);
    expect(result.configured).toBe(false);
    expect(result.slots).toEqual([]);
  });

  it('books a slot and returns the booking receipt', async () => {
    const receipt: CalendlyBookingReceipt = {
      uri: 'https://api.calendly.com/scheduled_events/ev_1/invitees/inv_1',
      startTime: '2026-11-17T18:00:00.000Z',
      endTime: '2026-11-17T18:30:00.000Z',
      cancelUrl: 'https://calendly.com/cancellations/inv_1',
      rescheduleUrl: 'https://calendly.com/reschedulings/inv_1',
      status: 'active',
      eventName: 'Mind Light Introductory Call',
      durationMinutes: 30,
      locationLabel: 'Google Meet video call',
    };

    invokeMock.mockResolvedValueOnce({
      data: {
        ok: true,
        configured: true,
        booked: true,
        booking: receipt,
      } satisfies CalendlyBookResponse,
      error: null,
    });

    const bookArgs: CalendlyBookParams = {
      calendlyUrl: MINDLIGHT_CALENDLY_URLS.enterprise,
      startTime: '2026-11-17T18:00:00.000Z',
      name: 'Jordan Rivera',
      email: 'jordan@bayareaorg.org',
      timezone: 'America/Los_Angeles',
      organization: 'Bay Area Community Org',
      notes: 'Grants workflow overview',
    };

    const res = await schedulingApi.bookSlot(bookArgs);

    expect(invokeMock).toHaveBeenCalledWith(
      'calendly-schedule',
      expect.objectContaining({
        action: 'book',
        organization: 'Bay Area Community Org',
        notes: 'Grants workflow overview',
      }),
      { timeoutMs: 12000 },
    );
    expect(res.ok).toBe(true);
    expect(res.booked).toBe(true);
    expect(res.booking?.eventName).toBe('Mind Light Introductory Call');
  });

  it('marks transport errors on bookSlot cleanly without throwing', async () => {
    invokeMock.mockResolvedValueOnce({
      data: null,
      error: new Error('FunctionsFetchError'),
    });

    const res = await schedulingApi.bookSlot({
      calendlyUrl: MINDLIGHT_CALENDLY_URLS.discovery,
      startTime: '2026-11-17T18:00:00.000Z',
      name: 'Jordan Rivera',
      email: 'jordan@bayareaorg.org',
      timezone: 'America/Los_Angeles',
    });

    expect(res.ok).toBe(false);
    expect(res.reason).toBe('transport_error');
    expect(res.error).toContain('FunctionsFetchError');
  });
});
