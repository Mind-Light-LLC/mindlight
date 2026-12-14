/**
 * The face every Compliance card draws. The Programs page's face shape, with two changes:
 * a figure always carries what it is out of, and a face can be `hidden` when its data sits
 * behind a dark gate. Pure.
 */
import {
  figureLine,
  readNotReady,
  type FaceCount,
  type FaceModel as SharedFaceModel,
} from '@lib/workspaceGrid';

/** A count and its denominator, so no number on a face stands alone. */
export type FaceFigure = FaceCount;

/** Every face is loading, could not load (the frame offers retry), empty, hidden, or ready. */
export type FaceModel<Ready> = SharedFaceModel<Ready, { state: 'hidden' }>;

export { figureLine, readNotReady };

export interface Provenance {
  /** Where the fact came from, in the words Settings uses for the same row. */
  source: string;
  /** True unless a person provided it. An inferred fact is never shown as confirmed. */
  needsConfirmation: boolean;
}

/** Fails safe: only the exact value `provided` counts as provided. */
export function provenanceOf(providedOrInferred: string, sourceSystem: string): Provenance {
  const provided = providedOrInferred === 'provided';
  return {
    source: provided ? 'Provided' : `Inferred · ${sourceSystem}`,
    needsConfirmation: !provided,
  };
}
