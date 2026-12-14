import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { financialsApi, fiscalPeriodsApi, grantMilestonesApi, grantsApi } from '@api';
import { radius, typography } from '@styles/tokens';
import type { EventRsvpSummary, EventSummary } from '../../EventComponents';
import { EVENT_WORKSPACE_TOKENS as T, eventsGlass, ON_ACCENT } from '../../theme/workspaceTokens';

export type CalendarCategory = 'event' | 'grant' | 'finance';
export type CalendarSourceLabel = 'Events' | 'Grants' | 'Finances';

export interface CalendarDateEntry {
  id: string;
  kind: CalendarCategory;
  dateKey: string;
  year: number;
  month: number;
  day: number;
  monthShort: string;
  title: string;
  sourceLabel: CalendarSourceLabel;
  subtitle: string;
  eventId?: string;
}

export interface CalendarGridCell {
  key: string;
  day: number | null;
  isToday: boolean;
  entries: CalendarDateEntry[];
  primaryKind: CalendarCategory | null;
}

type LooseRow = Record<string, unknown>;

export interface OrganizationCalendarInput {
  nonprofitId?: string | null;
  events?: EventSummary[];
  rsvps?: EventRsvpSummary[];
  grantApplications?: LooseRow[];
  grantMilestones?: LooseRow[];
  fiscalPeriods?: LooseRow[];
  recurringExpenses?: LooseRow[];
  vendorInvoices?: LooseRow[];
}

export const MONDAY_FIRST_WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;
export const MONDAY_FIRST_WEEKDAYS_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

const row = (gap = 10, justifyContent?: string): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap,
  ...(justifyContent ? { justifyContent } : {}),
});
const col = (gap = 12): React.CSSProperties => ({ display: 'flex', flexDirection: 'column', gap });
const grid = (cols: string, gap: number | string): React.CSSProperties => ({
  display: 'grid',
  gridTemplateColumns: cols,
  gap,
});
const pillBtn = (bg: string, color: string, border = 'none'): React.CSSProperties => ({
  minHeight: '44px',
  padding: '7px 14px',
  borderRadius: radius.md,
  background: bg,
  color,
  border,
  fontSize: 12.5,
  fontWeight: typography.semibold,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
});
const chipBase: React.CSSProperties = {
  padding: '3px 6px',
  borderRadius: 5,
  background: T.card,
  fontSize: 10.5,
  fontWeight: typography.semibold,
  lineHeight: 1.25,
};
const centerFlex: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
};
const resetBtn: React.CSSProperties = {
  background: 'none',
  border: 'none',
  textAlign: 'left',
  cursor: 'pointer',
  fontFamily: 'inherit',
};
const serif22: React.CSSProperties = {
  fontFamily: typography.serif,
  fontSize: 22,
  fontWeight: typography.semibold,
  color: T.ink,
};
const eyebrowBase: React.CSSProperties = {
  fontSize: 11,
  fontWeight: typography.bold,
  letterSpacing: '0.07em',
};
const cellBox: React.CSSProperties = { minHeight: 72, padding: 7, borderRadius: 8 };
const surface = eventsGlass('surface');
const borderSub = `1px solid ${T.borderSubtle}`;
const borderStr = `1px solid ${T.borderStrong}`;

export const EVENTS_UI: Record<string, React.CSSProperties> = {
  card: { ...surface, borderRadius: radius['2xl'], padding: '20px 22px', ...col(12) },
  feedNote: { ...surface, borderRadius: radius.xl, padding: '14px 16px' },
  between: row(10, 'space-between'),
  row8: row(8),
  row16: row(16),
  col14: col(14),
  eyebrow: { ...eyebrowBase, color: T.muted },
  accentEyebrow: { ...eyebrowBase, color: 'var(--ml-accent-events)' },
  btn: pillBtn(T.card, T.ink, borderStr),
  ghostBtn: { ...pillBtn('transparent', T.ink, borderSub), padding: '4px 10px', fontSize: 11.5 },
  approveBtn: pillBtn(T.ink, T.card),
  newBtn: { ...pillBtn(T.accent, ON_ACCENT), ...centerFlex, gap: 6 },
  navBtn: { ...pillBtn(T.card, T.ink, borderStr), ...centerFlex, minWidth: '44px', padding: 0 },
  weekdays: {
    ...grid('repeat(7, 1fr)', 6),
    ...eyebrowBase,
    textAlign: 'center',
    fontSize: 10.5,
    color: T.muted,
  },
  shortWeek: { ...grid('repeat(7, 1fr)', 4), textAlign: 'center', fontSize: 11, color: T.muted },
  grid: grid('repeat(7, 1fr)', 6),
  emptyCell: { ...cellBox, border: borderSub, background: T.inkWash, opacity: 0.35 },
  dayCell: { ...cellBox, ...col(4) },
  chip: chipBase,
  chipBtn: { ...chipBase, ...resetBtn },
  dateBadge: {
    ...centerFlex,
    ...col(0),
    width: 56,
    height: 56,
    borderRadius: 12,
    background: T.accentSoft,
    color: 'var(--ml-accent-events)',
    flexShrink: 0,
  },
  dateChip: {
    width: 44,
    padding: '5px 0',
    borderRadius: 8,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: typography.bold,
    flexShrink: 0,
  },
  h2: { ...serif22, margin: 0 },
  metricsGrid: {
    ...grid('repeat(3, 1fr)', 14),
    padding: '14px 0',
    borderTop: borderSub,
    borderBottom: borderSub,
  },
  metricVal: { ...serif22, marginTop: 2 },
  metricSub: {
    fontFamily: typography.family,
    fontSize: 13,
    fontWeight: typography.normal,
    color: T.muted,
  },
  philRow: {
    ...row(12),
    padding: '12px 14px',
    borderRadius: 10,
    background: T.accentSoft,
    border: borderSub,
  },
  calList: { borderTop: borderSub, paddingTop: 10, ...col(6), fontSize: 12.5 },
  calEventBtn: { ...resetBtn, minHeight: '44px', padding: '4px 0', fontSize: 12.5 },
  cardGrid: grid('repeat(auto-fill, minmax(280px, 1fr))', '1rem'),
};

export const formatMonthLong = (month: number) =>
  new Date(2026, month, 1).toLocaleString('en-US', { month: 'long' });

export const formatMonthShort = (month: number) =>
  new Date(2026, month, 1).toLocaleString('en-US', { month: 'short' }).toUpperCase();

export function getCalendarCategoryTone(kind: CalendarCategory): { ink: string; softBg: string } {
  if (kind === 'grant')
    return { ink: 'var(--ml-letter-accent)', softBg: 'var(--ml-letter-accent-soft)' };
  if (kind === 'finance') return { ink: T.success, softBg: T.successSoft };
  return { ink: 'var(--ml-accent-events)', softBg: T.accentSoft };
}

export function parseCalendarDateParts(raw: unknown) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const trimmed = raw.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.000)?Z)?$/.exec(trimmed);
  if (m) {
    const [year, month, day] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
    if (month < 0 || month > 11 || day < 1 || day > 31) return null;
    return { year, month, day, dateKey: `${m[1]}-${m[2]}-${m[3]}` };
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  const [year, month, day] = [d.getFullYear(), d.getMonth(), d.getDate()];
  const dateKey = `${String(year).padStart(4, '0')}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, dateKey };
}

export const getMondayFirstOffset = (year: number, month: number) =>
  (new Date(year, month, 1).getDay() + 6) % 7;

export function buildMonthGridCells(
  year: number,
  month: number,
  entries: CalendarDateEntry[],
  today: Date = new Date(),
): CalendarGridCell[] {
  const lead = getMondayFirstOffset(year, month);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const byDay = new Map<number, CalendarDateEntry[]>();
  for (const e of entries) {
    if (e.year === year && e.month === month) byDay.set(e.day, [...(byDay.get(e.day) ?? []), e]);
  }
  const cells: CalendarGridCell[] = [];
  for (let i = 0; i < lead; i += 1) {
    cells.push({ key: `lead-${i}`, day: null, isToday: false, entries: [], primaryKind: null });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dayEntries = byDay.get(day) ?? [];
    const isToday =
      today.getFullYear() === year && today.getMonth() === month && today.getDate() === day;
    const [key, primaryKind] = [`d-${year}-${month}-${day}`, dayEntries[0]?.kind ?? null];
    cells.push({ key, day, isToday, entries: dayEntries, primaryKind });
  }
  const rem = cells.length % 7;
  for (let i = 0; rem !== 0 && i < 7 - rem; i += 1) {
    cells.push({ key: `trail-${i}`, day: null, isToday: false, entries: [], primaryKind: null });
  }
  return cells;
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : '');
const dueLabel = (base: string) => (base.toLowerCase().includes('due') ? base : `${base} due`);

export function buildOrganizationCalendarEntries(
  input: OrganizationCalendarInput,
): CalendarDateEntry[] {
  const entries: CalendarDateEntry[] = [];
  const rsvps = input.rsvps ?? [];
  const add = (
    id: string,
    kind: CalendarCategory,
    raw: unknown,
    title: string,
    sourceLabel: CalendarSourceLabel,
    subtitle: string = sourceLabel,
    eventId?: string,
  ) => {
    const p = parseCalendarDateParts(raw);
    if (!p) return;
    const [monthShort, extra] = [formatMonthShort(p.month), eventId ? { eventId } : {}];
    entries.push({ id, kind, ...p, monthShort, title, sourceLabel, subtitle, ...extra });
  };

  for (const ev of input.events ?? []) {
    const going = rsvps.filter((r) => r?.event_id === ev.id && r?.status !== 'cancelled').length;
    const cap = typeof ev.max_capacity === 'number' && ev.max_capacity > 0 ? ev.max_capacity : null;
    const sub = cap ? `${going} of ${cap} signed up` : going > 0 ? `${going} signed up` : 'Events';
    const [id, title] = [`event-${ev.id}`, ev.title || 'Untitled event'];
    add(id, 'event', ev.event_date, title, 'Events', sub, ev.id);
  }
  for (const app of input.grantApplications ?? []) {
    if (app.status === 'rejected' || app.status === 'declined') continue;
    const opp = (app.grant_opportunity as LooseRow | null) ?? {};
    const raw = opp.deadline ?? app.deadline ?? app.submission_deadline;
    const base = str(opp.funder_name) || str(opp.title) || str(app.title) || 'Grant';
    add(`grant-app-${String(app.id ?? raw)}`, 'grant', raw, dueLabel(base), 'Grants');
  }
  for (const ms of input.grantMilestones ?? []) {
    if (ms.status === 'done' || ms.status === 'skipped') continue;
    const title = str(ms.title) || 'Grant milestone due';
    add(`grant-ms-${String(ms.id ?? ms.due_date)}`, 'grant', ms.due_date, title, 'Grants');
  }
  for (const fp of input.fiscalPeriods ?? []) {
    if (fp.status === 'closed' || fp.status === 'locked') continue;
    const id = `fin-fp-${String(fp.id ?? fp.period_end)}`;
    add(id, 'finance', fp.period_end, 'Period close deadline', 'Finances');
  }
  for (const rec of input.recurringExpenses ?? []) {
    if (rec.is_active === false || rec.status === 'cancelled') continue;
    const raw = rec.next_due_date ?? rec.due_date;
    const title =
      str(rec.name) || str(rec.description) || str(rec.category) || 'Recurring obligation';
    add(`fin-rec-${String(rec.id ?? raw)}`, 'finance', raw, title, 'Finances');
  }
  for (const inv of input.vendorInvoices ?? []) {
    if (inv.status === 'paid' || inv.status === 'cancelled') continue;
    const v = (inv.vendors as LooseRow | null) ?? {};
    const base = str(v.name) || str(inv.vendor_name) || str(inv.invoice_number) || 'Vendor invoice';
    const id = `fin-inv-${String(inv.id ?? inv.due_date)}`;
    add(id, 'finance', inv.due_date, dueLabel(base), 'Finances');
  }
  return entries.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}

export function resolveInitialCalendarMonth(
  events: EventSummary[] = [],
  now: Date = new Date(),
): Date {
  const dates = events
    .map((e) => parseCalendarDateParts(e.event_date))
    .filter((p): p is NonNullable<typeof p> => p !== null)
    .map((p) => new Date(p.year, p.month, p.day));
  if (dates.length === 0) return new Date(now.getFullYear(), now.getMonth(), 1);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const upcoming = dates
    .filter((d) => d.getTime() >= todayStart)
    .sort((a, b) => a.getTime() - b.getTime());
  const chosen = upcoming[0] ?? dates.sort((a, b) => b.getTime() - a.getTime())[0];
  return new Date(chosen.getFullYear(), chosen.getMonth(), 1);
}

const asRows = (r: PromiseSettledResult<{ data?: unknown } | undefined>): LooseRow[] =>
  r.status === 'fulfilled' && Array.isArray(r.value?.data) ? (r.value.data as LooseRow[]) : [];

export function useOrganizationCalendar(params: OrganizationCalendarInput) {
  const { nonprofitId = null } = params;
  const [loaded, setLoaded] = useState<OrganizationCalendarInput>({});

  useEffect(() => {
    if (!nonprofitId) return undefined;
    let cancelled = false;
    void Promise.allSettled([
      grantsApi?.listApplicationsEnriched?.(nonprofitId),
      grantMilestonesApi?.listForNonprofit?.(nonprofitId),
      fiscalPeriodsApi?.list?.(nonprofitId),
      financialsApi?.listRecurringExpenses?.(nonprofitId),
      financialsApi?.listInvoices?.(nonprofitId),
    ]).then(([apps, ms, fps, recs, invs]) => {
      if (cancelled) return;
      setLoaded({
        grantApplications: asRows(apps),
        grantMilestones: asRows(ms),
        fiscalPeriods: asRows(fps),
        recurringExpenses: asRows(recs),
        vendorInvoices: asRows(invs),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  const entries = useMemo(() => {
    const clean = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined),
    ) as OrganizationCalendarInput;
    return buildOrganizationCalendarEntries({ ...loaded, ...clean });
  }, [loaded, params]);
  return { entries };
}
