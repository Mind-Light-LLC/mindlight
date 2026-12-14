/**
 * One digest row per workspace, for one time window. Pure: raw rows in, at
 * most one row out per workspace (null when nothing happened there).
 *
 * Every row is an aggregate over its workspace ("3 new gifts, $2,150"), never a
 * list of single events, so it never repeats a "since you were last here" line
 * (collision #13 in the threads 1 to 9 plan). What is waiting on the asker
 * (sections in review assigned to them, Phil approvals routed to them, a grant
 * deadline they own) is current state, so it shows in every window.
 *
 * Teammates are named (decision #6). No `any`. No em dashes.
 */

import type {
  DigestRaw,
  DigestSource,
  DigestStampedRow,
  DigestWorkspace,
} from './activityDigest.port.ts';
import { EVENT_LOOKAHEAD_DAYS } from './activityDigest.port.ts';

export type DigestBadgeTone = 'needs_you' | 'info' | 'done';

export interface DigestRowDraft {
  workspace: DigestWorkspace;
  headline: string;
  detail: string | null;
  by: string | null;
  badge: { label: string; tone: DigestBadgeTone };
}

export interface RowContext {
  raw: DigestRaw;
  since: Date;
  now: Date;
  userId: string | null;
}

const DAY_MS = 86_400_000;

function ms(iso: string | null | undefined): number {
  const t = Date.parse(iso ?? '');
  return Number.isFinite(t) ? t : Number.NaN;
}

function inWindow(iso: string | null | undefined, ctx: RowContext): boolean {
  const t = ms(iso);
  return t >= ctx.since.getTime() && t <= ctx.now.getTime();
}

/** "3 gifts", or "200+ gifts" when the read cap cut the source short. */
export function counted(n: number, noun: string, capped = false): string {
  const word = n === 1 ? noun : `${noun}s`;
  return `${n}${capped ? '+' : ''} ${word}`;
}

/** "$2,150", or "$12.50". USD only; the caller drops other currencies first. */
export function usd(amount: number): string {
  const whole = Number.isInteger(amount);
  return amount.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  });
}

/** "Fri, Dec 11", read in UTC (no org timezone column exists; decision #5). */
export function shortDate(iso: string): string {
  const at = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(at.getTime())) return iso.slice(0, 10);
  return at.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/** "Maria Chen", "Maria Chen and you", "Maria Chen, Dev Patel and 2 others". */
export function namePeople(ids: readonly (string | null)[], ctx: RowContext): string | null {
  const names: string[] = [];
  for (const id of ids) {
    if (!id) continue;
    const name = id === ctx.userId ? 'you' : ctx.raw.teammates[id];
    if (name && !names.includes(name)) names.push(name);
  }
  if (names.length === 0) return null;
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  const rest = names.length - 2;
  return `${names[0]}, ${names[1]} and ${rest} other${rest === 1 ? '' : 's'}`;
}

const NEEDS_YOU = { label: 'Needs you', tone: 'needs_you' } as const;

function info(label: string): DigestRowDraft['badge'] {
  return { label, tone: 'info' };
}

function grantsRow(ctx: RowContext): DigestRowDraft | null {
  const { sections, waitingSections, deadlines } = ctx.raw;
  const changed = sections.rows.filter((s) => inWindow(s.updatedAt, ctx));
  const finished = changed.filter((s) => s.status === 'done');
  const waiting = waitingSections.rows;
  const deadline = deadlines.rows[0] ?? null;
  if (changed.length === 0 && waiting.length === 0 && !deadline) return null;
  const mineDue = deadline !== null && deadline.ownerId !== null && deadline.ownerId === ctx.userId;
  const headline =
    waiting.length > 0
      ? `${counted(waiting.length, 'grant section', waitingSections.capped)} waiting on you`
      : finished.length > 0
        ? `${counted(finished.length, 'grant section', sections.capped)} finished`
        : changed.length > 0
          ? `${counted(changed.length, 'grant section', sections.capped)} updated`
          : 'A grant deadline is coming up';
  const moving = changed.length - finished.length;
  const detail = [
    waiting.length > 0 && finished.length > 0 ? `${finished.length} finished.` : '',
    moving > 0 && (waiting.length > 0 || finished.length > 0) ? `${moving} more in progress.` : '',
    deadline ? `Next deadline: ${deadline.title}, due **${shortDate(deadline.dueDate)}**.` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const actors = changed.map((s) =>
    s.approvedAt && inWindow(s.approvedAt, ctx) ? s.approvedBy : s.assigneeId,
  );
  const allDone = changed.length > 0 && moving === 0 && waiting.length === 0 && !deadline;
  return {
    workspace: 'grants',
    headline,
    detail: detail || null,
    by: namePeople(actors, ctx),
    badge:
      waiting.length > 0 || mineDue
        ? NEEDS_YOU
        : allDone
          ? { label: 'Done', tone: 'done' }
          : info(changed.length > 0 ? String(changed.length) : 'Due soon'),
  };
}

function philRow(ctx: RowContext): DigestRowDraft | null {
  const { approvals, executed } = ctx.raw;
  const ran = executed.rows.filter((w) => inWindow(w.executedAt, ctx));
  if (approvals.rows.length === 0 && ran.length === 0) return null;
  if (approvals.rows.length > 0) {
    const oldest = approvals.rows[0];
    const done =
      ran.length > 0 ? ` Phil also finished ${counted(ran.length, 'approved task')}.` : '';
    return {
      workspace: 'phil',
      headline: `${counted(approvals.rows.length, 'approval', approvals.capped)} waiting on you`,
      detail: `Oldest: ${oldest.title}.${done}`,
      by: namePeople(
        approvals.rows.map((w) => w.requestedBy),
        ctx,
      ),
      badge: NEEDS_YOU,
    };
  }
  return {
    workspace: 'phil',
    headline: `Phil finished ${counted(ran.length, 'approved task', executed.capped)}`,
    detail: null,
    by: namePeople(
      ran.map((w) => w.requestedBy),
      ctx,
    ),
    badge: { label: 'Done', tone: 'done' },
  };
}

function donorsRow(ctx: RowContext): DigestRowDraft | null {
  const { gifts, lapsedSeries } = ctx.raw;
  const received = gifts.rows.filter((g) => inWindow(g.createdAt, ctx));
  const lapsed = lapsedSeries.rows.filter((s) => inWindow(s.at, ctx));
  if (received.length === 0 && lapsed.length === 0) return null;
  const dollars = received.every((g) => !g.currency || g.currency.toLowerCase() === 'usd');
  const total = received.reduce((sum, g) => sum + (Number.isFinite(g.amount) ? g.amount : 0), 0);
  const largest = received.reduce<(typeof received)[number] | null>(
    (best, g) => (best === null || g.amount > best.amount ? g : best),
    null,
  );
  const lapsedLine = `${counted(lapsed.length, 'recurring gift', lapsedSeries.capped)} lapsed`;
  const headline =
    received.length > 0
      ? `${counted(received.length, 'new gift', gifts.capped)}${dollars && !gifts.capped ? `, ${usd(total)}` : ''}`
      : lapsedLine;
  const detail = [
    largest && dollars && received.length > 1
      ? `Largest is **${usd(largest.amount)}**${largest.donorName ? ` from ${largest.donorName}` : ''}.`
      : '',
    received.length > 0 && lapsed.length > 0 ? `${lapsedLine}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return {
    workspace: 'donors',
    headline,
    detail: detail || null,
    by: null,
    badge:
      lapsed.length > 0
        ? { label: `${lapsed.length} lapsed`, tone: 'needs_you' }
        : info(String(received.length)),
  };
}

function financialsRow(ctx: RowContext): DigestRowDraft | null {
  const { transactions } = ctx.raw;
  const came = transactions.rows.filter((t) => inWindow(t.createdAt, ctx));
  if (came.length === 0) return null;
  const open = came.filter((t) => !t.category || t.category.trim() === '').length;
  return {
    workspace: 'financials',
    headline: `${counted(came.length, 'transaction', transactions.capped)} came in`,
    detail: open > 0 ? `${open} still need a category.` : 'Every one has a category.',
    by: null,
    badge: info(String(came.length)),
  };
}

function stampedRow(
  workspace: DigestWorkspace,
  noun: string,
  verb: string,
  source: DigestSource<DigestStampedRow>,
  ctx: RowContext,
): DigestRowDraft | null {
  const hits = source.rows.filter((r) => inWindow(r.at, ctx));
  if (hits.length === 0) return null;
  return {
    workspace,
    headline: `${counted(hits.length, noun, source.capped)} ${verb}`,
    detail: null,
    by: namePeople(
      hits.map((r) => r.by),
      ctx,
    ),
    badge: info(String(hits.length)),
  };
}

function eventsRow(ctx: RowContext): DigestRowDraft | null {
  const rows = ctx.raw.events.rows;
  const closed = rows.filter((e) => inWindow(e.closedOutAt, ctx));
  const held = rows.filter((e) => !inWindow(e.closedOutAt, ctx) && inWindow(e.eventDate, ctx));
  const horizon = ctx.now.getTime() + EVENT_LOOKAHEAD_DAYS * DAY_MS;
  const next = rows.find((e) => ms(e.eventDate) > ctx.now.getTime() && ms(e.eventDate) <= horizon);
  if (closed.length === 0 && held.length === 0 && !next) return null;
  const nextLine = next ? `Next: ${next.title} on **${shortDate(next.eventDate)}**.` : '';
  if (closed.length > 0) {
    return {
      workspace: 'events',
      headline:
        closed.length === 1
          ? `${closed[0].title} closed out`
          : `${closed.length} events closed out`,
      detail: nextLine || null,
      by: null,
      badge: { label: 'Done', tone: 'done' },
    };
  }
  if (held.length > 0) {
    return {
      workspace: 'events',
      headline:
        held.length === 1 ? `${held[0].title} took place` : `${held.length} events took place`,
      detail: nextLine || null,
      by: null,
      badge: info(String(held.length)),
    };
  }
  return {
    workspace: 'events',
    headline: `${next?.title ?? 'An event'} is coming up`,
    detail: nextLine || null,
    by: null,
    badge: info('Soon'),
  };
}

/** The row for one workspace in one window, or null when nothing happened there. */
export function workspaceRow(workspace: DigestWorkspace, ctx: RowContext): DigestRowDraft | null {
  switch (workspace) {
    case 'grants':
      return grantsRow(ctx);
    case 'phil':
      return philRow(ctx);
    case 'donors':
      return donorsRow(ctx);
    case 'financials':
      return financialsRow(ctx);
    case 'programs':
      return stampedRow('programs', 'service', 'logged', ctx.raw.services, ctx);
    case 'events':
      return eventsRow(ctx);
  }
}
