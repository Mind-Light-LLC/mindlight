/**
 * What every Programs expanded model shares: the read state the surface draws in place of a
 * body (loading, or a failure in the reader's words) and the money and count formatting the
 * stencil bubbles fit. Pure, so card model tests never load React or the network.
 */
import type { ExpandedModelBase } from '@features/widgets';
import type { ProgramsPageData, ProgramsRead } from '../data/programsPageData';

type ReadState = Pick<ExpandedModelBase, 'loading' | 'error'>;

/** The surface's loading or failed state from one or more page reads. A failure wins. */
export function expandedReadState(...reads: readonly ProgramsRead[]): ReadState {
  const failed = reads.find((read) => read.state === 'failed');
  if (failed) {
    return { error: 'This could not load. Nothing was changed. Try again in a moment.' };
  }
  return reads.some((read) => read.state === 'loading') ? { loading: true } : {};
}

/** The programs read, which every card waits on. */
export function programsReadState(data: ProgramsPageData): ReadState {
  return expandedReadState(data.reads.programs);
}

/** Whole dollars as they read on a pill or tile: "$4,200". */
export function wholeDollars(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe < 0 ? '-' : ''}$${Math.abs(safe).toLocaleString('en-US')}`;
}

/** A count with its noun: "1 program", "3 programs". */
export function countOf(n: number, one: string, many = `${one}s`): string {
  const safe = Math.max(0, Math.round(n));
  return `${safe.toLocaleString('en-US')} ${safe === 1 ? one : many}`;
}
