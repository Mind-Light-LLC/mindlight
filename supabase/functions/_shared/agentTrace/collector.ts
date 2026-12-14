/**
 * Agent trace collector (Edge / Deno runtime). Wave 0.
 *
 * PURE: no IO, no network, no clock of its own (durations arrive on the events).
 * This is the unit-tested core; `recorder.ts` does the persistence.
 *
 * Accumulates spans IN MEMORY during a turn and hands the whole list over at the
 * end, so tracing costs ONE extra write per turn rather than a round-trip per
 * step. A mid-turn write per tool call would put database latency inside the
 * user's response path, which telemetry has no business doing.
 *
 * Bounded by construction: `TRACE_CAPS.maxSpans` caps the list and previews are
 * clipped on the way in, so a runaway tool loop cannot produce an unbounded
 * trace. Overflow is COUNTED, not silently dropped, and surfaces as
 * `droppedSpans` so a truncated trace never reads as a complete one.
 *
 * No `any`, no em dashes.
 */

import {
  type AgentSpanDraft,
  type AgentSpanKind,
  type AgentSpanStatus,
  TRACE_CAPS,
} from './types.ts';

/** The subset of the aware loop's tool event this collector consumes. */
export interface ToolEventLike {
  phase: 'start' | 'end';
  toolName: string;
  index: number;
  ok?: boolean;
  durationMs?: number;
}

function clip(value: string | null | undefined, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

interface OpenSpan {
  kind: AgentSpanKind;
  name: string;
  argsPreview: string | null;
}

export class TraceCollector {
  private spans: AgentSpanDraft[] = [];
  private open = new Map<number, OpenSpan>();
  private dropped = 0;

  /** Spans captured so far, in completion order. */
  get collected(): readonly AgentSpanDraft[] {
    return this.spans;
  }

  /** How many spans were discarded for exceeding the cap. */
  get droppedSpans(): number {
    return this.dropped;
  }

  private push(span: Omit<AgentSpanDraft, 'seq'>): void {
    if (this.spans.length >= TRACE_CAPS.maxSpans) {
      this.dropped += 1;
      return;
    }
    this.spans.push({ ...span, seq: this.spans.length });
  }

  /** Record a completed step directly (model calls, verification, staging). */
  addSpan(input: {
    kind: AgentSpanKind;
    name?: string | null;
    status?: AgentSpanStatus;
    durationMs?: number | null;
    inputTokens?: number | null;
    outputTokens?: number | null;
    argsPreview?: string | null;
    resultPreview?: string | null;
    errorMessage?: string | null;
  }): void {
    this.push({
      kind: input.kind,
      name: clip(input.name, 200),
      status: input.status ?? 'ok',
      durationMs: input.durationMs ?? null,
      inputTokens: input.inputTokens ?? null,
      outputTokens: input.outputTokens ?? null,
      argsPreview: clip(input.argsPreview, TRACE_CAPS.previewChars),
      resultPreview: clip(input.resultPreview, TRACE_CAPS.previewChars),
      errorMessage: clip(input.errorMessage, TRACE_CAPS.errorChars),
    });
  }

  /**
   * Consume one aware-loop tool event. A `start` opens a span keyed by the
   * event's own index; the matching `end` closes it. Pairing on `index` rather
   * than on arrival order is deliberate: it stays correct if the loop ever runs
   * tools concurrently, which the current single-tool posture does not but a
   * later one might.
   */
  observeToolEvent(event: ToolEventLike): void {
    if (event.phase === 'start') {
      this.open.set(event.index, {
        kind: 'tool_call',
        name: event.toolName,
        argsPreview: null,
      });
      return;
    }

    const started = this.open.get(event.index);
    this.open.delete(event.index);
    this.addSpan({
      kind: 'tool_call',
      name: event.toolName || started?.name || null,
      status: event.ok === false ? 'error' : 'ok',
      durationMs: typeof event.durationMs === 'number' ? event.durationMs : null,
      argsPreview: started?.argsPreview ?? null,
    });
  }

  /**
   * Close any tool that started and never ended, so a turn that died mid-tool
   * leaves evidence of WHICH tool it died in. Without this the trace would just
   * stop, which reads identically to a turn that finished early.
   */
  finalize(): readonly AgentSpanDraft[] {
    const stranded = [...this.open.entries()].sort((a, b) => a[0] - b[0]);
    for (const [, span] of stranded) {
      this.addSpan({
        kind: span.kind,
        name: span.name,
        status: 'error',
        errorMessage: 'tool started but never reported completion',
      });
    }
    this.open.clear();
    return this.spans;
  }
}
