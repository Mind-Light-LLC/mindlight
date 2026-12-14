/**
 * Merge `phil_job_stream_events` payloads into an in-memory `toolTrace` array.
 */

import type { PhilJobStreamDbRow } from './philSupabaseJob';

/** Map sync HTTP NDJSON `tool_*` frames into the same shape as `phil_job_stream_events` rows. */
export function pseudoPhilJobStreamRowFromSyncNdjson(
  eventType: 'tool_start' | 'tool_end',
  payload: Record<string, unknown>,
  placeholderJobId: string,
): PhilJobStreamDbRow {
  return {
    id: Date.now(),
    job_id: placeholderJobId,
    event_type: eventType,
    payload,
  };
}

/** Human-ish label for Gemini / edge tool identifiers. */
export function prettifyPhilToolSlug(raw: string): string {
  const t = raw.replace(/_/g, ' ').trim();
  if (!t) return 'tool';
  return t.replace(/\b([a-z])/g, (c) => c.toUpperCase());
}

const REASONING_LOG_MAX_CHARS = 850;

/** One or more activity rows for Cursor-style backlog while async Phil jobs stream tool events. */
export function formatPhilJobStreamActivityLines(row: PhilJobStreamDbRow): string[] {
  const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
  if (row.event_type === 'tool_start') {
    const toolName = typeof payload.toolName === 'string' ? payload.toolName : 'tool';
    const human = prettifyPhilToolSlug(toolName);
    return [`→ ${human}…`];
  }
  if (row.event_type === 'tool_end') {
    const tr = payload.traceRow;
    if (!tr || typeof tr !== 'object' || Array.isArray(tr)) return [];
    const rec = tr as Record<string, unknown>;
    const name = typeof rec.name === 'string' ? rec.name : 'tool';
    const human = prettifyPhilToolSlug(name);
    const preview = typeof rec.preview === 'string' ? rec.preview.trim().slice(0, 180) : '';
    const ok = rec.ok !== false;
    const summary =
      preview.length > 0
        ? ok
          ? `✓ ${human} · ${preview}`
          : `✗ ${human}: ${preview}`
        : ok
          ? `✓ ${human}`
          : `✗ ${human}`;
    const reasoningRaw = typeof rec.reasoning === 'string' ? rec.reasoning.trim() : '';
    const out: string[] = [summary];
    if (reasoningRaw.length > 0) {
      const body =
        reasoningRaw.length > REASONING_LOG_MAX_CHARS
          ? `${reasoningRaw.slice(0, REASONING_LOG_MAX_CHARS)}…`
          : reasoningRaw;
      out.push(`Thought (${human}): ${body}`);
    }
    return out;
  }
  return [];
}

export function applyPhilJobStreamEventToToolTrace(
  trace: Array<Record<string, unknown>>,
  eventType: string,
  payload: Record<string, unknown>,
): Array<Record<string, unknown>> {
  if (eventType === 'tool_start') {
    const toolName = typeof payload.toolName === 'string' ? payload.toolName : 'tool';
    const stepIndex = typeof payload.stepIndex === 'number' ? payload.stepIndex : trace.length;
    const reasoning = typeof payload.reasoning === 'string' ? payload.reasoning : '';
    const placeholder = {
      name: toolName,
      args: {},
      ok: true,
      preview: 'Running…',
      error: null,
      latencyMs: 0,
      reasoning,
    };
    const next = [...trace];
    while (next.length < stepIndex) {
      next.push({
        name: 'pending',
        args: {},
        ok: true,
        preview: '',
        error: null,
        latencyMs: 0,
        reasoning: '',
      });
    }
    if (next.length === stepIndex) {
      next.push(placeholder);
    } else {
      next[stepIndex] = placeholder;
    }
    return next;
  }

  if (eventType === 'tool_end') {
    const row = payload.traceRow;
    const stepIndex = typeof payload.stepIndex === 'number' ? payload.stepIndex : null;
    if (!row || typeof row !== 'object' || Array.isArray(row)) return trace;
    const tr = row as Record<string, unknown>;
    const next = [...trace];
    if (stepIndex != null && stepIndex >= 0) {
      while (next.length <= stepIndex) {
        next.push({
          name: 'pending',
          args: {},
          ok: true,
          preview: '',
          error: null,
          latencyMs: 0,
          reasoning: '',
        });
      }
      next[stepIndex] = tr;
      return next;
    }
    next.push(tr);
    return next;
  }

  return trace;
}
