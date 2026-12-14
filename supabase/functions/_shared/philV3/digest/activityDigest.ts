/**
 * `get_activity_digest`: what changed across this organization's workspaces,
 * for three windows at once (thread 4 of the mockup, "what happened this week").
 *
 * Pure: raw rows in, the `activity_digest` card data and the bounded text the
 * model sees out. No I/O and no clock (the caller passes `now`). The reads are
 * `phil/lib/activityDigestPort.ts`; the tool is `agent/activityDigestTool.ts`.
 *
 * Shape. `card.data` is exactly the shape T10's fixture pins
 * (`src/features/phil/components/cards/activityDigest/__fixtures__/`):
 * `{ period, asOf, periods: { today, this_week, this_month } }`, each period
 * `{ label, since, rows, quiet? }`, each row
 * `{ workspace, headline, detail?, by, badge, open? }`.
 *
 * Open decisions, with the defaults this cell ships (one place each):
 *   - #5, what "this week" means: `digestWindows`. Today is since 00:00 UTC, this
 *     week is the last 7 days ending now, this month the last 30 days. UTC
 *     because no org timezone column exists. Each window's `label` comes from it.
 *   - #7, order and quiet workspaces: `orderRows` puts what needs the asker
 *     first, then news, then what is done; workspaces with nothing to say are
 *     returned in `quiet`. Nothing here sends anything unprompted.
 *
 * Access. A workspace the asker may not see is never read, never summarized and
 * never listed as quiet (`readableWorkspaces`). Rows for it are dropped here
 * too, so a port that over-reads still cannot widen access.
 *
 * Model dependence: the caps are `ACTIVITY_DIGEST_LIMITS` (a `ration`, see the
 * port file). Everything else is a nonprofit or product fact. No `any`. No em dashes.
 */

import { type RecordAccess, type RecordKind, visible } from '../access/recordKinds.ts';
import {
  ACTIVITY_DIGEST_LIMITS,
  type ActivityDigestLimits,
  DIGEST_WORKSPACES,
  type DigestRaw,
  type DigestWorkspace,
} from './activityDigest.port.ts';
import { type DigestBadgeTone, type DigestRowDraft, workspaceRow } from './activityDigestRows.ts';

export const ACTIVITY_DIGEST_READ = 'get_activity_digest' as const;
export const ACTIVITY_DIGEST_CARD_KIND = 'activity_digest' as const;

export const DIGEST_PERIOD_IDS = ['today', 'this_week', 'this_month'] as const;
export type DigestPeriodId = (typeof DIGEST_PERIOD_IDS)[number];

export interface DigestWindow {
  id: DigestPeriodId;
  label: string;
  since: Date;
}

const DAY_MS = 86_400_000;

/**
 * Decision #5 (still open), the default: rolling windows ending now, in UTC.
 * Change the window rule here and only here; labels follow it.
 */
export function digestWindows(now: Date): Record<DigestPeriodId, DigestWindow> {
  const midnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return {
    today: { id: 'today', label: 'Today', since: midnight },
    this_week: {
      id: 'this_week',
      label: 'Last 7 days',
      since: new Date(now.getTime() - 7 * DAY_MS),
    },
    this_month: {
      id: 'this_month',
      label: 'Last 30 days',
      since: new Date(now.getTime() - 30 * DAY_MS),
    },
  };
}

/** The start of the widest window: the one read covers every window. */
export function digestReadSince(now: Date): Date {
  const windows = Object.values(digestWindows(now));
  return new Date(Math.min(...windows.map((w) => w.since.getTime())));
}

/** Record kinds a workspace's rows belong to (packages/access). */
const WORKSPACE_KINDS: Readonly<Record<DigestWorkspace, readonly RecordKind[]>> = {
  grants: [],
  phil: [],
  donors: ['donors'],
  financials: ['finance'],
  programs: [],
  events: [],
};

export interface DigestAccess {
  /** The asker's record access. Absent fails closed: money workspaces are left out. */
  recordAccess?: RecordAccess;
  /** False when this seat may not read case rows; programs (service events) are left out. */
  caseReadsAllowed?: boolean;
}

/** The workspaces this asker may see. Never more than their record access allows. */
export function readableWorkspaces(access: DigestAccess): ReadonlySet<DigestWorkspace> {
  return new Set(
    DIGEST_WORKSPACES.filter((workspace) => {
      if (workspace === 'programs' && access.caseReadsAllowed === false) return false;
      const kinds = WORKSPACE_KINDS[workspace];
      if (kinds.length === 0) return true;
      const recordAccess = access.recordAccess;
      return recordAccess !== undefined && kinds.every((kind) => visible(recordAccess, kind));
    }),
  );
}

export interface DigestCardRow {
  workspace: DigestWorkspace;
  headline: string;
  detail?: string;
  by: string | null;
  badge: { label: string; tone: DigestBadgeTone };
}

export interface DigestCardPeriod {
  label: string;
  since: string;
  rows: DigestCardRow[];
  quiet: DigestWorkspace[];
}

export interface ActivityDigestCardData {
  period: DigestPeriodId;
  asOf: string;
  periods: Record<DigestPeriodId, DigestCardPeriod>;
}

export interface BuildDigestOptions {
  now: Date;
  userId: string | null;
  readable: ReadonlySet<DigestWorkspace>;
  period: DigestPeriodId;
  limits?: ActivityDigestLimits;
}

const TONE_RANK: Readonly<Record<DigestBadgeTone, number>> = { needs_you: 0, info: 1, done: 2 };

/** Decision #7 default: needs you, then news, then done; ties keep workspace order. */
export function orderRows<
  T extends { workspace: DigestWorkspace; badge: { tone: DigestBadgeTone } },
>(rows: readonly T[]): T[] {
  const place = (w: DigestWorkspace): number => DIGEST_WORKSPACES.indexOf(w);
  return [...rows].sort(
    (a, b) =>
      TONE_RANK[a.badge.tone] - TONE_RANK[b.badge.tone] || place(a.workspace) - place(b.workspace),
  );
}

function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

function cardRow(draft: DigestRowDraft, max: number): DigestCardRow {
  return {
    workspace: draft.workspace,
    headline: clip(draft.headline, max),
    ...(draft.detail ? { detail: clip(draft.detail, max) } : {}),
    by: draft.by ? clip(draft.by, max) : null,
    badge: { label: clip(draft.badge.label, 40), tone: draft.badge.tone },
  };
}

function buildPeriod(
  window: DigestWindow,
  raw: DigestRaw,
  opts: BuildDigestOptions,
): DigestCardPeriod {
  const limits = opts.limits ?? ACTIVITY_DIGEST_LIMITS;
  const ctx = { raw, since: window.since, now: opts.now, userId: opts.userId };
  const readable = DIGEST_WORKSPACES.filter((w) => opts.readable.has(w));
  const drafts = readable
    .map((workspace) => workspaceRow(workspace, ctx))
    .filter((row): row is DigestRowDraft => row !== null);
  const rows = orderRows(drafts)
    .slice(0, Math.max(0, limits.maxRowsPerPeriod))
    .map((draft) => cardRow(draft, limits.textChars));
  const busy = new Set(drafts.map((row) => row.workspace));
  return {
    label: window.label,
    since: window.since.toISOString(),
    rows,
    // Phil is not a workspace a person opens, so it is never listed as quiet.
    quiet: readable.filter((w) => w !== 'phil' && !busy.has(w)),
  };
}

/** The `activity_digest` card data: every window, computed from one read. */
export function buildActivityDigest(
  raw: DigestRaw,
  opts: BuildDigestOptions,
): ActivityDigestCardData {
  const windows = digestWindows(opts.now);
  return {
    period: opts.period,
    asOf: opts.now.toISOString(),
    periods: {
      today: buildPeriod(windows.today, raw, opts),
      this_week: buildPeriod(windows.this_week, raw, opts),
      this_month: buildPeriod(windows.this_month, raw, opts),
    },
  };
}

function periodLines(id: DigestPeriodId, period: DigestCardPeriod): string[] {
  const head = `${id} (${period.label}, since ${period.since.slice(0, 16).replace('T', ' ')} UTC):`;
  const rows = period.rows.map((row) => {
    const parts = [`${row.workspace}: ${row.headline}.`];
    if (row.detail) parts.push(row.detail.replace(/\*\*/g, ''));
    if (row.by) parts.push(`By ${row.by}.`);
    if (row.badge.tone === 'needs_you') parts.push('(needs the asker)');
    return `- ${parts.join(' ')}`;
  });
  const quiet = period.quiet.length > 0 ? [`- quiet: ${period.quiet.join(', ')}`] : [];
  return [head, ...(rows.length > 0 ? rows : ['- nothing changed']), ...quiet];
}

/** The bounded facts the model sees: the asked window first, then the others. */
export function digestModelText(
  data: ActivityDigestCardData,
  limits?: ActivityDigestLimits,
): string {
  const max = (limits ?? ACTIVITY_DIGEST_LIMITS).modelTextChars;
  const order = [data.period, ...DIGEST_PERIOD_IDS.filter((id) => id !== data.period)];
  const text = order.flatMap((id) => periodLines(id, data.periods[id])).join('\n');
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
