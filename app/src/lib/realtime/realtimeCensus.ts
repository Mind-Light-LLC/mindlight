import type { RealtimeChannel } from '@supabase/supabase-js';

/**
 * The realtime channel census.
 *
 * Every channel this app opens goes through `openRealtimeChannel`, which
 * registers it here, and `closeRealtimeChannel`, which deregisters it. So the
 * number of channels a session is holding stops being something you have to
 * rediscover by reading twelve files and becomes something you can read.
 *
 * Why a census and not an estimate. Supabase Realtime charges by two different
 * meters and only one of them is the channel count:
 *
 *   - `channels per connection` is capped at 100 on every plan, and that cap
 *     counts CHANNELS.
 *   - `postgres_changes` authorizes every committed change against every
 *     subscriber, one check per subscription entry. A subscription entry is a
 *     BINDING, not a channel, so one channel carrying 26 `postgres_changes`
 *     bindings costs 26 authorization checks per matching change, not one.
 *
 * A count that reports only channels therefore understates the cost by exactly
 * the factor that matters, which is why `RealtimeCensus` carries both, and why
 * `bindings` is read live off `channel.bindings` rather than tallied at `.on()`
 * time: the fluent `.on(...).on(...)` chain returns the channel itself, so
 * there is no hook to count through, and the channel already knows.
 *
 * Read it in a browser session with `window.__mlRealtimeCensus()` (DEV only).
 * Assert against it in tests with `realtimeCensus()`.
 */

export interface RealtimeChannelCensusEntry {
  /** Channel name as passed to `openRealtimeChannel`. */
  name: string;
  /** `postgres_changes` bindings on this channel. Each one is an RLS check per change. */
  postgresChanges: number;
  /** `broadcast` bindings on this channel. Cheap: no per-subscriber authorization. */
  broadcast: number;
  /** `presence` bindings on this channel. Metered separately from messages. */
  presence: number;
}

export interface RealtimeCensus {
  /** Open channels. Counts against the per-connection cap of 100. */
  channels: number;
  /** Total `postgres_changes` bindings across every open channel. */
  postgresChanges: number;
  /** Total `broadcast` bindings across every open channel. */
  broadcast: number;
  /** Total `presence` bindings across every open channel. */
  presence: number;
  /** Per channel, sorted by name, so a diff of two censuses is readable. */
  entries: RealtimeChannelCensusEntry[];
}

const open = new Map<RealtimeChannel, string>();

function countBindings(channel: RealtimeChannel): Omit<RealtimeChannelCensusEntry, 'name'> {
  // `bindings` is keyed by event type: 'postgres_changes' | 'broadcast' | 'presence'.
  const bindings = (channel as { bindings?: Record<string, unknown[]> }).bindings ?? {};
  return {
    postgresChanges: bindings.postgres_changes?.length ?? 0,
    broadcast: bindings.broadcast?.length ?? 0,
    presence: bindings.presence?.length ?? 0,
  };
}

/** Record a channel as open. Called by `openRealtimeChannel`; do not call directly. */
export function registerRealtimeChannel(channel: RealtimeChannel, name: string): void {
  open.set(channel, name);
}

/** Record a channel as closed. Called by `closeRealtimeChannel`; do not call directly. */
export function deregisterRealtimeChannel(channel: RealtimeChannel): void {
  open.delete(channel);
}

/**
 * What this session is holding right now.
 *
 * Bindings are read at call time rather than at `.on()` time, so a channel
 * counted here mid-chain reports the bindings attached so far. Call it after
 * the mount settles.
 */
export function realtimeCensus(): RealtimeCensus {
  const entries: RealtimeChannelCensusEntry[] = [];
  for (const [channel, name] of open) {
    entries.push({ name, ...countBindings(channel) });
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  return {
    channels: entries.length,
    postgresChanges: entries.reduce((n, e) => n + e.postgresChanges, 0),
    broadcast: entries.reduce((n, e) => n + e.broadcast, 0),
    presence: entries.reduce((n, e) => n + e.presence, 0),
    entries,
  };
}

/** Drop every record without closing anything. Test teardown only. */
export function resetRealtimeCensus(): void {
  open.clear();
}

/** One line per channel plus a total. What `window.__mlRealtimeCensus()` prints. */
export function formatRealtimeCensus(census: RealtimeCensus = realtimeCensus()): string {
  const lines = census.entries.map(
    (e) => `  ${e.name}  pg=${e.postgresChanges} broadcast=${e.broadcast} presence=${e.presence}`,
  );
  lines.push(
    `  TOTAL  channels=${census.channels} pg=${census.postgresChanges} ` +
      `broadcast=${census.broadcast} presence=${census.presence}`,
  );
  return lines.join('\n');
}

// Expose the census on `window` in DEV so a real signed-in session can be
// measured from the browser console without a build flag or a code change.
// Guarded on DEV because the census holds channel references, and shipping a
// live handle to them to production is a debugging surface nobody asked for.
//
// It returns rather than prints: a browser console renders the return value of
// what you typed, so `text` is readable at the prompt without this module
// carrying a `console.log` into the bundle.
if (typeof window !== 'undefined' && import.meta.env?.DEV) {
  (window as unknown as Record<string, unknown>).__mlRealtimeCensus = () => {
    const census = realtimeCensus();
    return { ...census, text: formatRealtimeCensus(census) };
  };
}
