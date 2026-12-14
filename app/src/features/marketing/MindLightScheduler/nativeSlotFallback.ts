import type { CalendlyAvailableSlot, CalendlyEventSummary } from '@api';

const HOST_TIMEZONE = 'America/Los_Angeles';
const SLOT_STEP_MS = 30 * 60 * 1000;
const OPEN_START_MINUTES = 9 * 60; // 9:00 AM PT
const LAST_SLOT_START_MINUTES = 16 * 60 + 30; // 4:30 PM PT
const DEFAULT_SCHEDULING_URL = 'https://calendly.com/dishant-mindlight/30min';
const WEEKDAYS = new Set(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);

export const NATIVE_DISCOVERY_EVENT_SUMMARY: CalendlyEventSummary = {
  uri: 'mindlight://discovery/30min',
  name: 'Mind Light Discovery Call',
  durationMinutes: 30,
  locationLabel: 'Video call',
};

const hostSlotFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: HOST_TIMEZONE,
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function isOpenHostWeekdaySlot(epochMs: number): boolean {
  const parts = hostSlotFormatter.formatToParts(new Date(epochMs));
  let weekday = '';
  let hour = -1;
  let minute = -1;
  for (const part of parts) {
    if (part.type === 'weekday') weekday = part.value;
    else if (part.type === 'hour') hour = Number(part.value);
    else if (part.type === 'minute') minute = Number(part.value);
  }
  if (!WEEKDAYS.has(weekday) || hour < 0 || minute < 0) return false;
  if (minute !== 0 && minute !== 30) return false;
  const minutesOfDay = hour * 60 + minute;
  return minutesOfDay >= OPEN_START_MINUTES && minutesOfDay <= LAST_SLOT_START_MINUTES;
}

/**
 * Generates deterministic 30-minute open slots Monday through Friday from
 * 9:00 AM to 4:30 PM in `America/Los_Angeles` within `[startIso, endMs)`.
 */
export function buildClientNativeSlots(startIso: string, endMs: number): CalendlyAvailableSlot[] {
  const startMs = Date.parse(startIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return [];
  }

  const slots: CalendlyAvailableSlot[] = [];
  const firstStepMs = Math.ceil(startMs / SLOT_STEP_MS) * SLOT_STEP_MS;

  for (let slotMs = firstStepMs; slotMs < endMs; slotMs += SLOT_STEP_MS) {
    if (isOpenHostWeekdaySlot(slotMs)) {
      slots.push({
        startTime: new Date(slotMs).toISOString(),
        schedulingUrl: DEFAULT_SCHEDULING_URL,
      });
    }
  }

  return slots;
}
