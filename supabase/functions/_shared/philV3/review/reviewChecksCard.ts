/**
 * Domain-agnostic builder for the `review_checks` card (Edge / Deno runtime).
 *
 * Phil checked someone's work against a set of rules and reports pass, flag or
 * unknown per check, each with a one-line reason and the records it read. The
 * client renders this card (`src/features/phil/components/review/`); its `data`
 * shape is pinned by `reviewChecksCard.fixture.json`, which the Deno test copies
 * byte for byte so the two runtimes cannot drift apart.
 *
 * The evidence rule lives here, once, for every domain that reuses the builder
 * (grant review now, the auditor later): a check that says `pass` or `flag`
 * without at least one citation comes back `unknown`. A check never passes on
 * nothing.
 *
 * Product fact only (the layout and honesty rule of a review), no model fact.
 * Pure: no I/O, no `any`, no em dashes.
 */

import type { PhilV3Card } from '../envelope.ts';
import type { PhilV3Citation } from '../citation.ts';
import { validateCard } from '../cards.io.ts';
import { isPhilV3Citation } from '../citation.ts';

export const REVIEW_CHECKS_CARD_KIND = 'review_checks' as const;

/** Bounds that match the client view model (`reviewChecksCardData.ts`). */
export const REVIEW_CHECKS_MAX = 20;
export const REVIEW_NEEDS_PERSON_MAX = 6;
const TEXT_MAX = 240;

export type ReviewCheckStatus = 'pass' | 'flag' | 'unknown';

export interface ReviewCheck {
  id: string;
  label: string;
  status: ReviewCheckStatus;
  /** One line, plain text, `**bold**` for the numbers. */
  reason?: string;
  /** The records this check read. Required for pass or flag. */
  citations?: readonly PhilV3Citation[];
}

export interface ReviewNeedsPerson {
  label: string;
  reason?: string;
}

export interface ReviewFix {
  title: string;
  summary?: string;
  before?: string;
  after?: string;
}

export interface ReviewChecksCardInput {
  id: string;
  title: string;
  subject?: string | null;
  author?: { name: string; editedAt?: string | null } | null;
  checks: readonly ReviewCheck[];
  needsPerson?: readonly ReviewNeedsPerson[];
  fix?: ReviewFix | null;
  citations?: readonly PhilV3Citation[];
}

const EM_DASH = String.fromCharCode(0x2014);
const EN_DASH = String.fromCharCode(0x2013);

/** Trim, drop em and en dashes, bound. Empty input stays empty. */
export function cleanReviewText(value: string | null | undefined): string {
  if (typeof value !== 'string') return '';
  const text = value.split(EM_DASH).join(', ').split(EN_DASH).join('-').replace(/\s+/g, ' ');
  const trimmed = text.trim();
  return trimmed.length > TEXT_MAX ? trimmed.slice(0, TEXT_MAX).trimEnd() : trimmed;
}

function validCitations(list: readonly PhilV3Citation[] | undefined): PhilV3Citation[] {
  return (list ?? []).filter((c) => isPhilV3Citation(c));
}

/** An `unknown` check: the honest answer when the record behind it is missing. */
export function unknownCheck(id: string, label: string, reason: string): ReviewCheck {
  return { id, label, status: 'unknown', reason };
}

/**
 * Apply the evidence rule to one check. A pass or flag with no valid citation
 * becomes unknown, and its reason says why. Returns null for an unusable row.
 */
export function normalizeReviewCheck(check: ReviewCheck): Record<string, unknown> | null {
  const label = cleanReviewText(check.label);
  const id = cleanReviewText(check.id);
  if (!label || !id) return null;
  const citations = validCitations(check.citations);
  const evidenced = check.status === 'unknown' || citations.length > 0;
  const status: ReviewCheckStatus = evidenced ? check.status : 'unknown';
  const reason = evidenced ? cleanReviewText(check.reason) : 'Unknown, no record backs this check.';
  return {
    id,
    label,
    status,
    ...(reason ? { reason } : {}),
    ...(citations.length > 0 ? { citations } : {}),
  };
}

function needsPersonRow(item: ReviewNeedsPerson): Record<string, unknown> | null {
  const label = cleanReviewText(item.label);
  if (!label) return null;
  const reason = cleanReviewText(item.reason);
  return { label, ...(reason ? { reason } : {}) };
}

function fixRow(fix: ReviewFix | null | undefined): Record<string, unknown> | null {
  const title = cleanReviewText(fix?.title);
  if (!fix || !title) return null;
  const out: Record<string, unknown> = { title };
  for (const key of ['summary', 'before', 'after'] as const) {
    const value = cleanReviewText(fix[key]);
    if (value) out[key] = value;
  }
  return out;
}

/**
 * Build a validated `review_checks` card, or null when no check survives (the
 * caller then keeps its text-only answer). The card carries no actions: Phil
 * reviews and changes nothing from here.
 */
export function buildReviewChecksCard(input: ReviewChecksCardInput): PhilV3Card | null {
  const checks: Record<string, unknown>[] = [];
  for (const check of input.checks) {
    const row = normalizeReviewCheck(check);
    if (row) checks.push(row);
    if (checks.length >= REVIEW_CHECKS_MAX) break;
  }
  if (checks.length === 0) return null;

  const data: Record<string, unknown> = {};
  const subject = cleanReviewText(input.subject);
  if (subject) data.subject = subject;
  const authorName = cleanReviewText(input.author?.name);
  if (authorName) {
    const editedAt = cleanReviewText(input.author?.editedAt);
    data.author = { name: authorName, ...(editedAt ? { editedAt } : {}) };
  }
  data.checks = checks;
  const people = (input.needsPerson ?? [])
    .map(needsPersonRow)
    .filter((row): row is Record<string, unknown> => row !== null)
    .slice(0, REVIEW_NEEDS_PERSON_MAX);
  if (people.length > 0) data.needsPerson = people;
  const fix = fixRow(input.fix);
  if (fix) data.fix = fix;

  const citations = validCitations(input.citations);
  return validateCard({
    id: cleanReviewText(input.id),
    kind: REVIEW_CHECKS_CARD_KIND,
    title: cleanReviewText(input.title),
    data,
    ...(citations.length > 0 ? { citations } : {}),
  });
}

/** One plain line per check, for the model-facing tool text. */
export function summarizeReviewChecks(card: PhilV3Card): string {
  const rows = Array.isArray(card.data?.checks) ? card.data.checks : [];
  const lines: string[] = [];
  for (const row of rows) {
    if (typeof row !== 'object' || row === null) continue;
    const r = row as Record<string, unknown>;
    const reason = typeof r.reason === 'string' ? `: ${r.reason.replace(/\*\*/g, '')}` : '';
    lines.push(`- ${String(r.status)}: ${String(r.label)}${reason}`);
  }
  return lines.join('\n');
}
