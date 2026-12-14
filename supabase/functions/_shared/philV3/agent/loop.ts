/**
 * Phil aware-agent ReAct loop (Edge / Deno runtime). Slice 2.3; recall added 4.5.
 *
 * ONE self-aware mind for reasoning and conversation. `runAwareTurn` is the single
 * reasoning step that (a later slice) subsumes the keyword classifier: it grounds a
 * turn in the cheap baseline perceive snapshot, threads the ambient identity into
 * the system prompt, offers the P0 world-model READ verbs as tools, and lets the
 * model fetch in-turn (multiple times, bounded) before it answers.
 *
 * MEMORY RECALL (build-plan 4.5): when an `AgentMemoryPort` is injected, the loop
 * recalls the org's durable prior memories ONCE before the model loop and folds them
 * into BOTH the turn retrieval set (so verify-over-turn sees them) AND the serialized
 * initial context the model reads (clearly labelled as recalled prior context). Recall
 * is fail-soft: any throw degrades to no recalled memory, never breaking the turn.
 * Recalled memories carry `citation: null` (framing, not a forgeable typed citation),
 * so they inform the answer but never license a NEW typed org claim the turn did not
 * verify (`verifyTurn` keeps marker-free sentences, strips unverified marked ones).
 *
 * The loop is PURE ORCHESTRATION over injected ports (provider, read tools,
 * registry context, the pre-loaded baseline) and does NO direct provider SSE: it calls
 * the reused `provider.generateWithTools` (slice 2.2, which wraps the shipped Anthropic
 * tool-turn helpers), so there is no new tool parsing here. Its ONLY DB touch is the
 * fail-soft approval-row write described under GOVERNED ACTIONS below; it never reads
 * or writes a nonprofit record itself.
 *
 * Termination is guaranteed by the independent read and action budgets (a read or
 * stage past its budget is refused with a bounded note, not executed), the
 * `HARD_LOOP_CAP` ceiling on total model round-trips (forces finalization under
 * runaway tool-calling), and the optional wall-clock deadline. When `allowParallel` is
 * enabled, `prefetchReads` executes affordable in-round read tools concurrently while
 * `dispatchToolCalls` pairs every call with its result in order; when `enableToolPacks`
 * is enabled, each round derives its active schemas via `buildTurnTools` (`core` plus
 * the surface pack and any domain packs unlocked in-turn via `load_tools`). The loop
 * can NEVER run forever.
 *
 * Fail-soft: a provider `errorCode` (missing key, HTTP 5xx, network) does NOT throw;
 * the loop returns a bounded lookup-failed answer with `stop: 'provider_error'`,
 * exactly as the assist org-factual path degrades on a failed call today.
 *
 * GOVERNED ACTIONS (slice 2.4 / A0): besides the read tools, the loop may be offered
 * ACTION tools. When the model calls one, the loop STAGES a governed `TaskActionV1`
 * (accumulated into `AwareTurnResult.stagedActions`) and feeds a bounded "staged for
 * approval" result back to the model; it NEVER executes a write to nonprofit data. A
 * `commits_on_approve` stage is ALSO recorded as a pending `phil_work_items` row via
 * `workItemBridge.ts`, so the proposal reaches the "Needs you" approval inbox instead of
 * dead-ending on the envelope. That row is a PROPOSAL awaiting a human: it is the one
 * DB write the loop performs, it touches no nonprofit record, and it is fail-soft. The
 * executed write happens OUTSIDE the loop after human approval. Staging is bounded by a
 * SEPARATE action budget (independent of the read budget). A turn offered no action
 * tools runs byte-identically (read-only). The loop returns a STRUCTURED
 * `AwareTurnResult` the chat path shapes into a `PhilEnvelope` and the verifier runs
 * cite-or-strip over; it does NOT emit an envelope.
 *
 * HEADLESS OPT-OUT: a caller that stages its OWN work items after the turn
 * (`runPhilHeadless` + `headlessStaging.ts` + `runBundle.ts`, the "one approval
 * per scheduled task run" feature) passes `AwareTurnArgs.recordWorkItems: false`.
 * The bridge write here is then suppressed for that turn, the staged actions
 * still accumulate onto `AwareTurnResult.stagedActions`, and the headless
 * staging layer is the only writer of `phil_work_items` rows (one row per
 * action through the bridge, or ONE bundle row for a multi-action run). Without
 * the opt-out the loop's per-action rows and the headless bundle row carry
 * disjoint dedupe keys and stack onto the inbox (N+1 approval cards). Absent /
 * `true` keeps the chat path byte-identical.
 *
 * PHASES: `runAwareTurn` below is the orchestrator, and with the plan-tier lookup the
 * only code left in this file. `loop/turnSetup.ts` does everything before the first
 * round and returns the turn's state (`loop/turnState.ts`); each round then calls the
 * provider and either ends the turn through `awareTurnResult` or runs its tools through
 * `loop/toolDispatch.ts`. The system prompt lives in `loop/systemPrompt.ts`, the clarify
 * tool in `loop/clarify.ts`, the read-then-stage nudge in `loop/stageAfterRead.ts`, the
 * history caps in `loop/history.ts`. Every phase reads and advances one state object,
 * in the order the loop always ran them.
 *
 * Consumes the spine ONLY via sibling agent modules + `../identity.ts` + the
 * provider seam + the shared tool-result serializer. No cross-runtime import. No
 * `any`. No em dashes.
 */

import { classifyAssistTurn } from '../skills/assistAnswerability.io.ts';
import type { GenerateToolRequest } from '../providers/types.ts';
import { isTransientProviderError } from '../providers/resilient.ts';
import type { PerceiveSnapshot } from '../skills/assist.io.ts';
import { hasActionsLeft, hasReadsLeft } from './budget.ts';
import { clampLoopCap } from './budgetClass.ts';
import { isKnownPlanType, normalizePhilPlanTier, type PhilPlanTier } from '../../philPlanTier.ts';
import { clarifyBounceNote, isNetNewCreationTurn, namedRecordsFrom } from './clarifyGrounding.ts';
import type { PhilV3ClarifyQuestion } from '../envelope.ts';
import { runPlanPhase, withPlanFeedback } from './turnPlanPhase.ts';
import { streamTurnPlanBlock } from './turnPlan.card.ts';
import type { AwareToolResponse, AwareTurnResult, ReadToolContext } from './types.ts';
import {
  BUDGET_EXHAUSTED_NOTE,
  CLARIFY_WARM_LEAD_IN,
  FORCED_FINALIZE_TEXT,
  LOOKUP_FAILED_TEXT,
  NARRATION_GUIDANCE,
  UNKNOWN_TOOL_NOTE,
  buildSpecialistGuidance,
  resolveClarifyLeadIn,
  specialistToolNames,
} from './loop/guidance.ts';
import { serializeBaseline, sourcesFromBaseline } from './loop/baseline.ts';
import { nonprofitIdForRecall, recallMemory, serializeRecalled } from './loop/memoryRecall.ts';
import { addTokenUsage, finalizeTokenUsage } from './loop/tokenUsage.ts';
import {
  buildAskClarifyingQuestionsTool,
  CLARIFY_FALLBACK_PREAMBLE,
  clarifyCallIn,
  INVALID_CLARIFY_NOTE,
  parseClarifyQuestions,
} from './loop/clarify.ts';
import { buildTurnTools } from '../toolPacks/turnTools.ts';
import {
  isSendToUserGateEnabled,
  PHIL_SEND_TO_USER_GATE_ENV,
  SEND_TO_USER_GUIDANCE,
} from '../sendToUser/mod.ts';
import { finalizeSendToUserTurn } from './loop/sendToUserTurn.ts';
import { finishProgramImportTurn } from './loop/programImport.ts';
import { awareTurnResult, type AwareTurnEnd, type AwareTurnInput } from './loop/turnState.ts';
import { prepareAwareTurn } from './loop/turnSetup.ts';
import { resolveAskFirstTurn } from './creationDraft.ts';
import { preambleSynthesisBounceNote } from './loop/preambleSynthesisGuard.ts';
import { stageAfterReadNote, unstagedTargetAfterRead } from './loop/stageAfterRead.ts';
import { dispatchToolCalls, prefetchReads } from './loop/toolDispatch.ts';
import {
  detectProgramImportIntent,
  PROGRAM_IMPORT_LOOP_CAP,
  programImportBudget,
} from './programImportStage.ts';
import { roundInterpretationNotes, sanitizeProgressNote } from '../progressNotes.ts';

export { HISTORY_MAX_TURNS, HISTORY_TURN_MAX_CHARS, toPriorProviderTurns } from './loop/history.ts';
export {
  buildAwareSystem,
  buildClockGrounding,
  withSendToUserGuidance,
} from './loop/systemPrompt.ts';
export { isSendToUserGateEnabled, PHIL_SEND_TO_USER_GATE_ENV, SEND_TO_USER_GUIDANCE };
export { ASK_CLARIFYING_QUESTIONS_TOOL_NAME, CLARIFY_QUESTION_CAPS } from './loop/clarify.ts';
export { buildAskClarifyingQuestionsTool, parseClarifyQuestions } from './loop/clarify.ts';
export { type AwareTurnInput } from './loop/turnState.ts';

/**
 * The workspace's canonical plan for the plan check, or nothing when the stored
 * plan is one this runtime does not recognise (never guess Standard for a payer).
 */
function planTierFor(baseline: PerceiveSnapshot): { planTier?: PhilPlanTier } {
  const planType = baseline.snapshot.organization?.planType ?? null;
  return isKnownPlanType(planType) ? { planTier: normalizePhilPlanTier(planType) } : {};
}

/**
 * The ReAct tool-use loop. Builds the first request (identity-prefixed system, the
 * baseline snapshot as initial context, the read tools, the user message), calls the
 * provider tool-turn seam, and while the model returns tool calls and the budget is
 * not spent, executes each read tool, appends the result, and loops. When the model
 * returns final text it returns a structured `AwareTurnResult` carrying the union of
 * everything retrieved this turn (so the verifier can run cite-or-strip over it).
 * Parallel read prefetching (`allowParallel` + `prefetchReads`) runs independent reads
 * concurrently per round, optional dynamic `enableToolPacks` unlocks domain packs via
 * `load_tools`, and the read/action budgets plus `HARD_LOOP_CAP` guarantee termination;
 * a provider error degrades gracefully, never throws.
 *
 * STREAMING: when the provider exposes `generateWithToolsStream` AND the caller supplies
 * `args.onTextDelta` (with no forced `toolChoice` and `sendToUser` gate off), each round
 * routes through the streaming method (including `allowParallel` turns) so the model's
 * prose surfaces per `text_delta` as it generates. When the seam is absent, the caller
 * does not opt in, or a forced-tool / send-to-user gate posture is requested, the loop
 * uses `generateWithTools` and never fires the sink. Both seams return the SAME
 * `GenerateToolResponse`, so round pairing, degrade behavior, and `AwareTurnResult` are
 * unchanged; the concatenation of streamed deltas equals the final round's `text`.
 */
export async function runAwareTurn(args: AwareTurnInput): Promise<AwareTurnResult> {
  if (!args.provider.generateWithTools && !args.provider.generateWithToolsStream) {
    // Defensive: this loop requires a tool-use seam (streaming OR non-streaming).
    // Degrade rather than throw when the provider exposes neither.
    const baseRetrieved = sourcesFromBaseline(args.baseline);
    const gateActive = isSendToUserGateEnabled(args.enableSendToUserGate);
    const settled = await finalizeSendToUserTurn({
      enabled: gateActive,
      rawText: LOOKUP_FAILED_TEXT,
      deliveries: [],
      ctx: { retrieved: baseRetrieved, stagedActions: [], route: args.sendToUserRoute },
    });
    return {
      text: settled.text,
      retrieved: baseRetrieved,
      stagedActions: [],
      stop: 'provider_error',
      toolCallsMade: 0,
      rounds: 0,
      errorCode: 'no_tool_support',
      // A missing tool seam is a FATAL configuration error, not a transient outage.
      providerErrorKind: 'fatal',
      modelId: null,
      provider: args.provider.id,
      usage: null,
      ...(settled.sendToUser ? { sendToUser: settled.sendToUser } : {}),
    };
  }

  // Ask-first v2 (org flag; a no-op when off): question cap, reasons, and the draft.
  const askFirst = resolveAskFirstTurn(args);
  const turn = await prepareAwareTurn(args, askFirst);
  const importTurn = detectProgramImportIntent(args.message);
  if (importTurn) turn.budget = programImportBudget(turn.budget);
  const { history, offeredTools, readRecords, recordsConsulted, retrieved, system } = turn;
  const { actionTools, clarifyEnabled, clarifyGroundingEnabled, stagedActions } = turn;
  // The per-turn directives; the plan phase below may add its feedback to them.
  let volatileSystem = turn.volatileSystem;
  // The round ceiling: HARD_LOOP_CAP unless a budget class asked for another, always clamped.
  // A program-import turn may stage one program-create per discovered program, so it
  // gets the discovery cap even when budget classes are off.
  const loopCap = importTurn
    ? Math.max(clampLoopCap(args.loopCap), PROGRAM_IMPORT_LOOP_CAP)
    : clampLoopCap(args.loopCap);
  // Synthetic mid-turn bounces (stageAfterRead and clarifyGrounding) are disabled on live
  // runtime turns (streaming delta sink, split volatileSystem, or org-clocked sub-agent turns)
  // so the loop never injects fake user messages or double-streams lead-ins over live prose.
  // Standalone unit fixtures that exercise the isolated bounce helpers without live runtime
  // seams keep their deterministic unit behavior.
  const syntheticBouncesAllowed =
    !args.onTextDelta && !args.volatileRules && args.orgClock === undefined;
  const netNewCreationTurn = !importTurn && isNetNewCreationTurn(args.message);
  let clarifyGroundingBounced = false;
  let lastBouncedClarify: { questions: PhilV3ClarifyQuestion[]; leadIn: string } | null = null;
  let stageAfterReadBounced = false;
  let preambleSynthesisBounced = false;
  let emptySynthesisBounced = false;
  let forcePlainTextSynthesis = false;

  // Prefer the streaming seam ONLY when the provider exposes it, the caller opted in
  // with an `onTextDelta` sink, AND no forced tool choice is requested. The streaming
  // adapter now honors `allowParallel` (the SSE parser accumulates blocks per index and
  // this loop pairs EACH surfaced call with its own tool_result), so parallel reads
  // stream; a FORCED toolChoice still stays on the non-streaming path (the streaming
  // seam does not thread it). When this is false the loop is byte-identical to the
  // non-streaming path and never streams.
  const wantsForcedTool = args.toolChoice !== undefined && args.toolChoice !== 'auto';
  const useStream =
    Boolean(args.provider.generateWithToolsStream) &&
    Boolean(args.onTextDelta) &&
    !wantsForcedTool &&
    !turn.sendToUserGateEnabled;

  const completeTurn = async (end: AwareTurnEnd): Promise<AwareTurnResult> => {
    const hasQuestions = Boolean(end.questions && end.questions.length > 0);
    const normalizedEnd: AwareTurnEnd = hasQuestions
      ? { ...end, text: resolveClarifyLeadIn(end.text, true) }
      : end;
    const creationDraft = hasQuestions ? askFirst.draftFor(end.questions ?? []) : undefined;
    const withDraft = (r: AwareTurnResult): AwareTurnResult =>
      creationDraft ? { ...r, creationDraft } : r;
    if (!turn.sendToUserGateEnabled) {
      return withDraft(awareTurnResult(turn, normalizedEnd));
    }
    const settled = await finalizeSendToUserTurn({
      enabled: true,
      rawText: normalizedEnd.text,
      deliveries: turn.sendToUserDeliveries,
      ctx: { retrieved, stagedActions, route: args.sendToUserRoute },
    });
    const settledText =
      hasQuestions && settled.text.includes(FORCED_FINALIZE_TEXT)
        ? CLARIFY_WARM_LEAD_IN
        : settled.text;
    if (settledText.length > 0) {
      args.onTextDelta?.(settledText);
    }
    return withDraft(
      awareTurnResult(turn, {
        ...normalizedEnd,
        text: settledText,
        sendToUser: settled.sendToUser,
      }),
    );
  };

  // One per-round indirection: route to the streaming method (threading the sink) or the
  // non-streaming method, returning the IDENTICAL `GenerateToolResponse` either way. The
  // guard at the top already proved at least one seam exists; this falls back to whichever
  // method is present so a provider exposing only one of the two never hits an undefined
  // call (a streaming-only provider with no opt-in still answers via its streaming seam).
  const callProvider = (
    req: GenerateToolRequest,
    onThinkingDelta?: (delta: string) => void,
  ): Promise<AwareToolResponse> => {
    if (useStream && args.provider.generateWithToolsStream) {
      return args.provider.generateWithToolsStream({
        ...req,
        onTextDelta: args.onTextDelta,
        ...(onThinkingDelta ? { onThinkingDelta } : {}),
      });
    }
    if (args.provider.generateWithTools) {
      return args.provider.generateWithTools(req);
    }
    // Only the streaming seam exists and the caller did not opt in (or asked for a
    // parallel / forced-tool posture the stream cannot honor): use it with thinking if any.
    return args.provider.generateWithToolsStream!(
      onThinkingDelta ? { ...req, onThinkingDelta } : req,
    );
  };

  // ── Track B: the plan phase ────────────────────────────────────────────
  // One bounded round-trip in which the model states its intended steps and the
  // platform surface registry checks them. A step naming something this
  // workspace does not permit comes back NAMING ITSELF with the honest reason,
  // so the model answers with the real limit instead of attempting it. Fully
  // fail-soft: any fault leaves `feedback` empty and the loop runs unchanged.
  //
  // Gated OFF by default (`args.planPhase`), so every turn today is
  // byte-identical: no extra call, no prompt change.
  if (args.planPhase) {
    const phase = await runPlanPhase({
      callProvider,
      model: args.model,
      system: volatileSystem.length > 0 ? `${system}\n\n${volatileSystem}` : system,
      history,
      readToolNames: args.readTools.map((tool) => tool.tool.name),
      // `LamRiskClass` has three values; the plan check only needs to know
      // whether a tool is a governed WRITE. `draft` and `commits_on_approve`
      // both are; only `read_only` (navigation) is not.
      actionTools: actionTools.map((tool) => ({
        name: tool.tool.name,
        risk: tool.risk === 'read_only' ? ('read_only' as const) : ('write' as const),
      })),
      readsLeft: turn.budget.readsLeft,
      stagesLeft: turn.budget.actionsLeft,
      // What the workspace's plan includes, so a step it lacks is refused as
      // "that needs Plus" rather than as something Phil may never do.
      ...planTierFor(args.baseline),
      temperature: args.temperature,
      // The plan phase is a real provider round, so it carries the same opaque
      // end-user pseudonym the answer rounds do. A turn whose planning call was
      // unattributed would be a hole in exactly the correlation this exists for.
      endUserId: args.endUserId,
      ...(typeof turn.wallClockDeadlineMs === 'number'
        ? { wallClockDeadlineMs: turn.wallClockDeadlineMs }
        : {}),
    });
    volatileSystem = withPlanFeedback(volatileSystem, phase.feedback).trim();
    turn.turnPlan = phase.plan;
    // First frame of a multi-step turn: stream the plan card before any tool
    // round. Empty / failed plans emit nothing, so a dark or skipped phase
    // stays byte-identical on the block stream too.
    streamTurnPlanBlock({
      plan: turn.turnPlan,
      onBlockEvent: args.onBlockEvent,
      idPrefix: 'turn',
    });
  }

  const forcedFinalizeEnd = async (): Promise<AwareTurnEnd> => {
    if (!importTurn && lastBouncedClarify) {
      return {
        text: resolveClarifyLeadIn(lastBouncedClarify.leadIn, true),
        stop: 'budget_finalized',
        questions: lastBouncedClarify.questions,
      };
    }
    if (!importTurn && clarifyEnabled && netNewCreationTurn) {
      return {
        text: CLARIFY_WARM_LEAD_IN,
        stop: 'budget_finalized',
      };
    }
    const forcedText = importTurn
      ? await finishProgramImportTurn(args, turn, FORCED_FINALIZE_TEXT)
      : FORCED_FINALIZE_TEXT;
    return { text: forcedText, stop: 'budget_finalized' };
  };

  for (;;) {
    if (typeof turn.wallClockDeadlineMs === 'number' && Date.now() >= turn.wallClockDeadlineMs) {
      // Absolute wall-clock ceiling: same bounded finalize path as the hard loop cap.
      return await completeTurn(await forcedFinalizeEnd());
    }

    turn.rounds += 1;
    const plainTextSynthesisRound = forcePlainTextSynthesis;
    forcePlainTextSynthesis = false;
    const roundTools = plainTextSynthesisRound
      ? []
      : turn.toolPackState
        ? [
            ...buildTurnTools(turn.toolPackState, offeredTools).tools,
            ...(clarifyEnabled ? [buildAskClarifyingQuestionsTool(askFirst.policy)] : []),
          ]
        : offeredTools;
    if (turn.toolPackState && !plainTextSynthesisRound) {
      for (const tool of roundTools) {
        if (!turn.toolsOffered.includes(tool.name)) {
          turn.toolsOffered.push(tool.name);
        }
      }
    }
    const req: GenerateToolRequest = {
      model: args.model,
      // Keep `volatileSystem` separate on both Anthropic and OpenAI-compatible (vLLM)
      // seams so `messages[0]` (Layer 1 + Layer 2) stays byte-identical across turns,
      // pages, and minutes for Automatic Prefix Caching. Any other provider still gets
      // the single joined string so nothing per-turn is dropped.
      ...(volatileSystem.length === 0
        ? { system }
        : args.provider.id === 'anthropic' || args.provider.id === 'openai'
          ? { system, volatileSystem }
          : { system: `${system}\n\n${volatileSystem}` }),
      history,
      // Read tools and (governed) action tools are both offered to the model; the loop
      // dispatches reads to execute and actions to STAGE (never execute) below. The
      // clarify tool (flag-gated) FINALIZES the turn with structured questions.
      tools: roundTools,
      maxTokens: args.maxTokens,
      temperature: args.temperature,
      // Optional parallel + tool-forcing posture (A1); omitted keeps one-call-per-turn.
      allowParallel: plainTextSynthesisRound ? false : args.allowParallel,
      toolChoice: plainTextSynthesisRound ? undefined : args.toolChoice,
      // Thread the turn wall-clock deadline so the resilience decorator only
      // schedules a retry that still fits inside the REMAINING budget. The base
      // provider ignores it; omitted when the caller runs deadline-free.
      deadlineMs: turn.wallClockDeadlineMs,
      // The opaque end-user pseudonym (`metadata.user_id` on the Anthropic wire).
      // Undefined when the caller resolved no identity, and the provider then
      // omits the field rather than sending a present-but-undefined key.
      endUserId: args.endUserId,
    };

    let rawThinking = '';
    let emittedThinkingLen = 0;
    const onThinkingDelta = args.onModelUpdate
      ? (delta: string) => {
          rawThinking += delta;
          const clean = sanitizeProgressNote(rawThinking);
          if (!clean) return;
          if (clean.length - emittedThinkingLen >= 24) {
            emittedThinkingLen = clean.length;
            args.onModelUpdate!({ text: clean, round: turn.rounds, streaming: true });
          }
        }
      : undefined;

    const res = await callProvider(req, onThinkingDelta);
    turn.lastModelId = res.modelId ?? turn.lastModelId;
    turn.lastProvider = res.provider ?? turn.lastProvider;
    turn.tokenUsage = addTokenUsage(turn.tokenUsage, res.usage);
    // Settled interpretation notes for this round (thinking blocks, or pre-tool
    // narration when calling tools without thinking). Never part of the answer.
    if (args.onModelUpdate && !res.errorCode) {
      for (const text of roundInterpretationNotes({
        assistantRaw: res.assistantRaw,
        text: res.text,
        hasToolCalls: res.toolCalls.length > 0,
      })) {
        args.onModelUpdate({ text, round: turn.rounds });
      }
    }

    if (res.errorCode) {
      // Graceful terminal degrade: the resilience decorator already spent its
      // bounded retries (and any tier fallback) before this errorCode surfaced, so
      // reaching here means the provider stayed down. Classify the failure so
      // telemetry can tell a survived-retries TRANSIENT outage apart from a FATAL
      // (auth / validation / missing key) error, and NEVER conflate either with a
      // genuine "no data" abstain (which never reaches this branch). Bounded
      // answer, the baseline retrieval set, no throw.
      return await completeTurn({
        text: LOOKUP_FAILED_TEXT,
        stop: 'provider_error',
        errorCode: res.errorCode,
        providerErrorKind: isTransientProviderError(res.errorCode) ? 'transient' : 'fatal',
      });
    }

    // Append the assistant blocks before any matching tool_result (Anthropic pairing).
    const hasAssistantRaw = Array.isArray(res.assistantRaw)
      ? res.assistantRaw.length > 0
      : Boolean(res.assistantRaw);
    const assistantRawForHistory = hasAssistantRaw
      ? res.assistantRaw
      : [{ type: 'text', text: res.text.trim().length > 0 ? res.text : '(No reply sent yet.)' }];
    history.push({ kind: 'assistant', raw: assistantRawForHistory });

    if (res.toolCalls.length === 0) {
      const hasWorkspaceEvidence =
        turn.toolCallsMade > 0 || recordsConsulted.length > 0 || retrieved.length > 0;
      if (
        !emptySynthesisBounced &&
        turn.rounds < loopCap &&
        hasWorkspaceEvidence &&
        turn.sendToUserDeliveries.length === 0 &&
        stagedActions.length === 0 &&
        res.text.trim().length === 0
      ) {
        emptySynthesisBounced = true;
        forcePlainTextSynthesis = true;
        history.push({
          kind: 'user',
          text:
            'You already have the workspace context above. Reply directly in plain text now ' +
            'with a concise, grounded answer for the user (include [kind:ref] citations for ' +
            'specific workspace records you state). Do not call any tools.',
        });
        continue;
      }
      const unstaged =
        syntheticBouncesAllowed &&
        !stageAfterReadBounced &&
        turn.rounds < loopCap &&
        hasActionsLeft(turn.budget) &&
        stagedActions.length === 0 &&
        actionTools.length > 0
          ? unstagedTargetAfterRead(args.message, recordsConsulted, actionTools)
          : null;
      if (unstaged) {
        stageAfterReadBounced = true;
        history.push({ kind: 'user', text: stageAfterReadNote(unstaged) });
        continue;
      }
      const synthesisNote = preambleSynthesisBounceNote({
        enabled: !args.onTextDelta && turn.rounds < loopCap && stagedActions.length === 0,
        alreadyBounced: preambleSynthesisBounced,
        userMessage: args.message,
        assistantText: res.text,
        recordsConsulted,
      });
      if (synthesisNote) {
        preambleSynthesisBounced = true;
        history.push({ kind: 'user', text: synthesisNote });
        continue;
      }
      // FINAL text. The verifier runs cite-or-strip over `retrieved`.
      // Program import stages from cited sources here, including on live turns
      // where the synthetic stage-after-read bounce is disabled.
      const finalText = importTurn ? await finishProgramImportTurn(args, turn, res.text) : res.text;
      return await completeTurn({ text: finalText, stop: 'final' });
    }

    // Structured clarify (flag-gated): when the model calls ask_clarifying_questions
    // with usable questions that NAME real records, the turn FINALIZES here: the
    // same-round prose (already streamed via onTextDelta when enabled) is the lead-in
    // above the option chips. No further provider call happens, so the unpaired
    // tool_use is harmless. Two kinds of call fall through to the dispatch below and
    // are fed back as a note instead: an unusable one (nothing parsed) and, once per
    // turn, a well-formed but ungrounded one (see clarifyGrounding.ts).
    const clarifyCall = clarifyCallIn(res.toolCalls, clarifyEnabled);
    // Which note an ask_clarifying_questions call earns in the dispatch below: the
    // MALFORMED note by default, the GENERIC one when the gate bounced a well-formed
    // but ungrounded set. Reset per round; only ever set for the current round's call.
    let clarifyNote = INVALID_CLARIFY_NOTE;
    if (clarifyCall) {
      const questions = askFirst.shapeQuestions(
        parseClarifyQuestions(clarifyCall.args, askFirst.policy),
      );
      // The generic-clarify gate. A well-formed set whose options name none of the
      // records this turn already read (payload rows plus citable snippets) is fed
      // back and asked again, exactly as an unusable call is. Falls THROUGH to the
      // dispatch rather than returning, so the clarify tool_use is paired with its
      // own tool_result by the
      // path that already gets that pairing right (and so any sibling calls in the
      // same round are dispatched normally).
      //
      // KNOWN, and inherited rather than introduced: the same-round prose was already
      // streamed to the client via onTextDelta, so a bounce shows the user a second
      // lead-in when the model re-asks. The malformed-call path has done this since
      // the tool shipped; bounded to one extra lead-in by the once-per-turn rule.
      const bounceNote = clarifyBounceNote({
        enabled: syntheticBouncesAllowed && clarifyGroundingEnabled,
        alreadyBounced: clarifyGroundingBounced,
        questions,
        consultedCount: recordsConsulted.length,
        availableReadToolsCount: args.readTools.length,
        hasReadsLeft: hasReadsLeft(turn.budget),
        turnClass: classifyAssistTurn(args.message),
        namedRecords: [...readRecords, ...namedRecordsFrom(retrieved)],
        userMessage: args.message,
      });
      if (bounceNote) {
        clarifyGroundingBounced = true;
        clarifyNote = bounceNote;
        if (questions.length > 0) {
          lastBouncedClarify = { questions, leadIn: res.text.trim() };
        }
      }
      if (questions.length > 0 && !bounceNote) {
        if (importTurn) {
          const draft = res.text.trim().length > 0 ? res.text : '';
          return await completeTurn({
            text: await finishProgramImportTurn(args, turn, draft),
            stop: 'final',
          });
        }
        const fallbackLeadIn = netNewCreationTurn
          ? CLARIFY_WARM_LEAD_IN
          : CLARIFY_FALLBACK_PREAMBLE;
        return await completeTurn({
          text: res.text.trim().length > 0 ? res.text : fallbackLeadIn,
          stop: 'final',
          questions,
        });
      }
    }

    // Reads run ahead together; then every call is paired with its own result, in order.
    const prefetched = await prefetchReads(args, turn, res.toolCalls);
    await dispatchToolCalls(args, turn, res.toolCalls, prefetched, clarifyNote);

    if (turn.sendToUserStopPending) {
      return await completeTurn({ text: '', stop: 'final' });
    }

    if (turn.rounds >= loopCap) {
      // Absolute ceiling: force finalization even under runaway tool-calling.
      return await completeTurn(await forcedFinalizeEnd());
    }

    // Reserve the final round for plain-text synthesis when tool work is already in
    // hand, so multi-step web/grant scans answer from gathered evidence instead of
    // burning the last round on another tool call and hitting FORCED_FINALIZE_TEXT.
    const remainingWallMs =
      typeof turn.wallClockDeadlineMs === 'number'
        ? turn.wallClockDeadlineMs - Date.now()
        : Number.POSITIVE_INFINITY;
    const enteringFinalSynthesisWindow =
      turn.toolCallsMade > 0 &&
      !turn.sendToUserStopPending &&
      (turn.rounds === loopCap - 1 || (remainingWallMs <= 12_000 && remainingWallMs > 2_000));
    if (enteringFinalSynthesisWindow) {
      forcePlainTextSynthesis = true;
      history.push({
        kind: 'user',
        text:
          'You are on your final step for this turn. Stop calling tools and write a complete, ' +
          'grounded answer from the verified findings above. State plainly if any source could ' +
          'not be verified.',
      });
    }
  }
}

export {
  addTokenUsage,
  BUDGET_EXHAUSTED_NOTE,
  CLARIFY_WARM_LEAD_IN,
  FORCED_FINALIZE_TEXT,
  finalizeTokenUsage,
  LOOKUP_FAILED_TEXT,
  NARRATION_GUIDANCE,
  buildSpecialistGuidance,
  nonprofitIdForRecall,
  recallMemory,
  resolveClarifyLeadIn,
  serializeBaseline,
  serializeRecalled,
  sourcesFromBaseline,
  specialistToolNames,
  type ReadToolContext,
  UNKNOWN_TOOL_NOTE,
};
