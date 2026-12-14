/**
 * The face every Events card draws. The same shape as the Programs and Grants faces, so one
 * card frame draws any page's cards. Pure.
 */
import {
  plural,
  readNotReady,
  type FaceFigure,
  type FaceModel,
  type FaceSize,
} from '@lib/workspaceGrid';

export { plural, readNotReady, type FaceFigure, type FaceModel, type FaceSize };

export const SUMMARY_LINE = 'Totals only.';

/** Formatted en-US count, clamped at zero. */
export function countText(count: number): string {
  return Math.max(0, Math.round(count)).toLocaleString('en-US');
}

/** A count against what it is out of. With no figure, `note` says why. Never a zero instead. */
export interface FaceTally {
  label: string;
  figure: FaceFigure | null;
  note: string | null;
}

/** "Dec 1", in the viewer's own time zone, as the Events tabs print dates. */
export function dayLabel(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Midnight at the start of a date's local day, for whole-day comparisons. */
export function dayStart(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}
