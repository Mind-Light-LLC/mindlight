/**
 * Agent trace spine types (Edge / Deno runtime). Wave 0 of the loop architecture.
 *
 * Cross-surface ON PURPOSE. Thirteen functions in this repo call an LLM, and
 * every one of them currently loses its step sequence. These types name nothing
 * Phil-specific so `scout`, `onboarding-orchestrate` and the
 * enrichment worker can adopt the same spine without a second schema.
 *
 * Pure type module: no IO, no `any`, no em dashes.
 */

/** Span kinds, mirroring the CHECK constraint on `public.agent_spans.kind`. */
export type AgentSpanKind =
  'model_call' | 'tool_call' | 'retrieve' | 'verify' | 'stage_action' | 'grade';

/** Span outcomes, mirroring the CHECK constraint on `public.agent_spans.status`. */
export type AgentSpanStatus = 'ok' | 'error' | 'refused' | 'budget_exceeded';

/** Run outcomes, mirroring the CHECK constraint on `public.agent_runs.status`. */
export type AgentRunStatus = 'running' | 'ok' | 'error' | 'aborted';

/** One completed step, ready to persist. `seq` is assigned by the collector. */
export interface AgentSpanDraft {
  seq: number;
  kind: AgentSpanKind;
  name: string | null;
  status: AgentSpanStatus;
  durationMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  argsPreview: string | null;
  resultPreview: string | null;
  errorMessage: string | null;
}

/** The run summary, ready to persist. */
export interface AgentRunDraft {
  correlationId: string | null;
  surface: string;
  /**
   * Tenant scope, required by the row contract and NOT NULL in the schema.
   * TEXT because `nonprofits.id` is text and `_internal.is_member_of_tenant`
   * takes text. A surface with no org context cannot be traced until a sentinel
   * tenant is agreed; failing loudly here beats inventing one silently.
   */
  tenantId: string;
  userId: string | null;
  channel: string | null;
  status: AgentRunStatus;
  /**
   * Surface-native terminal state, kept verbatim. Phil sends its envelope status
   * (completed / blocked / clarify / abstained), all of which are successful
   * turns; `status` alone would collapse them to `ok` and lose the distinction
   * between answering and deliberately abstaining.
   */
  outcome: string | null;
  errorBucket: string | null;
  durationMs: number | null;
  totalTokens: number | null;
  costUsdEstimate: number | null;
}

/**
 * The narrow insert seam, matching the shape `turnSink.ts` already uses so a
 * real SupabaseClient satisfies it without a cast. `select` is needed because
 * the run id has to come back to parent the spans.
 */
export interface AgentTraceClient {
  from(table: string): {
    insert(rows: Record<string, unknown> | Record<string, unknown>[]): {
      select(columns: string): {
        maybeSingle(): PromiseLike<{
          data: { id: string } | null;
          error: { message?: string } | null;
        }>;
      };
    } & PromiseLike<{ error: { message?: string } | null }>;
  };
}

/** Defensive caps. Previews are telemetry, never a copy of the payload. */
export const TRACE_CAPS = {
  /** Max spans persisted per run. A runaway loop cannot bloat one trace. */
  maxSpans: 200,
  /** Max chars for `args_preview` and `result_preview`. */
  previewChars: 1_000,
  /** Max chars for `error_message`. */
  errorChars: 500,
} as const;
