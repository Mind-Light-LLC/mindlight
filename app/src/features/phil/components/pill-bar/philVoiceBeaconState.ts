/**
 * What the voice beacon shows. The full set comes from the Voice Phil states
 * board (2026-11-27); each maps to real session state:
 *  - idle:       voice offered, not capturing (still silver globe)
 *  - locked:     voice not on this plan (dim silver, lock badge)
 *  - connecting: live session opening (one silver ring)
 *  - listening:  capturing (gold, light waves, turning facets)
 *  - speaking:   Phil's reply is playing (gold, pulsing light ring)
 *  - driving:    Phil holds the control lease (gold, lighthouse beam)
 *  - paused:     the person took control (silver, cool halo, hand badge)
 *  - attention:  work waits on the person's OK (silver, amber halo, lock badge)
 *  - error:      the session failed (dim silver, alert badge)
 *
 * Gold means Phil is live. Silver means it is the person's move, so their own
 * action stays the one gold moment on the screen.
 */
export type PhilVoiceBeaconState =
  | 'idle'
  | 'locked'
  | 'connecting'
  | 'listening'
  | 'speaking'
  | 'driving'
  | 'paused'
  | 'attention'
  | 'error';

const LIVE: ReadonlySet<PhilVoiceBeaconState> = new Set(['listening', 'speaking', 'driving']);

/** Gold while Phil is live; silver otherwise. */
export function isBeaconLive(state: PhilVoiceBeaconState): boolean {
  return LIVE.has(state);
}

/**
 * The beacon state the pill bar can know today: capture from the dictation
 * arming hook and the chip's attention signal. Speaking, driving, paused,
 * connecting and error arrive when the sovereign live session reports them.
 */
export function pillBarBeaconState({
  isArmed,
  attention,
}: {
  isArmed: boolean;
  attention: boolean;
}): PhilVoiceBeaconState {
  if (isArmed) return 'listening';
  if (attention) return 'attention';
  return 'idle';
}
