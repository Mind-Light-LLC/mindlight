/**
 * Field reports: the human half of the inbound loop.
 *
 * A field worker texts what happened, it lands as a proposal, and a senior member
 * of the org decides here whether it enters the program record. The feature
 * imports nothing from the review Edge function directly; every call goes through
 * the `@api` door.
 *
 * **Statically exported on purpose, and it costs about 1 KB of `team.js`.** The
 * first version of this barrel lazy-loaded the queue to keep that weight off
 * everyone with the flag off. That is banned here: `no-restricted-syntax` bars
 * dynamic import project-wide, and the one approved exception is route-level code
 * splitting, which every use of it in `src/app/routes/` states as its reason.
 * Stretching that exception to a feature barrel would be widening a hole rather
 * than narrowing a rule. So the weight is accepted, recorded in the bundle
 * baseline with a note, and the two policies are left visibly in tension rather
 * than quietly resolved in this file.
 */
export { isFieldReportReviewEnabled } from './fieldReportFlags';
export { useEnrolledFieldWorkerCount } from './useEnrolledFieldWorkerCount';
export { default as FieldReportReviewQueue } from './FieldReportReviewQueue';
export type { FieldReportReviewQueueProps } from './FieldReportReviewQueue';
export { default as FieldReportCard } from './FieldReportCard';
export type { FieldReportCardProps } from './FieldReportCard';
