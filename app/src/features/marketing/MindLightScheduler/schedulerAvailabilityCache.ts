import type {
  CalendlyAvailabilityResponse,
  CalendlyAvailableSlot,
  CalendlyEventSummary,
} from '@api';
import { buildClientNativeSlots, NATIVE_DISCOVERY_EVENT_SUMMARY } from './nativeSlotFallback';
import {
  CALENDLY_MIN_STEP_MS,
  detectVisitorTimeZone,
  groupSlotsByDay,
  PAGE_DAYS,
  schedulerPage,
} from './schedulerTime';
import type { SchedulerDayGroup } from './schedulerTypes';

export const AVAILABILITY_CACHE_TTL_MS = 5 * 60 * 1000;

export interface HydratedSchedulePage {
  days: SchedulerDayGroup[];
  eventSummary: CalendlyEventSummary | null;
  usingClientFallback: boolean;
}

export interface ScheduleWindowRequest {
  calendlyUrl: string;
  timeZone: string;
  windowOffsetDays: number;
  nowMs?: number;
}

interface AvailabilityCacheEntry {
  cachedAt: number;
  fetchedStartMs: number;
  configured: boolean;
  eventSummary: CalendlyEventSummary | null;
  slots: CalendlyAvailableSlot[];
}

interface RawFetchOutcome {
  cacheableEntry: AvailabilityCacheEntry | null;
}

const availabilityCache = new Map<string, AvailabilityCacheEntry>();
const inFlightRequests = new Map<string, Promise<RawFetchOutcome>>();

/* eslint-disable no-restricted-syntax -- load scheduling domain module directly on demand so production builds never pull the full @api barrel. */
export const loadSchedulingApi = async () =>
  (await import('@api/domains/scheduling')).schedulingApi;
/* eslint-enable no-restricted-syntax */

/**
 * Every answer covering `startTime` up to `endMs`. One answer stops a minute short of
 * seven days, which no open time can start in, but a week the clocks go back runs an
 * hour longer, so then ask again from where the answer stopped.
 */
async function fetchOpenTimes(
  calendlyUrl: string,
  startTime: string,
  endMs: number,
): Promise<CalendlyAvailabilityResponse[]> {
  const schedulingApi = await loadSchedulingApi();
  const res = await schedulingApi.getAvailability({ calendlyUrl, startTime, days: PAGE_DAYS });
  const reachedMs = res.ok && res.configured ? Date.parse(res.windowEnd ?? '') : Number.NaN;
  const moved = reachedMs > Date.parse(startTime);
  if (!moved || endMs - reachedMs < CALENDLY_MIN_STEP_MS) return [res];
  return [res, ...(await fetchOpenTimes(calendlyUrl, new Date(reachedMs).toISOString(), endMs))];
}

function buildCacheKey(calendlyUrl: string, timeZone: string, lastDateKey: string): string {
  return `${calendlyUrl}|${timeZone}|${lastDateKey}`;
}

function hydrateClientFallback(
  page: ReturnType<typeof schedulerPage>,
  timeZone: string,
): HydratedSchedulePage {
  const nativeSlots = buildClientNativeSlots(page.startIso, page.endMs);
  const grouped = groupSlotsByDay(nativeSlots, timeZone).filter(
    (day) => day.dateKey <= page.lastDateKey,
  );
  return {
    days: grouped,
    eventSummary: NATIVE_DISCOVERY_EVENT_SUMMARY,
    usingClientFallback: true,
  };
}

function hydrateFromEntry(
  entry: AvailabilityCacheEntry,
  page: ReturnType<typeof schedulerPage>,
  timeZone: string,
): HydratedSchedulePage {
  if (!entry.configured) {
    return hydrateClientFallback(page, timeZone);
  }

  const nowStartMs = Date.parse(page.startIso);
  const visibleSlots =
    nowStartMs > entry.fetchedStartMs
      ? entry.slots.filter((slot) => Date.parse(slot.startTime) >= nowStartMs)
      : entry.slots;
  const grouped = groupSlotsByDay(visibleSlots, timeZone).filter(
    (day) => day.dateKey <= page.lastDateKey,
  );

  return {
    days: grouped,
    eventSummary: entry.eventSummary,
    usingClientFallback: false,
  };
}

export function readCachedSchedulePage(req: ScheduleWindowRequest): HydratedSchedulePage | null {
  const nowMs = req.nowMs ?? Date.now();
  const page = schedulerPage(nowMs, req.timeZone, req.windowOffsetDays);
  const key = buildCacheKey(req.calendlyUrl, req.timeZone, page.lastDateKey);
  const entry = availabilityCache.get(key);
  if (!entry) return null;

  const nowStartMs = Date.parse(page.startIso);
  if (
    nowMs < entry.cachedAt ||
    nowMs - entry.cachedAt >= AVAILABILITY_CACHE_TTL_MS ||
    nowStartMs < entry.fetchedStartMs
  ) {
    availabilityCache.delete(key);
    return null;
  }

  return hydrateFromEntry(entry, page, req.timeZone);
}

export async function loadHydratedSchedulePage(
  req: ScheduleWindowRequest,
): Promise<HydratedSchedulePage> {
  const nowMs = req.nowMs ?? Date.now();
  const cached = readCachedSchedulePage({ ...req, nowMs });
  if (cached) return cached;

  const page = schedulerPage(nowMs, req.timeZone, req.windowOffsetDays);
  const key = buildCacheKey(req.calendlyUrl, req.timeZone, page.lastDateKey);

  let pending = inFlightRequests.get(key);
  if (!pending) {
    const fetchedStartMs = Date.parse(page.startIso);
    pending = fetchOpenTimes(req.calendlyUrl, page.startIso, page.endMs)
      .then((answers): RawFetchOutcome => {
        if (answers.some((res) => !res.ok)) {
          return { cacheableEntry: null };
        }
        if (answers.some((res) => !res.configured)) {
          const entry: AvailabilityCacheEntry = {
            cachedAt: nowMs,
            fetchedStartMs,
            configured: false,
            eventSummary: NATIVE_DISCOVERY_EVENT_SUMMARY,
            slots: [],
          };
          availabilityCache.set(key, entry);
          return { cacheableEntry: entry };
        }

        const eventSummary = answers.find((res) => res.eventType)?.eventType ?? null;
        const byStart = new Map(
          answers.flatMap((res) => res.slots).map((slot) => [slot.startTime, slot]),
        );
        const entry: AvailabilityCacheEntry = {
          cachedAt: nowMs,
          fetchedStartMs,
          configured: true,
          eventSummary,
          slots: [...byStart.values()],
        };
        availabilityCache.set(key, entry);
        return { cacheableEntry: entry };
      })
      .catch((): RawFetchOutcome => ({ cacheableEntry: null }))
      .finally(() => {
        inFlightRequests.delete(key);
      });

    inFlightRequests.set(key, pending);
  }

  const outcome = await pending;
  if (!outcome.cacheableEntry) {
    return hydrateClientFallback(page, req.timeZone);
  }
  return hydrateFromEntry(outcome.cacheableEntry, page, req.timeZone);
}

export async function prefetchScheduleAvailability(
  calendlyUrl: string,
  options: { windowOffsetDays?: number; timeZone?: string; nowMs?: number } = {},
): Promise<HydratedSchedulePage> {
  const timeZone = options.timeZone ?? detectVisitorTimeZone().timeZone;
  const windowOffsetDays = options.windowOffsetDays ?? 0;
  return loadHydratedSchedulePage({
    calendlyUrl,
    timeZone,
    windowOffsetDays,
    nowMs: options.nowMs,
  }).catch(() => ({
    days: [],
    eventSummary: null,
    usingClientFallback: true,
  }));
}

export function invalidateScheduleAvailability(calendlyUrl: string): void {
  const prefix = `${calendlyUrl}|`;
  for (const key of availabilityCache.keys()) {
    if (key.startsWith(prefix)) availabilityCache.delete(key);
  }
  for (const key of inFlightRequests.keys()) {
    if (key.startsWith(prefix)) inFlightRequests.delete(key);
  }
}

export function clearScheduleAvailabilityCache(): void {
  availabilityCache.clear();
  inFlightRequests.clear();
}
