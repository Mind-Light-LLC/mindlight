/**
 * Phil past-answer retrieval seam (Edge / Deno runtime).
 *
 * The org's OWN previously-given grant answers, captured from earlier
 * applications into `nonprofit_knowledge_base` with `source_type='grant_answer'`
 * by the `grant-kb-capture` function. This is the read side of that flywheel:
 * an organisation that has answered "describe your evaluation methodology" once
 * should never be asked to invent it from scratch again, and the sentence Phil
 * borrows should be traceable to the application it came from.
 *
 * Deliberately mirrors the `SectorKnowledgePort` shape, with one difference that
 * matters: sector guidance is a cross-org enrichment and can never make an org
 * draftable, whereas a past answer is the organisation's own prior words about
 * its own work, so past answers DO count toward `hasCitableSource`.
 *
 * Types and pure helpers only. No I/O, no `any`, no em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';

/** Bounds for the past-answer retrieval leg. */
export const PAST_ANSWER_CAPS = {
  /** Hard ceiling on k regardless of what a caller asks for. */
  maxTopK: 12,
  /** Snippet truncation for a captured answer in model context. */
  snippetMax: 480,
  /**
   * The RPC cannot filter by source_type, so it is asked for this multiple of k
   * and the non-grant-answer rows are dropped after. Bounded on every path.
   */
  overFetchFactor: 4,
} as const;

/** One captured past answer returned by the retrieval seam. */
export interface PastAnswerHit {
  entryId: string;
  /** The question this answer was given to (the captured row's `label`). */
  question: string;
  /** The answer text itself (the captured row's `content`). */
  answer: string;
  /** Cosine similarity to the query. */
  score: number;
  /** Funder name if the capture recorded one, else ''. */
  funder: string;
  /** Award year if the capture recorded one, else null. */
  awardedYear: number | null;
}

export interface PastAnswerRetrievalArgs {
  nonprofitId: string;
  query: string;
  k: number;
}

/**
 * The past-answer retrieval seam. FAIL-SOFT BY CONTRACT: any failure (embed,
 * RPC, shape) returns `[]` and NEVER throws into the turn. A missing past-answer
 * leg degrades how much the draft sounds like the organisation, never whether
 * the draft happens.
 */
export interface PastAnswerPort {
  topK(args: PastAnswerRetrievalArgs): Promise<PastAnswerHit[]>;
}

// ─── Pure helpers ───────────────────────────────────────────────────────────

/** Clamp a requested k into the supported range. */
export function clampPastAnswerTopK(k: number): number {
  if (!Number.isFinite(k)) return 1;
  return Math.max(1, Math.min(PAST_ANSWER_CAPS.maxTopK, Math.floor(k)));
}

/** Clamp a similarity into [0, 1]; a non-finite score becomes 0. */
export function clampPastAnswerScore(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(1, score));
}

/** Truncate a captured answer for model context. Pure; never throws. */
export function boundPastAnswerSnippet(text: string): string {
  const trimmed = text.trim();
  return trimmed.length > PAST_ANSWER_CAPS.snippetMax
    ? trimmed.slice(0, PAST_ANSWER_CAPS.snippetMax)
    : trimmed;
}

/**
 * The human source tag a past answer is labelled with, e.g. "Your 2024 Kresge
 * Foundation application". Naming the funder and year is the point: the reader
 * can tell at a glance whether the borrowed language is theirs and whether a
 * figure in it is still current. Falls back cleanly when the capture recorded
 * neither. Pure; never throws.
 */
export function pastAnswerLabel(hit: PastAnswerHit): string {
  const funder = hit.funder.trim();
  const year = hit.awardedYear;
  if (funder && year !== null) return `Your ${year} ${funder} application`;
  if (funder) return `Your ${funder} application`;
  if (year !== null) return `Your ${year} application`;
  return 'Your earlier application';
}

/** The typed `past_answer` citation for one hit (the row-addressable reference). */
export function pastAnswerCitation(
  hit: PastAnswerHit,
): Extract<PhilV3Citation, { kind: 'past_answer' }> {
  const funder = hit.funder.trim();
  return {
    kind: 'past_answer',
    entryId: hit.entryId,
    score: clampPastAnswerScore(hit.score),
    ...(funder.length > 0 ? { funder } : {}),
    ...(hit.awardedYear !== null ? { awardedYear: hit.awardedYear } : {}),
  };
}

/**
 * Read the funder and award year a capture recorded on `metadata`. Tolerant of a
 * missing or malformed object: an unrecorded provenance yields '' and null, and
 * the label degrades rather than the retrieval failing. A year outside a sane
 * range is treated as unrecorded rather than asserted.
 */
export function readPastAnswerProvenance(metadata: unknown): {
  funder: string;
  awardedYear: number | null;
} {
  if (typeof metadata !== 'object' || metadata === null) return { funder: '', awardedYear: null };
  const obj = metadata as Record<string, unknown>;
  const rawFunder = obj.funder ?? obj.funder_name;
  const funder = typeof rawFunder === 'string' ? rawFunder.trim() : '';

  const rawYear = obj.awarded_year ?? obj.year;
  let awardedYear: number | null = null;
  if (typeof rawYear === 'number' && Number.isInteger(rawYear)) awardedYear = rawYear;
  else if (typeof rawYear === 'string' && /^\d{4}$/.test(rawYear.trim())) {
    awardedYear = Number.parseInt(rawYear.trim(), 10);
  }
  if (awardedYear !== null && (awardedYear < 1900 || awardedYear > 2200)) awardedYear = null;

  return { funder, awardedYear };
}
