/**
 * "Since you were last here": what happened in the asking user's organization
 * since their previous turn, as one optional context section (CE1).
 *
 * WHY. Phil answered every turn as if the organization had stood still since
 * the last one. A gift that arrived an hour ago, a promise Phil made yesterday,
 * a task run still working, an unread notice: none reached the model unless the
 * person asked about it by name. This module turns those rows into a bounded,
 * cited block the context compiler can admit, so Phil can open with what
 * changed without being asked.
 *
 * Pure: rows in, items, block and sources out. No I/O, no clock (the caller
 * passes `now`). The reads live in `recentActivity.io.ts`, the anchor in
 * `sinceAnchor.ts`, and the numbers in `RECENT_ACTIVITY_LIMITS`, a `ration`
 * declared in scripts/audit/shim_registry.json.
 *
 * CITATIONS. A gift (and any Trail event on a donation) cites its own row as
 * `donation`, an existing kind. Promises, task runs, notices and other Trail
 * events have no kind of their own yet, so they cite the block itself as
 * `[aggregate:since_last_here]`, whose snippet carries every such item's facts
 * so claim grounding can check them. Dedicated kinds (promise, task_run,
 * notice) need the src envelope mirror changed in the same cell and are a
 * follow-up. No `any`. No em dashes.
 */

import type { ContextSection } from './compiler.ts';
import type { RetrievedSource } from '../agent/types.ts';
import { isUrgentTacticalTurn } from '../../phil/capabilityReleases.ts';
import { type Json, projectTrailPayload } from '../../philTrailSource.ts';

/** A `ration`: see shim_registry.json `recent-activity-window`. */
export const RECENT_ACTIVITY_LIMITS = {
  /** How far back "since last here" reaches when the user has no previous turn. */
  fallbackWindowDays: 7,
  /** The most items the block carries. */
  maxItems: 8,
  /** Rows read per source per turn before filtering. */
  readLimit: 50,
} as const;

/** The read name the coarse citation addresses. */
export const RECENT_ACTIVITY_READ = 'since_last_here' as const;

export type RecentItemKind = 'trail' | 'promise' | 'run' | 'notice';

export interface RecentItem {
  kind: RecentItemKind;
  id: string;
  /** ISO time the item happened or was created. */
  at: string;
  /** One line, no ids, no personal contact details. */
  text: string;
  /** 1 (routine) to 3 (money, grants, a deadline or an urgent notice). */
  consequence: number;
  /** A donation row this item is about, when there is one. */
  donationId?: string;
}

// ── Row shapes, as read (recentActivity.io.ts) ─────────────────────────────

export interface TrailRow {
  id: string;
  occurred_at: string;
  event_type: string;
  aggregate_type: string | null;
  aggregate_id: string | null;
  payload: Json;
  created_by: string | null;
}

export interface PromiseRow {
  id: string;
  statement: string;
  due_at: string | null;
  created_at: string;
}

export interface RunRow {
  id: string;
  status: string;
  payload: Json;
  created_at: string;
  started_at: string | null;
}

export interface NoticeRow {
  id: string;
  title: string;
  urgency: string;
  created_at: string;
}

const TRAIL_CONSEQUENCE: Readonly<Record<string, number>> = {
  'donation.created': 3,
  'donation.refunded': 3,
  'donation.disputed': 3,
  'donation.payment_failed': 3,
  'phil_work_item.executed': 2,
  'team.member_joined': 2,
  'nonprofit.claimed': 2,
};

function trailConsequence(eventType: string): number {
  const known = TRAIL_CONSEQUENCE[eventType];
  if (known !== undefined) return known;
  return eventType.startsWith('grant_application.') ? 3 : 1;
}

function str(v: Json | undefined): string | null {
  if (typeof v === 'string' && v.trim().length > 0) return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return null;
}

/** "250.00 USD", or null when the projected payload carries no amount. */
function amountText(details: Record<string, Json>): string | null {
  const amount = typeof details.amount === 'string' ? Number(details.amount) : details.amount;
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return null;
  const currency = str(details.currency)?.toUpperCase() ?? '';
  return `${amount.toFixed(2)}${currency ? ` ${currency}` : ''}`;
}

/** A Trail row as an item, or null when it is not news. Payload is allowlisted first. */
export function trailItem(row: TrailRow, askingUserId?: string): RecentItem | null {
  const details = projectTrailPayload(row.event_type, row.payload);
  // A gift is news once it completed (events.ts treats it the same way).
  if (row.event_type === 'donation.created' && str(details.status) !== 'completed') return null;
  const isDonation = row.event_type.startsWith('donation.');
  const amount = amountText(details);
  const label =
    row.event_type === 'donation.created' ? 'Gift received' : row.event_type.replace(/[._]/g, ' ');
  // Something the asker did themselves is news to them less often.
  const own = askingUserId !== undefined && row.created_by === askingUserId;
  const base = trailConsequence(row.event_type);
  return {
    kind: 'trail',
    id: row.id,
    at: row.occurred_at,
    text: amount ? `${label}: ${amount}` : label,
    consequence: own ? Math.max(1, base - 1) : base,
    ...(isDonation && row.aggregate_id ? { donationId: row.aggregate_id } : {}),
  };
}

export function promiseItem(row: PromiseRow): RecentItem {
  const due = row.due_at ? ` (due ${row.due_at.slice(0, 10)})` : '';
  return {
    kind: 'promise',
    id: row.id,
    at: row.created_at,
    text: `Open promise Phil made${due}: ${row.statement.trim().slice(0, 200)}`,
    consequence: row.due_at ? 3 : 2,
  };
}

export function runItem(row: RunRow): RecentItem {
  const p =
    row.payload && typeof row.payload === 'object' && !Array.isArray(row.payload)
      ? (row.payload as Record<string, Json>)
      : {};
  const title = str(p.title) ?? str(p.task_title) ?? str(p.task_key) ?? 'a task';
  return {
    kind: 'run',
    id: row.id,
    at: row.started_at ?? row.created_at,
    text: `Task ${row.status === 'processing' ? 'running' : 'queued'}: ${title.slice(0, 120)}`,
    consequence: 2,
  };
}

export function noticeItem(row: NoticeRow): RecentItem {
  const level = row.urgency === 'urgent' ? 3 : row.urgency === 'action' ? 2 : 1;
  return {
    kind: 'notice',
    id: row.id,
    at: row.created_at,
    text: `Unread notice${level > 1 ? ` (${row.urgency})` : ''}: ${row.title.trim().slice(0, 160)}`,
    consequence: level,
  };
}

const SYNTHETIC_CANARY_RE = /\b(?:canarynonce_[a-z0-9_-]*|obligation\s+probe)\b/i;

const BRIEFING_INTENT_RE =
  /\b(?:brief(?:ing)?|catch\s*(?:me|us)\s+up|what(?:'s|\s+is)\s+new|what\s+(?:changed|happened)\s+(?:since|while|recently|today|this\s+week)|since\s+(?:i\s+was\s+last\s+here|last\s+(?:visit|time))|what\s+needs\s+(?:my\s+|our\s+)?attention|anything\s+(?:i|we)\s+should\s+know|morning\s+(?:update|brief(?:ing)?|rundown|recap)|daily\s+(?:brief(?:ing)?|update|rundown|recap)|weekly\s+(?:brief(?:ing)?|update|recap)|what(?:'s|\s+is)\s+on\s+(?:my|our)\s+(?:plate|radar)|give\s+(?:me|us)\s+(?:a|the)\s+(?:rundown|recap|overview|update\s+on\s+everything))\b/i;

const FIRST_TURN_OPENING_ACTIVITY_RE =
  /\b(?:hey|hi|hello|howdy|good\s+(?:morning|afternoon|evening)|morning|afternoon|evening|checking\s+in|where\s+did\s+we\s+leave\s+off|pick\s+up\s+where|how\s+are\s+(?:things|we)\s+looking|what\s+should\s+(?:i|we)\s+(?:tackle|focus\s+on|work\s+on|prioritize)|let'?s\s+(?:work|look|start|review|plan|tackle|prepare|get\s+started|focus)|working\s+on|help\s+(?:me|us)\s+(?:with|plan|prepare|review|think|organize|draft|get)|want\s+to\s+(?:work\s+on|review|plan|prepare|get\s+ready)|getting\s+ready\s+for|planning\s+(?:our|for|the)|preparing\s+for)\b/i;

const STATUS_PING_ONLY_RE =
  /^(?:ping|test|testing|are\s+you\s+there|can\s+you\s+hear\s+me|you\s+up)[?!.,\s]*$/i;

/** True when a recent-activity line is synthetic test/canary probe clutter. */
export function isSyntheticCanaryActivityText(text: string): boolean {
  return SYNTHETIC_CANARY_RE.test(text ?? '');
}

/**
 * Gate `since_last_here` injection:
 *   - Default (follow-up turns or 1-arg callers): ONLY explicit briefing or catch-up asks.
 *   - New chat (`opts?.firstTurn === true`): ALSO injects on greetings, check-ins, and
 *     open-ended work prompts so Turn 1 knows what teammates and standing tasks did since
 *     the user's last visit, skipping synthetic canary probes and urgent single-fact asks.
 */
export function shouldInjectRecentActivity(
  question: string,
  opts?: { readonly firstTurn?: boolean },
): boolean {
  const clean = (question ?? '').trim();
  if (clean.length < 2) return false;
  if (isSyntheticCanaryActivityText(clean)) return false;
  if (clean.length >= 4 && BRIEFING_INTENT_RE.test(clean)) return true;
  if (!opts?.firstTurn) return false;
  if (STATUS_PING_ONLY_RE.test(clean) || isUrgentTacticalTurn(clean)) return false;
  return FIRST_TURN_OPENING_ACTIVITY_RE.test(clean);
}

/**
 * Rank by consequence, then recency in whole hours, then id; keep the top
 * `max`. Deterministic, and two items a minute apart never reorder on a re-run.
 * Filters synthetic canary probe rows before ranking.
 */
export function selectRecentItems(
  items: readonly RecentItem[],
  now: Date,
  max: number = RECENT_ACTIVITY_LIMITS.maxItems,
): RecentItem[] {
  const hoursAgo = (iso: string): number => {
    const t = Date.parse(iso);
    return Number.isFinite(t) ? Math.max(0, Math.floor((now.getTime() - t) / 3_600_000)) : 1e9;
  };
  return items
    .filter((item) => !isSyntheticCanaryActivityText(item.text))
    .sort((a, b) => {
      if (a.consequence !== b.consequence) return b.consequence - a.consequence;
      const ha = hoursAgo(a.at);
      const hb = hoursAgo(b.at);
      if (ha !== hb) return ha - hb;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    })
    .slice(0, Math.max(0, max));
}

function markerFor(item: RecentItem): string {
  return item.donationId ? `[donation:${item.donationId}]` : `[aggregate:${RECENT_ACTIVITY_READ}]`;
}

function stamp(iso: string): string {
  return `${iso.replace('T', ' ').slice(0, 16)} UTC`;
}

export interface RecentActivity {
  /** The optional compiler section. Null when nothing happened. */
  section: ContextSection | null;
  /** Citable sources, folded into the turn's retrieval set. */
  sources: RetrievedSource[];
  /** Items found before the cap, for telemetry. */
  found: number;
}

/** Value for the compiler: above recalled memory, below grounded reads. */
export const RECENT_ACTIVITY_VALUE = 6 as const;

export const EMPTY_RECENT_ACTIVITY: RecentActivity = { section: null, sources: [], found: 0 };

export function buildRecentActivity(
  items: readonly RecentItem[],
  opts: { nonprofitId: string; since: Date; now: Date },
): RecentActivity {
  const chosen = selectRecentItems(items, opts.now);
  if (chosen.length === 0) return { ...EMPTY_RECENT_ACTIVITY, found: items.length };
  const content = [
    `Since this person was last here (${stamp(opts.since.toISOString())}), in this organization:`,
    ...chosen.map((item) => `- ${stamp(item.at)}: ${item.text} ${markerFor(item)}`),
    'If any of this bears on what they ask, or is consequential (money, a deadline, an ' +
      'urgent notice), mention it briefly and unprompted, citing it with the marker shown. ' +
      'Do not list it back unless asked.',
  ].join('\n');

  const sources: RetrievedSource[] = chosen
    .filter((item) => item.donationId)
    .map((item) => ({
      label: RECENT_ACTIVITY_READ,
      snippet: `${stamp(item.at)}: ${item.text}`,
      citation: { kind: 'donation', donationId: item.donationId ?? '' },
    }));
  const coarse = chosen.filter((item) => !item.donationId);
  if (coarse.length > 0) {
    sources.push({
      label: RECENT_ACTIVITY_READ,
      snippet: coarse.map((item) => `${stamp(item.at)}: ${item.text}`).join('\n'),
      citation: { kind: 'aggregate', read: RECENT_ACTIVITY_READ },
    });
  }
  return {
    section: {
      id: 'recent-activity',
      kind: 'activity',
      required: false,
      content,
      value: RECENT_ACTIVITY_VALUE,
      orgId: opts.nonprofitId,
    },
    sources,
    found: items.length,
  };
}
