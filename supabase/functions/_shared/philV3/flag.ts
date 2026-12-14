/**
 * Phil runtime flag (Edge / Deno runtime).
 *
 * GO-LIVE: the runtime env-var gate was removed. `isPhilRuntimeEnabled()` now
 * returns `true` unconditionally so the Phil loop is the single server runtime:
 * every call site in `phil/index.ts`, `phil/lib/chat.ts`, the grant / mission
 * action handlers, and the spine re-export keeps compiling, while the disabled
 * fallback branch each of them guards is unreachable.
 *
 * `PHIL_RUNTIME_ENABLED` is a server-side routing flag, NOT a secret, and is
 * never `VITE_`-prefixed (a `VITE_` prefix would bundle it into the client). The
 * env var name is kept exported for the call sites and tests that reference it.
 *
 * No `any`.
 */

/** The canonical Edge runtime env var name. */
export const PHIL_RUNTIME_FLAG = 'PHIL_RUNTIME_ENABLED' as const;

/** Kill switch for warm vLLM SSE streaming with live thought-channel filtering (default on; `0`, `false`, `off`, or `no` disables it). */
export const PHIL_WARM_STREAM_FLAG = 'PHIL_WARM_STREAM' as const;

// WAVE4-COMPAT: remove in W4-C1
const LEGACY_WARM_STREAM_FLAG = 'PHIL_V3_WARM_STREAM' as const;

/** Whether the Phil runtime is enabled (always `true` at go-live). */
export function isPhilRuntimeEnabled(): boolean {
  return true;
}

/** Whether warm vLLM SSE streaming is enabled (default `true` across all workspaces; `0`, `false`, `off`, or `no` disables it). */
export function isWarmStreamEnabled(
  env: (key: string) => string | undefined = Deno.env.get,
): boolean {
  const raw = (env(PHIL_WARM_STREAM_FLAG) ?? env(LEGACY_WARM_STREAM_FLAG) ?? '')
    .trim()
    .toLowerCase();
  return !(raw === '0' || raw === 'false' || raw === 'off' || raw === 'no');
}

// WAVE4-COMPAT: remove in W4-C1
export const PHIL_V3_RUNTIME_FLAG = 'PHIL_V3_RUNTIME_ENABLED' as const;
export const isPhilV3RuntimeEnabled = isPhilRuntimeEnabled;
