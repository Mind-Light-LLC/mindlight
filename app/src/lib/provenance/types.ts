/**
 * Provenance: what a derived number owes the person reading it.
 *
 * A nonprofit is asked to act on figures this product computes, and some of
 * those figures go into a board packet or a funder report. A number whose
 * origin cannot be inspected is a liability, not a feature: the director cannot
 * defend it, and cannot tell whether a surprising value means the org is in
 * trouble or the data is thin.
 *
 * Every explainable figure answers four questions:
 *
 *   formula   how it was worked out, in the org's own words rather than code.
 *   sources   which tables or outside systems it read, with a link where one
 *             exists, so "where did you get my money data" has an answer.
 *   gaps      what the number cannot see RIGHT NOW. This is the field that
 *             makes the rest trustworthy, and it is stated before the user
 *             finds out the hard way.
 *   asOf      when the inputs were last refreshed.
 *
 * Gaps are not caveats-in-small-print. A figure with a blocking gap should not
 * be presented as an answer at all; the UI reads the severity and can refuse.
 */

export type ProvenanceSourceKind =
  /** A table in the org's own workspace. */
  | 'workspace'
  /** A connected outside system (Stripe, Plaid, QuickBooks, Little Green Light). */
  | 'integration'
  /** Typed in by a person on the team. */
  | 'manual'
  /** A public dataset (IRS BMF, ProPublica, grants.gov). */
  | 'public';

export interface ProvenanceSource {
  /** What the user calls it: "Cash accounts you entered", not "financial_accounts". */
  label: string;
  kind: ProvenanceSourceKind;
  /** The underlying table or endpoint, for the person who wants the real name. */
  detail?: string;
  /** Where to go and look at it: an in-app route, or the outside system's page. */
  href?: string;
  /** How many rows fed the number. Zero is the most informative value here. */
  rowCount?: number;
}

/**
 * `blocking` means the figure is not answerable and must not be shown as one.
 * `material` means it is answerable but would move if the gap were closed.
 * `context` means it is worth knowing and does not change the number.
 */
export type ProvenanceGapSeverity = 'blocking' | 'material' | 'context';

export interface ProvenanceGap {
  severity: ProvenanceGapSeverity;
  /** One sentence, plain, addressed to the user. */
  statement: string;
  /** What they could do about it, when there is something. */
  remedy?: string;
}

/**
 * The same arithmetic in notation, for the reader who checks it.
 *
 * Added 2026-08-25 (R6). It sits BESIDE `formula`, never instead of it: the
 * plain-English sentence is what a development director needs, and notation is
 * for the CPA or treasurer verifying that the divisor and the allocation are
 * what we claim. `spoken` is required because an equation is not
 * self-describing to a screen reader.
 */
export interface FigureNotation {
  /** LaTeX source, without delimiters. */
  latex: string;
  /** How to say it aloud. */
  spoken: string;
}

export interface FigureProvenance {
  /** Stable id, `<workspace>.<figure>`, matching the design manifest. */
  id: string;
  label: string;
  /** The value as displayed, so the popover and the tile can never disagree. */
  displayValue?: string;
  formula: string;
  /** Optional notation, rendered under `formula`. Never a replacement for it. */
  notation?: FigureNotation;
  sources: ProvenanceSource[];
  gaps: ProvenanceGap[];
  asOf?: string | null;
}

/** True when the figure should not be presented as an answer at all. */
export function isBlocked(provenance: FigureProvenance): boolean {
  return provenance.gaps.some((g) => g.severity === 'blocking');
}

/** The gap a one-line summary should lead with: worst first, then declared order. */
export function leadGap(provenance: FigureProvenance): ProvenanceGap | null {
  const order: ProvenanceGapSeverity[] = ['blocking', 'material', 'context'];
  for (const severity of order) {
    const found = provenance.gaps.find((g) => g.severity === severity);
    if (found) return found;
  }
  return null;
}

/** Sources that returned nothing. A number built on three empty tables is a zero, not an answer. */
export function emptySources(provenance: FigureProvenance): ProvenanceSource[] {
  return provenance.sources.filter((s) => s.rowCount === 0);
}
