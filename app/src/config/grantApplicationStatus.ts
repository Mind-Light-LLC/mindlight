/**
 * The canonical vocabulary for `nonprofit_grant_applications.status`.
 *
 * THIS IS THE ONE PLACE THAT DECIDES WHAT "OPEN" MEANS FOR A GRANT, and it
 * lives in `src/config` rather than inside the grants feature for a reason: two
 * surfaces count grants, and until now each carried its own definition.
 *
 * - The Grants workspace counted every non-terminal status as open
 *   (`isOpenStatus` below).
 * - Home's quick-facts card counted `status === 'saved'` and nothing else, and
 *   called `in_progress` the "drafted" number beneath it.
 *
 * Against production on 2026-08-26 that was 3 open on Home versus 8 open in the
 * Grants tab, off the same ten rows (`saved` 3, `in_progress` 5, `awarded` 2).
 * Two screens, one table, two different answers to "how many grants are you
 * working on". Home now reads this module, so the number it prints and the
 * number the Grants tab prints come from the same function.
 *
 * `statusModel.ts` in the grants workspace re-exports everything here so its
 * existing callers are untouched. Home imports this module directly rather than
 * the `@features/grants` barrel, because that barrel's first line pulls in the
 * whole v2 workspace and Home has no business loading it to count to eight.
 *
 * Grounding: the column is free text with no CHECK constraint (baseline.sql
 * defines it `text DEFAULT 'discovered'`; `trigger_grant_status_change` drives
 * transitions). Do not confuse it with the legacy `nonprofit_grants` table,
 * which does carry a status check. The values seen across the feature are
 * 'discovered', 'saved', 'in_progress', 'submitted', 'awarded', plus
 * 'drafting', 'declined', 'pending', 'processing', 'extracted', 'failed' and
 * 'dismissed'.
 */

export type DisplayStatusKey =
  'researching' | 'drafting' | 'in_review' | 'submitted' | 'awarded' | 'declined' | 'unknown';

export interface DisplayStatus {
  key: DisplayStatusKey;
  /** Human label for the chip. */
  label: string;
  /** True for a terminal state (won or lost); used for muted styling. */
  terminal: boolean;
}

const DISPLAY: Record<DisplayStatusKey, DisplayStatus> = {
  researching: { key: 'researching', label: 'Researching', terminal: false },
  drafting: { key: 'drafting', label: 'Drafting', terminal: false },
  in_review: { key: 'in_review', label: 'In review', terminal: false },
  submitted: { key: 'submitted', label: 'Submitted', terminal: false },
  awarded: { key: 'awarded', label: 'Awarded', terminal: true },
  declined: { key: 'declined', label: 'Declined', terminal: true },
  // Neutral fallback chip for any value not in the map below.
  unknown: { key: 'unknown', label: 'In progress', terminal: false },
};

/** Real data status value -> display key. Unmapped values fall back to 'unknown'. */
const STATUS_TO_DISPLAY: Record<string, DisplayStatusKey> = {
  discovered: 'researching',
  saved: 'researching',
  researching: 'researching',
  in_progress: 'drafting',
  drafting: 'drafting',
  draft: 'drafting',
  extracted: 'drafting',
  processing: 'drafting',
  pending: 'in_review',
  in_review: 'in_review',
  reviewing: 'in_review',
  submitted: 'submitted',
  awarded: 'awarded',
  declined: 'declined',
  rejected: 'declined',
  failed: 'declined',
  dismissed: 'declined',
};

/** Map a raw application status (possibly null) to its display descriptor. */
export function toDisplayStatus(rawStatus: string | null | undefined): DisplayStatus {
  if (typeof rawStatus !== 'string' || rawStatus.trim() === '') return DISPLAY.unknown;
  const key = STATUS_TO_DISPLAY[rawStatus.trim().toLowerCase()];
  return key ? DISPLAY[key] : DISPLAY.unknown;
}

/** Statuses we count as "open" (active in the pipeline, not terminal). */
export function isOpenStatus(rawStatus: string | null | undefined): boolean {
  return !toDisplayStatus(rawStatus).terminal;
}

/**
 * Statuses where somebody is actually writing the application.
 *
 * A strict subset of open: every drafting status is open, and `saved` (a
 * bookmark nobody has started) is open but not drafting. Home's facts card
 * prints the open count and captions it with this one, so the caption can never
 * exceed the number above it.
 */
export function isDraftingStatus(rawStatus: string | null | undefined): boolean {
  return toDisplayStatus(rawStatus).key === 'drafting';
}
