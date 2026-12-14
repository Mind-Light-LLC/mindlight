/**
 * Client copy of the one Phil turn budget.
 *
 * The source of truth is `PHIL_TURN_BUDGET` in
 * `supabase/functions/_shared/philV3/agent/budget.ts`; the browser cannot
 * import Deno code, so the numbers are mirrored here and
 * `philTurnBudget.test.ts` fails when the two drift, or when the GPU wake
 * timeout in `infra/aws/lib/philInferenceStack.ts` stops matching.
 *
 * The browser reads three of them: `clientIdleMs` (per-chunk idle abort),
 * `clientTotalMs` (the ceiling for one turn, recovery polling included) and
 * `recoveryPollMs` (how often it asks for a saved answer). The rest are here so
 * the agreement test can check the whole chain in one place.
 */
export const PHIL_TURN_BUDGET = Object.freeze({
  fullTurnMs: 90_000,
  quickTurnMs: 30_000,
  coldWakeMs: 180_000,
  stillWorkingAfterMs: 10_000,
  keepaliveIntervalMs: 15_000,
  clientIdleMs: 45_000,
  clientTotalMs: 300_000,
  recoveryPollMs: 3_000,
  smsDeferredMs: 135_000,
});
