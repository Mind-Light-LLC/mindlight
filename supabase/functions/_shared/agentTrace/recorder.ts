/**
 * Agent trace recorder (Edge / Deno runtime). Wave 0.
 *
 * FAIL-SOFT BY CONTRACT, exactly like `phil-v3/lib/turnSink.ts`: persistence is
 * telemetry, never a dependency of the turn. Every error is logged and
 * swallowed, so the answer the user receives is byte-identical whether the
 * trace lands or not. A tracing bug must never be able to break Phil.
 *
 * FLAG-GATED. `AGENT_TRACE_ENABLED` must be set to `1` or `true` for anything to
 * be written. Absent or anything else, `recordAgentTrace` returns immediately
 * without touching the database, so this ships dark and is turned on
 * deliberately rather than by merge.
 *
 * Two writes per turn: one run row, then one bulk insert of its spans. Spans are
 * written AFTER the run so the foreign key always resolves; a failed span insert
 * leaves the run row in place rather than rolling back, because a run summary
 * with no steps is still a usable signal and a lost turn is not.
 *
 * No `any`, no em dashes.
 */

import type { AgentRunDraft, AgentSpanDraft, AgentTraceClient } from './types.ts';

/** Read the kill switch. Anything other than `1` / `true` leaves tracing off. */
export function traceEnabled(env: { get(key: string): string | undefined }): boolean {
  const raw = (env.get('AGENT_TRACE_ENABLED') ?? '').trim().toLowerCase();
  return raw === '1' || raw === 'true';
}

export interface RecordAgentTraceArgs {
  client: AgentTraceClient;
  run: AgentRunDraft;
  spans: readonly AgentSpanDraft[];
  /** Overflow count from the collector; logged when non-zero. */
  droppedSpans?: number;
  /** Injected for testability; defaults to the real environment. */
  enabled: boolean;
}

function runRow(run: AgentRunDraft, spanCount: number): Record<string, unknown> {
  return {
    correlation_id: run.correlationId,
    surface: run.surface,
    tenant_id: run.tenantId,
    user_id: run.userId,
    channel: run.channel,
    status: run.status,
    outcome: run.outcome,
    error_bucket: run.errorBucket,
    duration_ms: run.durationMs,
    span_count: spanCount,
    total_tokens: run.totalTokens,
    cost_usd_estimate: run.costUsdEstimate,
    ended_at: new Date().toISOString(),
  };
}

function spanRow(runId: string, tenantId: string, span: AgentSpanDraft): Record<string, unknown> {
  return {
    run_id: runId,
    // Denormalized from the parent run: the row contract requires it, and it
    // lets span RLS resolve without a lookup back through agent_runs.
    tenant_id: tenantId,
    seq: span.seq,
    kind: span.kind,
    name: span.name,
    status: span.status,
    duration_ms: span.durationMs,
    input_tokens: span.inputTokens,
    output_tokens: span.outputTokens,
    args_preview: span.argsPreview,
    result_preview: span.resultPreview,
    error_message: span.errorMessage,
  };
}

/**
 * Persist one run and its spans. NEVER throws.
 * Returns the run id when the run row landed, else null, so a caller that wants
 * to assert in a test can, while production ignores it.
 */
export async function recordAgentTrace(args: RecordAgentTraceArgs): Promise<string | null> {
  if (!args.enabled) return null;

  try {
    const { data, error } = await args.client
      .from('agent_runs')
      .insert(runRow(args.run, args.spans.length))
      .select('id')
      .maybeSingle();

    if (error || !data?.id) {
      // Per-write error, never one folded string: a failed RUN insert and a
      // failed SPAN insert are different diagnoses and must not read alike.
      console.warn(
        '[agent-trace] run insert failed (fail-soft):',
        error?.message ?? 'no id returned',
      );
      return null;
    }

    const runId = data.id;
    if (args.droppedSpans && args.droppedSpans > 0) {
      console.warn(`[agent-trace] run ${runId} dropped ${args.droppedSpans} span(s) over cap`);
    }
    if (args.spans.length === 0) return runId;

    const { error: spanError } = await args.client
      .from('agent_spans')
      .insert(args.spans.map((s) => spanRow(runId, args.run.tenantId, s)));

    if (spanError) {
      console.warn('[agent-trace] span insert failed (fail-soft):', spanError.message ?? 'unknown');
    }
    return runId;
  } catch (err) {
    console.warn('[agent-trace] recorder threw (fail-soft):', (err as Error).message);
    return null;
  }
}
