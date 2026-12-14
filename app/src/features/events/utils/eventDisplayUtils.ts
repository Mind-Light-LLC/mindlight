import { EVENT_TEMPLATES } from '@constants/eventCreation';

/** Extended event fields available on dashboard rows and public pages. */
export interface EventDisplayRecord {
  id: string;
  title: string;
  event_date: string;
  venue?: string | null;
  location?: string | { name?: string } | null;
  max_capacity?: number | null;
  ticket_price?: number | null;
  header_image_url?: string | null;
  image_url?: string | null;
  is_virtual?: boolean | null;
  event_type?: string | null;
  event_metadata?: {
    event_theme?: string;
    feature_data?: {
      fundraiser_goal?: number | string | null;
      [key: string]: unknown;
    } | null;
  } | null;
}

export interface EventRsvpWithProfile {
  event_id?: string | null;
  status?: string | null;
  profiles?: {
    full_name?: string | null;
    avatar_url?: string | null;
  } | null;
}

const HERO_FALLBACKS = EVENT_TEMPLATES.map((t) => t.image);

/** Resolve a cover image for invite-style cards. */
export function resolveEventHeroImage(event: EventDisplayRecord): string | null {
  const direct = event.header_image_url || event.image_url;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();

  const seed = event.id || event.title || 'event';
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash + seed.charCodeAt(i) * (i + 1)) % HERO_FALLBACKS.length;
  }
  return HERO_FALLBACKS[hash] ?? HERO_FALLBACKS[0] ?? null;
}

export function resolveEventLocationLabel(event: EventDisplayRecord): string {
  if (event.is_virtual) return 'Online event';
  if (typeof event.venue === 'string' && event.venue.trim()) {
    const venueTrimmed = event.venue.trim();
    return venueTrimmed.length > 48 ? `${venueTrimmed.slice(0, 45)}…` : venueTrimmed;
  }
  if (!event.location) return 'Location TBD';
  if (typeof event.location === 'string') {
    const trimmed = event.location.trim();
    if (!trimmed) return 'Location TBD';
    return trimmed.length > 48 ? `${trimmed.slice(0, 45)}…` : trimmed;
  }
  return event.location.name?.trim() || 'Location TBD';
}

export function computeDaysUntilEvent(isoDate: string, now: Date = new Date()): number {
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return 0;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate(),
  ).getTime();
  return Math.max(0, Math.round((startOfTarget - startOfToday) / 86_400_000));
}

export function formatNextEventEyebrow(
  isoDate: string | null | undefined,
  now: Date = new Date(),
): string {
  if (!isoDate) return 'NEXT EVENT · NONE SCHEDULED';
  const days = computeDaysUntilEvent(isoDate, now);
  if (days === 0) return 'NEXT · TODAY';
  if (days === 1) return 'NEXT · IN 1 DAY';
  return `NEXT · IN ${days} DAYS`;
}

export function formatEventDateParts(isoDate: string): {
  weekday: string;
  monthDay: string;
  year: string;
  time: string;
} {
  const date = new Date(isoDate);
  return {
    weekday: date.toLocaleDateString('en-US', { weekday: 'short' }),
    monthDay: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    year: date.toLocaleDateString('en-US', { year: 'numeric' }),
    time: date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
  };
}

export function getEventRsvpsForEvent(
  eventId: string,
  rsvps: EventRsvpWithProfile[] = [],
): EventRsvpWithProfile[] {
  return rsvps.filter((r) => r.event_id === eventId && r.status !== 'cancelled');
}

export function eventInvitePath(eventId: string): string {
  return `/event/${eventId}`;
}
