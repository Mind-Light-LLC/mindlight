import type { PhilThinkingState } from '../types';

type SetPhilThinkingState = (
  value: PhilThinkingState | ((prev: PhilThinkingState) => PhilThinkingState),
) => void;

/**
 * Open the in-flight state for a turn with nothing invented in it.
 *
 * Until 2026-09-14 this seeded two "thinking" steps ("Working through grants
 * context") by regexing the USER'S OWN MESSAGE, and a row of source chips built
 * the same way. None of it came from the turn: Phil emits no reasoning tokens,
 * the labels were canned, and the chips had no renderer anywhere in `src/`. In
 * a product whose claim is that what is shown happened, a placeholder that
 * narrates work before any work exists is the one thing this surface must not
 * do (#598, the 2026-09-07 thinking read).
 *
 * What the row shows now, in order: the "Phil is working" dots until the first
 * real frame, then the streamed `phase_v1` and tool frames (#598 slice A). The
 * `phil_assistant_runs` mirror in `usePhilAssistantRunProgress` may still fill
 * `steps` from the server's own phase log, which is real.
 */
export function startPhilTurnThinking(setThinkingState: SetPhilThinkingState): void {
  setThinkingState({
    isActive: true,
    thinkingUi: 'cursor',
    currentStep: '',
    steps: [],
    liveActivityLine: null,
    activityLog: [],
  });
}
