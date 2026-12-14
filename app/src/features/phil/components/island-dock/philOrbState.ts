import {
  usePhilIsQueueProcessing,
  usePhilIsTyping,
  usePhilStreamingIdx,
  usePhilThinkingState,
} from '../../contexts/PhilStateContext';

/**
 * The island orb's state, and therefore its color. Derived live from the
 * hoisted Phil chat state, so the orb reads the same no matter which surface
 * started the turn:
 *  - thinking:   Phil is reasoning or running tools (violet)
 *  - responding: Phil is streaming an answer back (emerald)
 *  - attention:  work is parked on the human's approval (amber)
 *  - idle:       nothing in flight (gold)
 */
export type PhilOrbState = 'idle' | 'thinking' | 'responding' | 'attention';

export function usePhilOrbState(attentionCount = 0): PhilOrbState {
  const isTyping = usePhilIsTyping();
  const thinking = usePhilThinkingState();
  const queueProcessing = usePhilIsQueueProcessing();
  const streamingIdx = usePhilStreamingIdx();

  // Active work outranks the approval nudge; a waiting approval outranks idle.
  if (thinking.isActive || queueProcessing) return 'thinking';
  if (isTyping || streamingIdx >= 0) return 'responding';
  if (attentionCount > 0) return 'attention';
  return 'idle';
}

/**
 * One quiet status line for the collapsed capsule, or empty when idle.
 *
 * Idle returned "Ready for the evening" / "Ready when you are" until
 * 2026-08-14. Both are pleasant and neither says anything: the capsule is
 * visible, so Phil is obviously ready, and a permanent sentence next to the name
 * costs width on every screen while carrying no signal. Worse, it made the three
 * lines that DO carry signal look like more of the same decoration, when
 * "3 waiting for your approval" is the one thing on this capsule a person needs
 * to notice.
 *
 * So idle is silent and the bar reads just "Phil". The orb still carries idle
 * state as colour and a slow breathe. The `scene` parameter is kept because
 * callers pass it and a future idle line may want it again.
 *
 * Since 2026-10-27 the attention state is silent too. "N waiting for your
 * approval" was the one count on the bar, and the reshape moved every approval
 * count to Home (Needs you) and the Chats badge, so the bar carries only the
 * chat. The orb still turns amber; the number is not repeated here. The
 * `attentionCount` parameter stays for the callers that pass it.
 */
export function orbStatusLine(
  state: PhilOrbState,
  _scene: 'morning' | 'evening',
  _attentionCount = 0,
): string {
  switch (state) {
    case 'thinking':
      return 'Working on it';
    case 'responding':
      return 'Writing back';
    default:
      return '';
  }
}
