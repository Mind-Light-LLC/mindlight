/**
 * What the three pipeline faces share (spec.md, "The card"): the four states a face can be
 * in, the number and its words, one row of a list, and the rule that every face waits for
 * the applications read and says so when it failed. Pure.
 */
import {
  emptyCardState,
  type CardEmptyCopy,
  type CardSizeClass,
  type CardState,
} from '@features/widgets';
import type { GrantsPageData } from '../../data/GrantsPageDataProvider';
import type { EnrichedApplicationRow } from '../../../workspace-v2/portfolio/applicationDisplay';
import { trailStageIndex } from '../../../workspace-v2/portfolio/trailStage';

export type FaceSize = CardSizeClass;

/** The number on a face and the words after it, so only the number animates. */
export interface FaceFigure {
  value: number;
  unit: string;
}

export type FaceModel<Ready> =
  | { state: 'loading' }
  | { state: 'failed'; sentence: string }
  | { state: 'empty'; sentence: string }
  | ({ state: 'ready' } & Ready);

/** One application on a face's list: its name, one fact under it, and its date. */
export interface FaceRow {
  applicationId: string;
  title: string;
  meta: string;
  when: string;
  late: boolean;
}

export type ApplicationsInput = Pick<GrantsPageData, 'applications' | 'reads'>;

export function applicationsNotReady(input: ApplicationsInput): FaceModel<never> | null {
  const read = input.reads.applications;
  if (read.state === 'loading') return { state: 'loading' };
  if (read.state !== 'failed') return null;
  return { state: 'failed', sentence: 'Could not load your applications.' };
}

/** The frame's state for a face model. The frame draws loading, retry and empty itself. */
export function cardStateOf<Ready>(
  face: FaceModel<Ready>,
  retry: () => void,
  empty: CardEmptyCopy,
): CardState {
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'failed') return { status: 'error', retry };
  if (face.state === 'empty') return emptyCardState(empty, face.sentence);
  return { status: 'ready' };
}

export function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

/** Started and not yet sent: the trail's Write, Green light and Submit stages. */
export function isInProgress(application: EnrichedApplicationRow): boolean {
  const stage = trailStageIndex(application);
  return stage >= 1 && stage <= 3;
}

export function moreInFullList(hidden: number): string | null {
  return hidden > 0 ? `${hidden} more in the full list.` : null;
}
