/**
 * This week on Home: what is due today and in the six days after it, from every page, as one
 * list nearest first. Pure, so the `week` face and Phil's sentence count the same things.
 * Each source keeps its own page's rule for what is still owed: an application not yet
 * submitted or decided, on its own reminder date else the funder's deadline (the Grants
 * portfolio's order); a bill not paid; an installment not fully received or written off, on
 * a pledge still open; an event not cancelled; an open task given to the viewer. Payroll
 * has no recorded date anywhere, so the week never lists payroll.
 */
import { isOpenMemberTask, type NonprofitMemberTaskRow, type PledgeWithInstallments } from '@api';
import { toDisplayStatus } from '@config/grantApplicationStatus';

export type HomeDatedKind = 'grant' | 'bill' | 'pledge' | 'event' | 'task';

export interface HomeDatedItem {
  /** `<kind>:<row id>`, unique across kinds. */
  id: string;
  kind: HomeDatedKind;
  title: string;
  /** The day it falls on, YYYY-MM-DD, in the viewer's time zone. */
  day: string;
  /** What is owed that day, when the record holds an amount. */
  amount: number | null;
}

export interface HomeWeek {
  /** Today and six days after it, YYYY-MM-DD. */
  from: string;
  to: string;
  /** Nearest first. Also empty while a source loads or after one failed: read `reads`. */
  items: HomeDatedItem[];
}

/** The rows each source read returns, as `@api` hands them over. */
export interface HomeWeekSources {
  applications: readonly unknown[];
  bills: readonly unknown[];
  pledges: readonly PledgeWithInstallments[];
  events: readonly unknown[];
  tasks: readonly NonprofitMemberTaskRow[];
}

const DAYS_AFTER_TODAY = 6;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const SETTLED_GRANT = new Set(['submitted', 'awarded', 'declined']);
/** `pledges_status_check` permits active, fulfilled, written_off and cancelled. */
const CLOSED_PLEDGE = new Set(['fulfilled', 'written_off', 'cancelled']);

type Row = Record<string, unknown>;
const asRow = (raw: unknown): Row => (raw && typeof raw === 'object' ? (raw as Row) : {});

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function money(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

const cents = (value: unknown): number => Math.round((money(value) ?? 0) * 100);

/** A date as its local calendar day, YYYY-MM-DD. */
export function isoDay(at: Date): string {
  const month = String(at.getMonth() + 1).padStart(2, '0');
  return `${at.getFullYear()}-${month}-${String(at.getDate()).padStart(2, '0')}`;
}

/** A bare date is its own day, never shifted; a timestamp is read in local time. */
export function dayOf(value: unknown): string | null {
  const stored = text(value);
  if (!stored) return null;
  if (DATE_ONLY.test(stored)) return stored;
  const at = new Date(stored);
  return Number.isNaN(at.getTime()) ? null : isoDay(at);
}

export function weekWindow(now: Date): Pick<HomeWeek, 'from' | 'to'> {
  const last = new Date(now.getFullYear(), now.getMonth(), now.getDate() + DAYS_AFTER_TODAY);
  return { from: isoDay(now), to: isoDay(last) };
}

/** One dated item, or none when the row has no id or no usable date. */
function item(kind: HomeDatedKind, id: unknown, title: string, day: string | null, owed?: number) {
  if (typeof id !== 'string' || id === '' || !day) return [];
  return [{ id: `${kind}:${id}`, kind, title, day, amount: owed ?? null }];
}

function grantItems(rows: readonly unknown[]): HomeDatedItem[] {
  return rows.map(asRow).flatMap((row) => {
    if (SETTLED_GRANT.has(toDisplayStatus(text(row.status)).key)) return [];
    const opportunity = asRow(row.grant_opportunity);
    const date = text(row.reminder_date) ?? text(opportunity.deadline);
    const title = text(opportunity.title) ?? text(opportunity.funder_name);
    return item('grant', row.id, title ?? 'Untitled application', dayOf(date));
  });
}

function billItems(rows: readonly unknown[]): HomeDatedItem[] {
  return rows.map(asRow).flatMap((row) => {
    if (row.status === 'paid') return [];
    const vendor = text(asRow(row.vendors).name) ?? text(row.description) ?? 'Vendor bill';
    return item('bill', row.id, vendor, dayOf(row.due_date), money(row.amount) ?? undefined);
  });
}

function pledgeItems(pledges: readonly PledgeWithInstallments[]): HomeDatedItem[] {
  return pledges
    .filter((pledge) => !CLOSED_PLEDGE.has(pledge.status))
    .flatMap((pledge) => pledge.installments ?? [])
    .flatMap((part) => {
      const owed = cents(part.amount) - cents(part.received_amount);
      if (part.status === 'written_off' || owed <= 0) return [];
      return item('pledge', part.id, 'Pledge payment', dayOf(part.due_date), owed / 100);
    });
}

function eventItems(rows: readonly unknown[]): HomeDatedItem[] {
  return rows.map(asRow).flatMap((row) => {
    if (row.status === 'cancelled') return [];
    return item('event', row.id, text(row.title) ?? 'Upcoming event', dayOf(row.event_date));
  });
}

function taskItems(rows: readonly NonprofitMemberTaskRow[]): HomeDatedItem[] {
  return rows
    .filter(isOpenMemberTask)
    .flatMap((row) => item('task', row.id, text(row.title) ?? 'Assigned task', dayOf(row.due_date)));
}

/** The week's dated items, nearest first, then by kind and title so the order is stable. */
export function buildHomeWeek(sources: HomeWeekSources, now: Date): HomeWeek {
  const { from, to } = weekWindow(now);
  const items = [
    ...grantItems(sources.applications),
    ...billItems(sources.bills),
    ...pledgeItems(sources.pledges),
    ...eventItems(sources.events),
    ...taskItems(sources.tasks),
  ].filter((dated) => dated.day >= from && dated.day <= to);
  items.sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      a.kind.localeCompare(b.kind) ||
      a.title.localeCompare(b.title) ||
      a.id.localeCompare(b.id),
  );
  return { from, to, items };
}
