/**
 * Phil v4 STRUCTURAL GROUNDING, impure half (Edge / Deno runtime).
 *
 * Executes the plan `grounding.io.ts` chose, BEFORE the model loop, and folds the
 * result into both halves of the turn the way memory recall already does: into
 * `retrieved` (so `verifyTurn` can resolve a citation against it) and into the
 * serialized context block (so the model can actually read it).
 *
 * NO NEW READ PATH. Execution runs the SAME `AgentReadTool.run` seam the model's
 * own tool calls use, so every grounding read goes through the same registry
 * `invoke`, the same membership-verified `CapabilityContext`, the same RLS, and
 * the same provenance-to-`RetrievedSource` mapping that produces typed
 * citations. This module chooses WHEN a read happens. It does not change WHAT a
 * read is or WHO may do it.
 *
 * FAIL-SOFT, ALWAYS. A capability that is not offered this turn, throws, returns
 * `ok: false`, or serializes past the defensive size cap is DROPPED from the
 * block and named in `failed`. Grounding can degrade all the way to nothing and
 * the turn still runs exactly as it does today. It can never break a turn, and
 * it can never widen what a turn may see.
 *
 * WHY A DROPPED PAYLOAD IS NOT A TRUNCATED ONE. Capabilities clamp their own row
 * limits, so payloads are already bounded; the cap here is defensive. When it
 * fires we drop the WHOLE payload rather than cutting the JSON, because a
 * truncated payload can sever a row id mid-string and the model would then cite
 * an id that does not exist. Cite-or-strip would catch the forged claim, but the
 * honest posture is to never manufacture the opportunity.
 *
 * No `any`. No em dashes.
 */

import { serializeToolResultForAnthropic } from '../../philLlmToolFormat.ts';
import type {
  AgentReadTool,
  AwareGroundingTelemetry,
  AwareToolEvent,
  ReadToolContext,
  RetrievedSource,
} from './types.ts';
import type { GroundingPlan } from './grounding.io.ts';
import { planGrounding } from './grounding.io.ts';
import { recordsFromPayload } from './clarifyGrounding.ts';
import { pushRecordConsulted, type RecordConsulted } from './recordsConsulted.ts';

/**
 * Index floor for the `AwareToolEvent`s grounding emits, so a grounding read is
 * distinguishable from a model-elected one on the EXISTING event seam.
 *
 * Why an index range rather than a new field on `AwareToolEvent`: that type is
 * the mirrored step-stream contract, and the phil rules require surfacing a
 * change to it before implementing. `index` is already in the contract, already
 * carried end to end, and already the key the trace collector pairs start/end
 * on. Reserving a range costs no contract change and no migration.
 *
 * 900 is far above any reachable in-turn tool index (`HARD_LOOP_CAP` is 8 and
 * `DEFAULT_RETRIEVAL_READS` is 5, so a real turn never approaches it) and far
 * above `MAX_GROUNDING_READS`, so the two ranges cannot meet however the caps
 * move. Grounding runs its reads CONCURRENTLY and all of them close before the
 * model loop opens its first, but the range makes that ordering irrelevant
 * rather than load-bearing.
 *
 * The events are also forwarded to the caller's own sink, so a person watching
 * the turn sees "read Programs" as a live step. That is the point: grounding is
 * work done on the user's behalf, and a run they cannot see is the thing this
 * whole stage was built to end.
 */
export const GROUNDING_EVENT_INDEX_BASE = 900 as const;

/**
 * Whether a tool event came from the grounding stage rather than the model.
 *
 * Exported as a predicate rather than left as an inline comparison at the trace
 * tap so it can be pinned by a test. The discriminator decides which span KIND a
 * read is filed under, which is the whole measurement: `tool_call` means Phil
 * chose to look, `retrieve` means we looked for him. An inline `>=` in an
 * orchestrator is exactly the kind of load-bearing rule that gets refactored by
 * someone who does not know it is load-bearing.
 */
export function isGroundingToolEvent(event: Pick<AwareToolEvent, 'index'>): boolean {
  return event.index >= GROUNDING_EVENT_INDEX_BASE;
}

/**
 * Defensive per-capability ceiling on serialized payload characters. Capabilities
 * already clamp their own row counts, so this only fires on a pathological
 * result. Roughly 8k characters is about 2k tokens: large enough that no normal
 * bounded read is ever dropped, small enough that four of them cannot crowd out
 * the conversation.
 */
export const MAX_GROUNDING_PAYLOAD_CHARS = 8_000 as const;

/** One capability's executed grounding read. */
interface GroundingEntry {
  readonly capabilityName: string;
  readonly serialized: string;
}

/** What one turn's grounding produced. */
export interface GroundingResult {
  /** Sources folded into the turn retrieval set, so citations resolve. */
  readonly sources: RetrievedSource[];
  /** The context block to prepend for the model. Empty when nothing ran. */
  readonly block: string;
  /** Capabilities that returned usable data, in execution order. */
  readonly ran: readonly string[];
  /** Capabilities planned but dropped (not offered, error, or oversized). */
  readonly failed: readonly string[];
  /** True when the plan came from the situational-awareness floor. */
  readonly usedFloor: boolean;
  /** Bundle ids that fired, for telemetry. */
  readonly bundles: readonly string[];
  /**
   * Records each grounding read fed the model, in execution order (the receipt
   * half `sources` cannot give: a coarse verb contributes one citation line for
   * many rows). Only reads the model actually received count; a dropped read
   * is in `failed` and appears here with 0 records.
   */
  readonly records: readonly RecordConsulted[];
  /**
   * Row strings extracted from grounding payloads (`recordsFromPayload`), so
   * `isClarifyGrounded` sees pre-fetched rows even for coarse reads.
   */
  readonly payloadRecords?: readonly string[];
}

/** An empty result, used when grounding is off or the plan named nothing. */
export const EMPTY_GROUNDING: GroundingResult = Object.freeze({
  sources: [],
  block: '',
  ran: [],
  failed: [],
  usedFloor: false,
  bundles: [],
  records: [],
  payloadRecords: [],
});

/**
 * The header that frames the block for the model.
 *
 * Three instructions, each earning its place:
 *
 * 1. ALREADY IN HAND. Without this the model re-requests what it was just given
 *    and spends the in-turn read budget re-reading it.
 * 2. CITE THE SAME WAY. These payloads are byte-identical in shape to tool
 *    results, so the id rules the system prompt already teaches apply unchanged.
 * 3. AN EMPTY LIST IS AN ANSWER. This is the one that changes product behavior.
 *    Production finance tables are empty and most orgs have connected nothing,
 *    so before this block the model could not distinguish "no data exists" from
 *    "I did not look" and hedged its way through both. Now it sees the emptiness
 *    and can name it, which turns a vague non-answer into the specific next
 *    action that would fix it.
 */
const GROUNDING_HEADER =
  'WORKSPACE DATA READ FOR YOU (already retrieved, before you were asked; do not ' +
  'call these same tools again unless you need different arguments). Each entry is ' +
  'the exact payload that tool returns, so cite rows from it with the same id rules ' +
  'as any tool result. An EMPTY list here is a real finding within its query scope: ' +
  'no matching rows were returned, subject to its dates, filters and coverage. ' +
  'It does not establish organization-wide absence. Failed reads, unknown values ' +
  'and incomplete totals remain gaps; say what is missing and how to resolve it.';

const GROUNDING_BOILERPLATE_KEYS = new Set([
  'nonprofit_id',
  'nonprofitId',
  'created_at',
  'createdAt',
  'updated_at',
  'updatedAt',
  'deleted_at',
  'deletedAt',
]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEmptyCell(value: unknown): boolean {
  return value === null || value === undefined || value === '';
}

function escapePipeCell(raw: string): string {
  return raw.replace(/\r?\n/g, '\\n').replace(/\|/g, '\\|');
}

function stripBoilerplateDeep(value: unknown, keepNulls = false): unknown {
  if (Array.isArray(value)) return value.map((item) => stripBoilerplateDeep(item, keepNulls));
  if (!isPlainRecord(value)) return value;
  const cleaned: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (GROUNDING_BOILERPLATE_KEYS.has(key) || entry === undefined) continue;
    if (key !== 'id' && !keepNulls && (entry === null || entry === '')) continue;
    cleaned[key] = stripBoilerplateDeep(entry, keepNulls || key.startsWith('_'));
  }
  return cleaned;
}

function formatPipeCell(value: unknown): string {
  if (isEmptyCell(value)) return '';
  if (typeof value === 'string') return escapePipeCell(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return escapePipeCell(JSON.stringify(stripBoilerplateDeep(value)) ?? '');
}

function formatPipeTable(
  arrayKey: string,
  rows: readonly Record<string, unknown>[],
): string | null {
  if (rows.length < 2) return null;
  const cols: string[] = [];
  if (rows.some((row) => 'id' in row)) cols.push('id');
  const seen = new Set<string>(cols);
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (seen.has(key) || GROUNDING_BOILERPLATE_KEYS.has(key)) continue;
      seen.add(key);
      if (rows.some((candidate) => !isEmptyCell(candidate[key]))) cols.push(key);
    }
  }
  if (cols.length === 0) return null;
  const header = `${arrayKey}[${rows.length}] (${cols.join(' | ')}):`;
  const lines = rows.map((row) => cols.map((col) => formatPipeCell(row[col])).join(' | '));
  return [header, ...lines].join('\n');
}

/**
 * Compact a grounding tool payload before model serialization. Multi-row tables
 * (`>= 2` plain-object rows) render as a header-once pipe table with internal
 * audit/tenant boilerplate and all-empty columns stripped while preserving every
 * `id`, non-empty domain field, and sibling scalar summary field. Single-row,
 * empty-list, and scalar payloads strip boilerplate/null keys as compact JSON.
 */
export function compactGroundingPayload(payload: unknown): string {
  try {
    if (Array.isArray(payload)) {
      if (payload.length >= 2 && payload.every(isPlainRecord)) {
        const table = formatPipeTable('rows', payload);
        if (table !== null) return table;
      }
      return JSON.stringify(stripBoilerplateDeep(payload));
    }
    if (isPlainRecord(payload)) {
      const tables: string[] = [];
      const siblings: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(payload)) {
        if (GROUNDING_BOILERPLATE_KEYS.has(key) || value === undefined) continue;
        if (
          !key.startsWith('_') &&
          Array.isArray(value) &&
          value.length >= 2 &&
          value.every(isPlainRecord)
        ) {
          const table = formatPipeTable(key, value);
          if (table !== null) {
            tables.push(table);
            continue;
          }
        }
        if (key !== 'id' && !key.startsWith('_') && (value === null || value === '')) continue;
        siblings[key] = stripBoilerplateDeep(value, key.startsWith('_'));
      }
      if (tables.length > 0) {
        return Object.keys(siblings).length > 0
          ? [JSON.stringify(siblings), ...tables].join('\n')
          : tables.join('\n');
      }
      return JSON.stringify(siblings);
    }
    return JSON.stringify(payload) ?? 'null';
  } catch {
    return isPlainRecord(payload)
      ? serializeToolResultForAnthropic(payload)
      : JSON.stringify({ error: 'tool result was not serializable' });
  }
}

/**
 * Serialize executed entries into the context block. Pure. Returns an empty
 * string when there is nothing to show, so the caller can keep a turn with no
 * grounding byte-identical to today.
 */
export function serializeGrounding(entries: readonly GroundingEntry[]): string {
  if (entries.length === 0) return '';
  const lines = entries.map((entry) => `${entry.capabilityName}: ${entry.serialized}`);
  return [GROUNDING_HEADER, ...lines].join('\n');
}

/**
 * Execute one grounding plan.
 *
 * Reads run CONCURRENTLY: they are independent bounded queries against the same
 * scoped context, so running them in sequence would add their latencies to a
 * turn a person is waiting on for no benefit. `Promise.allSettled` is what makes
 * the fail-soft contract structural rather than a matter of remembering to catch:
 * a rejected read cannot take down its siblings or the turn.
 *
 * Order is preserved from the plan, not from completion, so the block a model
 * reads is deterministic for a given plan regardless of which query finished
 * first. That matters for eval reproducibility.
 */
export async function runGrounding(args: {
  readonly plan: GroundingPlan;
  readonly readTools: readonly AgentReadTool[];
  readonly ctx: ReadToolContext;
  /**
   * Optional progress sink, the SAME one the model's own reads use. Absent means
   * the stage runs exactly as it did before it was observable.
   */
  readonly onToolEvent?: (event: AwareToolEvent) => void;
}): Promise<GroundingResult> {
  const { plan, readTools, ctx } = args;
  // Emitting is wrapped because a caller's sink is foreign code on a fail-soft
  // path: a throwing sink must not be able to take down the grounding stage it
  // is only observing.
  const emit = (event: AwareToolEvent): void => {
    try {
      args.onToolEvent?.(event);
    } catch {
      // A broken observer is not a broken turn.
    }
  };
  if (plan.capabilities.length === 0) {
    return { ...EMPTY_GROUNDING, usedFloor: plan.usedFloor, bundles: plan.bundles };
  }

  const byName = new Map(readTools.map((tool) => [tool.capabilityName, tool]));
  const planned = plan.capabilities.map((name) => ({ name, tool: byName.get(name) ?? null }));

  // Wall clock per planned capability, filled as each read settles, so the `end`
  // event can report the real read duration even though it is emitted later.
  const elapsed = new Array<number>(planned.length).fill(0);

  const settled = await Promise.allSettled(
    planned.map(({ tool, name }, i) => {
      // Every PLANNED capability emits a start/end pair, including one that was
      // never offered. A plan that named four capabilities and ran none must look
      // different from a plan that named none, or the trace cannot tell a
      // misconfigured registry from a question that needed no org data.
      const startedAt = Date.now();
      emit({ phase: 'start', toolName: name, index: GROUNDING_EVENT_INDEX_BASE + i });
      const stop = <T>(value: T): T => {
        elapsed[i] = Date.now() - startedAt;
        return value;
      };
      // A planned capability the runner did not offer this turn (a flag is off, a
      // catalog entry moved) is not an error: resolve it as unavailable and let
      // the same drop path handle it as any other miss.
      if (!tool) return Promise.resolve(stop({ ok: false, payload: {}, retrieved: [], name }));
      return tool
        .run({}, ctx)
        .then((result) => stop({ ...result, name }))
        .catch(() => stop({ ok: false, payload: {}, retrieved: [], name }));
    }),
  );

  const entries: GroundingEntry[] = [];
  const sources: RetrievedSource[] = [];
  const ran: string[] = [];
  const failed: string[] = [];
  const records: RecordConsulted[] = [];
  const payloadRecords: string[] = [];

  for (let i = 0; i < settled.length; i += 1) {
    const outcome = settled[i];
    const name = planned[i].name;
    // `ok` on the end event means THE MODEL GOT THIS DATA, not merely that the
    // query returned. A read can succeed and still be dropped for size, and a
    // span that called that a success would report grounding the model never
    // saw, which is the exact confusion this instrument exists to remove. So the
    // event is emitted here, where the real verdict is known, and mirrors
    // `ran` / `failed` exactly.
    const settle = (ok: boolean): void => {
      emit({
        phase: 'end',
        toolName: name,
        index: GROUNDING_EVENT_INDEX_BASE + i,
        ok,
        durationMs: elapsed[i],
      });
    };
    if (outcome.status !== 'fulfilled' || !outcome.value.ok) {
      failed.push(name);
      pushRecordConsulted(records, name, null, false);
      settle(false);
      continue;
    }
    const serialized = compactGroundingPayload(outcome.value.payload);
    if (serialized.length > MAX_GROUNDING_PAYLOAD_CHARS) {
      failed.push(name);
      pushRecordConsulted(records, name, null, false);
      settle(false);
      continue;
    }
    entries.push({ capabilityName: name, serialized });
    sources.push(...outcome.value.retrieved);
    pushRecordConsulted(records, name, outcome.value.payload, true);
    payloadRecords.push(...recordsFromPayload(outcome.value.payload));
    ran.push(name);
    settle(true);
  }

  return {
    sources,
    block: serializeGrounding(entries),
    ran,
    failed,
    usedFloor: plan.usedFloor,
    bundles: plan.bundles,
    records,
    payloadRecords,
  };
}

/**
 * Plan and execute grounding for one turn, and build its telemetry, in one call.
 *
 * This is the whole stage as the loop sees it, so the loop stays orchestration and
 * does not grow a planning branch. `enabled` false short-circuits to the empty
 * result with `telemetry: null`, which is what keeps an ungrounded turn
 * byte-identical: no reads, no block, and no field on the result.
 *
 * The null-versus-empty distinction is deliberate. `telemetry: null` means the
 * stage did not run; `telemetry.ran === []` means it ran and every read was
 * dropped. Collapsing those two would make a silently failing grounding stage
 * indistinguishable from a disabled one, which is the exact class of invisible
 * degradation this whole change exists to end.
 */
const GROUNDING_READ_POOL = new WeakMap<readonly AgentReadTool[], readonly AgentReadTool[]>();

/**
 * Preserve the full membership- and access-authorized read tool pool across
 * parent tool-ownership and pillar scoping so pre-loop structural grounding can
 * still execute planned capabilities without widening the model's tool offer.
 */
export function attachGroundingReadPool<T extends readonly AgentReadTool[]>(
  offeredReads: T,
  authorizedPool: readonly AgentReadTool[],
): T {
  const rootPool = GROUNDING_READ_POOL.get(authorizedPool) ?? authorizedPool;
  GROUNDING_READ_POOL.set(offeredReads, rootPool);
  return offeredReads;
}

export function resolveGroundingReadPool(
  readTools: readonly AgentReadTool[],
): readonly AgentReadTool[] {
  return GROUNDING_READ_POOL.get(readTools) ?? readTools;
}

export async function groundTurn(args: {
  readonly enabled: boolean;
  readonly question: string;
  readonly pageContext?: string | null;
  /** Turn class from `classifyAssistTurn`; capability / general skip grounding. */
  readonly turnClass?: 'capability' | 'general' | 'org_factual';
  /** Caller boundary (`donor_portal` plans only RLS-scoped donor capabilities). */
  readonly callerScope?: 'workspace' | 'donor_portal' | 'public' | null;
  readonly readTools: readonly AgentReadTool[];
  readonly ctx: ReadToolContext;
  /** Progress sink for the executed reads; see {@link GROUNDING_EVENT_INDEX_BASE}. */
  readonly onToolEvent?: (event: AwareToolEvent) => void;
}): Promise<{ result: GroundingResult; telemetry: AwareGroundingTelemetry | null }> {
  if (!args.enabled) return { result: EMPTY_GROUNDING, telemetry: null };
  const result = await runGrounding({
    plan: planGrounding({
      question: args.question,
      pageContext: args.pageContext ?? null,
      ...(args.turnClass ? { turnClass: args.turnClass } : {}),
      ...(args.callerScope ? { callerScope: args.callerScope } : {}),
    }),
    readTools: resolveGroundingReadPool(args.readTools),
    ctx: args.ctx,
    ...(args.onToolEvent ? { onToolEvent: args.onToolEvent } : {}),
  });
  return {
    result,
    telemetry: {
      ran: [...result.ran],
      failed: [...result.failed],
      usedFloor: result.usedFloor,
      bundles: [...result.bundles],
    },
  };
}
