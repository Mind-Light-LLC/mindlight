import { composeSystemPrompt } from '../../identity.ts';
import { buildObjectContextPack } from '../../context/objectPackSections.ts';
import { assembleAwareTurnContext } from '../../context/turnContext.ts';
import {
  MAX_INLINE_ATTACHMENT_TEXT_CHARS,
  resolveAttachmentInlineText,
} from '../../providers/attachmentBlocks.ts';
import type { ProviderToolTurn } from '../../providers/types.ts';
import { hasSubstantiveUserContent } from '../../skills/assist.io.ts';
import { classifyAssistTurn } from '../../skills/assistAnswerability.io.ts';
import {
  buildGrantPlaybookSkillEvent,
  serializeGrantPlaybook,
} from '../../skills/grantPlaybook.io.ts';
import type { TaskActionV1 } from '../../../lam/lamTaskActionTypes.ts';
import {
  buildDonorPortalSources,
  isDonorTurnContext,
  serializeDonorPortalGrounding,
} from '../donorPortalGrounding.io.ts';
import { groundTurn } from '../grounding.ts';
import type { RecordConsulted } from '../recordsConsulted.ts';
import { createToolResultBudget } from '../toolResultBudget.ts';
import type { AgentActionTool, RetrievedSource } from '../types.ts';
import { sourcesFromBaseline } from './baseline.ts';
import { type AskFirstTurn, resolveAskFirstTurn } from '../creationDraft.ts';
import {
  ASK_CLARIFYING_QUESTIONS_TOOL_NAME,
  buildAskClarifyingQuestionsTool,
  clarifyGuidanceFor,
} from './clarify.ts';
import {
  isSendToUserGateEnabled,
  SEND_TO_USER_TOOL,
  SEND_TO_USER_TOOL_NAME,
} from '../../sendToUser/mod.ts';
import { ACTION_GUIDANCE, buildSpecialistGuidance, specialistToolNames } from './guidance.ts';
import { toPriorProviderTurns } from './history.ts';
import { nonprofitIdForRecall, recallMemoryWithStatus } from './memoryRecall.ts';
import {
  assembleThreeLayerSystemPrompt,
  buildStableOrgMemorySnapshot,
  withSendToUserGuidance,
} from './systemPrompt.ts';
import { buildTurnTools, initialToolState } from '../../toolPacks/turnTools.ts';
import type { AwareTurnInput, AwareTurnState } from './turnState.ts';

const USER_TURN_EVIDENCE_DIRECTIVE =
  'User-supplied turn evidence: the user provided substantive figures, tables, or attached ' +
  'document content in this turn. Cite facts or figures drawn directly from the user message ' +
  'or attached turn content as [user:turn].';

function buildUserTurnRetrievedSource(
  args: AwareTurnInput,
  sourceOrgId: string,
  isDonorPortal: boolean,
): RetrievedSource | null {
  if (isDonorPortal) return null;
  const hasAttachments = Array.isArray(args.attachments) && args.attachments.length > 0;
  if (!hasSubstantiveUserContent(args.message) && !hasAttachments) return null;
  const attachmentTexts = (args.attachments ?? [])
    .map(resolveAttachmentInlineText)
    .filter((t): t is string => Boolean(t));
  const snippetCap = attachmentTexts.length > 0 ? MAX_INLINE_ATTACHMENT_TEXT_CHARS : 16_000;
  const snippet = [args.message.trim(), ...attachmentTexts]
    .filter((s) => s.length > 0)
    .join('\n\n')
    .slice(0, snippetCap);
  if (snippet.length === 0) return null;
  const sessionId =
    [sourceOrgId, args.readContext.capabilityContext?.userId?.trim()].filter(Boolean).join(':') ||
    'aware-session';
  return {
    label: 'user_turn',
    snippet,
    citation: { kind: 'user', sessionId, messageId: 'turn' },
  };
}

/**
 * Everything a turn does before its first model round, in the order the loop always
 * did it: memory recall and structural grounding (concurrently), the playbook step,
 * the citation set, the system prompt and tool surface, the admitted context block,
 * and a zero spend. Fail-soft like the stages it runs. Returns the state every later
 * phase advances.
 */
export async function prepareAwareTurn(
  args: AwareTurnInput,
  askFirst: AskFirstTurn = resolveAskFirstTurn(args),
): Promise<AwareTurnState> {
  // Recall the org's durable prior memories ONCE before the model loop (fail-soft).
  // The recalled sources fold into BOTH the turn retrieval set (so verify-over-turn
  // sees them) and the serialized initial context (so the model can use them). The
  // user's turn text is threaded as the recall query so a scoring port can rank by
  // relevance to the current question (story 2); a recency-only port ignores it.
  //
  // Recall and the structural-grounding stage below read different things (the
  // memory store vs the workspace through the read tools) and neither consumes
  // the other's result, so they run CONCURRENTLY: recall includes an embedding
  // call, grounding includes several reads, and serially they stacked before the
  // first model token. Both are fail-soft, so overlap changes only when they end.
  const volatileText = args.volatileRules ?? '';
  const explicitDonorScope = args.pageContext === 'donor_portal';
  const donorMode =
    explicitDonorScope ||
    volatileText.includes('portalId=donor_impact_portal') ||
    (!volatileText.includes('persona=nonprofit') && isDonorTurnContext({ message: args.message }));

  const recallPending = recallMemoryWithStatus(
    args.memory,
    nonprofitIdForRecall(args),
    args.message,
    args.readContext.capabilityContext?.userId ?? undefined,
  );
  const groundingPending = groundTurn({
    enabled: args.groundingEnabled === true,
    question: args.message,
    pageContext: args.pageContext ?? null,
    turnClass: classifyAssistTurn(args.message),
    ...(explicitDonorScope ? { callerScope: 'donor_portal' as const } : {}),
    readTools: args.readTools,
    ctx: args.readContext,
    // The SAME sink the model's own reads use (see the stage note below).
    ...(args.onToolEvent ? { onToolEvent: args.onToolEvent } : {}),
  });
  // Awaited together so a rejection in either leaves no unhandled promise.
  const [recall, groundingOutcome] = await Promise.all([recallPending, groundingPending]);
  const recalled = recall.sources;
  // The recall half of the memory-funnel instrument: how many durable-memory
  // sources recall surfaced into this turn. Counted ONCE here and reported on
  // every terminal result below (like `toolsOffered`), so the audit trail can
  // measure recall hits in the wild, not just capture and embed coverage.
  const memoriesRecalled =
    recall.status === 'hit' || recall.status === 'miss' ? recalled.length : null;
  const memoryRecallStatus = recall.status;
  // The org clock the caller read BEFORE this turn did any reading (the org
  // clock, docs/engineering/ADR_ORG_CLOCK.md): a lower bound on the history every
  // read below reflects. Echoed on every terminal result, like `memoriesRecalled`,
  // so the chat path can stamp `meta.orgClock` and `phil_turns.observed_clock`.
  // `null` keeps the turn byte-identical to the pre-clock posture.
  const observedClock =
    typeof args.orgClock === 'number' && Number.isFinite(args.orgClock) ? args.orgClock : null;

  // STRUCTURAL GROUNDING (v4)
  // Retrieval as a STAGE rather than a tool: plan a bounded read set from the
  // question, execute it through the SAME read-tool seam, and hand the model the
  // result before it thinks. The model KEEPS every read tool; this is a floor.
  // See `grounding.io.ts` for the production measurement that forced it. Flag-gated
  // and fail-soft, so off is byte-identical and every read failing is survivable.
  // The shipped deterministic classifier decides whether this turn needs org data
  // at all. It was wired only into the classifier FALLBACK path, so the live aware
  // path grounded every turn identically, including the ones answerable with no org
  // row. Free to run (pure keyword scan, no model, no I/O) and conservative:
  // ambiguity resolves to `org_factual`, which still grounds.
  // Started above, beside recall. Its sink is the SAME one the model's own reads
  // use, so a grounding read is visible to both the live step stream and the
  // trace spine; the reads are separated from model-elected ones by their index
  // range, not by a new field on the mirrored event contract.
  const { result: grounding, telemetry: groundedTelemetry } = groundingOutcome;

  // Surface the grant-writing playbook read as a visible step BEFORE the model loop,
  // riding the EXISTING onToolEvent / AwareToolEvent seam (a downstream slice renders
  // the "Reading grant writing skill..." row). The event fires only when a non-blank
  // playbook block is actually injected (the caller already loaded it before the turn
  // and threaded it through `buildAwareSystem`), so a blank / absent playbook emits
  // nothing and the turn is byte-identical to today. The index is 0: the playbook read
  // precedes any in-turn read tool (which start at index 0 of `toolCallsMade`).
  const playbookInjected = serializeGrantPlaybook(args.playbook ?? null).length > 0;
  if (playbookInjected) {
    args.onToolEvent?.(buildGrantPlaybookSkillEvent('start', 0));
    const playbookStartedAt = Date.now();
    args.onToolEvent?.(buildGrantPlaybookSkillEvent('end', 0, Date.now() - playbookStartedAt));
  }

  // Grounding sources fold in exactly like recalled memories: into `retrieved` so
  // `verifyTurn` can resolve a citation against them, AND into the context block
  // below so the model can read them. Unlike recall, these carry REAL typed
  // citations, because they came through the same registry provenance mapping a
  // model-elected read would have produced.
  const retrieved: RetrievedSource[] = [
    ...sourcesFromBaseline(args.baseline),
    ...(donorMode ? buildDonorPortalSources() : []),
    ...recalled,
    ...grounding.sources,
    ...(args.recentActivity?.sources ?? []),
  ];
  // Governed actions staged this turn (slice 2.4 / A0). Accumulated, never executed.
  const stagedActions: TaskActionV1[] = [];
  const actionTools: AgentActionTool[] = args.actionTools ?? [];
  // Append the stage-not-execute action guidance ONLY when action tools are offered, so a
  // read-only turn's system prompt is unchanged. Same posture for the clarify guidance:
  // appended ONLY when the ask_clarifying_questions tool is actually offered.
  const clarifyEnabled = args.clarifyQuestionsEnabled === true;
  // The generic-clarify gate (DEFAULT ON when clarify is offered; the caller passes
  // `false` from the kill switch). Read-only and bounded to one extra round, so it
  // defaults on for the same reason the clarify tool itself does.
  const clarifyGroundingEnabled = clarifyEnabled && args.clarifyGroundingEnabled !== false;
  const withActionRules =
    actionTools.length > 0 ? `${args.taskRules}\n\n${ACTION_GUIDANCE}` : args.taskRules;
  const withClarifyRules = clarifyEnabled
    ? `${withActionRules}\n\n${clarifyGuidanceFor(askFirst.policy)}`
    : withActionRules;
  // Specialist guidance rides the same append-only posture: offered -> nudged,
  // absent -> byte-identical (slice 3 increment 2). Sorted for Layer 1 prefix stability.
  const specialistNames = [...specialistToolNames(args.readTools)].sort();
  const withSpecialistRules =
    specialistNames.length > 0
      ? `${withClarifyRules}\n\n${buildSpecialistGuidance(specialistNames)}`
      : withClarifyRules;
  const sendToUserGateEnabled = isSendToUserGateEnabled(args.enableSendToUserGate);
  const taskRules = withSendToUserGuidance(withSpecialistRules, sendToUserGateEnabled);
  // The full tool surface OFFERED this turn (read + action + clarify + send_to_user),
  // in offer order. Returned on the result so the audit trail can measure tool CHOICE
  // (offered vs called), not just calls. When `enableToolPacks` is true, Round 1 starts
  // with `core` + surface-preloaded pack + `load_tools`, and later rounds append newly
  // unlocked pack tools onto `toolsOffered`.
  const toolPackState =
    args.enableToolPacks === true
      ? initialToolState(args.pageContext, args.preloadPromptPacks ? args.message : null)
      : null;
  const isDonorPortal = explicitDonorScope || volatileText.includes('portalId=donor_impact_portal');
  const sourceOrgId =
    args.baseline.snapshot.organization?.id?.trim() ||
    args.baseline.snapshot.nonprofitId?.trim() ||
    nonprofitIdForRecall(args);
  const userTurnSource = buildUserTurnRetrievedSource(args, sourceOrgId, isDonorPortal);
  if (userTurnSource) retrieved.push(userTurnSource);
  // 3-Layer KV-cache prompt assembly:
  //   Layer 1: Global static prefix (Phil identity + governance + tool-surface rules).
  //   Layer 2: Deterministic, sorted, version-hashed per-org memory snapshot (profile,
  //            active programs, team roster, durable recalled memories; zero timestamps).
  //   Layer 3: Dynamic per-turn tail (`volatileSystem` after cache breakpoint + history).
  const layer1GlobalStatic = composeSystemPrompt(args.identity, taskRules);
  const layer2OrgMemory = isDonorPortal
    ? { text: '', versionHash: 'org_snapshot_v1:donor_portal' }
    : buildStableOrgMemorySnapshot(args.baseline, recalled, sourceOrgId);
  const baseVolatile = (args.volatileRules ?? '').trim();
  // The ask-first draft note is per turn, so it rides Layer 3 and never moves the cache prefix.
  const askFirstNote = clarifyEnabled ? askFirst.volatileNote : '';
  const rawVolatileSystem =
    userTurnSource || askFirstNote
      ? [baseVolatile, userTurnSource ? USER_TURN_EVIDENCE_DIRECTIVE : '', askFirstNote]
          .filter((s) => s.length > 0)
          .join('\n\n')
      : baseVolatile;
  const promptLayers = assembleThreeLayerSystemPrompt({
    layer1GlobalStatic,
    layer2OrgMemory,
    layer3VolatileSystem: rawVolatileSystem,
  });
  const system = promptLayers.cachedSystem;
  const volatileSystem = promptLayers.layer3VolatileSystem;
  const clarifyTool = clarifyEnabled ? buildAskClarifyingQuestionsTool(askFirst.policy) : null;
  const packCandidateTools = [
    ...args.readTools.map((t) => t.tool),
    ...actionTools.map((t) => t.tool),
    ...(sendToUserGateEnabled ? [SEND_TO_USER_TOOL] : []),
  ];
  const offeredTools = [
    ...args.readTools.map((t) => t.tool),
    ...actionTools.map((t) => t.tool),
    ...(clarifyTool ? [clarifyTool] : []),
    ...(sendToUserGateEnabled ? [SEND_TO_USER_TOOL] : []),
  ];
  const packedRoundTools = toolPackState
    ? buildTurnTools(toolPackState, packCandidateTools).tools
    : null;
  const initialRoundTools = packedRoundTools
    ? [
        ...packedRoundTools,
        ...(clarifyTool &&
        !packedRoundTools.some((t) => t.name === ASK_CLARIFYING_QUESTIONS_TOOL_NAME)
          ? [clarifyTool]
          : []),
      ]
    : offeredTools;
  const toolsOffered = initialRoundTools.map((t) => t.name);
  // One admission check over the whole request, under one ceiling, logged per
  // turn (context/turnContext.ts). The org-clock line rides the per-turn block.
  const groundingBlock = donorMode
    ? [grounding.block, serializeDonorPortalGrounding()].filter((s) => s.length > 0).join('\n\n')
    : grounding.block;
  const objectPack = isDonorPortal
    ? { sections: [], sources: [] }
    : buildObjectContextPack(args.baseline, args.message, sourceOrgId);
  const turnContext = assembleAwareTurnContext(args, {
    extra: [
      args.accessScope,
      args.recentActivity?.section,
      args.meetingContext?.section,
      ...objectPack.sections,
    ].flatMap((x) => (x ? [x] : [])),
    system,
    volatileSystem,
    tools: initialRoundTools,
    recalled,
    grounding: groundingBlock,
    observedClock,
    priorTurns: toPriorProviderTurns(args.history),
    layer2OrgMemory: layer2OrgMemory.text,
  });
  for (const entry of objectPack.sources) {
    if (turnContext.admittedSectionIds.has(entry.sectionId)) retrieved.push(entry.source);
  }
  // Prior conversation turns FIRST (oldest first), then the current turn carrying
  // the context block, so anaphora resolve against what Phil just said.
  const history: ProviderToolTurn[] = [
    ...turnContext.priorTurns,
    {
      kind: 'user',
      text: `${turnContext.contextBlock}\n\nUser: ${args.message}`,
      ...(args.attachments && args.attachments.length > 0 ? { attachments: args.attachments } : {}),
    },
  ];

  // The SIZE ceiling, alongside the count ceilings in `budget.ts`. One turn reached
  // 360,491 prompt tokens and $1.16 on prod because nothing bounded how much a tool
  // result could add to a context every later round re-sends. See toolResultBudget.ts.
  const contextBudget = createToolResultBudget();
  // The rows every read tool fed back this turn, one string per row. Kept alongside
  // `retrieved` rather than derived from it: `retrieved` is the CITATION set, and the
  // two diverge on exactly the verbs this gate cares about (a grant-application read
  // is row-bearing but not row-citable, so it contributes a coarse citation-less line
  // and no titles). Only ever read by the generic-clarify gate.
  const readRecords: string[] = [...(grounding.payloadRecords ?? [])];
  // The receipt: records each read fed the model, grounding reads first, then
  // every model-elected read below. Counted from PAYLOADS (see recordsConsulted.ts),
  // because `retrieved` is the citation set and collapses a coarse verb to one line.
  const recordsConsulted: RecordConsulted[] = [...grounding.records];
  return {
    system,
    volatileSystem,
    offeredTools,
    toolsOffered,
    toolPackState,
    actionTools,
    clarifyEnabled,
    clarifyGroundingEnabled,
    sendToUserGateEnabled,
    sendToUserDeliveries: [],
    sendToUserStopPending: false,
    memoriesRecalled,
    memoryRecallStatus,
    observedClock,
    grounded: groundedTelemetry,
    contextBudget,
    history,
    retrieved,
    stagedActions,
    recordsConsulted,
    readRecords,
    budget: args.budget,
    toolCallsMade: 0,
    rounds: 0,
    lastModelId: null,
    lastProvider: args.provider.id,
    // Provider token usage summed across every model round-trip of this turn.
    // Both the non-streaming and streaming seams return the same optional
    // `usage`; a round that reports none contributes 0 (never a guess).
    tokenUsage: { prompt: 0, completion: 0, total: 0 },
    turnPlan: [],
    // The turn deadline, mutable ONLY through the bounded slow-tool credit in
    // `dispatchToolCalls`. Undefined when the caller runs deadline-free, in which case
    // nothing there applies.
    wallClockDeadlineMs: args.wallClockDeadlineMs,
    // How much of `MAX_DEADLINE_EXTENSION_MS` this turn has already spent.
    deadlineExtendedMs: 0,
  };
}
