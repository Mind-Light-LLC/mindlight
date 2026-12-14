/**
 * Org-grounded event drafting and past-event seeding helpers for EventCreator.
 *
 * Strictly grounded in the nonprofit's real profile, mission, recent meeting
 * notes, and prior events. Zero hardcoded fixture orgs. No `any`. No em dashes.
 */
export type EventKindId =
  'gala' | 'fundraiser' | 'auction' | 'dinner' | 'volunteer' | 'workshop' | 'concert' | 'meetup';

export type EventIntentChoiceId = 'fundraiser_gala' | 'community_volunteer' | 'workshop_session';

export interface PastEventItem {
  id: string;
  title: string;
  eventDate: string | null;
  location: string;
  description: string;
  eventType: string;
  ticketPrice: string;
  maxCapacity: string;
  headerImageUrl: string;
  isVirtual: boolean;
  virtualLink: string;
  attendees: number;
  sourcePlatform?: 'mindlight' | 'eventbrite' | 'luma' | 'givebutter' | 'meetup';
}

export interface EventOrgContextSummary {
  orgName: string;
  causeLabel: string;
  missionSummary: string;
  recentNotes: Array<{ when: string; summary: string }>;
  seasonalPattern: string;
}

export interface SynthesizedEventResult {
  kind: EventKindId;
  title: string;
  description: string;
  eventType: 'free' | 'paid' | 'donation';
  ticketPrice: string;
  maxCapacity: string;
  provenance: string;
}

export const EVENT_INTENT_CHOICES: ReadonlyArray<{
  id: EventIntentChoiceId;
  title: string;
  description: string;
  badge: string;
  defaultKind: EventKindId;
}> = [
  {
    id: 'fundraiser_gala',
    title: 'Fundraiser or community benefit',
    description: 'Ticketed dinner, auction, or donor gathering with an RSVP and giving link.',
    badge: 'Tickets & giving',
    defaultKind: 'fundraiser',
  },
  {
    id: 'community_volunteer',
    title: 'Community or volunteer day',
    description: 'Free RSVP gathering, distribution shift, packing day, or neighborhood meetup.',
    badge: 'Free RSVP',
    defaultKind: 'volunteer',
  },
  {
    id: 'workshop_session',
    title: 'Workshop or info session',
    description: 'In-person or virtual briefing for families, community partners, or board.',
    badge: 'In-person or virtual',
    defaultKind: 'workshop',
  },
];

export const EXTERNAL_EVENT_PLATFORMS: ReadonlyArray<{
  id: 'eventbrite' | 'luma' | 'givebutter' | 'meetup';
  label: string;
  placeholder: string;
  connectHint: string;
}> = [
  {
    id: 'eventbrite',
    label: 'Eventbrite',
    placeholder: 'https://www.eventbrite.com/o/your-organization',
    connectHint: 'Pull past Eventbrite events, attendance, and ticket tiers into Mind Light.',
  },
  {
    id: 'luma',
    label: 'Luma',
    placeholder: 'https://lu.ma/your-organization',
    connectHint: 'Import past Luma calendars, RSVP counts, and event descriptions.',
  },
  {
    id: 'givebutter',
    label: 'Givebutter',
    placeholder: 'https://givebutter.com/your-organization',
    connectHint: 'Bring over past Givebutter fundraiser events and ticket tiers.',
  },
  {
    id: 'meetup',
    label: 'Meetup',
    placeholder: 'https://www.meetup.com/your-group',
    connectHint: 'Import recurring community meetups and volunteer gatherings.',
  },
];

export function mapRawEventRow(raw: Record<string, unknown>): PastEventItem {
  const meta =
    raw.event_metadata && typeof raw.event_metadata === 'object'
      ? (raw.event_metadata as Record<string, unknown>)
      : {};
  const rawPlatform = typeof meta.source_platform === 'string' ? meta.source_platform : 'mindlight';
  const sourcePlatform: PastEventItem['sourcePlatform'] =
    rawPlatform === 'eventbrite' ||
    rawPlatform === 'luma' ||
    rawPlatform === 'givebutter' ||
    rawPlatform === 'meetup'
      ? rawPlatform
      : 'mindlight';

  return {
    id: String(raw.id ?? ''),
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Past Event',
    eventDate: typeof raw.event_date === 'string' ? raw.event_date : null,
    location: typeof raw.location === 'string' ? raw.location : '',
    description: typeof raw.description === 'string' ? raw.description : '',
    eventType: typeof raw.event_type === 'string' ? raw.event_type : 'free',
    ticketPrice:
      raw.ticket_price !== null && raw.ticket_price !== undefined ? String(raw.ticket_price) : '',
    maxCapacity:
      raw.max_capacity !== null && raw.max_capacity !== undefined ? String(raw.max_capacity) : '',
    headerImageUrl: typeof raw.header_image_url === 'string' ? raw.header_image_url : '',
    isVirtual: Boolean(raw.is_virtual),
    virtualLink: typeof raw.virtual_link === 'string' ? raw.virtual_link : '',
    attendees: Number(raw.current_attendees ?? 0) || 0,
    sourcePlatform,
  };
}

export function suggestNextDateFromPast(pastIso: string | null, now = new Date()): string {
  const base = new Date(now.getTime() + 14 * 86_400_000);
  if (!pastIso) return base.toISOString().slice(0, 10);
  const parsed = new Date(pastIso);
  if (Number.isNaN(parsed.getTime())) return base.toISOString().slice(0, 10);
  const bumped = new Date(parsed);
  while (bumped.getTime() <= now.getTime() + 3 * 86_400_000) {
    bumped.setUTCFullYear(bumped.getUTCFullYear() + 1);
  }
  return bumped.toISOString().slice(0, 10);
}

export function buildOrgGroundedEventFallback(
  choice: EventIntentChoiceId,
  ctx: EventOrgContextSummary,
  now = new Date(),
): SynthesizedEventResult {
  const monthYear = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
  }).format(now);
  const org = ctx.orgName.trim() || 'Our Organization';
  const missionClause = ctx.missionSummary.trim()
    ? ` Every detail supports our mission: ${ctx.missionSummary.trim()}`
    : '';
  const recentSignal = ctx.recentNotes[0]?.summary
    ? ` Grounded in recent team notes (${ctx.recentNotes[0].when}).`
    : '';

  if (choice === 'community_volunteer') {
    return {
      kind: 'volunteer',
      title: `${org} Community & Volunteer Day (${monthYear})`,
      description: `Join ${org} neighbors and volunteers for a hands-on community shift.${missionClause}`,
      eventType: 'free',
      ticketPrice: '',
      maxCapacity: '60',
      provenance: `Drafted from ${org} profile and ${monthYear} timing.${recentSignal} Edit anything before publishing.`,
    };
  }

  if (choice === 'workshop_session') {
    return {
      kind: 'workshop',
      title: `${org} Community Briefing & Workshop`,
      description: `A practical session with the ${org} team covering current priorities, resources, and ways to get involved.${missionClause}`,
      eventType: 'free',
      ticketPrice: '',
      maxCapacity: '45',
      provenance: `Drafted from ${org} profile and ${monthYear} timing.${recentSignal} Edit anything before publishing.`,
    };
  }

  return {
    kind: 'fundraiser',
    title: `${org} Community Benefit (${monthYear})`,
    description: `Gather with ${org} supporters to fund frontline community work this season.${missionClause}`,
    eventType: 'donation',
    ticketPrice: '',
    maxCapacity: '120',
    provenance: `Drafted from ${org} profile and ${monthYear} timing.${recentSignal} Edit anything before publishing.`,
  };
}
