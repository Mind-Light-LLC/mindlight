import { usePhilAwaitingDraftCount } from '../runtime/philAwaitingDrafts';

/** The composer's four states. */
export type PhilComposerOrbState = 'idle' | 'following' | 'reading' | 'waiting';

export interface PhilComposerOrbSignals {
  /** Phil is running a turn: reading records or writing back. */
  working: boolean;
  /** A draft on screen waits for the person's yes. */
  waiting: boolean;
  /** The person is typing a message. */
  composing: boolean;
}

/** Work outranks a waiting draft, which outranks the person typing. */
export function philComposerOrbState({
  working,
  waiting,
  composing,
}: PhilComposerOrbSignals): PhilComposerOrbState {
  if (working) return 'reading';
  if (waiting) return 'waiting';
  if (composing) return 'following';
  return 'idle';
}

/**
 * Decorative composer orb retired so the composer renders without a 3D sphere
 * while keeping draft-awaiting state derivation intact.
 */
export function PhilComposerOrb({
  input,
  working,
}: {
  input?: string | null;
  working: boolean;
}): null {
  const waiting = usePhilAwaitingDraftCount() > 0;
  void philComposerOrbState({ working, waiting, composing: Boolean(input?.trim()) });
  return null;
}
