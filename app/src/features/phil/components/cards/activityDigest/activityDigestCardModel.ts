import type { PhilCard } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../../../lam';
import { splitCardActions, type CardNavAffordance } from '../../philCardActions';

/**
 * The view model for an `activity_digest` card (thread 4, "What happened this
 * week"): one row per workspace with what changed, who did it and a badge,
 * for up to three precomputed windows (Today, This week, This month).
 *
 * `card.data` comes off the wire, so this reads it defensively. It duplicates
 * the Edge shape on purpose (as `financesBlockTypes.ts` does) rather than
 * importing it across runtimes:
 *
 *   period: 'today' | 'this_week' | 'this_month'      (the window to open on)
 *   periods: { today?, this_week?, this_month? }      (each a DigestPeriod)
 *   DigestPeriod: { label?, since?, asOf?, rows: Row[], quiet?: Quiet[] }
 *   Row: { workspace, headline, detail?, by?, badge?: { label, tone }, open? }
 *   Quiet: workspace id string, or { workspace, label? }
 *   asOf?, since?: top-level fallbacks for a period that carries none
 *
 * The card never computes a time window. What "this week" means is still an
 * open product decision, so the window label is read from the data (`label`,
 * else the `since` stamp formatted in the reader's clock) and nothing else.
 *
 * A malformed row is dropped, never guessed at. A period whose rows were all
 * malformed is dropped too, so the card never claims "nothing changed" over
 * data it could not read. An empty `rows` array is a real, calm answer. A card
 * with no usable period returns null and the renderer falls back to the
 * generic card.
 *
 * Product fact only (layout of a digest), no model fact. No `any`. No em dashes.
 */

export type DigestPeriodId = 'today' | 'this_week' | 'this_month';
export type DigestBadgeTone = 'needs_you' | 'info' | 'done';

export const DIGEST_PERIOD_IDS: readonly DigestPeriodId[] = ['today', 'this_week', 'this_month'];

export const DIGEST_PERIOD_PILL: Record<DigestPeriodId, string> = {
  today: 'Today',
  this_week: 'This week',
  this_month: 'This month',
};

export interface DigestRow {
  key: string;
  /** Canonical workspace id (aliases such as `finances` resolve to `financials`). */
  workspace: string;
  headline: string;
  /** Plain text with optional `**bold**` spans, rendered via the sanitized inline renderer. */
  detail: string | null;
  /** Who did it, by name, as the data says it ("Maria Chen, this morning"). */
  by: string | null;
  badge: { label: string; tone: DigestBadgeTone } | null;
  /** A validated navigate step to the record, or null when the row has no door. */
  open: CardNavAffordance | null;
}

export interface DigestQuietWorkspace {
  workspace: string;
  label: string | null;
}

export interface DigestPeriodView {
  id: DigestPeriodId;
  /** The window as the data names it ("Since Monday"); null when it names none. */
  label: string | null;
  since: string | null;
  asOf: string | null;
  rows: DigestRow[];
  quiet: DigestQuietWorkspace[];
}

export interface ActivityDigestView {
  initial: DigestPeriodId;
  periods: DigestPeriodView[];
}

/** Bounds so a runaway payload cannot turn one card into a wall. */
export const MAX_DIGEST_ROWS = 10;
export const MAX_QUIET_WORKSPACES = 12;
const TEXT_MAX = 240;

const TONES: ReadonlySet<string> = new Set(['needs_you', 'info', 'done']);
/** Mockup order: what needs you first, then news, then what is finished. */
const TONE_RANK: Record<DigestBadgeTone, number> = { needs_you: 0, info: 1, done: 2 };
const WORKSPACE_ALIASES: Record<string, string> = {
  finances: 'financials',
  finance: 'financials',
  volunteers: 'team',
};

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(source: Json, key: string): string | null {
  const value = source[key];
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return trimmed.length > TEXT_MAX ? `${trimmed.slice(0, TEXT_MAX - 1).trimEnd()}…` : trimmed;
}

function isPeriodId(value: unknown): value is DigestPeriodId {
  return typeof value === 'string' && (DIGEST_PERIOD_IDS as readonly string[]).includes(value);
}

export function canonicalWorkspace(raw: string): string {
  const id = raw.trim().toLowerCase();
  return WORKSPACE_ALIASES[id] ?? id;
}

function badgeOf(value: unknown): DigestRow['badge'] {
  if (!isRecord(value)) return null;
  const label = str(value, 'label');
  if (!label) return null;
  const tone = str(value, 'tone');
  return { label, tone: tone && TONES.has(tone) ? (tone as DigestBadgeTone) : 'info' };
}

function openOf(value: unknown): CardNavAffordance | null {
  if (!isRecord(value)) return null;
  const [nav] = splitCardActions([value as unknown as TaskActionV1]).navigations;
  return nav ?? null;
}

function rowOf(value: unknown, index: number): DigestRow | null {
  if (!isRecord(value)) return null;
  const rawWorkspace = str(value, 'workspace');
  const headline = str(value, 'headline');
  if (!rawWorkspace || !headline) return null;
  const workspace = canonicalWorkspace(rawWorkspace);
  return {
    key: `${workspace}-${index}`,
    workspace,
    headline,
    detail: str(value, 'detail'),
    by: str(value, 'by'),
    badge: badgeOf(value.badge),
    open: openOf(value.open),
  };
}

function quietOf(value: unknown): DigestQuietWorkspace | null {
  if (typeof value === 'string') {
    return value.trim() ? { workspace: canonicalWorkspace(value), label: null } : null;
  }
  if (!isRecord(value)) return null;
  const workspace = str(value, 'workspace');
  return workspace
    ? { workspace: canonicalWorkspace(workspace), label: str(value, 'label') }
    : null;
}

function toneRank(row: DigestRow): number {
  return row.badge ? TONE_RANK[row.badge.tone] : TONE_RANK.info;
}

function periodOf(id: DigestPeriodId, value: unknown, fallback: Json): DigestPeriodView | null {
  if (!isRecord(value) || !Array.isArray(value.rows)) return null;
  const parsed = value.rows
    .map((entry: unknown, index: number) => rowOf(entry, index))
    .filter((row): row is DigestRow => row !== null);
  if (value.rows.length > 0 && parsed.length === 0) return null;
  const rows = parsed
    .map((row, index) => ({ row, index }))
    .sort((a, b) => toneRank(a.row) - toneRank(b.row) || a.index - b.index)
    .slice(0, MAX_DIGEST_ROWS)
    .map(({ row }) => row);
  // Every workspace with a readable row, capped or not, had changes: never call it quiet.
  const seen = new Set(parsed.map((row) => row.workspace));
  const quiet: DigestQuietWorkspace[] = [];
  const rawQuiet: unknown[] = Array.isArray(value.quiet) ? value.quiet : [];
  for (const entry of rawQuiet) {
    const item = quietOf(entry);
    if (!item || seen.has(item.workspace) || quiet.length >= MAX_QUIET_WORKSPACES) continue;
    seen.add(item.workspace);
    quiet.push(item);
  }
  return {
    id,
    label: str(value, 'label'),
    since: str(value, 'since') ?? str(fallback, 'since'),
    asOf: str(value, 'asOf') ?? str(fallback, 'asOf'),
    rows,
    quiet,
  };
}

/** Null when the card carries no usable period: the caller falls back to the generic card. */
export function activityDigestCardView(card: PhilCard): ActivityDigestView | null {
  const data = card.data;
  if (!isRecord(data) || !isRecord(data.periods)) return null;
  const source = data.periods;
  const periods = DIGEST_PERIOD_IDS.map((id) => periodOf(id, source[id], data)).filter(
    (period): period is DigestPeriodView => period !== null,
  );
  const [first] = periods;
  if (!first) return null;
  const wanted = data.period;
  const initial =
    isPeriodId(wanted) && periods.some((period) => period.id === wanted)
      ? wanted
      : periods.some((period) => period.id === 'this_week')
        ? 'this_week'
        : first.id;
  return { initial, periods };
}

/**
 * The window's heading, from the data only: its own label, else "Since Dec 7"
 * from the `since` stamp in the reader's clock, else null. Never derives a
 * window from today's date.
 */
export function digestWindowLabel(period: DigestPeriodView): string | null {
  if (period.label) return period.label;
  if (!period.since) return null;
  const at = new Date(period.since);
  if (Number.isNaN(at.getTime())) return null;
  return `Since ${at.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}`;
}
