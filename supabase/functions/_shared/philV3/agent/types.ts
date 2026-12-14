/**
 * Phil aware-agent shared types (Edge / Deno runtime). Slice 2.3.
 *
 * The ReAct loop (`loop.ts`) is ONE self-aware mind: it grounds a turn in the
 * cheap baseline perceive snapshot, threads the ambient identity into the system
 * prompt, offers the P0 world-model READ verbs as tools, and lets the model fetch
 * in-turn (multiple times, bounded by a retrieval budget) before it answers. This
 * file declares the injectable ports and value shapes the loop and the read-tool
 * surface share; it has NO I/O, NO provider, NO DB, NO `any`, NO em dashes.
 *
 * GOVERNED ACTIONS (slice 2.4 / A0). The write analog of `AgentReadTool` is declared
 * here as `AgentActionTool`: its `stage()` builds a governed `TaskActionV1` for human
 * approval and NEVER writes a nonprofit row (no db handle, no commit on the type). The
 * loop accumulates staged actions into `AwareTurnResult.stagedActions`; the executed
 * write happens OUTSIDE the loop after approval. Action staging is accounted by its OWN
 * budget (`RetrievalBudget.actionsLeft`), independent of the read budget. A caller that
 * offers no action tools runs byte-identically (read-only).
 *
 * Consumed by the agent modules directly (a pure leaf cluster) and re-exported
 * from `../mod.ts` for the entrypoint and tests, per the spine-barrel rule.
 */

import type { ModelUpdateSink } from '../progressNotes.ts';
import type { RecoveryContext } from './answerAdmission.ts';
import type { PhilV3Citation } from '../citation.ts';
import type { PhilV3ClarifyQuestion, PhilV3CreationDraft } from '../envelope.ts';
import type { PlanStep } from './turnPlan.ts';
import type { TurnAnchors } from './anchorDirective.ts';
import type { RecordConsulted } from './recordsConsulted.ts';
import type { ReadCoverage } from './readCoverage.ts';
import type { GrantPlaybook } from '../skills/grantPlaybook.io.ts';
import type { MemoryExportOptions } from '../memoryBundle.ts';
import type { MemoryExportResult } from '../memoryManifest.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import type { LamRiskClass } from '../../lam/riskPolicy.ts';
import type { StreamedBlockSink } from '../ndjsonFrames.io.ts';
import type {
  GenerateToolResponse,
  Provider,
  ProviderAttachment,
  ProviderTool,
  ProviderToolResult,
} from '../providers/types.ts';
import type { CapabilityContext, CapabilityResult } from '../../world-model/registry/types.ts';
import type { PerceiveSnapshot } from '../skills/assist.io.ts';
import type { SubAgentRunnerInput } from '../agents/types.ts';
import type { NotifyPrefs } from '../../philNotify/notifyPolicy.ts';
import type { PhilMedium } from '../../philVoiceMedium.ts';
import type { DeliveryPlan, SendToUserMessage } from '../sendToUser/types.ts';
import type { PhilDeliveryBeat } from '../../phil/deliveryBeats.ts';
import type { VerifyTurnDropStats } from './verifyTurn.ts';

export interface SendToUserRouteContext {
  prefs?: NotifyPrefs;
  timezone?: string;
  now?: Date;
  sentToday?: number;
  resolveCitation?: (citation: PhilV3Citation) => boolean | Promise<boolean>;
  requireEvidence?: boolean;
  preserveProse?: boolean;
}

export interface SendToUserTurnDelivery {
  source: 'explicit' | 'fallback';
  message: SendToUserMessage;
  plan: DeliveryPlan;
  citations: PhilV3Citation[];
  dropped: VerifyTurnDropStats;
}

export interface SendToUserTurnMetadata extends SendToUserTurnDelivery {
  deliveries: readonly SendToUserTurnDelivery[];
  readonly beats?: readonly PhilDeliveryBeat[];
}

/**
 * One source retrieved during a turn. The union of every retrieved source (the
 * baseline perceive snapshot PLUS each in-turn read-tool result) is what the
 * turn-scoped verifier (slice 2.5) runs cite-or-strip against, so an org claim
 * survives only if it traces to something actually fetched this turn.
 *
 * `label` is a short human/debug tag (the originating verb or "baseline").
 * `citation` is the typed, row-addressable reference (mapped from the
 * capability's `provenance`); a source with no row-addressable citation (e.g. a
 * coarse rollup line) carries `citation: null` and is framing only, never a
 * citeable org claim.
 */
export interface RetrievedSource {
  label: string;
  snippet: string;
  citation: PhilV3Citation | null;
  /**
   * What the read behind this source covered (readCoverage.ts). Absent for a
   * baseline or scalar source. A partial read's figures cannot become a total
   * (sampleTotalGuard.ts).
   */
  coverage?: ReadCoverage;
  /** The cited row's own values as text, so a figure on it can be matched (sampleTotalGuard.ts). */
  evidence?: string;
  /** Authorized recalled background, never a substitute for a live citation. */
  memory?: {
    id: string;
    nonprofitId: string;
    profileId: string | null;
    scope: string | null;
    visibility: 'team' | 'admins' | 'private';
    /** The verified reader authorized by the adapter, distinct from the original profile. */
    recalledForUserId: string | null;
    sourceRefs: readonly unknown[] | null;
    providedOrInferred: 'provided' | 'inferred' | null;
    confidence: number | null;
    observedAt: string | null;
  };
  /**
   * True when this snippet was copied from the public web or an inbound message.
   * Recall fences those snippets. Staff notes leave this unset.
   */
  untrusted?: boolean;
}

/**
 * The in-turn retrieval budget. `readsLeft` is the number of world-model read
 * invocations still permitted this turn (seeded by `createRetrievalBudget`,
 * recommend N = 5). The baseline perceive pre-fetch does NOT count against it
 * (it always runs once, cheap). A read past the budget is refused with a bounded
 * "answer with what you have" tool result rather than executed, so the model
 * cannot fan out unbounded reads.
 */
export interface RetrievalBudget {
  readsLeft: number;
  /**
   * The number of governed ACTION stages still permitted this turn (slice 2.4 / A0).
   * Reads and action-stages are accounted INDEPENDENTLY: staging an action does not
   * spend a read and a read does not spend a stage. A stage past the budget is refused
   * with a bounded note rather than staged, so the model cannot fan out unbounded writes.
   */
  actionsLeft: number;
}

/**
 * The execution context a read tool needs: the world-model `CapabilityContext`
 * built from the ALREADY-membership-verified ingress actor (service-role `db`,
 * the verified `nonprofitId`, `userId`, `callerScope: 'workspace'`). The loop
 * receives this from its caller; it never builds a context that skips the
 * membership gate. The registry `invoke` re-checks scope as a backstop, but the
 * primary control is upstream ingress.
 */
export interface ReadToolContext {
  capabilityContext: CapabilityContext;
}

/**
 * The result of running one read tool: the bounded JSON payload fed back to the
 * model (serialized into the `tool_result` content), the citations derived from
 * the capability's provenance to add to the turn retrieval set, and whether the
 * underlying capability errored (so the loop can mark the tool result
 * `isError: true`). A failure NEVER leaks a raw DB error string; `payload`
 * carries a bounded message only.
 */
export interface ReadToolResult {
  ok: boolean;
  payload: Record<string, unknown>;
  retrieved: RetrievedSource[];
}

/**
 * One in-turn READ tool: the `ProviderTool` schema the model sees, plus an
 * executor that maps the model args + turn context to a world-model `invoke` and
 * then to a bounded result. `capabilityName` is the catalog capability the tool
 * wraps (the canonical world-model verb), kept explicit so the loop can dispatch
 * by tool name without re-parsing the schema.
 */
export interface AgentReadTool {
  tool: ProviderTool;
  capabilityName: string;
  run(args: Record<string, unknown>, ctx: ReadToolContext): Promise<ReadToolResult>;
  /**
   * Declared upper bound, in milliseconds, on how long this tool takes. Present ONLY
   * on tools whose own latency is comparable to the whole turn's wall-clock budget:
   * today that is live web retrieval, which spends twenty to forty seconds inside one
   * call. When such a tool runs, the loop credits its OBSERVED elapsed time back to the
   * turn deadline, bounded by this number and by a total extension cap.
   *
   * WHY. `TURN_WALL_CLOCK_MS` budgets the MODEL's thinking, and the deadline is checked
   * at the top of each round. Charging a thirty-second retrieval against it means the
   * check fires on the round that would have used the result, and the turn returns
   * `FORCED_FINALIZE_TEXT` having thrown away the retrieval it just paid for. Crediting
   * the time back is what makes a slow tool answerable rather than merely callable.
   *
   * Absent (every other tool) the deadline is untouched and the turn behaves as before.
   * The extension is bounded and finite, so the loop's termination guarantee is intact.
   */
  slowMs?: number;
}

/**
 * The result of staging one in-turn ACTION tool. Mirrors `ReadToolResult`:
 *   - `action` : the governed `TaskActionV1` the loop accumulates for human approval
 *     (null when staging failed; the loop then accumulates nothing).
 *   - `payload`: the bounded JSON fed back to the model (e.g. "staged for approval").
 *   - `ok`     : whether staging succeeded, so the loop can mark the tool result
 *     `isError: true`. A failure NEVER leaks a raw error; `payload` is bounded.
 *
 * Staging NEVER writes a nonprofit row. It builds the governed action and (in
 * production, via the seam the tool closes over) persists a `phil_work_items` approval
 * row only. The executed write happens OUTSIDE the loop after human approval. This is
 * the phil.md hard rule enforced by construction.
 */
export interface ActionToolResult {
  ok: boolean;
  action: TaskActionV1 | null;
  payload: Record<string, unknown>;
}

/**
 * One in-turn ACTION tool: the `ProviderTool` schema the model sees, the catalog
 * capability it wraps, its declared LAM `risk` class, and a `stage` executor that maps
 * the model args + the verified turn context to a governed `TaskActionV1` (and, in
 * production, a staged approval row). The write analog of `AgentReadTool`. `stage`
 * MUST NOT execute a write to nonprofit data; it only stages for approval. The turn
 * context is the same membership-verified `ReadToolContext` the read tools receive.
 */
export interface AgentActionTool {
  tool: ProviderTool;
  capabilityName: string;
  risk: LamRiskClass;
  stage(args: Record<string, unknown>, ctx: ReadToolContext): Promise<ActionToolResult>;
}

/**
 * The injectable invoke seam. Defaults to the real world-model registry `invoke`
 * in the deployable entrypoint; tests inject a fake registry returning a scripted
 * `CapabilityResult` with provenance, so the read-tool mapping is provable with
 * no live DB. The signature mirrors `registry/resolve.ts` `invoke`.
 */
export type RegistryInvoke = (
  name: string,
  args: Record<string, unknown>,
  ctx: CapabilityContext,
) => Promise<CapabilityResult>;

/**
 * The Phase-4 memory recall seam. The injectable Memory Port the loop calls before
 * it reasons, so a turn is grounded in the org's durable prior memories (the
 * `phil_memory_entries` substrate) in addition to the cheap baseline perceive
 * snapshot. The deployable entrypoint injects the real recall port
 * (`createMemoryPort`, build-plan 4.5); tests inject a fake; a null port means the
 * loop simply skips recall. The port is READ-ONLY (recall only; no write / no
 * bi-temporal record here) and fail-soft (it returns `[]` rather than throwing, so
 * recall can never break a turn). Recalled memories carry `citation: null` (framing
 * context, never a forgeable typed citation), so they inform the answer but can never
 * let the model assert a NEW typed org claim the turn did not verify.
 */
export interface AgentMemoryPort {
  /**
   * Recall the org's bounded, current, usable prior memories. Fail-soft: never throws.
   * `query` (the user's turn text) is OPTIONAL: when present a scoring port may rank
   * candidates by relevance to it (recency + importance + embedding similarity); when
   * absent, or on any scoring failure, recall degrades to the recency-only ordering.
   * A port that ignores `query` stays a valid implementation.
   */
  recall(nonprofitId: string, query?: string): Promise<RetrievedSource[]>;
  /**
   * Export the org's FULL durable memory as an owned, portable JSON-LD Memory Bundle
   * (MEMORY_ARCHITECTURE.md section 7). OPTIONAL: the recall-only loop never calls it, so
   * a recall-only port (the aware loop's fakes, a null-export port) stays valid and the
   * loop is untouched. The concrete `createMemoryPort` always implements it. Unlike
   * `recall`, export paginates the full durable set (no recency cap, no top-N), maps
   * each row to a Memory Assertion, and assembles the bundle (with its completeness
   * manifest) for the requested scope. FAIL CLOSED, unlike `recall` (GR-B5a): the
   * discriminated result carries either a bundle or a typed, support-safe refusal;
   * a read error is NEVER rendered as an empty bundle.
   */
  exportBundle?(opts: MemoryExportOptions): Promise<MemoryExportResult>;
}

/**
 * The arguments the ReAct loop receives. Pure orchestration over injected ports:
 *   - `provider`: the LLM seam; the loop calls `generateWithTools` (reused, no new
 *     tool parsing). Anthropic-only.
 *   - `identity`: the ambient persona (`PHIL_IDENTITY`); prepended to the task
 *     rules via `composeSystemPrompt` so every turn is identity-aware.
 *   - `taskRules`: the loop's own system instructions (cite-or-abstain framing).
 *   - `baseline`: the cheap fail-soft perceive snapshot, pre-loaded once by the
 *     caller (the existing `PerceivePort`), grounding even a zero-tool turn.
 *   - `readTools`: the P0 read-tool set (schemas + executors).
 *   - `readContext`: the membership-verified world-model context for every read.
 *   - `message`: the user's turn text.
 *   - `budget`: the in-turn retrieval budget (read calls left).
 *   - `model`: the resolved model id (the routing slice supplies it).
 *   - `memory`: the Phase-4 recall port; when present the loop recalls the org's
 *     prior memories before reasoning (fail-soft). Null skips recall.
 *   - `nonprofitId`: the membership-verified org id recall is scoped by. Optional:
 *     the loop falls back to `baseline.snapshot.organization.id` when omitted, so an
 *     existing caller stays source-compatible.
 */
/**
 * A live progress event the loop emits as it runs an in-turn read tool, so the
 * chat stream can surface the REAL ReAct steps as they happen (the step
 * indicator) instead of stream.ts's retroactive projection.
 *   - `start`: emitted just before a tool executes.
 *   - `end`  : emitted just after it resolves, with `ok` and elapsed `durationMs`.
 * Optional everywhere: a caller that passes no sink runs byte-identically.
 */
export interface AwareToolEvent {
  phase: 'start' | 'end';
  /** The capability/tool name being invoked (e.g. `list_open_grants`). */
  toolName: string;
  /** 0-based index of this tool call within the turn. */
  index: number;
  /** Whether the tool succeeded. Present only on `end`. */
  ok?: boolean;
  /** Elapsed wall-clock for the tool run, in ms. Present only on `end`. */
  durationMs?: number;
}

/**
 * Provider token usage summed across every model round-trip of ONE aware turn.
 * The loop adds each round's `GenerateToolResponse.usage` (streaming and
 * non-streaming rounds surface the same shape); a round that reports no usage
 * contributes 0 rather than a guess, so the totals are honest lower bounds.
 * `total` is prompt + completion unless the provider reported its own total.
 */
export interface AwareTokenUsage {
  /** TOTAL prompt volume (uncached + cache writes + cache reads). */
  prompt: number;
  completion: number;
  total: number;
  /** Summed prompt tokens served from the provider cache (billed ~0.1x). */
  cacheRead?: number;
  /** Summed prompt tokens written to the provider cache (billed ~1.25x). */
  cacheWrite?: number;
}

/**
 * One prior conversation turn relayed by the client (bounded at ingress). Only
 * plain user/assistant text crosses the wire: tool traces, cards, and citations
 * from prior turns never re-enter the model context (they were verified for the
 * turn they belonged to, not this one).
 */
export interface AwareHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AwareTurnArgs {
  provider: Provider;
  identity: string;
  taskRules: string;
  baseline: PerceiveSnapshot;
  readTools: AgentReadTool[];
  /**
   * Optional in-turn ACTION tools (the write analog of `readTools`). When offered, the
   * model may STAGE a governed action mid-turn; staging never executes a write. Omitted
   * or empty keeps the turn read-only and byte-identical to a read-only caller.
   */
  actionTools?: AgentActionTool[];
  readContext: ReadToolContext;
  message: string;
  /** Optional attachments (images / documents) the user added to this turn; the
   * loop attaches them to the current user provider turn so the model can read them. */
  attachments?: ProviderAttachment[];
  /**
   * Prior conversation turns, oldest first (already bounded at ingress; the loop
   * re-bounds defensively). Omitted / empty keeps the turn byte-identical to the
   * single-turn posture: the provider sees only the context block + message.
   */
  history?: AwareHistoryTurn[];
  /**
   * Offer the `ask_clarifying_questions` tool (DEFAULT OFF, server flag). When
   * the model calls it the loop finalizes the turn with bounded structured
   * questions instead of prose-only asking. Off keeps the tool list and system
   * prompt byte-identical.
   */
  clarifyQuestionsEnabled?: boolean;
  /**
   * Ask-first v2 per-org question cap (org flag `phil.ask_first_v2`, DEFAULT OFF),
   * clamped to 1 to 6. Absent keeps the 3-question tool, guidance and parser
   * byte-identical; present adds reasons, suggestions and the creation draft.
   */
  clarifyQuestionCap?: number;
  /**
   * Enforce the "options must name real records" rule on a well-formed clarify call
   * (DEFAULT ON wherever `clarifyQuestionsEnabled` is on; pass `false` for the kill
   * switch). When on, a set whose options name none of the row-addressable records
   * the turn already read is fed back ONCE and asked again, instead of finalizing.
   * Off keeps the pre-2026-08-27 behavior: any well-formed set finalizes the turn.
   */
  clarifyGroundingEnabled?: boolean;
  budget: RetrievalBudget;
  /**
   * Absolute wall-clock deadline in epoch milliseconds. The loop checks this before
   * every provider round and uses the same bounded finalize path as the hard loop cap.
   * Omitted keeps legacy tests and callers on the loop-cap-only posture.
   */
  wallClockDeadlineMs?: number;
  /**
   * Round ceiling for this turn (budget classes, agent/budgetClass.ts). Clamped to
   * [1, MAX_LOOP_CAP]. Omitted keeps `HARD_LOOP_CAP`, the ceiling every turn used before.
   */
  loopCap?: number;
  /**
   * The organization's logical clock (`audit.org_clocks`, the org clock of
   * docs/engineering/ADR_ORG_CLOCK.md), read by the caller ONCE before this turn
   * did any reading. A LOWER bound on the history every read in the turn reflects.
   * The loop appends one line to the per-turn context (never to the cached system
   * prefix) and echoes the value as `observedClock`. Omitted or `null` keeps the
   * turn byte-identical to the pre-clock posture.
   */
  orgClock?: number | null;
  model: string;
  maxTokens?: number;
  temperature?: number;
  /**
   * Allow the model to emit MULTIPLE tool calls in one turn (the loop pairs each). Omit
   * for the one-call-per-turn posture. Reads can fan out safely; action stages stay
   * bounded by the action budget. Threaded to the provider request.
   */
  allowParallel?: boolean;
  /**
   * Optional tool-choice override threaded to the provider (force a specific tool for an
   * explicit action intent, or forbid tools). Omit for the default `auto`.
   */
  toolChoice?: 'auto' | 'none' | { type: 'tool'; name: string };
  /**
   * Run STRUCTURAL GROUNDING before the model loop (v4). When true the loop plans a
   * bounded set of workspace READ capabilities from the question plus page context,
   * executes them through the SAME read-tool seam the model uses, and folds the result
   * into both the turn retrieval set and the serialized context block, exactly as
   * memory recall already does.
   *
   * WHY IT IS A FLAG AND NOT THE DEFAULT. It changes what every turn sees, so it ships
   * dark and is lit per environment, like web research and browse. Omitted / false keeps
   * the turn BYTE-IDENTICAL: no extra reads, no prompt change, no telemetry field.
   */
  groundingEnabled?: boolean;
  /**
   * The workspace surface the user is on, when the client sent one. Read ONLY by
   * grounding-bundle selection; a page match outweighs any single question term because
   * the surface someone is looking at states intent more reliably than their wording.
   * Omitted keeps selection on question terms alone.
   */
  pageContext?: string | null;
  memory?: AgentMemoryPort | null;
  nonprofitId?: string;
  /**
   * OPTIONAL opaque end-user pseudonym, threaded onto every provider request this
   * turn makes (the plan phase and each model round alike) so Anthropic's abuse
   * detection can correlate on one workspace member rather than on a single API
   * key covering every customer.
   *
   * Derived ONLY by `deriveEndUserPseudonym` (`_shared/philEndUserPseudonym.ts`)
   * from the verified (nonprofitId, userId) pair the runner already holds. It is
   * a SHA-256 digest and carries no email, no name, and no raw identifier.
   * Omitted keeps every request BYTE-IDENTICAL to today: the `metadata` key is
   * absent from the body, not present and undefined.
   *
   * It goes in the request body and nowhere else. Do not log it, do not put it in
   * a header, and do not write it to a telemetry table: that would create a second
   * identifier for a person with none of the access controls the real one has.
   */
  endUserId?: string;
  /**
   * Optional grant-writing playbook (the Phil analog of a skill) the caller loaded
   * before the turn. When present and non-blank it is injected by `buildAwareSystem`
   * as a bounded, guardrail-wrapped SUBORDINATE preference and the loop emits one
   * `onToolEvent` start/end pair (toolName `read_grant_writing_skill`) before the
   * model loop. Null / omitted means no playbook block and no skill event, so the
   * turn is byte-identical to today. The block is appended to `taskRules` via
   * `buildAwareSystem`; this field is what the loop reads to decide whether to emit.
   */
  playbook?: GrantPlaybook | null;
  /** Optional live tool-progress sink (see {@link AwareToolEvent}). */
  /**
   * Run the Track B PLAN PHASE before the loop: one bounded model round-trip in
   * which the model states its intended steps and gets back what this workspace
   * permits. Omitted / false keeps the turn BYTE-IDENTICAL (no extra call, no
   * prompt change), so this is dark until a caller opts in.
   */
  planPhase?: boolean;
  onToolEvent?: (event: AwareToolEvent) => void;
  /**
   * Optional per-delta text sink, forwarded to `generateWithToolsStream` when the
   * provider exposes it (a sibling of {@link AwareToolEvent}'s `onToolEvent`). Invoked
   * synchronously once per assistant `text_delta` as the model generates, so the chat
   * path can stream Phil's prose live instead of waiting for the whole turn. Omitted /
   * absent keeps the turn byte-identical to today: the loop takes the non-streaming
   * `generateWithTools` path and never fires this sink. The concatenation of all deltas
   * fired this turn equals the final {@link AwareTurnResult.text}.
   */
  onTextDelta?: (delta: string) => void;
  /**
   * Optional progressive block sink for ordered rich content (metric/table/callout
   * etc.). Events are relayed to NDJSON `block_*` frames by the stream layer.
   * The final envelope `message.blocks` is authoritative.
   */
  onBlockEvent?: StreamedBlockSink;
  /**
   * Optional live beat sink invoked immediately when a `send_to_user` tool call
   * succeeds in-loop (and is not a consecutive near-duplicate), so bubbles stream
   * live as Phil responds instead of buffering until turn end.
   */
  onBeat?: (beat: PhilDeliveryBeat) => void;
  /**
   * Whether the loop should write ONE pending `phil_work_items` row per staged
   * approval-worthy action via `workItemBridge.recordStagedWorkItem` (the chat
   * inbox bridge). DEFAULT TRUE: absent / `true` keeps the chat path
   * byte-identical (a chat turn's staged proposal still reaches the "Needs you"
   * inbox exactly as before).
   *
   * Pass `false` ONLY when the caller stages its OWN work items outside the
   * loop. The headless task run path (`runPhilHeadless` + `headlessStaging.ts`
   * + `runBundle.ts`) is the one such caller: it stages ONE bundle row for a
   * multi-action run, and the loop's per-action rows would otherwise stack on
   * top of the bundle (their `capability_key` and `stagedActionDedupeKey` are
   * disjoint from the bundle's by construction, so neither write can dedupe
   * against the other). With `false`, the accumulated `stagedActions` still
   * flow to `AwareTurnResult.stagedActions` for the envelope channel; only the
   * DB bridge write is suppressed. The model still receives the same "staged
   * for approval" tool_result, so its reasoning is unchanged.
   */
  recordWorkItems?: boolean;
  /** Opt-in per-turn lever for the `send_to_user` gate (default off; overrides `PHIL_SEND_TO_USER_GATE`). */
  enableSendToUserGate?: boolean;
  /** Optional recipient prefs, clock, and citation resolver for `send_to_user` routing. */
  sendToUserRoute?: SendToUserRouteContext;
}

/**
 * Why the loop stopped. Drives how the (future) chat path shapes the envelope:
 *   - `final`           : the model returned final text normally.
 *   - `budget_finalized`: the loop forced a final answer (read budget spent and
 *     the model kept requesting reads, or the hard loop cap was hit).
 *   - `provider_error`  : `generateWithTools` returned an `errorCode`; the loop
 *     degraded gracefully to a bounded lookup-failed answer (never threw).
 */
export type AwareTurnStop = 'final' | 'budget_finalized' | 'provider_error';

/**
 * The STRUCTURED result the loop returns. The (future) chat path (slice 2.4)
 * shapes this into a `PhilEnvelope`; the verify-over-turn step (slice 2.5)
 * consumes `retrieved` to run cite-or-strip over everything fetched this turn.
 * This slice returns the structured value and does NOT itself emit an envelope.
 *
 *   - `text`        : the model's final (or forced-final) answer.
 *   - `retrieved`   : the union of every source fetched this turn (baseline +
 *     each read-tool result), for the turn-scoped verifier.
 *   - `stop`        : why the loop terminated.
 *   - `toolCallsMade`: how many in-turn read tools actually ran (budget spent).
 *   - `rounds`      : how many model round-trips the loop took.
 *   - `errorCode`   : the provider error code when `stop` is `provider_error`.
 *   - `modelId` / `provider`: echoed from the last provider response (for meta).
 */
export type MemoryRecallStatus = 'hit' | 'miss' | 'failed' | 'unavailable';

/**
 * What one turn's structural grounding did. Pure data; the loop reports it and never
 * acts on it. `ran` plus `failed` always equals the planned set, so a silent drop is
 * impossible to confuse with a plan that never named the capability.
 */
export interface AwareGroundingTelemetry {
  /** Capabilities that returned usable data, in plan order. */
  ran: string[];
  /** Capabilities planned but dropped (not offered, errored, or oversized). */
  failed: string[];
  /** True when no bundle matched and the situational-awareness floor fired. */
  usedFloor: boolean;
  /** Bundle ids that scored, highest first. Empty when the floor fired. */
  bundles: string[];
}

export interface AwareTurnResult {
  text: string;
  retrieved: RetrievedSource[];
  /**
   * The governed actions STAGED this turn (slice 2.4 / A0), in call order. The chat
   * path folds these into the envelope's `artifacts.taskActions` for the approval gate.
   * Empty on a read-only turn. A staged action is a PROPOSAL; nothing was executed.
   */
  stagedActions: TaskActionV1[];
  /**
   * The Track B turn plan, when the plan phase produced one. Empty / absent when
   * the phase was off, failed, or returned nothing. The chat path renders this
   * as the first `kind: plan` card so a multi-step turn opens with a reviewable
   * plan rather than a blank wait. Agent intent, not an org claim.
   */
  turnPlan?: readonly PlanStep[];
  /**
   * The tool names OFFERED to the model this turn (read + action + clarify, in
   * offer order). Additive telemetry (slice 3 increment 2): with the CALLED
   * tools already audited, offered-vs-called makes tool CHOICE measurable.
   */
  toolsOffered?: string[];
  /**
   * The records each read fed the model this turn, in read order: the grounding
   * stage's reads first, then every model-elected read. Counted from the tool
   * PAYLOAD, never from `retrieved` (the citation set collapses a coarse verb to
   * one line). Additive receipt telemetry; absent on the no-tool-seam degrade.
   * See agent/recordsConsulted.ts.
   */
  recordsConsulted?: RecordConsulted[];
  /**
   * How many durable-memory sources the pre-loop recall surfaced into this turn
   * (the `label: 'memory'` entries folded into `retrieved` and the serialized
   * context). Additive telemetry: capture rate and embed coverage are already
   * queryable; this makes the recall-hit rate in the wild measurable. `0` means
   * a successful recall found nothing; `null` means recall failed or was unavailable.
   * Absent only on the pre-recall no-tool-seam degrade.
   */
  memoriesRecalled?: number | null;
  /** Outcome required to distinguish healthy misses from recall failures. */
  memoryRecallStatus?: MemoryRecallStatus;
  /**
   * The organization's logical clock this turn started reading at (the `orgClock`
   * it was given), echoed so the chat path can stamp `meta.orgClock` and
   * `phil_turns.observed_clock`. `null` when the caller had no clock. The promise
   * it carries: everything through this number was committed before the turn
   * read anything. Absent only on the pre-recall no-tool-seam degrade.
   */
  observedClock?: number | null;
  /**
   * What STRUCTURAL GROUNDING did this turn (v4), or `null` when it did not run.
   * Additive telemetry, and the instrument the whole change is judged on: with
   * offered-vs-called tools already audited, this makes the difference between a turn
   * that was HANDED its data and a turn that had to elect to look measurable in the wild.
   */
  grounded?: AwareGroundingTelemetry | null;
  stop: AwareTurnStop;
  toolCallsMade: number;
  rounds: number;
  errorCode: string | null;
  /**
   * When `stop` is `provider_error`, how the provider failure classifies AFTER the
   * resilience decorator has exhausted its bounded retries (and any tier fallback):
   *   - `transient`: a network / 5xx / 429 / 408 / 425 outage that survived retries
   *     (the turn degraded because the provider stayed unavailable, NOT because the
   *     org had no data). This is the observable signal a health alert keys on.
   *   - `fatal`: a non-transient failure (auth / validation / missing key / no tool
   *     seam) that failed fast without a retry.
   * `null` / absent on every non-error stop. Kept DISTINCT from a genuine "no data"
   * abstain (which never reaches this branch) so the two are never conflated in
   * telemetry.
   */
  providerErrorKind?: 'transient' | 'fatal' | null;
  modelId: string | null;
  provider: string | null;
  /**
   * OPTIONAL provider token usage summed across every model round-trip this
   * turn (see {@link AwareTokenUsage}). `null` / absent when no round reported
   * usage (e.g. the no-tool-seam degrade path), so an existing consumer that
   * ignores it is byte-identical. Additive; never guessed.
   */
  usage?: AwareTokenUsage | null;
  /**
   * Structured clarifying questions the model asked via the
   * `ask_clarifying_questions` tool (bounded by the loop's producer caps).
   * When present, `text` is the lead-in above the option chips. Absent on
   * every answering turn.
   */
  questions?: PhilV3ClarifyQuestion[];
  /** Ask-first v2 only: the record a creation turn is drafting, beside its questions. */
  creationDraft?: PhilV3CreationDraft;
  /** Validated `send_to_user` message + `DeliveryPlan` when the `send_to_user` gate is active. */
  sendToUser?: SendToUserTurnMetadata;
}

/** A provider tool-turn response, re-exported for the loop's local typing. */
export type AwareToolResponse = GenerateToolResponse;

/** A serialized tool result the loop appends to the running history. */
export type AwareToolResult = ProviderToolResult;

/**
 * The injectable runner input the pure `_shared` assist skill hands the aware loop
 * (slice 2.4). It carries only the per-turn values the skill already has (the
 * verified org + acting user, the question, the resolved provider, the pre-loaded
 * baseline perceive snapshot); the production runner closes over the service-role
 * client, builds the read tools / read context / budget, and calls `runAwareTurn`.
 * This lets the skill drive the loop WITHOUT importing the phil entrypoint dir
 * (the read-tool context adapter + the registry invoke live there), preserving the
 * pure-skill posture and the spine-barrel rule.
 */
export interface AwareRunnerInput {
  recovery?: RecoveryContext;
  nonprofitId: string;
  userId: string;
  question: string;
  /** Optional attachments (images / documents) the user added to this turn. */
  attachments?: ProviderAttachment[];
  /** Prior conversation turns, oldest first (bounded at ingress). See {@link AwareHistoryTurn}. */
  history?: AwareHistoryTurn[];
  /**
   * The conversation this turn belongs to (the web chat's id), when known. Used only
   * to load and refresh the conversation's own summary (threadSummary.io.ts), scoped
   * to this org and this user. Absent: no summary, exactly as before.
   */
  conversationId?: string | null;
  provider: Provider;
  baseline: PerceiveSnapshot;
  /** Optional UI locale, threaded into the aware system prompt so Phil answers in it. */
  locale?: string;
  /** Optional validated IANA timezone string from the client (e.g. 'America/Los_Angeles'). */
  clientTimezone?: string;
  /**
   * Optional sanitized dashboard mode key the user sent this turn from (the
   * workspace chat dock's hosting window, e.g. 'grants'). Ingress validates it
   * against the workspace atlas; the loop appends the one-line situating
   * directive. Absent keeps the aware system prompt byte-identical.
   */
  pageContext?: string;
  /**
   * Optional sanitized id of the record open in the hosting window (entity
   * deixis: "this grant"). A pointer only; the directive tells the model to
   * resolve it via the membership-gated read tools and cite the real row.
   */
  pageEntityId?: string;
  /**
   * Optional id of the program whose workspace this turn came from (uuid-shaped,
   * validated at ingress). A READ SCOPE: the loop tells the model to pass it to
   * the per-program read verbs. Never a permission; every read still filters on
   * the caller's verified nonprofit.
   */
  programId?: string;
  /**
   * The open-record anchors ingress resolved onto `ctx.extra` (a grant
   * opportunity, a transaction, plus the two above). The loop names them to the
   * model and says the specialist tools target them, so an anchored request is
   * acted on rather than met with "which application?". Absent keeps the aware
   * system prompt byte-identical. See agent/anchorDirective.ts.
   */
  anchors?: TurnAnchors;
  /**
   * Optional client verbosity setting (the dashboard "Response length" knob).
   * Adjusts the length rule in the aware system prompt and the output token cap.
   * Absent defaults to 'concise'.
   */
  responseLength?: AwareResponseLength;
  /** The person's Phil AI tone setting; absent defaults to 'professional'. */
  tone?: AwareTone;
  /** The person's Phil AI proactivity setting; absent defaults to 'moderate'. */
  proactivity?: AwareProactivity;
  /** Reply medium ('text' | 'voice'); absent or 'text' leaves prompts unchanged. */
  medium?: PhilMedium;
  /** Optional live tool-progress sink, forwarded to the loop's `onToolEvent`. */
  onToolEvent?: (event: AwareToolEvent) => void;
  /**
   * Optional progress-note sink (`../progressNotes.ts`): the model's own
   * between-tool notes, forwarded to the loop. Omitted emits nothing.
   */
  onModelUpdate?: ModelUpdateSink;
  /**
   * Optional per-delta text sink, forwarded to the loop's `onTextDelta` so the
   * model's prose streams live. Omitted keeps the turn byte-identical (the loop
   * takes the non-streaming `generateWithTools` path and never fires it).
   */
  onTextDelta?: (delta: string) => void;
  /**
   * Optional progressive block sink. Forwarded through to the loop so block
   * production (if any) can stream `block_start/delta/end` events.
   */
  onBlockEvent?: StreamedBlockSink;
  /**
   * Optional live beat sink. Forwarded through to the loop so verified
   * `send_to_user` beats stream immediately during the turn.
   */
  onBeat?: (beat: PhilDeliveryBeat) => void;
  /**
   * Optional specialist tools (rewire slice 3): allowlisted single-shot skills
   * wrapped as in-turn read tools by the assist skill from its OWN run args, so
   * the loop can complete a specialist task mid-reasoning. Additive: absent
   * offers the loop no extra tools and the turn is byte-identical.
   */
  specialistTools?: AgentReadTool[];
  /**
   * Optional named sub-agents (2026-09-22): the runner offers one delegate tool per
   * spec, flag-gated DEFAULT OFF, and records each nested run into the collector
   * the assist skill folds after the loop. Absent offers nothing (byte-identical).
   */
  subAgents?: SubAgentRunnerInput;
}

/** The injected aware-loop runner the assist skill calls when present (slice 2.4). */
export type AwareRunner = (input: AwareRunnerInput) => Promise<AwareTurnResult>;

/**
 * Client-selected verbosity for an aware chat turn. Mirrors the dashboard
 * `philSettings.responseLength` values exactly; anything else is dropped at
 * ingress so the loop only ever sees these three.
 */
export type AwareResponseLength = 'concise' | 'balanced' | 'detailed';

/**
 * How Phil speaks, from the person's own Phil AI settings.
 *
 * Bounded at ingress exactly like `AwareResponseLength`, and for a sharper
 * reason: this value selects a directive that goes into the system prompt, so an
 * unbounded string here would be a prompt-injection surface wearing a setting's
 * clothes. The loop only ever sees these four.
 */
export type AwareTone = 'professional' | 'conversational' | 'urgent' | 'clinical';

/**
 * How much Phil volunteers. PROMPTING ONLY. It never widens what Phil may do:
 * every write still goes through the staged-commit approval path whatever this
 * says, because a tone preference must never be able to grant a capability.
 */
export type AwareProactivity = 'minimal' | 'moderate' | 'proactive';
