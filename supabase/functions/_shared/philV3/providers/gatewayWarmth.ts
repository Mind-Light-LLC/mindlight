/**
 * Is the self-hosted GPU behind Phil's model gateway warm right now? (Edge / Deno)
 *
 * The gateway (`phil-vllm-openai-gateway`) answers `/warmup` with `ready: true`
 * when a GPU host is running with vLLM healthy, and `ready: false` while every
 * host is stopped or waking. Its `/health` route is a static liveness answer that
 * says nothing about the GPU, so `/warmup` is the only honest source. `/warmup`
 * never waits for a wake: it describes the hosts, probes one at most (2 s), and
 * asks a stopped host to start under the gateway's own capacity backoff, which is
 * what every chat call already does when the host is cold. When the cold-lane
 * stream gateway is deployed, the answer also carries its `stream_url`.
 *
 * ONE ANSWER PER TURN. The stream handler already probes `/warmup` at turn start
 * (`phil/lib/streamStatus.ts`, for the `starting_up` status frame). That probe
 * goes through `refreshGatewayWarmth` here, so the answer is cached for the
 * provider's lane choice (`openaiCompat.stream.ts`) and the turn makes one
 * `/warmup` call, not two. Concurrent refreshes share one in-flight request.
 *
 * NEVER BLOCKS A TURN. A fresh answer is used as is. A stale one is still used
 * (a wrong lane is only slower or costlier, never wrong) while a refresh runs in
 * the background. With no answer at all the caller waits for the in-flight probe
 * for a short bound and otherwise takes today's buffered path. Every failure is
 * `null` (unknown), never a guess.
 *
 * Module state is per Edge isolate. No `any`. No em dashes.
 */

import { chatCompletionsUrl, resolvePhilOpenAiCompatApiKey } from './openaiCompat.ts';

type EnvGetter = (key: string) => string | undefined;

/** An answer this young is used without a refresh. */
export const GATEWAY_WARMTH_TTL_MS = 20_000;
/** An answer older than the TTL but younger than this is used while a refresh runs. */
export const GATEWAY_WARMTH_MAX_STALE_MS = 120_000;
/** Longest one `/warmup` request may take before it counts as unknown. */
export const GATEWAY_WARMTH_PROBE_TIMEOUT_MS = 3_000;

/** One `/warmup` answer. `streamUrl` is whatever the gateway advertised, unvalidated. */
export interface GatewayWarmth {
  ready: boolean;
  streamUrl: string | null;
}

interface WarmthEntry extends GatewayWarmth {
  at: number;
}

let cached: WarmthEntry | null = null;
let inFlight: Promise<GatewayWarmth | null> | null = null;

/** The gateway's `/warmup` URL, derived from the configured chat endpoint. */
export function warmupUrlFor(chatUrl: string): string {
  const base = chatUrl.replace(/\/chat\/completions\/?$/, '').replace(/\/v1\/?$/, '');
  return `${base.replace(/\/+$/, '')}/warmup`;
}

/**
 * One `/warmup` request. Uses the same endpoint and key the chat call uses; with
 * no key configured it does not call at all. Any error, timeout or unexpected
 * body is `null` (unknown).
 */
export async function fetchGatewayWarmth(args: {
  env: EnvGetter;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<GatewayWarmth | null> {
  try {
    const chatUrl = chatCompletionsUrl(args.env);
    const apiKey = resolvePhilOpenAiCompatApiKey(args.env, chatUrl);
    if (!apiKey) return null;
    const res = await (args.fetchImpl ?? fetch)(warmupUrlFor(chatUrl), {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(args.timeoutMs ?? GATEWAY_WARMTH_PROBE_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as unknown;
    if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
    const record = body as Record<string, unknown>;
    if (typeof record.ready !== 'boolean') return null;
    const advertised = typeof record.stream_url === 'string' ? record.stream_url.trim() : '';
    return { ready: record.ready, streamUrl: advertised.length > 0 ? advertised : null };
  } catch {
    return null;
  }
}

/** Record an answer. `null` (unknown) leaves the last known answer in place. */
export function recordGatewayWarmth(warmth: GatewayWarmth | null, now: number = Date.now()): void {
  if (warmth) cached = { ...warmth, at: now };
}

/**
 * Probe `/warmup` and cache the answer. A refresh already running is shared,
 * so callers that overlap make one request between them.
 */
export function refreshGatewayWarmth(args: {
  env: EnvGetter;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  now?: () => number;
}): Promise<GatewayWarmth | null> {
  if (inFlight) return inFlight;
  const now = args.now ?? Date.now;
  const probe = fetchGatewayWarmth(args)
    .then((warmth) => {
      recordGatewayWarmth(warmth, now());
      return warmth;
    })
    .catch(() => null)
    .finally(() => {
      inFlight = null;
    });
  inFlight = probe;
  return probe;
}

/** What the cache knows right now, without any I/O. */
export type GatewayWarmthRead =
  | { state: 'fresh'; warmth: GatewayWarmth }
  | { state: 'stale'; warmth: GatewayWarmth }
  | { state: 'none' };

export function readGatewayWarmth(now: number = Date.now()): GatewayWarmthRead {
  if (!cached) return { state: 'none' };
  const age = now - cached.at;
  const warmth = { ready: cached.ready, streamUrl: cached.streamUrl };
  if (age >= 0 && age < GATEWAY_WARMTH_TTL_MS) return { state: 'fresh', warmth };
  if (age >= 0 && age < GATEWAY_WARMTH_MAX_STALE_MS) return { state: 'stale', warmth };
  return { state: 'none' };
}

/**
 * The best answer available within `waitMs`: fresh as is, stale as is (with a
 * background refresh), or the in-flight or new probe raced against `waitMs`.
 * Resolves `null` when nothing is known in time. Never rejects.
 */
export async function gatewayWarmthWithin(args: {
  env: EnvGetter;
  waitMs: number;
  fetchImpl?: typeof fetch;
  now?: () => number;
}): Promise<GatewayWarmth | null> {
  const now = args.now ?? Date.now;
  const known = readGatewayWarmth(now());
  if (known.state === 'fresh') return known.warmth;
  const refresh = refreshGatewayWarmth({ env: args.env, fetchImpl: args.fetchImpl, now });
  if (known.state === 'stale') return known.warmth;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const bound = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), Math.max(0, args.waitMs));
  });
  try {
    return await Promise.race([refresh, bound]);
  } catch {
    return null;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** Test seam: forget every answer and any in-flight probe. */
export function resetGatewayWarmthForTests(): void {
  cached = null;
  inFlight = null;
}
