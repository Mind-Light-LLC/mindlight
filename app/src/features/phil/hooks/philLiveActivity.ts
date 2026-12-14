/**
 * Live activity reducer for Phil streaming turns (#598, client half).
 *
 * The deployed `phil` Edge function emits additive `phase_v1` / `eval_v1`
 * NDJSON frames as a turn moves through its real lifecycle: routing before a
 * skill is chosen, reading when a read tool consults a workspace surface, acting,
 * writing on the first streamed text, checking while the high-risk artifact gate
 * runs, then one terminal phase read off the envelope. Every frame is read off an
 * event that already happened on the server; nothing here is derived from the
 * user's prompt and no timer invents progress.
 *
 * This module turns that frame sequence into one small state the chat renders
 * next to the in-flight bubble and retains, as `entries`, on the finished turn.
 * Pure and side-effect free so `philSendHandler` can fold frames into the
 * streaming message with a plain `setMessages` map. No `any`: frames are
 * re-narrowed with the wire guards before any field is read.
 */

import {
  isPhilEvalFrame,
  isPhilPhaseFrame,
  type PhilActivityPhase,
  type PhilEvalStatus,
  type PhilNdjsonProgressFrame,
} from '../../../api/domains/intelligence/philNdjsonFrames';

export type { PhilActivityPhase, PhilEvalStatus };

/** One lifecycle event on the turn's timeline: a phase change or a gate report. */
export type PhilLiveActivityEntry =
  | {
      kind: 'phase';
      seq: number;
      phase: PhilActivityPhase;
      /** Bounded, server-derived copy from the Edge's closed mapping. */
      label: string;
      /** Workspace tab a read consulted, when the tool is in the closed surface map. */
      surface?: string;
    }
  | {
      kind: 'gate';
      seq: number;
      /** The gated action (`grant_draft`, `loi_draft`, `appeal_draft`, `outbound_letter`). */
      action: string;
      status: PhilEvalStatus;
      /** Bounded, user-safe copy. A pass reads "ready for your review", never approved or sent. */
      summary: string;
      /** The gate's stable reason codes; never private draft text. */
      reasons: string[];
    };

/** The latest artifact-gate report for the turn. */
export interface PhilLiveGateState {
  seq: number;
  action: string;
  status: PhilEvalStatus;
  summary: string;
  reasons: string[];
}

export interface PhilLiveActivity {
  /** Highest `seq` folded so far. A frame at or below it is stale and dropped. */
  lastSeq: number;
  /** Current lifecycle phase, or null before the first frame arrives. */
  phase: PhilActivityPhase | null;
  /** Server-derived label for the current phase; empty before the first frame. */
  label: string;
  /** The tab the current read consults. Present only while `phase` is `reading`. */
  surface?: string;
  /** Latest gate report, or null when no high-risk artifact was checked. */
  gate: PhilLiveGateState | null;
  /** Ordered, seq-deduplicated timeline. Retained on the finished message. */
  entries: PhilLiveActivityEntry[];
}

export const EMPTY_PHIL_LIVE_ACTIVITY: PhilLiveActivity = Object.freeze({
  lastSeq: 0,
  phase: null,
  label: '',
  gate: null,
  entries: [],
});

/** Phases the Edge emits exactly once, last, read off the terminal envelope. */
export const TERMINAL_ACTIVITY_PHASES: ReadonlySet<PhilActivityPhase> = new Set([
  'awaiting_review',
  'blocked',
  'complete',
]);

/**
 * Cap on the retained timeline. A turn emits one routing phase, one phase per
 * tool call, a writing phase, at most a handful of gate events and one terminal
 * phase; the cap is a guard against a runaway stream, not a design size.
 */
export const PHIL_ACTIVITY_TRAIL_CAP = 40;

/** True when the turn has reached one of its three terminal phases. */
export function isPhilActivityTerminal(activity: PhilLiveActivity | undefined): boolean {
  return !!activity?.phase && TERMINAL_ACTIVITY_PHASES.has(activity.phase);
}

/**
 * Fold one relayed frame into the activity state. Returns the SAME reference when
 * nothing changed: a tool or plan frame (owned by the tool-step reducer), a
 * malformed activity frame, or a stale / duplicate / out-of-order `seq`.
 *
 * `seq` is one monotonic counter shared by phase and gate frames on the Edge, so a
 * single high-water mark is enough to drop a replayed frame after a reconnect and
 * to keep a late frame from rewinding the visible phase.
 */
export function reducePhilLiveActivityFrame(
  state: PhilLiveActivity,
  frame: PhilNdjsonProgressFrame,
): PhilLiveActivity {
  if (frame.type !== 'phase_v1' && frame.type !== 'eval_v1') return state;

  if (isPhilPhaseFrame(frame)) {
    const { seq, phase, label, surface } = frame.payload;
    if (seq <= state.lastSeq) return state;
    const readingSurface = phase === 'reading' && surface ? surface : undefined;
    const entry: PhilLiveActivityEntry = readingSurface
      ? { kind: 'phase', seq, phase, label, surface: readingSurface }
      : { kind: 'phase', seq, phase, label };
    return {
      ...state,
      lastSeq: seq,
      phase,
      label,
      surface: readingSurface,
      entries: appendEntry(state.entries, entry),
    };
  }

  if (isPhilEvalFrame(frame)) {
    const { seq, action, status, summary } = frame.payload;
    if (seq <= state.lastSeq) return state;
    // Reasons are stable codes from the gate; anything that is not a string is
    // dropped rather than rendered, since this list can reach a screen.
    const reasons = frame.payload.reasons.filter(
      (reason): reason is string => typeof reason === 'string',
    );
    const gate: PhilLiveGateState = { seq, action, status, summary, reasons };
    return {
      ...state,
      lastSeq: seq,
      gate,
      entries: appendEntry(state.entries, { kind: 'gate', ...gate }),
    };
  }

  return state;
}

function appendEntry(
  entries: PhilLiveActivityEntry[],
  entry: PhilLiveActivityEntry,
): PhilLiveActivityEntry[] {
  const next = [...entries, entry];
  return next.length > PHIL_ACTIVITY_TRAIL_CAP
    ? next.slice(next.length - PHIL_ACTIVITY_TRAIL_CAP)
    : next;
}

/**
 * Narrow a deserialized value to a timeline entry. Retained trails round-trip
 * through message persistence as `unknown[]`; a row that does not match the
 * shape is dropped rather than rendered.
 */
export function isPhilLiveActivityEntry(value: unknown): value is PhilLiveActivityEntry {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const rec = value as Record<string, unknown>;
  if (typeof rec.seq !== 'number') return false;
  if (rec.kind === 'phase') {
    return typeof rec.phase === 'string' && typeof rec.label === 'string';
  }
  if (rec.kind === 'gate') {
    return (
      typeof rec.action === 'string' &&
      typeof rec.status === 'string' &&
      typeof rec.summary === 'string' &&
      Array.isArray(rec.reasons)
    );
  }
  return false;
}
