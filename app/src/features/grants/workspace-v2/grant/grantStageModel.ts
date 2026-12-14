/**
 * Typed source of truth for the per-grant lifecycle.
 *
 * Every application has one unified six-stage lifecycle behind `StageProgressRail`:
 * Requirements, Eligibility, Questions (the single writing studio), Review and
 * Approval, Submit and Export, and Audit. Legacy `draft` stage links normalize
 * directly to `answers` so there is only one way to write a grant application.
 */

export type VisibleGrantStage =
  'requirements' | 'eligibility' | 'answers' | 'review' | 'export' | 'audit';

/** Includes deprecated `'draft'` alias so legacy deep links normalize cleanly to `'answers'`. */
export type GrantStage = VisibleGrantStage | 'draft';

export const GRANT_STAGES: ReadonlyArray<{ key: VisibleGrantStage; label: string }> = [
  { key: 'requirements', label: 'Requirements' },
  { key: 'eligibility', label: 'Eligibility' },
  { key: 'answers', label: 'Questions' },
  { key: 'review', label: 'Review and Approval' },
  { key: 'export', label: 'Submit and Export' },
  { key: 'audit', label: 'Audit' },
];

/** Default stage on open: Questions (the single writing window). */
export const DEFAULT_STAGE: VisibleGrantStage = 'answers';

/** Whether a value is a valid visible stage key. */
export function isGrantStage(value: unknown): value is VisibleGrantStage {
  return typeof value === 'string' && GRANT_STAGES.some((entry) => entry.key === value);
}

/** Normalize a stage key from a URL or card link, mapping legacy `draft` to `answers`. */
export function normalizeGrantStage(value: unknown): VisibleGrantStage | null {
  if (value === 'draft') return 'answers';
  return isGrantStage(value) ? value : null;
}
