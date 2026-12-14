import type { PhilV3Card, PhilV3Citation } from '@/types/philV3Envelope';

/**
 * The view model for a `review_checks` card: Phil checked someone's work against
 * a set of rules and reports pass, flag or unknown per check, with a one-line
 * reason that carries the numbers.
 *
 * `card.data` comes off the wire, so this reads it defensively. A malformed check
 * row is dropped, never guessed at. A card with no usable check returns null, and
 * the renderer then falls back to the generic card, so an unexpected shape still
 * shows its title instead of an empty frame.
 *
 * The shape is pinned by `__fixtures__/reviewChecksCard.fixture.json`, which the
 * Edge builder (`_shared/philV3/review/reviewChecksCard.ts`) copies byte for byte
 * into its own test so the two runtimes cannot drift apart unnoticed.
 *
 * Product fact only (layout of a review), no model fact. No `any`. No em dashes.
 */

export type ReviewCheckStatus = 'pass' | 'flag' | 'unknown';

export interface ReviewCheckRow {
  id: string;
  label: string;
  status: ReviewCheckStatus;
  /** One line, plain text with optional `**bold**` spans for the numbers. */
  reason: string | null;
  citations: PhilV3Citation[];
}

export interface ReviewNeedsPersonItem {
  label: string;
  reason: string | null;
}

/** A fix Phil has staged for approval. Shown before and after; Phil never applies it. */
export interface ReviewStagedFix {
  title: string;
  summary: string | null;
  before: string | null;
  after: string | null;
}

export interface ReviewChecksView {
  subject: string | null;
  /** Whose work this is, by team member name, and when they last changed it. */
  author: { name: string; editedAt: string | null } | null;
  checks: ReviewCheckRow[];
  passCount: number;
  needsPerson: ReviewNeedsPersonItem[];
  fix: ReviewStagedFix | null;
}

/** Bounds so a runaway payload cannot turn one card into a wall. */
const MAX_CHECKS = 20;
const MAX_NEEDS_PERSON = 6;
const STATUSES: ReadonlySet<string> = new Set(['pass', 'flag', 'unknown']);

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(source: Json, key: string): string | null {
  const value = source[key];
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isStatus(value: string | null): value is ReviewCheckStatus {
  return value !== null && STATUSES.has(value);
}

function citationsOf(value: unknown): PhilV3Citation[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (entry): entry is PhilV3Citation => isRecord(entry) && typeof entry.kind === 'string',
  );
}

function checkRow(value: unknown, index: number): ReviewCheckRow | null {
  if (!isRecord(value)) return null;
  const label = str(value, 'label');
  const status = str(value, 'status');
  if (!label || !isStatus(status)) return null;
  return {
    id: str(value, 'id') ?? `check-${index}`,
    label,
    status,
    reason: str(value, 'reason'),
    citations: citationsOf(value.citations),
  };
}

function needsPersonItem(value: unknown): ReviewNeedsPersonItem | null {
  if (!isRecord(value)) return null;
  const label = str(value, 'label');
  return label ? { label, reason: str(value, 'reason') } : null;
}

function stagedFix(value: unknown): ReviewStagedFix | null {
  if (!isRecord(value)) return null;
  const title = str(value, 'title');
  if (!title) return null;
  return {
    title,
    summary: str(value, 'summary'),
    before: str(value, 'before'),
    after: str(value, 'after'),
  };
}

function authorOf(value: unknown): ReviewChecksView['author'] {
  if (!isRecord(value)) return null;
  const name = str(value, 'name');
  return name ? { name, editedAt: str(value, 'editedAt') } : null;
}

function rows<T>(
  value: unknown,
  read: (entry: unknown, index: number) => T | null,
  max: number,
): T[] {
  if (!Array.isArray(value)) return [];
  const out: T[] = [];
  value.forEach((entry: unknown, index: number) => {
    const row = read(entry, index);
    if (row && out.length < max) out.push(row);
  });
  return out;
}

/** Null when the card carries no usable check: the caller falls back to the generic card. */
export function reviewChecksCardView(card: PhilV3Card): ReviewChecksView | null {
  const data = card.data;
  if (!isRecord(data)) return null;
  const checks = rows(data.checks, checkRow, MAX_CHECKS);
  if (checks.length === 0) return null;
  return {
    subject: str(data, 'subject'),
    author: authorOf(data.author),
    checks,
    passCount: checks.filter((check) => check.status === 'pass').length,
    needsPerson: rows(data.needsPerson, needsPersonItem, MAX_NEEDS_PERSON),
    fix: stagedFix(data.fix),
  };
}

/** "edited 10:20 AM" in the reader's own clock; null when the stamp is not a date. */
export function editedAtLabel(iso: string | null, now: Date = new Date()): string | null {
  if (!iso) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const time = at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (at.toDateString() === now.toDateString()) return `edited ${time}`;
  const day = at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `edited ${day}, ${time}`;
}
