/**
 * The face every Programs card draws, shared by the card groups under `cards/`. The same
 * shape as the Grants page's faces, so one card frame draws either page's cards. Pure.
 */
export {
  plural,
  readNotReady,
  type FaceFigure,
  type FaceModel,
  type FaceSize,
} from '@lib/workspaceGrid';

/** A count as it reads, with thousands separated. */
export function countText(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('en-US');
}
