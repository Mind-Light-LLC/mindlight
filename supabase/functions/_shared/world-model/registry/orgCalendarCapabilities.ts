/**
 * check_org_calendar: the organization's own calendar, read in one place (cell T18,
 * thread 1). "Is Saturday Feb 20 open?" had no honest answer: events, grant
 * deadlines and team task due dates live in three tables and no verb read them
 * together, so the working line could not truthfully say "Checked the team calendar".
 *
 * WHAT "TEAM CALENDAR" MEANS. Open decision #2 defaults to Mind Light's own events
 * and deadlines. No Google or Outlook connector is read, and nothing is held or
 * booked: this verb only reads.
 *
 * ONLY WHAT THE PERSON CAN ALREADY SEE. `ctx.db` is the service-role client, so RLS
 * does not run here. The handler applies each table's live SELECT policy itself
 * (probed 2026-12-10, attested at
 * `.claude/plans/phil-event-discovery-calendar/schema-attestation.md`):
 *   - nonprofit_events: a member of the org (an active or approved team seat or
 *     admin row, or the org owner) sees every event, drafts included. Anyone else
 *     sees only published, public, non-draft events, or ones they host.
 *   - nonprofit_grant_applications: `user_has_capability(org, 'feature:grant_orchestrator')`,
 *     that is an `active` team seat holding the capability or a founder, executive
 *     director, owner or admin role.
 *   - nonprofit_member_tasks: anyone with a team seat in the org.
 * The policies' platform-admin and test-org bypasses are not mirrored: narrower is
 * the safe direction. A source this seat cannot read is named in `notIncluded`
 * without saying whether it holds anything.
 *
 * Product fact, not a model fact: the date window and per-source caps size a
 * calendar answer, not a token budget. No `any`, no em dashes.
 */

import type {
  Capability,
  CapabilityContext,
  CapabilityHandler,
  SupabaseFilterBuilder,
} from './types.ts';
import { clampLimit } from './helpers.ts';
import { isOpenApplicationStatus } from './grantApplicationCapabilities.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_SPAN_DAYS = 30;
const MAX_SPAN_DAYS = 92;
const SCAN_CAP = 100;
const MEMBER_STATUSES: ReadonlySet<string> = new Set(['active', 'approved']);
const GRANT_ROLES: ReadonlySet<string> = new Set([
  'founder',
  'executive_director',
  'owner',
  'admin',
]);
const OPEN_TASK_STATUSES: readonly string[] = ['open', 'in_progress', 'pending_approval'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type CalendarItemKind = 'event' | 'grant_deadline' | 'task_due';

export interface CalendarItem {
  kind: CalendarItemKind;
  id: string;
  title: string;
  at: string;
  day: string;
  timezone: string;
  status: string | null;
  isDraft?: boolean;
  endsAt?: string | null;
  location?: string | null;
}

/** What this person may read on the calendar, from their own seat rows. */
export interface CalendarSeat {
  member: boolean;
  teamSeat: boolean;
  grantReader: boolean;
}

type Row = Record<string, unknown>;

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const memberStatus = (v: unknown): boolean =>
  v == null || MEMBER_STATUSES.has(text(v).toLowerCase());

/** The seat rules above, from the asker's team, admin and owner rows. Pure. */
export function calendarSeatFrom(
  teamRows: readonly Row[],
  adminRows: readonly Row[],
  isOwner: boolean,
): CalendarSeat {
  const activeTeam = teamRows.filter((r) => memberStatus(r.status));
  const grantReader = teamRows.some((r) => {
    if (text(r.status).toLowerCase() !== 'active') return false;
    const caps = Array.isArray(r.capabilities) ? r.capabilities : [];
    return (
      caps.includes('feature:grant_orchestrator') || GRANT_ROLES.has(text(r.role).toLowerCase())
    );
  });
  const member = isOwner || activeTeam.length > 0 || adminRows.some((r) => memberStatus(r.status));
  return { member, teamSeat: activeTeam.length > 0, grantReader };
}

async function rowsOf(query: SupabaseFilterBuilder): Promise<Row[]> {
  const { data, error } = await query;
  if (error) throw new Error('calendar read failed');
  return (Array.isArray(data) ? data : []).filter(
    (r): r is Row => typeof r === 'object' && r !== null,
  );
}

async function loadSeat(ctx: CapabilityContext, nonprofitId: string): Promise<CalendarSeat> {
  const userId = ctx.userId;
  if (!userId) return { member: false, teamSeat: false, grantReader: false };
  const [team, admins, org] = await Promise.all([
    rowsOf(
      ctx.db
        .from('nonprofit_team')
        .select('role, status, capabilities')
        .eq('nonprofit_id', nonprofitId)
        .eq('profile_id', userId)
        .limit(5),
    ),
    rowsOf(
      ctx.db
        .from('nonprofit_admins')
        .select('status')
        .eq('nonprofit_id', nonprofitId)
        .eq('user_id', userId)
        .limit(5),
    ),
    rowsOf(ctx.db.from('nonprofits').select('owner_id').eq('id', nonprofitId).limit(1)),
  ]);
  return calendarSeatFrom(
    team,
    admins,
    org.some((r) => r.owner_id === userId),
  );
}

/** The calendar day of an instant in a timezone, YYYY-MM-DD; UTC when the zone is unknown. */
export function localDay(iso: string, timezone: string): { day: string; timezone: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { day: '', timezone: 'UTC' };
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    return { day: `${get('year')}-${get('month')}-${get('day')}`, timezone };
  } catch {
    return { day: d.toISOString().slice(0, 10), timezone: 'UTC' };
  }
}

const addDays = (day: string, n: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

interface Window {
  start: string;
  end: string;
  date: string | null;
}

/** Resolve the asked window. Returns an error sentence for a malformed date. Pure. */
export function resolveWindow(args: Record<string, unknown>, today: string): Window | string {
  const pick = (k: string): string | null | 'bad' => {
    const v = args[k];
    if (v == null || v === '') return null;
    return typeof v === 'string' && DATE_RE.test(v) && !Number.isNaN(Date.parse(v)) ? v : 'bad';
  };
  const date = pick('date');
  const startArg = pick('startDate');
  const endArg = pick('endDate');
  if (date === 'bad' || startArg === 'bad' || endArg === 'bad') {
    return 'Dates must be written as YYYY-MM-DD.';
  }
  const start = startArg ?? date ?? today;
  let end = endArg ?? (date && !startArg ? date : addDays(start, DEFAULT_SPAN_DAYS));
  if (end < start) return 'endDate must be on or after startDate.';
  if (end > addDays(start, MAX_SPAN_DAYS)) end = addDays(start, MAX_SPAN_DAYS);
  return { start, end, date };
}

function eventItem(r: Row): CalendarItem | null {
  const at = text(r.event_date);
  if (!at) return null;
  const { day, timezone } = localDay(at, text(r.timezone) || 'UTC');
  const status = text(r.status) || null;
  return {
    kind: 'event',
    id: String(r.id ?? ''),
    title: text(r.title) || 'Untitled event',
    at,
    day,
    timezone,
    status,
    isDraft: status === 'draft' || r.is_published !== true,
    endsAt: text(r.end_time) || null,
    location: text(r.venue) || text(r.location) || null,
  };
}

function publicEvent(r: Row, userId: string | null): boolean {
  const open = r.is_published === true && r.is_public === true && text(r.status) !== 'draft';
  return open || (userId !== null && r.host_id === userId);
}

const handler: CapabilityHandler = async (args, ctx) => {
  const nonprofitId = ctx.nonprofitId;
  if (!nonprofitId) return { ok: false, error: 'nonprofitId required' };
  const window = resolveWindow(args, new Date().toISOString().slice(0, 10));
  if (typeof window === 'string') return { ok: false, error: window };
  const limit = clampLimit(args.limit, 1, 25, 15);
  const fromIso = `${addDays(window.start, -1)}T00:00:00Z`;
  const toIso = `${addDays(window.end, 2)}T00:00:00Z`;
  const inWindow = (item: CalendarItem | null): item is CalendarItem =>
    item !== null && item.day >= window.start && item.day <= window.end;

  try {
    const seat = await loadSeat(ctx, nonprofitId);
    const eventRows = await rowsOf(
      ctx.db
        .from('nonprofit_events')
        .select(
          'id, title, event_date, end_time, location, venue, status, is_published, is_public, host_id, timezone',
        )
        .eq('nonprofit_id', nonprofitId)
        .gte('event_date', fromIso)
        .lte('event_date', toIso)
        .order('event_date', { ascending: true })
        .limit(SCAN_CAP),
    );
    const events = eventRows
      .filter((r) => seat.member || publicEvent(r, ctx.userId))
      .map(eventItem)
      .filter(inWindow)
      .slice(0, limit);

    const grants = seat.grantReader
      ? (
          await rowsOf(
            ctx.db
              .from('nonprofit_grant_applications')
              .select('id, title, grant_name, funder_name, deadline, status')
              .eq('nonprofit_id', nonprofitId)
              .gte('deadline', fromIso)
              .lte('deadline', toIso)
              .order('deadline', { ascending: true })
              .limit(SCAN_CAP),
          )
        )
          .filter(
            (r) =>
              isOpenApplicationStatus(r.status) && text(r.status).toLowerCase() !== 'submitted',
          )
          .map((r): CalendarItem => {
            const at = text(r.deadline);
            const funder = text(r.funder_name);
            const name = text(r.title) || text(r.grant_name) || 'Grant application';
            return {
              kind: 'grant_deadline',
              id: String(r.id ?? ''),
              title: funder ? `${name} (${funder}) deadline` : `${name} deadline`,
              at,
              ...localDay(at, 'UTC'),
              status: text(r.status) || null,
            };
          })
          .filter(inWindow)
          .slice(0, limit)
      : [];

    const tasks = seat.teamSeat
      ? (
          await rowsOf(
            ctx.db
              .from('nonprofit_member_tasks')
              .select('id, title, due_date, status')
              .eq('nonprofit_id', nonprofitId)
              .in('status', [...OPEN_TASK_STATUSES])
              .gte('due_date', fromIso)
              .lte('due_date', toIso)
              .order('due_date', { ascending: true })
              .limit(SCAN_CAP),
          )
        )
          .map((r): CalendarItem => {
            const at = text(r.due_date);
            return {
              kind: 'task_due',
              id: String(r.id ?? ''),
              title: `${text(r.title) || 'Team task'} due`,
              at,
              ...localDay(at, 'UTC'),
              status: text(r.status) || null,
            };
          })
          .filter(inWindow)
          .slice(0, limit)
      : [];

    const items = [...events, ...grants, ...tasks].sort((a, b) => a.at.localeCompare(b.at));
    const notIncluded: string[] = [];
    if (!seat.grantReader) notIncluded.push('Grant deadlines are not included for this seat.');
    if (!seat.teamSeat) notIncluded.push('Team task due dates are not included for this seat.');
    const onDate = window.date
      ? (() => {
          const sameDay = items.filter((i) => i.day === window.date);
          return { date: window.date, clear: sameDay.length === 0, items: sameDay };
        })()
      : null;

    return {
      ok: true,
      data: {
        nonprofitId,
        window: { start: window.start, end: window.end },
        counts: { events: events.length, grantDeadlines: grants.length, tasksDue: tasks.length },
        items,
        onDate,
        notIncluded,
        coverage:
          "Mind Light's own events, grant deadlines and team task due dates only. " +
          'No Google or Outlook calendar is connected, and nothing was held or booked.',
      },
      provenance: { source: 'nonprofit_events', asOf: new Date().toISOString() },
    };
  } catch {
    return { ok: false, error: 'Could not read the team calendar right now.' };
  }
};

const checkOrgCalendar: Capability = {
  name: 'check_org_calendar',
  description:
    'Use when the user asks whether a date is open or free, what is on the team calendar, ' +
    'what is coming up on a day or in a date range, or before proposing a date for a new event. ' +
    "Reads this organization's own calendar in Mind Light: its events (drafts included), open " +
    'grant application deadlines and open team task due dates, each only as far as this person ' +
    'can already see them. Pass date (YYYY-MM-DD) to check one day; onDate.clear says whether ' +
    'anything is on it. Pass startDate and endDate for a range (at most 92 days, default the ' +
    'next 30). Returns items with kind, title, at, day and status, plus notIncluded. Does NOT ' +
    'read Google or Outlook calendars and does not hold or book a date. Do NOT use for event ' +
    'attendance or details (use list_recent_events).',
  access: 'read',
  scope: 'workspace',
  domain: 'events',
  input: {
    type: 'object',
    properties: {
      date: { type: 'string', description: 'One day to check, YYYY-MM-DD.' },
      startDate: { type: 'string', description: 'First day of the range, YYYY-MM-DD.' },
      endDate: { type: 'string', description: 'Last day of the range, YYYY-MM-DD.' },
      limit: {
        type: 'integer',
        description: 'Maximum items of each kind (1-25). Default 15.',
        minimum: 1,
        maximum: 25,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: "The org's own calendar items in the window, soonest first.",
    fields: {
      window: { type: 'object' },
      counts: { type: 'object' },
      items: { type: 'array' },
      onDate: { type: ['object', 'null'] },
      notIncluded: { type: 'array' },
    },
  },
  preconditions: { requiresAuth: true },
  handler,
  tags: ['calendar', 'events', 'deadlines'],
};

export const ORG_CALENDAR_CAPABILITIES: readonly Capability[] = Object.freeze([checkOrgCalendar]);
