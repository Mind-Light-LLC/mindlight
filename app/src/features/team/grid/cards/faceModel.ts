/**
 * The face every Team card draws, shared by the faces under `cards/`. The same shape as the
 * Programs and Grants faces, so one card frame draws any page's cards. Pure.
 */
export {
  plural,
  readNotReady,
  type FaceCount,
  type FaceModel,
  type FaceSize,
} from '@lib/workspaceGrid';

export const SUMMARY_LINE = 'Totals only.';

/** Formatted en-US count, clamped at zero. */
export function countText(count: number): string {
  return Math.max(0, Math.round(count)).toLocaleString('en-US');
}
