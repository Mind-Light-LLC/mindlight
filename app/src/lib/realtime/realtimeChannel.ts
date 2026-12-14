import { supabase } from '@lib/supabaseClient';
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { deregisterRealtimeChannel, registerRealtimeChannel } from './realtimeCensus';

/**
 * The sanctioned entry point for Supabase Realtime channels.
 *
 * Realtime is transport, not data access. `docs/engineering/DATA_CONTRACT.md`
 * governs tables, schemas, and RLS; a channel subscription reads none of those
 * through the query layer, so routing it into an `@api` domain barrel would file
 * it under a contract that does not describe it. `src/lib/realtime/**` owns the
 * concern instead, and is the one place outside `src/api/**` allowed to hold the
 * raw client for it.
 *
 * These return the channel unchanged, so the fluent `.on(...).subscribe()` chain
 * callers already use keeps working; the only thing that changes is who is
 * allowed to reach for the client.
 *
 * **Every call site goes through here, including the ones that need presence.**
 * That is not tidiness. It is the only way `realtimeCensus()` can answer how
 * many channels a session holds, and before 2026-08-15 five sites called
 * `supabase.channel()` directly, so the answer was unknowable and nobody
 * trusted the estimate. A channel opened around this function is invisible to
 * the census and to `docs/engineering/REALTIME_POSTURE.md`.
 */

/** True when Supabase is configured and realtime can be opened. */
export function isRealtimeAvailable(): boolean {
  return Boolean(supabase);
}

/**
 * Options forwarded to `supabase.channel()`. Presence is the only one in use:
 * a channel that carries presence needs `{ config: { presence: { key } } }` at
 * construction, which is why this parameter exists rather than every presence
 * site keeping its own copy of the client.
 */
export type RealtimeChannelOptions = NonNullable<Parameters<SupabaseClient['channel']>[1]>;

/** Open a named channel, or null when Supabase is not configured. */
export function openRealtimeChannel(
  name: string,
  options?: RealtimeChannelOptions,
): RealtimeChannel | null {
  if (!supabase) return null;
  let channel = options ? supabase.channel(name, options) : supabase.channel(name);
  // `@supabase/realtime-js` returns an existing channel instance when `topic`
  // is still registered on the client (for example while an async `removeChannel`
  // is in flight or after a rapid remount). Attaching `.on('postgres_changes')`
  // to a channel whose `joinedOnce` is true throws synchronously (`cannot add
  // postgres_changes callbacks ... after subscribe()`). Tear down the stale
  // instance so `supabase.channel` hands back a fresh unjoined channel.
  if ((channel as { joinedOnce?: boolean }).joinedOnce) {
    deregisterRealtimeChannel(channel);
    (channel as { teardown?: () => void }).teardown?.();
    void supabase.removeChannel(channel);
    channel = options ? supabase.channel(name, options) : supabase.channel(name);
  }
  registerRealtimeChannel(channel, name);
  return channel;
}

/** Tear down a channel. Safe to call with null or an already-removed channel. */
export function closeRealtimeChannel(channel: RealtimeChannel | null | undefined): void {
  if (!channel) return;
  deregisterRealtimeChannel(channel);
  if (supabase) void supabase.removeChannel(channel);
}
