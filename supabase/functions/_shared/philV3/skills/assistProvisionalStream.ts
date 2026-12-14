/**
 * Provisional prose streaming for the assist aware path (Edge / Deno runtime).
 *
 * Sits between the aware loop's raw `onTextDelta` and the provisional lane (see
 * `../provisionalText.ts`). It decides what a person may see BEFORE verification:
 *
 *  - Whole sentences only. Raw deltas buffer until a sentence or line boundary, so a
 *    half-written citation marker or a cut-off clause never paints.
 *  - The output safety judge runs on everything shown this round plus the next
 *    sentence BEFORE it is released. The first sentence it would stop halts the
 *    stream for the rest of the turn; the terminal envelope then carries the fixed
 *    safety reply. Nothing the judge stops is ever shown.
 *  - One model round at a time. The loop streams every round, but only the last
 *    round's text becomes the answer, so when a tool starts (a round ended in tool
 *    calls) the stream withdraws what it showed with a `reset` and starts clean.
 *
 * Cite-or-strip is NOT run here and cannot be: the citations a sentence names are
 * resolved against everything the turn retrieved, which is only known at the end.
 * That is why this text is provisional and the verified envelope replaces it.
 *
 * Pure orchestration over two injected functions; never throws. No `any`. No em dashes.
 */

import { safetyStop } from '../safety/gate.ts';
import type { AwareToolEvent } from '../agent/types.ts';
import type { StreamedProvisionalSink } from '../ndjsonFrames.io.ts';

/** Decides whether text may be shown. Defaults to the output safety judge. */
export type ProvisionalSafetyJudge = (text: string) => boolean;

/** True when the output safety judge allows `text`. */
function outputAllowed(text: string): boolean {
  return safetyStop(text, 'output') === null;
}

/** The provisional stream assist drives for one aware-loop run. */
export interface ProvisionalProseStream {
  /** Feed one raw model delta. Releases any whole sentences it completes. */
  readonly onTextDelta: (delta: string) => void;
  /** Observe a loop tool event. A tool `start` ends the round and withdraws its text. */
  readonly onToolEvent: (event: AwareToolEvent) => void;
  /** Release the trailing partial sentence once the loop has finished writing. */
  readonly flush: () => void;
  /** True once the safety judge stopped the stream for this turn. */
  readonly halted: () => boolean;
}

/**
 * Index just past the last release boundary in `text`, or 0 when there is none. A
 * boundary is a newline, or a sentence terminator (optionally followed by closing
 * quotes / brackets) that is followed by whitespace. `$5.2k` and `e.g.x` are not
 * boundaries because no whitespace follows the dot.
 */
export function lastReleaseBoundary(text: string): number {
  let cut = 0;
  const re = /\n|[.!?]["')\]]*(?=\s)/g;
  for (let m = re.exec(text); m !== null; m = re.exec(text)) {
    cut = m.index + m[0].length;
  }
  return cut;
}

const PROVISIONAL_MARKER_STRIP_RE = /[ \t]*\[[a-z_-]+:[^\][\n]+\]/gi;

/** Strip raw `[kind:ref]` markers from a provisional chunk while preserving inter-sentence spaces. */
export function stripProvisionalMarkers(rawChunk: string, shownEndsWithSpace = true): string {
  const stripped = rawChunk.replace(PROVISIONAL_MARKER_STRIP_RE, '');
  if (stripped !== rawChunk && /^[ \t]+$/.test(stripped)) return '';
  if (
    stripped.length > 0 &&
    !shownEndsWithSpace &&
    /^[ \t]/.test(rawChunk) &&
    !/^\s/.test(stripped)
  ) {
    return ` ${stripped}`;
  }
  return stripped;
}

/**
 * Build the provisional stream. `lane` receives `(delta, reset)`; `reset: true`
 * replaces what the client shows with `delta` (possibly empty).
 */
export function createProvisionalProseStream(
  lane: StreamedProvisionalSink,
  judge: ProvisionalSafetyJudge = outputAllowed,
): ProvisionalProseStream {
  let pending = '';
  let shown = '';
  let stopped = false;

  const release = (rawChunk: string): void => {
    if (stopped || rawChunk.length === 0) return;
    const chunk = stripProvisionalMarkers(rawChunk, shown.length === 0 || /\s$/.test(shown));
    if (chunk.length === 0) return;
    if (!judge(shown + chunk)) {
      stopped = true;
      pending = '';
      return;
    }
    lane(chunk, false);
    shown += chunk;
  };

  return {
    onTextDelta(delta: string): void {
      if (stopped || delta.length === 0) return;
      pending += delta;
      const cut = lastReleaseBoundary(pending);
      if (cut === 0) return;
      const chunk = pending.slice(0, cut);
      pending = pending.slice(cut);
      release(chunk);
    },
    onToolEvent(event: AwareToolEvent): void {
      if (event.phase !== 'start') return;
      pending = '';
      if (shown.length === 0 || stopped) return;
      shown = '';
      lane('', true);
    },
    flush(): void {
      const chunk = pending;
      pending = '';
      release(chunk);
    },
    halted(): boolean {
      return stopped;
    },
  };
}
