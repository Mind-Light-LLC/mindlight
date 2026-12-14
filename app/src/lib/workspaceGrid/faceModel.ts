/**
 * Shared pure face-model primitives for workspace card grids.
 * Keeps zero React, network, or feature-barrel imports so any workspace card group can share one
 * state contract without pulling component trees across chunk boundaries.
 */

/**
 * The four ways a card face is drawn on the workspace grid (`CardSizeClass`).
 * @public
 */
export type FaceSize = '1x1' | 'wide' | 'tall' | 'large';

/**
 * The number on a face and the words after it, so only the number animates.
 * @public
 */
export interface FaceFigure {
  value: number;
  unit: string;
}

/**
 * A count and its denominator, so no number on a face stands without what it is out of.
 * @public
 */
export interface FaceCount extends FaceFigure {
  of: number;
}

/**
 * Where one data read stands: loading, failed, or ready.
 * @public
 */
export type CardDataReadState = 'loading' | 'failed' | 'ready';

/**
 * Minimal read status contract shared across workspace card page data providers.
 * @public
 */
export interface CardDataRead {
  state: CardDataReadState;
  error?: string | null;
}

/**
 * Every face is loading, could not load (the frame offers retry), empty, or ready.
 * Dark-gated workspaces may supply an extra state such as `{ state: 'hidden' }`.
 * @public
 */
export type FaceModel<Ready, ExtraState = never> =
  | { state: 'loading' }
  | { state: 'failed'; sentence: string }
  | { state: 'empty'; sentence: string }
  | ExtraState
  | ({ state: 'ready' } & Ready);

/**
 * Optional call-to-action button shown inside an empty card frame.
 * @public
 */
export interface CardEmptyAction {
  label: string;
  onClick: () => void;
}

/**
 * Optional overrides when mapping a `FaceModel` to the card frame's `CardState`.
 * @public
 */
export interface CardStateOptions {
  emptyAction?: CardEmptyAction;
  hiddenMessage?: string;
}

/**
 * Structural mirror of `@features/widgets` `CardState` so `src/lib` stays free of feature imports.
 * @public
 */
export type WorkspaceCardState =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'empty'; message: string; action?: CardEmptyAction }
  | { status: 'ready' };

/**
 * Loading, or could not load with the face's own sentence, until the read is ready.
 * @public
 */
export function readNotReady(read: CardDataRead, failed: string): FaceModel<never> | null {
  if (read.state === 'loading') return { state: 'loading' };
  if (read.state === 'failed') return { state: 'failed', sentence: failed };
  return null;
}

/**
 * Maps a pure `FaceModel` into the frame's `CardState`.
 * @public
 */
export function cardStateOf<Ready>(
  face: FaceModel<Ready, { state: 'hidden' }>,
  retry: () => void,
  options?: CardStateOptions,
): WorkspaceCardState {
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'failed') return { status: 'error', retry };
  if (face.state === 'empty') {
    return options?.emptyAction
      ? { status: 'empty', message: face.sentence, action: options.emptyAction }
      : { status: 'empty', message: face.sentence };
  }
  if (face.state === 'hidden') {
    return options?.hiddenMessage !== undefined
      ? { status: 'empty', message: options.hiddenMessage }
      : { status: 'ready' };
  }
  return { status: 'ready' };
}

/**
 * Singular word for exactly one, plural otherwise.
 * @public
 */
export function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

/**
 * Formatted `en-US` count followed by its singular or plural noun (`1,200 gifts`).
 * @public
 */
export function pluralCount(count: number, one: string, many: string): string {
  return `${count.toLocaleString('en-US')} ${plural(count, one, many)}`;
}

/**
 * Formats a ratio figure with its denominator (`7 of 11 met`).
 * @public
 */
export function figureLine(figure: FaceCount): string {
  return `${figure.value} of ${figure.of} ${figure.unit}`;
}
