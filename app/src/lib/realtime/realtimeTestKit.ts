/**
 * A fake Supabase client for realtime census tests.
 *
 * Test-only. Nothing in the app imports this; it exists so the three census
 * tests (lib, team, phil) mock `@lib/supabaseClient` the same way and therefore
 * measure the same thing. A channel it hands back accumulates `.on()` calls into
 * a real `bindings` record, which is exactly what `realtimeCensus()` reads off a
 * live `RealtimeChannel`, so the census under test is the production code path
 * rather than a re-implementation of it.
 */

export type FakeRealtimeChannel = {
  topic: string;
  bindings: Record<string, unknown[]>;
  on: (type: string, ...rest: unknown[]) => FakeRealtimeChannel;
  subscribe: (cb?: (status: string) => void) => FakeRealtimeChannel;
  track: () => Promise<void>;
  send: () => Promise<void>;
  presenceState: () => Record<string, unknown>;
};

/**
 * A query builder that is thenable at every step, so both
 * `.select().eq().order().limit().maybeSingle()` and a bare `.select().eq().then()`
 * resolve. Several subscription sites fire a snapshot query on mount; without
 * this they reject and the effect never reaches its channel.
 */
function chain(): Record<string, unknown> {
  const self: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'order', 'limit', 'upsert', 'insert', 'update', 'rpc']) {
    self[m] = () => chain();
  }
  self.maybeSingle = () => Promise.resolve({ data: null, error: null });
  self.then = (resolve: (v: unknown) => unknown) =>
    Promise.resolve({ data: [], error: null }).then(resolve);
  return self;
}

export function makeFakeRealtimeChannel(topic: string): FakeRealtimeChannel {
  const ch: FakeRealtimeChannel = {
    topic,
    bindings: {},
    on(type: string, ...rest: unknown[]) {
      (ch.bindings[type] ??= []).push(rest);
      return ch;
    },
    subscribe(cb) {
      // Fire SUBSCRIBED synchronously: sites that do their real work in the
      // subscribe callback (presence `track`, the Phil job start sequence) are
      // otherwise never exercised.
      cb?.('SUBSCRIBED');
      return ch;
    },
    track: () => Promise.resolve(),
    send: () => Promise.resolve(),
    presenceState: () => ({}),
  };
  return ch;
}

/** The `@lib/supabaseClient` module shape, with `removeChannel` supplied by the caller. */
export function makeFakeSupabaseModule(removeChannel: (...args: unknown[]) => unknown) {
  return {
    supabase: {
      channel: makeFakeRealtimeChannel,
      removeChannel,
      from: () => chain(),
      rpc: () => chain(),
      functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
    },
    isSupabaseConfigured: () => true,
  };
}
