import type { DonorInteractionRow, DonorTaskRow } from '@api';
import { donorKeyForDonation } from './donorKey';

/**
 * The donor record's one chronological stream, derived. No React here.
 *
 * The record used to stack a gift-only list beside everything else, which meant
 * a user reading "what has happened with this person" had to merge two lists in
 * their head. This module does that merge once: gifts, logged interactions, and
 * follow-ups become one array of identically-shaped entries, newest first, and
 * the components stay thin enough to be obviously correct.
 *
 * HONESTY. A gift is a gift, never a "touch". Nothing in here manufactures an
 * interaction out of a donation row, and a donor with no logged interactions
 * simply yields the gift entries, which is what the UI then says plainly.
 */

/** Entry kinds. The interaction kinds are carried through as themselves. */
export type ActivityEntryKind =
  'gift' | 'note' | 'call' | 'meeting' | 'email' | 'letter' | 'event' | 'task';

/** The chips above the stream. `notes` covers every logged interaction kind. */
export type ActivityFilter = 'all' | 'gifts' | 'notes' | 'tasks';

export interface ActivityEntry {
  id: string;
  /** ISO instant this entry belongs at in the stream. */
  at: string;
  kind: ActivityEntryKind;
  /** The one bold line. */
  title: string;
  /** The one muted line. Empty string when there is nothing honest to add. */
  detail: string;
  /** Present on gifts only, so the row can render the figure in the money hue. */
  amount?: number;
}

/** The donation fields this model reads. Rows are polymorphic upstream. */
export interface DonationLike {
  id?: unknown;
  donor_email?: unknown;
  donor_name?: unknown;
  amount?: unknown;
  received_date?: unknown;
  created_at?: unknown;
  campaign?: unknown;
  source?: unknown;
  integration_source?: unknown;
  message?: unknown;
}

const MS_PER_DAY = 86_400_000;

const INTERACTION_LABEL: Record<string, string> = {
  note: 'Note',
  call: 'Call',
  meeting: 'Meeting',
  email: 'Email',
  letter: 'Letter',
  event: 'Event',
};

export function formatMoney(value: number): string {
  return `$${Math.round(value || 0).toLocaleString()}`;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function toTime(iso: string): number {
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? 0 : t;
}

/**
 * Whole days between two instants, positive when `iso` is in the past. Calendar
 * days rather than 24-hour blocks would need a timezone the model does not have,
 * so this is deliberately elapsed-time and the labels below say "ago" / "in",
 * never "yesterday at".
 */
export function daysBetween(
  iso: string | null | undefined,
  now: number = Date.now(),
): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.round((now - t) / MS_PER_DAY);
}

/** A short human phrase for an instant, past or future. */
export function relativeTime(iso: string | null | undefined, now: number = Date.now()): string {
  const days = daysBetween(iso, now);
  if (days == null) return '';
  const ago = days >= 0;
  const n = Math.abs(days);
  if (n === 0) return 'today';
  if (n === 1) return ago ? 'yesterday' : 'tomorrow';
  if (n < 30) return ago ? `${n} days ago` : `in ${n} days`;
  const months = Math.round(n / 30);
  if (months < 12) {
    const unit = `${months} month${months === 1 ? '' : 's'}`;
    return ago ? `${unit} ago` : `in ${unit}`;
  }
  const years = Math.round(n / 365);
  const unit = `${years} year${years === 1 ? '' : 's'}`;
  return ago ? `${unit} ago` : `in ${unit}`;
}

/**
 * The date a gift was actually received. `created_at` is the ROW INSERT time,
 * which for imported history is the day of the import, not the gift. Same rule
 * the donor list follows; using created_at here made every imported gift read as
 * days old.
 */
function giftDate(row: DonationLike): string {
  return str(row.received_date) || str(row.created_at);
}

/** Gift entries for one donor, derived from the raw donation rows. */
function giftEntries(donorKey: string, donations: DonationLike[]): ActivityEntry[] {
  if (!donorKey) return [];
  const out: ActivityEntry[] = [];
  for (const row of donations) {
    if (!row || donorKeyForDonation(row) !== donorKey) continue;
    const at = giftDate(row);
    if (!at) continue;
    const amount = Number.parseFloat(String(row.amount ?? 0)) || 0;
    const context = [str(row.campaign), str(row.source) || str(row.integration_source)].filter(
      Boolean,
    );
    const message = str(row.message);
    out.push({
      id: `gift:${String(row.id ?? at)}`,
      at,
      kind: 'gift',
      title: `Gift of ${formatMoney(amount)}`,
      detail: message ? `“${message}”` : context.join(' • '),
      amount,
    });
  }
  return out;
}

/** Interaction entries. The subject is the bold line; the body is the muted one. */
function interactionEntries(interactions: DonorInteractionRow[]): ActivityEntry[] {
  return interactions.map((row) => {
    const label = INTERACTION_LABEL[row.kind] ?? 'Note';
    const subject = str(row.subject);
    const body = str(row.body);
    return {
      id: `interaction:${row.id}`,
      at: row.occurred_at,
      kind: (INTERACTION_LABEL[row.kind] ? row.kind : 'note') as ActivityEntryKind,
      title: subject || label,
      detail: subject ? body : body || `${label} logged`,
    };
  });
}

/**
 * Follow-up entries. A completed task sits at its completion; an open one sits
 * at its deadline, because that is when it matters. An open task with no
 * deadline sits at its creation rather than being dropped.
 */
function taskEntries(tasks: DonorTaskRow[], now: number): ActivityEntry[] {
  return tasks.map((task) => {
    const done = Boolean(task.completed_at);
    const at = task.completed_at || task.due_date || task.created_at;
    return {
      id: `task:${task.id}`,
      at,
      kind: 'task' as const,
      title: task.title,
      detail: done
        ? `Follow-up completed ${relativeTime(task.completed_at, now)}`
        : dueLabel(task.due_date, now),
    };
  });
}

export interface ActivitySources {
  donorKey: string;
  donations?: DonationLike[];
  interactions?: DonorInteractionRow[];
  tasks?: DonorTaskRow[];
  /** Injectable clock, so the tests are deterministic. */
  now?: number;
}

/** Gifts, interactions and follow-ups as ONE stream, newest first. */
export function buildActivityEntries(sources: ActivitySources): ActivityEntry[] {
  const now = sources.now ?? Date.now();
  const entries = [
    ...giftEntries(sources.donorKey, sources.donations ?? []),
    ...interactionEntries(sources.interactions ?? []),
    ...taskEntries(sources.tasks ?? [], now),
  ];
  return entries.filter((e) => Boolean(e.at)).sort((a, b) => toTime(b.at) - toTime(a.at));
}

const NOTE_KINDS = new Set<ActivityEntryKind>([
  'note',
  'call',
  'meeting',
  'email',
  'letter',
  'event',
]);

/** Apply one filter chip. `all` is the identity. */
export function filterActivity(entries: ActivityEntry[], filter: ActivityFilter): ActivityEntry[] {
  if (filter === 'all') return entries;
  if (filter === 'gifts') return entries.filter((e) => e.kind === 'gift');
  if (filter === 'tasks') return entries.filter((e) => e.kind === 'task');
  return entries.filter((e) => NOTE_KINDS.has(e.kind));
}

/** How many entries each chip would show, so a chip can carry its own count. */
export function activityCounts(entries: ActivityEntry[]): Record<ActivityFilter, number> {
  return {
    all: entries.length,
    gifts: filterActivity(entries, 'gifts').length,
    notes: filterActivity(entries, 'notes').length,
    tasks: filterActivity(entries, 'tasks').length,
  };
}

/** Precise deadline wording. Never "soon": the reader gets the actual distance. */
export function dueLabel(dueDate: string | null | undefined, now: number = Date.now()): string {
  const days = daysBetween(dueDate, now);
  if (days == null) return 'No due date';
  if (days === 0) return 'Due today';
  if (days > 0) return days === 1 ? 'Overdue by 1 day' : `Overdue by ${days} days`;
  return `Due ${relativeTime(dueDate, now)}`;
}

/** True when an open task's deadline has passed. */
export function isOverdue(dueDate: string | null | undefined, now: number = Date.now()): boolean {
  const days = daysBetween(dueDate, now);
  return days != null && days > 0;
}
