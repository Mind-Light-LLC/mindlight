/**
 * The provisional answer lane (Edge / Deno runtime).
 *
 * WHY: the dock's main path (skill `assist`) publishes nothing until the answer is
 * verified, so a person waited up to 45s with no text. The lane lets assist show the
 * answer WHILE the model writes it, as PROVISIONAL text, and keeps the cite-or-strip
 * guarantee by making the terminal envelope (verified `message.text` / `blocks`) the
 * only thing a client keeps. Provisional text is a render hint, never the answer.
 *
 * HOW IT TRAVELS: the stream relay builds the turn's `onTextDelta` sink and, when the
 * lane is on, ADVERTISES a provisional sink on it as a property (`withProvisionalLane`).
 * The turn runner forwards that same function to PhilCore untouched, and PhilCore
 * reads the lane back (`provisionalLaneOf`) and hands it to the skill as
 * `onProvisionalText`, while still withholding the plain `onTextDelta` until review.
 * A sink without the property (the sync path, channels, tests) has no lane, so those
 * turns are byte-identical to before.
 *
 * FLAG: default ON. Kill switch `PHIL_PROVISIONAL_STREAM_DISABLED=1` (or `true`)
 * restores the publish-after-verify posture exactly: no lane is advertised, no
 * `model_provisional` frame is ever written.
 *
 * A fact about the product (what a person may see before review), not about a model.
 * No `any`. No em dashes.
 */

import type { StreamedProvisionalSink, StreamedTextSink } from './ndjsonFrames.io.ts';

/** Kill switch env var name. Server-side flag, not a secret, never `VITE_`-prefixed. */
export const PHIL_PROVISIONAL_STREAM_DISABLED_FLAG = 'PHIL_PROVISIONAL_STREAM_DISABLED' as const;

// WAVE4-COMPAT: remove in W4-C1
export const PHIL_V3_PROVISIONAL_STREAM_DISABLED_FLAG = PHIL_PROVISIONAL_STREAM_DISABLED_FLAG;
const LEGACY_PROVISIONAL_STREAM_DISABLED_FLAG = 'PHIL_V3_PROVISIONAL_STREAM_DISABLED' as const;

/** Reads one env var. Injected so tests never touch the real environment. */
export type ProvisionalEnvGetter = (key: string) => string | undefined;

/**
 * Whether the provisional answer lane is on (DEFAULT ON). `1` / `true`
 * (case-insensitive, trimmed) turns it off; unset or anything else keeps it on.
 */
export function isProvisionalStreamEnabled(
  env: ProvisionalEnvGetter = readProvisionalEnv,
): boolean {
  const isDisabled = (value: string | undefined): boolean => {
    const normalized = value?.trim().toLowerCase();
    return normalized === '1' || normalized === 'true';
  };
  return !(
    isDisabled(env(PHIL_PROVISIONAL_STREAM_DISABLED_FLAG)) ||
    isDisabled(env(LEGACY_PROVISIONAL_STREAM_DISABLED_FLAG))
  );
}

/** A text sink that may advertise a provisional lane alongside the reviewed one. */
export type ProvisionalCapableTextSink = StreamedTextSink & {
  readonly provisional?: StreamedProvisionalSink;
};

/**
 * Return a NEW text sink that forwards to `text` and advertises `provisional`. The
 * original function is never mutated, so a caller holding it sees no lane.
 */
export function withProvisionalLane(
  text: StreamedTextSink,
  provisional: StreamedProvisionalSink,
): ProvisionalCapableTextSink {
  const sink = (delta: string): void => text(delta);
  return Object.assign(sink, { provisional });
}

/** Read the advertised provisional lane off a text sink, or `undefined` when none. */
export function provisionalLaneOf(
  sink: StreamedTextSink | undefined,
): StreamedProvisionalSink | undefined {
  if (!sink) return undefined;
  const lane = (sink as ProvisionalCapableTextSink).provisional;
  return typeof lane === 'function' ? lane : undefined;
}

/**
 * Read one env var for the flag, treating a denied read (a test run without
 * `--allow-env`) as unset, so the default (ON) applies.
 */
export function readProvisionalEnv(key: string): string | undefined {
  try {
    return Deno.env.get(key);
  } catch {
    return undefined;
  }
}

/**
 * Build the turn's text sink for the stream relay. Reviewed chunks go to
 * `emitReviewed`; when `provisional` is on, the sink also advertises the lane, whose
 * chunks go to `emitProvisional`.
 *
 * Once anything provisional went out, reviewed chunks are WITHHELD: the terminal
 * `result` replaces the provisional text in one swap, and a reviewed reveal in
 * between would paint the answer twice. Empty reviewed chunks and empty non-reset
 * provisional chunks are dropped (they change nothing on screen).
 */
export function createTurnTextRelay(args: {
  provisional: boolean;
  emitReviewed: StreamedTextSink;
  emitProvisional: StreamedProvisionalSink;
}): StreamedTextSink {
  let provisionalShown = false;
  const reviewed: StreamedTextSink = (delta) => {
    if (delta.length === 0 || provisionalShown) return;
    args.emitReviewed(delta);
  };
  if (!args.provisional) return reviewed;
  return withProvisionalLane(reviewed, (delta, reset) => {
    if (delta.length === 0 && !reset) return;
    provisionalShown = true;
    args.emitProvisional(delta, reset);
  });
}
