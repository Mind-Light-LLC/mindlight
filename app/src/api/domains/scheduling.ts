/**
 * @module api/domains/scheduling
 *
 * Client access to the `calendly-schedule` Edge function for native, zero-scroll
 * Mind Light scheduling across marketing and workspace surfaces.
 *
 * Components reach this exclusively through `@api`, never `@lib/supabaseClient`.
 */
import api from '@api/client';

export const MINDLIGHT_CALENDLY_URLS = {
  enterprise: 'https://calendly.com/dishant-mindlight/30min',
  discovery: 'https://calendly.com/dishant-mindlight/30min',
  support: 'https://calendly.com/dishant-mindlight/30min',
} as const;

export interface CalendlyAvailableSlot {
  startTime: string;
  schedulingUrl: string;
}

export interface CalendlyEventSummary {
  uri: string;
  name: string;
  durationMinutes: number;
  locationLabel: string;
}

export interface CalendlyAvailabilityResponse {
  ok: boolean;
  configured: boolean;
  reason?: string;
  calendlyUrl: string;
  eventType?: CalendlyEventSummary;
  windowStart?: string;
  windowEnd?: string;
  slots: CalendlyAvailableSlot[];
}

export interface CalendlyBookingReceipt {
  uri: string;
  startTime: string;
  endTime: string | null;
  cancelUrl: string | null;
  rescheduleUrl: string | null;
  status: string;
  eventName: string;
  durationMinutes: number;
  locationLabel: string;
}

export interface CalendlyBookParams {
  calendlyUrl: string;
  startTime: string;
  name: string;
  email: string;
  timezone: string;
  organization?: string;
  notes?: string;
}

export interface CalendlyBookResponse {
  ok: boolean;
  configured: boolean;
  booked?: boolean;
  reason?: string;
  error?: string;
  fallbackSchedulingUrl?: string;
  booking?: CalendlyBookingReceipt;
}

const AVAILABILITY_TIMEOUT_MS = 4500;
const BOOK_TIMEOUT_MS = 12000;

/**
 * `calendly-schedule` accepts the public anon JWT and touches zero user tables.
 * Supplying `VITE_SUPABASE_ANON_KEY` directly skips the 600ms logged-out session
 * retry loop on the client and the GoTrue user lookup on the edge router.
 */
function buildPublicScheduleInvokeOptions(timeoutMs: number): {
  timeoutMs: number;
  accessToken?: string;
} {
  const rawAnonKey: unknown = import.meta.env.VITE_SUPABASE_ANON_KEY;
  const anonKey = typeof rawAnonKey === 'string' ? rawAnonKey.trim() : '';
  return anonKey ? { timeoutMs, accessToken: anonKey } : { timeoutMs };
}

export const schedulingApi = {
  /**
   * Fetch up to 7 days of open slots for a Mind Light Calendly event URL.
   * Never throws on transport/unconfigured states: returns `{ ok: false, configured: false }`
   * or `{ ok: true, configured: false }` so the UI can render its themed fallback cleanly.
   */
  getAvailability: async (params: {
    calendlyUrl: string;
    startTime?: string;
    days?: number;
  }): Promise<CalendlyAvailabilityResponse> => {
    const { data, error } = await api.invoke(
      'calendly-schedule',
      {
        action: 'availability',
        calendlyUrl: params.calendlyUrl,
        startTime: params.startTime,
        days: params.days ?? 7,
      },
      buildPublicScheduleInvokeOptions(AVAILABILITY_TIMEOUT_MS),
    );

    if (error || !data || typeof data !== 'object') {
      return {
        ok: false,
        configured: false,
        reason: error instanceof Error ? error.message : 'unavailable',
        calendlyUrl: params.calendlyUrl,
        slots: [],
      };
    }

    const rec = data as Partial<CalendlyAvailabilityResponse>;
    return {
      ok: rec.ok !== false,
      configured: rec.configured === true,
      reason: rec.reason,
      calendlyUrl: typeof rec.calendlyUrl === 'string' ? rec.calendlyUrl : params.calendlyUrl,
      eventType: rec.eventType,
      windowStart: rec.windowStart,
      windowEnd: rec.windowEnd,
      slots: Array.isArray(rec.slots) ? rec.slots : [],
    };
  },

  /**
   * Book a selected time slot via the `calendly-schedule` Edge function.
   */
  bookSlot: async (params: CalendlyBookParams): Promise<CalendlyBookResponse> => {
    const { data, error } = await api.invoke(
      'calendly-schedule',
      {
        action: 'book',
        calendlyUrl: params.calendlyUrl,
        startTime: params.startTime,
        name: params.name,
        email: params.email,
        timezone: params.timezone,
        organization: params.organization,
        notes: params.notes,
      },
      buildPublicScheduleInvokeOptions(BOOK_TIMEOUT_MS),
    );

    if (error || !data || typeof data !== 'object') {
      return {
        ok: false,
        configured: true,
        reason: 'transport_error',
        error:
          error instanceof Error ? error.message : 'Could not complete booking. Please try again.',
      };
    }

    const rec = data as Partial<CalendlyBookResponse>;
    return {
      ok: rec.ok === true,
      configured: rec.configured !== false,
      booked: rec.booked === true,
      reason: rec.reason,
      error: rec.error,
      fallbackSchedulingUrl: rec.fallbackSchedulingUrl,
      booking: rec.booking,
    };
  },
};
