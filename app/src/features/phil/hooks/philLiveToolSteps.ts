/**
 * Live tool-step reducer for Phil streaming turns.
 *
 * The deployed `phil` Edge function emits live `tool_start` / `tool_end`
 * NDJSON frames as the ReAct loop runs each read tool (see
 * `supabase/functions/phil/lib/stream.ts`). The dashboard relays them through
 * `onProgressFrame`; this module turns that frame sequence into a small,
 * append-only list of live rows the chat renders next to the in-flight bubble.
 *
 * Pure + side-effect free so `philSendHandler` can fold frames into the
 * streaming message's `liveToolSteps` field with a plain `setMessages` map. No
 * `any`: frame payloads are narrowed structurally before use.
 */

import type { PhilNdjsonProgressFrame } from '../../../api/domains/intelligence/philNdjsonFrames';
import {
  deriveToolClass,
  friendlyToolLabel,
  isPhilLiveToolClass,
  type PhilLiveToolClass,
} from './philLiveToolStepLabels';

export { friendlyToolLabel } from './philLiveToolStepLabels';
export type { PhilLiveToolClass } from './philLiveToolStepLabels';

/** One live tool invocation rendered while Phil is still working. */
export interface PhilLiveToolStep {
  /** Stable id from the frame pair (`tool_start` and its `tool_end` share it). */
  toolInvocationId: string;
  /** Raw tool name from the loop (e.g. `list_open_grants`). */
  toolName: string;
  /** Plain-language label without punctuation (e.g. `Checking your open grants`). */
  label: string;
  /** `running` until the matching `tool_end` lands, then `done`. */
  status: 'running' | 'done';
  /** Measured tool latency in ms (from `tool_end`), when reported. */
  durationMs?: number;
  /** Outcome from `tool_end` (defaults to `true` when not reported). */
  ok?: boolean;
  /**
   * Read / action / skill class. Derived from `toolName` client-side (default
   * `read`), OR taken from an optional `toolClass` field on the `tool_start`
   * payload when the Edge sends one. Lets the row show a class affordance + a
   * per-activity label without an envelope change.
   */
  toolClass: PhilLiveToolClass;
  /** Optional short rationale from the live `tool_start` payload. */
  reasoning?: string;
  /**
   * The dashboard TAB this read consulted ("Donors", "Finance", ...), from the
   * ADDITIVE `surface` field the Edge puts on `tool_start` and on `tool_end`'s
   * `traceRow`. Absent for any tool outside the closed `toolSurfaceMap` (an
   * action tool, a skill read, the sector corpus), which is why it is optional
   * and never rendered as a guess.
   *
   * The Edge has sent this since Slice D; nothing on the client read it until
   * 2026-09-04. `toolSurfaceMap.ts` said so in its own header: "the client
   * render is a separate later slice". This is that slice.
   */
  surface?: string;
  /**
   * Short reasoning line Phil emits between tool rounds via `model_update`
   * frames, also carried on `label` for interpretation steps.
   */
  progressNote?: string;
  /** Distinguishes tool calls from inter-tool model interpretation steps. */
  kind?: 'tool' | 'interpretation';
  /** Tool-loop round index associated with a `model_update` step. */
  round?: number;
  /** True while a `model_update` interpretation for `round` is still streaming. */
  progressStreaming?: boolean;
}

/**
 * Resolve the tool class for a `tool_start` payload: honor an explicit
 * `payload.toolClass` when it is one of the three classes, else derive it from
 * the tool name (default `read`). Pure.
 */
function resolveToolClass(payload: Record<string, unknown>, toolName: string): PhilLiveToolClass {
  const provided = payload.toolClass;
  if (isPhilLiveToolClass(provided)) return provided;
  return deriveToolClass(toolName);
}

/** Read a string field from an unknown payload (empty string when absent). */
function readString(payload: Record<string, unknown>, key: string): string {
  const value = payload[key];
  return typeof value === 'string' ? value : '';
}

/** Narrow the nested `traceRow` of a `tool_end` payload (null when malformed). */
function readTraceRow(payload: Record<string, unknown>): Record<string, unknown> | null {
  const traceRow = payload.traceRow;
  if (!traceRow || typeof traceRow !== 'object' || Array.isArray(traceRow)) return null;
  return traceRow as Record<string, unknown>;
}

/**
 * Fold a `tool_start` frame into the live-step list: append a new `running` row.
 * A duplicate `toolInvocationId` is ignored so a retried frame cannot double up.
 */
export function applyToolStartFrame(
  steps: PhilLiveToolStep[],
  payload: Record<string, unknown>,
): PhilLiveToolStep[] {
  const toolInvocationId = readString(payload, 'toolInvocationId');
  const toolName = readString(payload, 'toolName');
  if (!toolInvocationId || !toolName) return steps;
  if (steps.some((s) => s.toolInvocationId === toolInvocationId)) return steps;
  return [
    ...steps,
    {
      toolInvocationId,
      toolName,
      label: friendlyToolLabel(toolName),
      status: 'running',
      toolClass: resolveToolClass(payload, toolName),
      ...(readString(payload, 'reasoning') ? { reasoning: readString(payload, 'reasoning') } : {}),
      ...(readString(payload, 'surface') ? { surface: readString(payload, 'surface') } : {}),
    },
  ];
}

/**
 * Fold a `tool_end` frame into the live-step list: mark the matching row `done`
 * with its outcome + latency. When no `tool_start` was seen first (shouldn't
 * happen, but be defensive), synthesize a completed row from the trace.
 */
export function applyToolEndFrame(
  steps: PhilLiveToolStep[],
  payload: Record<string, unknown>,
): PhilLiveToolStep[] {
  const toolInvocationId = readString(payload, 'toolInvocationId');
  if (!toolInvocationId) return steps;
  const traceRow = readTraceRow(payload);
  const ok = traceRow && typeof traceRow.ok === 'boolean' ? traceRow.ok : true;
  const durationRaw = traceRow ? traceRow.durationMs : undefined;
  const durationMs = typeof durationRaw === 'number' ? durationRaw : undefined;
  // The Edge puts `surface` on BOTH frames. Reading it here too means a row whose
  // `tool_start` was dropped (or predates the field) still gets its label.
  const traceSurfaceRaw = traceRow ? traceRow.surface : undefined;
  const traceSurface = typeof traceSurfaceRaw === 'string' ? traceSurfaceRaw : undefined;

  const existing = steps.find((s) => s.toolInvocationId === toolInvocationId);
  if (!existing) {
    const traceTool = traceRow ? traceRow.tool : undefined;
    const toolName = typeof traceTool === 'string' ? traceTool : 'tool';
    return [
      ...steps,
      {
        toolInvocationId,
        toolName,
        label: friendlyToolLabel(toolName),
        status: 'done',
        ok,
        toolClass: resolveToolClass(payload, toolName),
        ...(durationMs != null ? { durationMs } : {}),
        ...(traceSurface ? { surface: traceSurface } : {}),
      },
    ];
  }

  return steps.map((s) =>
    s.toolInvocationId === toolInvocationId
      ? {
          ...s,
          status: 'done',
          ok,
          ...(durationMs != null ? { durationMs } : {}),
          // Backfill only. A surface already carried by `tool_start` wins, so a
          // malformed trace can never blank a label the start frame proved.
          ...(s.surface || !traceSurface ? {} : { surface: traceSurface }),
        }
      : s,
  );
}

function applyModelUpdateFrame(
  steps: PhilLiveToolStep[],
  payload: Record<string, unknown>,
): PhilLiveToolStep[] {
  const text = typeof payload.text === 'string' ? payload.text.trim() : '';
  if (!text) return steps;
  const round =
    typeof payload.round === 'number' && Number.isFinite(payload.round) ? payload.round : 0;
  const streaming = payload.streaming === true;
  const durationMs =
    typeof payload.elapsedMs === 'number' &&
    Number.isFinite(payload.elapsedMs) &&
    payload.elapsedMs >= 0
      ? payload.elapsedMs
      : undefined;
  const toolInvocationId = 'model_update_r' + String(round);
  const idx = steps.findIndex((s) => s.toolInvocationId === toolInvocationId);
  const existing = idx >= 0 ? steps[idx] : undefined;
  const nextStep: PhilLiveToolStep = {
    toolInvocationId,
    toolName: 'model_update',
    toolClass: 'read',
    kind: 'interpretation',
    status: streaming ? 'running' : 'done',
    ok: streaming ? undefined : true,
    label: text,
    progressNote: text,
    round,
    progressStreaming: streaming,
    durationMs: durationMs ?? existing?.durationMs,
  };
  if (idx >= 0) {
    return steps.map((s, i) => (i === idx ? nextStep : s));
  }
  return [...steps, nextStep];
}

/**
 * Reduce a single relayed progress frame into the live-step list. `tool_start`,
 * `tool_end`, and `model_update` mutate it; `plan_v1` / `step_v1` are ignored
 * here (the existing step-stream chrome owns those). Returns the same array
 * reference when nothing changed.
 */
export function reduceLiveToolStepFrame(
  steps: PhilLiveToolStep[],
  frame: PhilNdjsonProgressFrame,
): PhilLiveToolStep[] {
  if (frame.type === 'tool_start') return applyToolStartFrame(steps, frame.payload);
  if (frame.type === 'tool_end') return applyToolEndFrame(steps, frame.payload);
  if (frame.type === 'model_update') return applyModelUpdateFrame(steps, frame.payload);
  return steps;
}
