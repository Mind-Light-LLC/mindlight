/**
 * The discovery-feedback model: what "not relevant" can mean, and where each
 * meaning is allowed to travel.
 *
 * WHY THIS IS NOT A THUMBS-DOWN. Corrections on an eligibility screen are
 * asymmetric in a way that punishes the naive design. A user only ever complains
 * about a grant they were SHOWN, so the loop hears about false positives and
 * never about false negatives. But the expensive error here is the invisible one:
 * a grant wrongly ruled out is a grant the org never learns existed, so it
 * generates no complaint at all. Training on the complaints alone therefore
 * pushes the screen toward showing less, which is exactly backwards.
 *
 * Two things follow, and both are encoded here rather than left to callers:
 *
 *   1. The reason is REQUIRED and typed. "Not relevant" collapses an eligibility
 *      error, a fit judgement, a scheduling preference, and a dedupe miss into one
 *      signal. Only the first says the screen was wrong.
 *   2. Scope is DERIVED from the reason, never passed in. Preference and fit are
 *      true for one org; an eligibility error is a claim about a page and is true
 *      for everyone who sees it. If those ever share a path, one org's disinterest
 *      in arts funding teaches the system that arts grants disqualify every org.
 *
 * Pure: no IO, no clock, no model, no `any`, no em dashes.
 */

/** Why an org dismissed an opportunity the screen SURFACED. */
export type DismissalReason = 'not_eligible' | 'wrong_focus' | 'not_now' | 'already_have';

/**
 * The correction raised from a RULED-OUT row, which is the opposite assertion:
 * the screen excluded them and they say it should not have.
 *
 * It is deliberately NOT one of the dismissal reasons. Recording "we are
 * eligible" as `not_eligible` would file the two opposite claims under one label
 * and destroy the only signal the loop actually needs. They are both eligibility
 * evidence and both global, but they point in opposite directions.
 */
export type CorrectionReason = 'wrongly_excluded';

/** Every reason that can reach the store, from either direction. */
export type FeedbackReason = DismissalReason | CorrectionReason;

/**
 * How far a correction may travel.
 *   - `org`    : suppress for this org. Teaches the shared registry nothing.
 *   - `global` : a claim about the notice itself, checkable against its own page.
 */
export type DismissalScope = 'org' | 'global';

/** What a correction is evidence OF, which is not the same as why it was clicked. */
export type DismissalSignal =
  /** The screen was wrong. The cited page can settle it. */
  | 'eligibility-error'
  /** Fit, not eligibility. Never a disqualifier for anyone. */
  | 'fit'
  /** Timing or capacity. Says nothing about the opportunity. */
  | 'preference'
  /** We already have this. A dedupe miss, not a reasoning error. */
  | 'duplicate'
  /** We excluded them and should not have. The invisible error, made visible. */
  | 'exclusion-error';

/**
 * Generic over the reason so the two sets stay distinguishable at the type
 * level: `DISMISSAL_REASONS` is what the menu may offer, and the correction is
 * not one of them. Without this the menu would type-check while handing a caller
 * a `wrongly_excluded`, which is the opposite of what its button means.
 */
export interface FeedbackReasonSpec<R extends FeedbackReason = FeedbackReason> {
  reason: R;
  /** The option as the user reads it. */
  label: string;
  /** What this correction actually teaches, in one plain sentence. */
  consequence: string;
  scope: DismissalScope;
  signal: DismissalSignal;
}

/** Back-compatible alias for the widest spec. */
export type DismissalReasonSpec = FeedbackReasonSpec;

/**
 * The controlled reason set, in the order it is offered. `not_eligible` is first
 * because it is the only one that corrects the screen, and burying it under three
 * preference options is how a label set fills up with the cheap signal.
 */
export const DISMISSAL_REASONS: readonly FeedbackReasonSpec<DismissalReason>[] = [
  {
    reason: 'not_eligible',
    label: 'We are not eligible for this',
    consequence: 'Corrects the screen. We re-check the funder page and fix what we read wrong.',
    scope: 'global',
    signal: 'eligibility-error',
  },
  {
    reason: 'wrong_focus',
    label: 'Eligible, but not what we do',
    consequence: 'Tunes what we show you. Never treated as a disqualifier.',
    scope: 'org',
    signal: 'fit',
  },
  {
    reason: 'not_now',
    label: 'Not worth the effort right now',
    consequence: 'Hidden from your board. Nothing about the grant itself changes.',
    scope: 'org',
    signal: 'preference',
  },
  {
    reason: 'already_have',
    label: 'We already have this one',
    consequence: 'Tells us we failed to match it to a grant you are already working.',
    scope: 'org',
    signal: 'duplicate',
  },
] as const;

/**
 * The correction. Kept OUT of `DISMISSAL_REASONS` because it is never an option
 * in the "not relevant" menu: it is raised from a ruled-out row, where the user
 * is disagreeing with an exclusion rather than rejecting a suggestion.
 */
export const CORRECTION_REASON: FeedbackReasonSpec<CorrectionReason> = {
  reason: 'wrongly_excluded',
  label: 'We are eligible for this',
  consequence: 'Corrects the screen. We re-read the funder page against what we excluded you for.',
  scope: 'global',
  signal: 'exclusion-error',
};

/** Every reason that may be stored, from either direction. */
export const ALL_FEEDBACK_REASONS: readonly FeedbackReasonSpec[] = [
  ...DISMISSAL_REASONS,
  CORRECTION_REASON,
] as const;

/** True for a value in the controlled set, from either direction. */
export function isDismissalReason(value: unknown): value is FeedbackReason {
  return typeof value === 'string' && ALL_FEEDBACK_REASONS.some((entry) => entry.reason === value);
}

/** The spec for a reason, or null when the value is not in the controlled set. */
export function findDismissalReason(value: unknown): FeedbackReasonSpec | null {
  if (!isDismissalReason(value)) return null;
  return ALL_FEEDBACK_REASONS.find((entry) => entry.reason === value) ?? null;
}

/**
 * The scope a reason is allowed to write at. DERIVED, never accepted from a
 * caller, so a client cannot promote a preference into a claim about the world.
 * Unknown reasons resolve to the narrow `org`, because the failure mode worth
 * avoiding is a bad label reaching the shared registry.
 */
export function scopeForReason(reason: unknown): DismissalScope {
  return findDismissalReason(reason)?.scope ?? 'org';
}

/** What a reason is evidence of. Unknown values are treated as preference. */
export function signalForReason(reason: unknown): DismissalSignal {
  return findDismissalReason(reason)?.signal ?? 'preference';
}

/**
 * Whether a correction may inform a shared predicate. Mirrors the migration's
 * CHECK constraint, so the client refuses the same rows the database refuses
 * rather than discovering the rule at insert time.
 */
export function mayInformSharedPredicate(reason: unknown): boolean {
  return scopeForReason(reason) === 'global';
}
