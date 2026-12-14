/**
 * The client-side contract for the discovery ladder's ruled-out half.
 *
 * WHY THE RULED-OUT LIST IS A FEATURE AND NOT DEBRIS. It does three jobs no other
 * surface can do:
 *
 *   1. It is the only visible proof a screen ran at all. Three cards with no
 *      explanation are indistinguishable from a search that found three things.
 *   2. It is the thing that saves the month. "This funder accepts no unsolicited
 *      applications" is worth more than the card it removes.
 *   3. It is the ONLY channel through which a false negative can ever be
 *      reported. A grant wrongly excluded is otherwise invisible forever, because
 *      the org never learns it existed. That is why every row has to carry a
 *      correction affordance, and why this list must not be collapsed by default.
 *
 * `ExclusionReason` mirrors the edge skill's union in
 * `supabase/functions/_shared/phil/skills/grantDiscoveryLadder.io.ts` exactly.
 * The two are separate declarations across a runtime boundary, so the reader below
 * coerces an unrecognized value to `unknown-reason` rather than dropping the row:
 * losing the row would lose the disqualifier, which is the useful part.
 *
 * Pure: no IO, no clock, no `any`, no em dashes.
 */

/** Why the ladder excluded a candidate. Mirrors the edge union, plus a drift bucket. */
export type ExclusionReason =
  | 'invitation-only'
  | 'applicant-type-mismatch'
  | 'geography-mismatch'
  | 'match-unaffordable'
  | 'focus-mismatch'
  /** Not in the known set. The row is kept; only the chip label degrades. */
  | 'unknown-reason';

const EXCLUSION_REASONS: ReadonlySet<string> = new Set<ExclusionReason>([
  'invitation-only',
  'applicant-type-mismatch',
  'geography-mismatch',
  'match-unaffordable',
  'focus-mismatch',
  'unknown-reason',
]);

/** Short chip labels. Plain language: a director reads these, not an engineer. */
export const EXCLUSION_LABELS: Record<ExclusionReason, string> = {
  'invitation-only': 'Invitation only',
  'applicant-type-mismatch': 'Wrong lead applicant',
  'geography-mismatch': 'Outside the area',
  'match-unaffordable': 'Match unaffordable',
  'focus-mismatch': 'Different focus',
  'unknown-reason': 'Ruled out',
};

/** One excluded opportunity, as the board renders it. */
export interface RuledOutRow {
  /** Stable identity. The verified opportunity page; also the dismissal key. */
  opportunityUrl: string;
  title: string;
  funderName: string;
  reason: ExclusionReason;
  /**
   * The ladder's own sentence, naming the disqualifier. Never synthesized here:
   * an empty sentence renders as no sentence, so a missing reason is visible
   * rather than papered over with a generic line.
   */
  sentence: string;
  /** The page the exclusion was read from, when the row carried a web citation. */
  citationUrl: string | null;
}

/** True for a non-null, non-array object. */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** String field, trimmed, or '' when absent or not a string. */
function readString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Coerce to a known reason. Unrecognized values become `unknown-reason`. */
export function readExclusionReason(value: unknown): ExclusionReason {
  return typeof value === 'string' && EXCLUSION_REASONS.has(value)
    ? (value as ExclusionReason)
    : 'unknown-reason';
}

/**
 * Tolerant reader for one ruled-out row. Returns null only when the row has no
 * usable identity (no URL) or no title, because a row that cannot be addressed
 * cannot be corrected either, and an untitled row tells the reader nothing.
 * Never throws.
 */
export function readRuledOutRow(value: unknown): RuledOutRow | null {
  if (!isObject(value)) return null;

  const opportunityUrl = readString(value.opportunity_url ?? value.opportunityUrl);
  if (opportunityUrl.length === 0) return null;

  const title = readString(value.title);
  if (title.length === 0) return null;

  const citationUrl = readString(value.citation_url ?? value.citationUrl);

  return {
    opportunityUrl,
    title,
    funderName: readString(value.funder_name ?? value.funderName),
    reason: readExclusionReason(value.reason),
    sentence: readString(value.sentence),
    citationUrl: citationUrl.length > 0 ? citationUrl : null,
  };
}

/** Tolerant reader for a list. Returns [] for non-array input; drops bad rows. */
export function readRuledOutRows(value: unknown): RuledOutRow[] {
  if (!Array.isArray(value)) return [];
  const rows: RuledOutRow[] = [];
  for (const entry of value) {
    const row = readRuledOutRow(entry);
    if (row) rows.push(row);
  }
  return rows;
}

/**
 * Drop rows this org has already dismissed, keyed by opportunity URL.
 *
 * Suppression is deliberately INDEPENDENT of whether anything is ever trained: a
 * dismissal that reappears next scan is a broken promise on its own terms. The
 * comparison is on the raw URL, the same key the scan dedupes on.
 */
export function withoutDismissed(
  rows: readonly RuledOutRow[],
  dismissedUrls: ReadonlySet<string>,
): RuledOutRow[] {
  if (dismissedUrls.size === 0) return [...rows];
  return rows.filter((row) => !dismissedUrls.has(row.opportunityUrl));
}
