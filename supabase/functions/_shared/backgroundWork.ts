/**
 * Run bookkeeping AFTER the response, without dropping it.
 *
 * A Phil turn's answer is ready before its bookkeeping is: the audit row, the
 * per-call cost telemetry and the monthly quota rollup are three more database
 * round trips, and every one of them used to be awaited before the turn returned
 * and the result frame reached the person. None of them changes what the person
 * sees.
 *
 * `deferAfterResponse` hands that work to `EdgeRuntime.waitUntil`, which keeps
 * the worker alive until the promise settles even after the response has been
 * sent, so the write still happens; it only stops blocking the answer. Where the
 * runtime offers no `waitUntil` (tests, a local script, any non-Supabase host) or
 * the kill switch is set, the work is awaited inline exactly as before, so a
 * caller can never lose a write by running somewhere unexpected.
 *
 * The work must be fail-soft on its own (every sink here already is); a stray
 * rejection is caught and logged by label rather than surfacing as an unhandled
 * rejection, which on Deno would terminate the worker.
 *
 * Kill switch: PHIL_V3_BACKGROUND_BOOKKEEPING set to 0, false or off awaits
 * inline everywhere. Not a secret; never `VITE_`-prefixed. No `any`.
 */

/** The env var that turns deferral off. */
export const BACKGROUND_BOOKKEEPING_FLAG = 'PHIL_V3_BACKGROUND_BOOKKEEPING' as const;

/** The slice of the Supabase edge runtime global this module uses. */
export interface WaitUntilRuntime {
  waitUntil(promise: Promise<unknown>): void;
}

/** Env reader seam (tests inject a fake). */
export type EnvGetter = (key: string) => string | undefined;

function deferralEnabled(readEnv: EnvGetter): boolean {
  try {
    const raw = (readEnv(BACKGROUND_BOOKKEEPING_FLAG) ?? '').trim().toLowerCase();
    return !(raw === '0' || raw === 'false' || raw === 'off');
  } catch {
    return true;
  }
}

/** The runtime's `waitUntil`, or null when this host has none. */
export function edgeWaitUntil(): WaitUntilRuntime | null {
  const runtime = (globalThis as { EdgeRuntime?: Partial<WaitUntilRuntime> }).EdgeRuntime;
  return runtime && typeof runtime.waitUntil === 'function' ? (runtime as WaitUntilRuntime) : null;
}

/**
 * Run `work` after the response when the runtime can keep it alive, otherwise
 * now. Resolves as soon as the work is safely handed off (or, inline, once it
 * finishes). Never rejects.
 */
export async function deferAfterResponse(
  label: string,
  work: () => Promise<void>,
  seams: { readEnv?: EnvGetter; runtime?: WaitUntilRuntime | null } = {},
): Promise<void> {
  const guarded = (): Promise<void> =>
    work().catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`[background-work] ${label} failed (fail-soft): ${message}`);
    });
  const runtime = seams.runtime === undefined ? edgeWaitUntil() : seams.runtime;
  const enabled = deferralEnabled(seams.readEnv ?? ((key) => Deno.env.get(key)));
  if (!runtime || !enabled) {
    await guarded();
    return;
  }
  // Started exactly once: a refused hand-off awaits the SAME promise rather than
  // starting the work a second time, so no write is ever doubled.
  const pending = guarded();
  try {
    runtime.waitUntil(pending);
  } catch {
    // A runtime that refuses the hand-off (shutting down) still gets the write.
    await pending;
  }
}
