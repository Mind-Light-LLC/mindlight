/**
 * Progress notes: what Phil says he is doing between tool calls.
 *
 * On the 5.5 models, the short note a model writes between tool calls ("I have
 * the grant list; now checking the deadlines") comes back as a `thinking` block,
 * not a `text` block. Phil's loop reads `text` only, so a long tool-using turn
 * looked silent until the answer arrived. This module carries those notes to the
 * stream as `model_update` frames.
 *
 * MODEL FACTS, per tier (scripts/audit/shim_registry.json covers the request
 * side in `anthropicModelCompat.ts`):
 *   - balanced, Claude Sonnet 5.5, runs `thinking: {type: "between_tools"}`.
 *     Its notes ALREADY come back with their text; the API accepts no `display`
 *     field alongside `between_tools`, and none is needed. Nothing in the request
 *     changes for this tier.
 *   - strong, Claude Opus 5.5, always thinks; under the default display the notes
 *     come back EMPTY. `display: "updates"` (beta
 *     `thinking-display-updates-2026-08-18`) returns the notes as text and keeps
 *     reasoning hidden. Display changes visibility only, not how much the model
 *     thinks or how long it takes, so it costs no latency. It is behind
 *     PHIL_PROGRESS_NOTES (default OFF) only because it adds a beta header to
 *     every strong-tier request, which wants one live check before it is on.
 *   - light, Claude Haiku 4.5, runs thinking off: no notes, nothing emitted.
 *
 * Only a non-empty `thinking` block is a note (the API documents this: under
 * `between_tools` and `updates`, reasoning is never returned as text). Notes are
 * bounded, never part of the answer, and never enter verification or the
 * envelope. The interrupted-work sentinel the API writes when a response stops
 * mid-tool is not a note and is dropped.
 *
 * The lane rides the turn's text sink as a property, exactly like the
 * provisional lane (`provisionalText.ts`), so `turnRunner.ts` and the channel
 * paths forward it untouched. No `any`. No em dashes.
 */

/** One progress note, as the loop reports it. */
export interface ModelUpdate {
  text: string;
  /** 1-based model round the note came from. */
  round: number;
  /** True when emitted incrementally from `thinking_delta` chunks before round end. */
  streaming?: boolean;
}

/** Where the loop sends notes. */
export type ModelUpdateSink = (update: ModelUpdate) => void;

/** The env flag for the strong-tier request change. Not a secret. */
export const PROGRESS_NOTES_FLAG = 'PHIL_PROGRESS_NOTES' as const;

// WAVE4-COMPAT: remove in W4-C1
const LEGACY_PROGRESS_NOTES_FLAG = 'PHIL_V3_PROGRESS_NOTES' as const;

/** The beta that makes `display: "updates"` valid. */
export const THINKING_DISPLAY_UPDATES_BETA = 'thinking-display-updates-2026-08-18' as const;

/** Upper bound on one note, in characters. A note is a sentence or two. */
export const PROGRESS_NOTE_MAX_CHARS = 400;

const INTERRUPTED_SENTINEL = 'This part of the response was interrupted before it finished.';

/** True when the strong tier should request `display: "updates"`. Default OFF. */
export function isProgressNotesDisplayEnabled(
  readEnv: (key: string) => string | undefined,
): boolean {
  try {
    const isTruthy = (value: string | undefined): boolean => {
      const normalized = (value ?? '').trim().toLowerCase();
      return normalized === '1' || normalized === 'true' || normalized === 'on';
    };
    return isTruthy(readEnv(PROGRESS_NOTES_FLAG)) || isTruthy(readEnv(LEGACY_PROGRESS_NOTES_FLAG));
  } catch {
    return false;
  }
}

/**
 * The progress notes in one response's raw assistant blocks, in order. Pure;
 * tolerant of any block shape.
 */
export function progressNotesFrom(assistantRaw: unknown): string[] {
  if (!Array.isArray(assistantRaw)) return [];
  const notes: string[] = [];
  for (const block of assistantRaw) {
    const b = block as { type?: unknown; thinking?: unknown };
    if (b?.type !== 'thinking' || typeof b.thinking !== 'string') continue;
    const text = b.thinking.trim();
    if (text.length === 0 || text === INTERRUPTED_SENTINEL) continue;
    notes.push(
      text.length > PROGRESS_NOTE_MAX_CHARS
        ? `${text.slice(0, PROGRESS_NOTE_MAX_CHARS - 1)}…`
        : text,
    );
  }
  return notes;
}

const PROGRESS_NOTE_MARKER_RE = /\[(?:cite|action|proposal|chunk|aggregate):[^\]]*\]/gi;

/**
 * Strip inline citation/action markers, collapse whitespace, ignore interrupted
 * sentinels or blank strings, and cap at `PROGRESS_NOTE_MAX_CHARS`.
 */
export function sanitizeProgressNote(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(PROGRESS_NOTE_MARKER_RE, '').replace(/\s+/g, ' ').trim();
  if (cleaned.length === 0 || cleaned === INTERRUPTED_SENTINEL) return null;
  return cleaned.length > PROGRESS_NOTE_MAX_CHARS
    ? `${cleaned.slice(0, PROGRESS_NOTE_MAX_CHARS - 1)}…`
    : cleaned;
}

/**
 * Extract settled interpretation notes for one model round:
 * 1) sanitized `thinking` blocks via `progressNotesFrom(assistantRaw)`;
 * 2) if empty and `hasToolCalls`, fall back to sanitized pre-tool narration
 *    text from `args.text` or `type === 'text'` blocks inside `assistantRaw`.
 */
export function roundInterpretationNotes(args: {
  assistantRaw: unknown;
  text: string;
  hasToolCalls: boolean;
}): string[] {
  const thinking = progressNotesFrom(args.assistantRaw)
    .map(sanitizeProgressNote)
    .filter((note): note is string => note !== null);
  if (thinking.length > 0) return thinking;
  if (!args.hasToolCalls) return [];

  const fromText = sanitizeProgressNote(args.text);
  if (fromText) return [fromText];

  if (!Array.isArray(args.assistantRaw)) return [];
  const blockTexts: string[] = [];
  for (const block of args.assistantRaw) {
    const b = block as { type?: unknown; text?: unknown };
    if (b?.type === 'text' && typeof b.text === 'string') {
      const cleaned = sanitizeProgressNote(b.text);
      if (cleaned) blockTexts.push(cleaned);
    }
  }
  if (blockTexts.length === 0) return [];
  const joined = sanitizeProgressNote(blockTexts.join(' '));
  return joined ? [joined] : [];
}

type LaneCarrier = { modelUpdate?: ModelUpdateSink };

/** Attach a model-update lane to a text sink (the stream does this). */
export function withModelUpdateLane<T extends object>(sink: T, lane: ModelUpdateSink): T {
  (sink as T & LaneCarrier).modelUpdate = lane;
  return sink;
}

/** The model-update lane a text sink carries, if any. */
export function modelUpdateLaneOf(sink: unknown): ModelUpdateSink | undefined {
  if (typeof sink !== 'function' && (typeof sink !== 'object' || sink === null)) return undefined;
  const lane = (sink as LaneCarrier).modelUpdate;
  return typeof lane === 'function' ? lane : undefined;
}

/** The `model_update` NDJSON frame. */
export type PhilModelUpdateFrame = {
  v: 1;
  type: 'model_update';
  correlationId: string;
  payload: {
    text: string;
    round: number;
    beforeToolIndex: number | null;
    streaming?: boolean;
  };
};

/** Build a `model_update` frame. Pure. */
export function modelUpdateFrame(
  correlationId: string,
  update: ModelUpdate,
  beforeToolIndex: number | null,
): PhilModelUpdateFrame {
  return {
    v: 1,
    type: 'model_update',
    correlationId,
    payload: {
      text: update.text,
      round: update.round,
      beforeToolIndex,
      ...(update.streaming ? { streaming: true } : {}),
    },
  };
}

// WAVE4-COMPAT: remove in W4-C1
export type { PhilModelUpdateFrame as PhilV3ModelUpdateFrame };
