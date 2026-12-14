/**
 * Phil provider RESILIENCE decorator (Edge / Deno runtime).
 *
 * WHY: a single Anthropic provider blip (a network timeout, a 5xx, a 429
 * rate-limit, a 529 overloaded) used to be an UNRECOVERABLE, user-facing abstain:
 * the aware loop's `provider_error` branch returned "I could not look that up"
 * with no retry, no fallback, no health awareness (see the 2026-07-08 prod
 * "provider-dead" incident, where every turn was a polite abstain while gates
 * stayed green). This decorator makes a TRANSIENT provider failure survivable:
 *
 *   1. RETRY with bounded jittered exponential backoff on TRANSIENT errors only
 *      (network, 5xx, 429, 408, 425). A small max-attempt count, and each retry
 *      is gated on the REMAINING turn wall-clock budget (`req.deadlineMs`), so a
 *      retry is never scheduled that could not finish inside the ~45s turn wall.
 *   2. MODEL-TIER FALLBACK within Anthropic: when the ESCALATED strong tier (Opus)
 *      still errors transiently after its retries are spent, one attempt on the
 *      lower balanced tier (Sonnet) before giving up. Same founder-locked provider,
 *      cheaper/faster, and far better than a dead turn. Conservative by design: the
 *      fallback fires ONLY for the strong->balanced case (a caller supplies the
 *      resolver; routing returns non-null only when the current model is Opus).
 *   3. NON-TRANSIENT errors (4xx auth/validation, missing key, empty conversation)
 *      FAIL FAST: no retry, no fallback (a retry cannot fix a bad key or a 400).
 *
 * POSTURE: founder-locked DIRECT Anthropic. This decorator NEVER introduces a
 * second vendor (no OpenRouter, no Gemini); the "fallback" is a cheaper Anthropic
 * MODEL, not a different provider. It never throws (the base provider is the
 * no-throw seam and this preserves that), never logs a secret (only model ids,
 * error codes, and timing), and PRESERVES the base response untouched so the outer
 * `meterProvider` wrap still meters the call that actually consumed tokens: a
 * failed transient attempt carries NO usage by construction, and the final
 * (successful or fallback) response carries its usage through unchanged.
 *
 * FEATURE DETECTION is preserved exactly like `meterProvider`: an optional
 * capability (`generateWithTools`, `generateWithToolsStream`, `stream`,
 * `cacheContext`) is exposed on the wrapped provider ONLY when the base implements
 * it, because the aware loop feature-detects these before calling them.
 *
 * STREAMING SAFETY: the streaming tool seam surfaces text deltas live to the user
 * via `onTextDelta`. A retry re-runs the round from scratch, so it is only safe
 * when NOTHING was streamed yet. The wrapper tracks emitted deltas and retries /
 * falls back ONLY when zero deltas were surfaced on the failed attempt; once any
 * delta reached the user it degrades (no double-emit), exactly as today.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type {
  GenerateRequest,
  GenerateResponse,
  GenerateToolRequest,
  GenerateToolResponse,
  GenerateToolStreamRequest,
  Provider,
} from './types.ts';
import { reportTurnStatus } from '../turnStatus.ts';

/** Default number of RETRIES (extra attempts) on the primary model after the first try. */
export const DEFAULT_MAX_RETRIES = 2 as const;
/** Base backoff delay (ms) for the first retry; doubles per retry, capped at the max. */
export const DEFAULT_BASE_DELAY_MS = 400 as const;
/** Ceiling (ms) on any single backoff delay, so a late retry never balloons. */
export const DEFAULT_MAX_DELAY_MS = 4_000 as const;
/**
 * Reserve (ms) kept before the turn wall-clock deadline: a retry (or fallback) is
 * scheduled ONLY when the backoff delay PLUS this reserve still fits, so an attempt
 * is never started that could not plausibly finish inside the remaining budget.
 */
export const DEFAULT_MIN_ATTEMPT_BUDGET_MS = 1_200 as const;

/**
 * Classify a provider `errorCode` as TRANSIENT (worth a retry) or not. The
 * Anthropic seam sets `errorCode` to one of: `'network_error'` (fetch / transport
 * failure or httpStatus 0), a raw HTTP status string (`'429'`, `'500'`, `'529'`,
 * `'400'`, ...), or a fatal sentinel (`'api_key'`, `'EMPTY_MESSAGES'`,
 * `'no_tool_support'`).
 *
 * TRANSIENT: transport failures, 408 (request timeout), 425 (too early), 429 (rate
 * limit), and every 5xx (server error, incl. Anthropic's 529 overloaded). Everything
 * else (other 4xx auth/validation, the fatal sentinels, an absent code) is NOT
 * transient: a retry cannot fix a bad key, a malformed request, or a 401/403/404.
 */
export function isTransientProviderError(errorCode: string | null | undefined): boolean {
  if (!errorCode) return false;
  const code = errorCode.trim();
  if (code.length === 0) return false;
  if (code === 'network_error') return true;
  if (/^\d{3}$/.test(code)) {
    const status = Number(code);
    if (status === 408 || status === 425 || status === 429) return true;
    return status >= 500 && status <= 599;
  }
  // Named sentinels ('api_key', 'EMPTY_MESSAGES', 'no_tool_support') are fatal.
  return false;
}

/** Injectable clock so tests run without real timers. Defaults to wall-clock + setTimeout. */
export interface ResilienceClock {
  now(): number;
  sleep(ms: number): Promise<void>;
  /** Uniform in [0, 1); seeds the backoff jitter. */
  random(): number;
}

/** One structured resilience event (log-only; never carries a secret). */
export interface ResilienceLogEvent {
  event: 'retry' | 'fallback' | 'fallback_ok' | 'fallback_failed' | 'exhausted';
  /** The model id the attempt targeted. Never a secret. */
  model: string;
  /** The transient error code that triggered this event. */
  errorCode: string;
  /** For `retry`: the 1-based number of the attempt about to run. */
  nextAttempt?: number;
  /** For `retry`: the backoff delay (ms) waited before it. */
  delayMs?: number;
  /** For `fallback*`: the lower-tier model the fallback targeted. */
  fallbackModel?: string;
}

export interface ProviderResilienceOptions {
  /** Extra attempts on the primary model after the first (default 2). */
  maxRetries?: number;
  /** First-retry backoff (ms); doubles per retry (default 400). */
  baseDelayMs?: number;
  /** Per-delay ceiling (ms) (default 4000). */
  maxDelayMs?: number;
  /** Wall-clock reserve (ms) kept before the deadline (default 1200). */
  minAttemptBudgetMs?: number;
  /**
   * Resolve the lower Anthropic-tier fallback model for a given model id, or null
   * when no fallback applies. Conservative: routing returns non-null ONLY when the
   * current model is the strong/Opus tier (falling to balanced/Sonnet). Omitted
   * disables the fallback entirely (retry-only resilience).
   */
  fallbackModelFor?: (model: string) => string | null;
  /** Clock seam (tests inject a fake). Defaults to real time + setTimeout + Math.random. */
  clock?: Partial<ResilienceClock>;
  /** Structured log sink (tests capture it). Defaults to a tagged console.warn. */
  log?: (event: ResilienceLogEvent) => void;
}

interface NormalizedConfig {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  minAttemptBudgetMs: number;
  fallbackModelFor: (model: string) => string | null;
  clock: ResilienceClock;
  log: (event: ResilienceLogEvent) => void;
}

const DEFAULT_CLOCK: ResilienceClock = {
  now: () => Date.now(),
  sleep: (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)),
  random: () => Math.random(),
};

function defaultLog(event: ResilienceLogEvent): void {
  // Log-only observability. Only model ids, error codes, and timing cross the wire;
  // never an api key, prompt, or response body. A future health alert keys on this.
  console.warn('[phil][provider-resilience]', JSON.stringify(event));
}

/**
 * A retry or a tier fallback is a new attempt the person is waiting on, so it
 * also tells the live turn (a `retrying` status frame on the web stream; a
 * no-op everywhere else). The log sink still receives every event unchanged.
 */
function withTurnStatus(
  log: (event: ResilienceLogEvent) => void,
): (event: ResilienceLogEvent) => void {
  return (event) => {
    if (event.event === 'retry' || event.event === 'fallback') reportTurnStatus('retrying');
    log(event);
  };
}

function normalize(opts: ProviderResilienceOptions): NormalizedConfig {
  return {
    maxRetries: Math.max(0, Math.floor(opts.maxRetries ?? DEFAULT_MAX_RETRIES)),
    baseDelayMs: Math.max(0, Math.floor(opts.baseDelayMs ?? DEFAULT_BASE_DELAY_MS)),
    maxDelayMs: Math.max(0, Math.floor(opts.maxDelayMs ?? DEFAULT_MAX_DELAY_MS)),
    minAttemptBudgetMs: Math.max(
      0,
      Math.floor(opts.minAttemptBudgetMs ?? DEFAULT_MIN_ATTEMPT_BUDGET_MS),
    ),
    fallbackModelFor: opts.fallbackModelFor ?? (() => null),
    clock: { ...DEFAULT_CLOCK, ...(opts.clock ?? {}) },
    log: withTurnStatus(opts.log ?? defaultLog),
  };
}

/** Equal-jitter backoff for retry index k: a delay in [exp/2, exp], exp capped. */
function backoffDelay(cfg: NormalizedConfig, retryIndex: number): number {
  const exp = Math.min(cfg.baseDelayMs * 2 ** retryIndex, cfg.maxDelayMs);
  const half = exp / 2;
  return Math.round(half + cfg.clock.random() * half);
}

/**
 * True when an attempt that waits `delayMs` first still fits inside the remaining
 * turn wall-clock: `now + delay + reserve <= deadline`. An absent deadline (a
 * caller that did not thread `req.deadlineMs`) is treated as always-fits, so the
 * retry bound falls back to `maxRetries` + the per-delay cap alone.
 */
function fitsWallClock(
  cfg: NormalizedConfig,
  deadlineMs: number | undefined,
  delayMs: number,
): boolean {
  if (typeof deadlineMs !== 'number') return true;
  return cfg.clock.now() + delayMs + cfg.minAttemptBudgetMs <= deadlineMs;
}

/** The minimal request shape the retry driver reads. */
interface RetriableRequest {
  model: string;
  deadlineMs?: number;
}
/** The minimal response shape the retry driver reads. */
interface RetriableResponse {
  errorCode?: string | null;
}

/**
 * The shared retry + fallback driver. Runs the first attempt, then while the
 * result is a TRANSIENT error and attempts remain and the wall-clock allows,
 * backs off and retries the SAME model; when the primary retries are spent and the
 * error is still transient, makes ONE attempt on the resolved lower-tier fallback
 * model (if any). `canAttempt` lets the streaming seam veto a retry once a delta
 * has already reached the user. Never throws (the base seam does not); returns the
 * last response so the caller degrades exactly as today.
 */
async function driveWithResilience<Req extends RetriableRequest, Res extends RetriableResponse>(
  cfg: NormalizedConfig,
  req: Req,
  invoke: (model: string) => Promise<Res>,
  canAttempt: () => boolean,
): Promise<Res> {
  let res = await invoke(req.model);
  let retries = 0;
  while (canAttempt() && isTransientProviderError(res.errorCode) && retries < cfg.maxRetries) {
    const delay = backoffDelay(cfg, retries);
    if (!fitsWallClock(cfg, req.deadlineMs, delay)) break;
    cfg.log({
      event: 'retry',
      model: req.model,
      errorCode: res.errorCode ?? '',
      nextAttempt: retries + 2,
      delayMs: delay,
    });
    await cfg.clock.sleep(delay);
    res = await invoke(req.model);
    retries += 1;
  }

  if (!canAttempt() || !isTransientProviderError(res.errorCode)) return res;

  // Primary retries spent, still transient: walk the accessible model-layer fallback
  // chain (strong -> balanced -> light) while transient errors persist and wall-clock fits.
  const triedModels = new Set<string>([req.model]);
  let currentModel = req.model;
  while (canAttempt() && isTransientProviderError(res.errorCode)) {
    const fallback = cfg.fallbackModelFor(currentModel);
    if (!fallback || triedModels.has(fallback) || !fitsWallClock(cfg, req.deadlineMs, 0)) {
      break;
    }
    triedModels.add(fallback);
    cfg.log({
      event: 'fallback',
      model: currentModel,
      fallbackModel: fallback,
      errorCode: res.errorCode ?? '',
    });
    res = await invoke(fallback);
    cfg.log({
      event: res.errorCode ? 'fallback_failed' : 'fallback_ok',
      model: fallback,
      errorCode: res.errorCode ?? '',
    });
    currentModel = fallback;
  }

  if (triedModels.size > 1) return res;

  cfg.log({ event: 'exhausted', model: req.model, errorCode: res.errorCode ?? '' });
  return res;
}

/**
 * Wrap `base` so every model call gains bounded retry + tier-fallback resilience
 * on TRANSIENT provider errors, while non-transient errors fail fast. Identity
 * (`id`) is unchanged; `stream` and `cacheContext` pass through untouched (the
 * text-only stream is not on the aware provider-error path). Feature detection is
 * preserved (an optional method is exposed only when the base has it).
 */
export function withProviderResilience(
  base: Provider,
  opts: ProviderResilienceOptions = {},
): Provider {
  const cfg = normalize(opts);

  const wrapped: Provider = {
    id: base.id,
    generate: (req: GenerateRequest): Promise<GenerateResponse> =>
      driveWithResilience(
        cfg,
        req,
        (model) => base.generate({ ...req, model }),
        () => true,
      ),
  };

  if (base.generateWithTools) {
    const call = base.generateWithTools.bind(base);
    wrapped.generateWithTools = (req: GenerateToolRequest): Promise<GenerateToolResponse> =>
      driveWithResilience(
        cfg,
        req,
        (model) => call({ ...req, model }),
        () => true,
      );
  }

  if (base.generateWithToolsStream) {
    const call = base.generateWithToolsStream.bind(base);
    wrapped.generateWithToolsStream = (
      req: GenerateToolStreamRequest,
    ): Promise<GenerateToolResponse> => {
      // Track deltas surfaced to the user this call: once any reached the sink a
      // retry would double-emit, so `canAttempt` vetoes it (degrade instead).
      let emitted = 0;
      const sink = req.onTextDelta;
      const buildReq = (model: string): GenerateToolStreamRequest => ({
        ...req,
        model,
        onTextDelta: sink
          ? (delta) => {
              emitted += 1;
              sink(delta);
            }
          : undefined,
      });
      return driveWithResilience(
        cfg,
        req,
        (model) => call(buildReq(model)),
        () => emitted === 0,
      );
    };
  }

  if (base.stream) wrapped.stream = base.stream.bind(base);
  if (base.cacheContext) wrapped.cacheContext = base.cacheContext.bind(base);
  return wrapped;
}
