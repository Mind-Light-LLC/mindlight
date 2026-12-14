/**
 * Phil assist skill (Edge / Deno runtime).
 *
 * The everyday "ask Phil anything" skill: a `read_only` UNIVERSAL FALLBACK that
 * grounds a general question in the org's world-model snapshot plus recency-read
 * knowledge chunks and answers with an evidence-cited, cite-or-strip reply. It
 * replaces the fixed-text `clarify` skill as the registered last resort, so there
 * is ONE grounded everyday-Phil path that degrades to a clarify-style reply when
 * it cannot ground.
 *
 * `match()` returns true always (the fallback). Registered LAST, so every
 * specific `grant_*` skill still wins routing; assist only runs when nothing more
 * specific matched.
 *
 * `run()` has TWO paths. When an `awareRunner` is wired (production, slice 2.4) the
 * PRIMARY path is the self-aware ReAct loop (`runAwarePath`): it perceives the cheap
 * baseline once, runs the loop (which fetches its own grounding IN-TURN via the P0
 * world-model read tools, bounded by the retrieval budget), and verifies the loop's
 * final text with `verifyTurn` (a turn-scoped cite-or-strip that checks factual
 * identity / reasoning / coarse-summary sentences and drops any sentence whose
 * `[kind:ref]` marker does not resolve to a live, in-turn-retrieved citation). It
 * degrades exactly like the classifier path: a perceive failure or a loop provider
 * error abstains with the lookup-failed copy; an empty verified text (every sentence
 * dropped) abstains with the ungrounded copy.
 *
 * When NO `awareRunner` is wired, `run()` delegates to the GRACEFUL FALLBACK in
 * `assist.fallback.ts` (`runClassifierPath`): the keyword-classifier orchestration
 * unchanged from before slice 2.4. It classifies the turn; a capability / general
 * (non-org-factual) turn answers with a prompt that forbids inventing org facts and
 * never abstains on a missing org; an org-factual turn perceives + recency-retrieves
 * behind the injected ports, assembles a bounded grounded context, calls the
 * provider for a cited JSON answer, and runs cite-or-strip (no surviving sentence
 * abstains). The behavior is byte-for-byte the prior path; it just lives in the
 * sibling module so this skill shell stays within the modularity cap.
 *
 * Both paths feed the same loop validator: it enforces that `grounded_answer`
 * carries at least one allowed-kind citation, and `resolveCitation` (deps-injected)
 * re-confirms liveness. A factual answer with zero surviving citations is BLOCKED by
 * the loop, never emitted as a fabricated `completed`.
 *
 * read_only: `commit()` is a no-op; the skill writes NOTHING (no `assistantActions`,
 * no `phil_work_item`, no governance write gate touched). The ANSWER uses the
 * Anthropic chat provider via `resolveProvider`; no Gemini, no embedding call.
 *
 * Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em dashes.
 */

// prettier-ignore
import type { AwareRunner, AwareToolEvent, ProviderAttachment, Skill, SkillCommit, SkillContract, SkillDraft, SkillMessage, SkillRunArgs, SkillSession } from '../mod.ts';
import { verifyTurn } from '../mod.ts';
import { readPhilMedium } from '../../philVoiceMedium.ts';
import { stripDanglingColonLeadIn } from '../../phil/deliveryBeats.ts';
import { isPhilInstinctV1Enabled } from '../../phil/runtimeFlags.ts';
// prettier-ignore
import { clipQuestion, shouldBypassEmptyWorkspaceGate, type AssistPerceivePort, type AssistRetrievalPort } from './assist.io.ts';
import { blocksFromAnswer } from './assistBlocks.io.ts';
import { resolveAssistPostVerifySurface } from './assistFollowUps.io.ts';
// prettier-ignore
import { buildHybridWorkspaceActions, extractTurnActionState } from './hybridWorkspaceActions.io.ts';
import { capabilityFallbackReply } from './assistAnswerability.io.ts';
import { boundBlocks } from '../blocks.io.ts';
import { createSpecialistTools } from '../agent/specialistTools.ts';
import {
  createSpecialistCardCollector,
  type SpecialistCardCollector,
} from '../agent/specialistToolsCards.ts';
import type { AgentReadTool } from '../agent/types.ts';
import { createEmitWorkspaceCardTool } from '../agent/emitWorkspaceCardTool.ts';
import {
  createBackgroundTaskCollector,
  createBackgroundTaskTool,
} from '../agent/backgroundTaskTool.ts';
import { readTurnAnchors } from '../agent/anchorDirective.ts';
import { prependTurnPlanBlocks } from '../agent/turnPlan.card.ts';
// prettier-ignore
import { createStagedDraftCollector, createStagedSpecialistTools } from '../agent/stagedSpecialistTools.ts';
import { createSubAgentCollector, foldSubAgentResult } from '../agents/subAgentCollector.ts';
import { createProvisionalProseStream } from './assistProvisionalStream.ts';
import { modelUpdateLaneOf } from '../progressNotes.ts';
import type { SectorKnowledgePort } from './sectorKnowledge.io.ts';
import type { ResolveCitation } from '../validator.ts';
import { ASSIST_CONTRACT } from './contracts.generated.ts';
import { promoteStagedProgramCreateToDraftAction } from './programIntake.io.ts';
import { extractConnectorSetupDraftAction } from '../agent/connectorSetupTool.ts';
import { shouldSkipWorkspacePrefetch } from '../agent/grounding.io.ts';
// prettier-ignore
import { cardBlocksForEnvelope, digestAnswer, emitProseBlock, isCapabilityQuestion, resolveAssistDraftArtifacts, resolveCarriedOrProjectedCards, segmentProseForStream, verifiedResultFromSendToUser, verifyStatsOf } from './assistDraftAction.ts';
// prettier-ignore
import { abstainDraft, abstainOnAdapterError, ABSTAIN_LOOKUP_FAILED, ABSTAIN_NO_CONTEXT, ABSTAIN_UNGROUNDED, runClassifierPath } from './assist.fallback.ts';

export { segmentProseForStream };

const ASSIST_SKILL_CONTRACT: SkillContract = ASSIST_CONTRACT.allowedCitationKinds.includes('user')
  ? ASSIST_CONTRACT
  : { ...ASSIST_CONTRACT, allowedCitationKinds: [...ASSIST_CONTRACT.allowedCitationKinds, 'user'] };

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/** Options for the assist skill: the optional live citation resolver + aware runner. */
export interface CreateAssistSkillOptions {
  /**
   * Live citation resolver (the validator seam). When provided, a sentence's
   * citation must also resolve live to survive cite-or-strip. Defaults to a
   * permissive resolver (the in-context membership already proves liveness, since
   * the perceive / retrieval port just returned the row).
   */
  resolveCitation?: ResolveCitation;
  /**
   * The aware ReAct loop runner (slice 2.4). When present, assist takes the AWARE
   * path as PRIMARY: it perceives the cheap baseline, runs the loop (which fetches
   * its own grounding in-turn via the P0 read tools), and verifies the loop's text
   * with `verifyTurn` (a turn-scoped cite-or-strip). When ABSENT, assist runs the
   * existing keyword-classifier path UNCHANGED as the graceful fallback, so the
   * skill stays usable with no loop wired (and every existing test that constructs
   * `createAssistSkill(perceive, retrieval)` keeps passing byte for byte).
   */
  awareRunner?: AwareRunner;
  /**
   * The GLOBAL sector-corpus retrieval port. Consumed by the CLASSIFIER path
   * only (the aware path reaches the same corpus via its own in-turn
   * `search_sector_knowledge` read tool, wired in the runner): sector hits are
   * merged into the grounded context AFTER the org chunks (org evidence
   * outranks sector) and never rescue an empty org context. FAIL-SOFT by port
   * contract; absent keeps the classifier path byte-identical to before.
   */
  sectorRetrieval?: SectorKnowledgePort | null;
  /**
   * Specialist skills the aware loop may call as in-turn tools (rewire slice
   * 3). Only the allowlist in `specialistTools.ts` is ever wrapped, and the
   * set is flag-gated per turn. Absent (or the classifier fallback path)
   * offers no specialist tools and the turn is byte-identical.
   */
  specialists?: readonly Skill[];
  /**
   * commits_on_approve specialists the loop may call as STAGING tools (slice 3
   * increment 4): the tool runs the skill's run() only, and the captured
   * draftAction rides this turn's envelope to the existing approve UI. Only
   * the allowlist in `stagedSpecialistTools.ts` is ever wrapped; flag-gated.
   */
  stagedSpecialists?: readonly Skill[];
  /**
   * Preserve natural prose sentences, list items, headings, and table rows in
   * `verifyTurn` while linking valid citations, stripping raw inline markers,
   * and enforcing unstaged-action and non-live (`resolveCitation` false) vetoes.
   */
  preserveProse?: boolean;
  /** Optional environment reader for LAM card projection flag checks. */
  env?: (key: string) => string | undefined;
  /** True when the org's `agent_tasks` flag is on: offers `propose_background_task`. */
  backgroundTasks?: boolean;
  /**
   * Flag-gated read tools built for this turn (T24: `get_activity_digest`,
   * `get_teammate_activity`, `who_can_do`), each bound to the turn's card
   * collector so its deterministic card or block rides the envelope. Absent or
   * empty (every flag off) leaves the tool surface and the envelope unchanged.
   */
  turnReadTools?: readonly TurnReadToolFactory[];
}

/** Builds one flag-gated read tool once assist has made the turn's card collector. */
export type TurnReadToolFactory = (collector: SpecialistCardCollector) => AgentReadTool;

/**
 * Stable, greppable codes for the THREE structurally different failures that all
 * abstain with the SAME user-facing string (`ABSTAIN_LOOKUP_FAILED`).
 *
 * WHY THIS EXISTS: from 2026-07-31 to 2026-08-03 every Phil turn in production
 * abstained with "I could not look that up right now", for four days, and produced
 * ZERO diagnostic signal. Two of the three sites below were written `catch (_err)`,
 * so the only evidence of what broke was discarded at the moment it happened. The
 * third had the loop's own `errorCode` in hand and dropped it. A reader of the logs,
 * or of the smoke output, could not tell a failed perceive from a dead provider.
 *
 * The user-facing copy is deliberately UNCHANGED. It stays fixed so no DB text or
 * internal detail leaks to the caller; that posture was never the problem. What is
 * new is that the SERVER records which of the three fired. Never logs a secret: an
 * error name, message and stack, the org id, and the loop's own error / model ids.
 *
 * Do not collapse these back into one code, and do not re-swallow the error. If a
 * fourth cause appears, give it a fourth code.
 */
const ABSTAIN_CAUSE = {
  /** (1) `perceive.perceive()` threw. No grounding was ever loaded. Not a provider fault. */
  perceive: 'ABSTAIN_CAUSE_PERCEIVE_THREW',
  /** (2) `awareRunner()` threw outright. The loop is documented never to throw, so this is a bug. */
  loop: 'ABSTAIN_CAUSE_LOOP_THREW',
  /** (3) The loop degraded itself to `stop: 'provider_error'`. Carries the provider's code. */
  provider: 'ABSTAIN_CAUSE_PROVIDER_ERROR',
} as const;

/**
 * The AWARE path (slice 2.4): the PRIMARY assist path in production. It perceives
 * the cheap fail-soft baseline once, runs the aware ReAct loop (which fetches its
 * own grounding in-turn via the P0 read tools, bounded by the retrieval budget),
 * and verifies the loop's final text with `verifyTurn` (a turn-scoped cite-or-strip
 * that KEEPS marker-free identity / reasoning / coarse-summary sentences and DROPS a
 * sentence whose `[kind:ref]` marker does not resolve to an in-turn, live citation).
 *
 * Degrades exactly like the org-factual path: a perceive throw or a loop
 * `provider_error` abstains with the lookup-failed copy, and an empty verified text
 * (every sentence dropped, the anti-fabrication guard) abstains with the ungrounded
 * copy. Otherwise it returns a draft carrying the verified text, the surviving
 * citations, and `grounded_answer` only when a citation survived (an explicitly labelled
 * proposal or evidence gap asserts zero factual claims).
 *
 * BEFORE the loop it also runs the empty-workspace answerability gate (step 1b),
 * mirroring the dead classifier path's emptiness gate: a brand-new nonprofit with
 * no org profile / mission, no programs, no Mission Ledger narrative, and no
 * financial data cannot ground anything, so it abstains with the fixed "add your
 * data" copy instead of letting the loop invent a generic first answer. The gate is
 * conservative: a populated org (mission OR programs OR ledger OR financials) always
 * runs the loop and answers normally.
 */
async function retrievalHasChunks(
  retrieval: AssistRetrievalPort,
  nonprofitId: string,
  question: string,
): Promise<boolean> {
  try {
    const hits = await retrieval.topK({ nonprofitId, question, k: 1 });
    return Array.isArray(hits) && hits.length > 0;
  } catch {
    return false;
  }
}

async function runAwarePath(
  awareRunner: AwareRunner,
  perceive: AssistPerceivePort,
  retrieval: AssistRetrievalPort,
  resolveCitation: ResolveCitation,
  args: SkillRunArgs,
  question: string,
  specialists: readonly Skill[] = [],
  stagedSpecialists: readonly Skill[] = [],
  preserveProse = false,
  env: (key: string) => string | undefined = Deno.env.get,
  backgroundTasks = false,
  turnReadTools: readonly TurnReadToolFactory[] = [],
): Promise<SkillDraft> {
  const nonprofitId = args.message.nonprofitId;

  // (1) Perceive the cheap baseline once; a perceive failure abstains with fixed
  //     copy (no leaked DB text), mirroring the org-factual path.
  let baseline;
  try {
    baseline = await perceive.perceive(nonprofitId);
  } catch (err) {
    return abstainOnAdapterError(err, ABSTAIN_CAUSE.perceive, nonprofitId);
  }

  // (1b) Empty-workspace answerability gate. Mirrors the classifier emptiness gate
  //      while yielding whenever attachments, uploaded workspace_files / chunks,
  //      pasted structured facts/data, or import/onboard/stage intents are present.
  const org = baseline.snapshot.organization;
  const hasIdentityText =
    Boolean(org?.mission && org.mission.trim().length > 0) ||
    Boolean(org?.description && org.description.trim().length > 0);
  const snapshotEmpty = org === null || !hasIdentityText;
  const noLedger =
    baseline.ledgerSnippets.ledger.length === 0 && baseline.ledgerSnippets.outcomes.length === 0;
  if (
    args.ctx.extra?.callerScope !== 'donor_portal' &&
    snapshotEmpty &&
    noLedger &&
    baseline.snapshot.programs.length === 0 &&
    baseline.snapshot.financialTransactions.length === 0 &&
    !shouldBypassEmptyWorkspaceGate({
      messageText: args.message.text,
      extra: args.ctx.extra,
      baseline,
    }) &&
    !(await retrievalHasChunks(retrieval, nonprofitId, question))
  ) {
    return abstainDraft(ABSTAIN_NO_CONTEXT);
  }

  // (2) Run the aware loop (in-turn retrieval via the read tools). The loop itself
  //     never throws (it degrades a provider error to stop: 'provider_error'), but
  //     building the read context is a hard fail on a missing membership-verified org
  //     (unreachable once ingress ran); wrap defensively so any unexpected throw
  //     abstains with fixed copy rather than escaping the skill, mirroring the
  //     org-factual path's posture.
  // The client verbosity knob rides ctx.extra; only the three known values pass
  // (ingress already filters, this narrows the type for the runner input).
  const rawResponseLength = args.ctx.extra?.responseLength;
  const responseLength =
    rawResponseLength === 'concise' ||
    rawResponseLength === 'balanced' ||
    rawResponseLength === 'detailed'
      ? rawResponseLength
      : undefined;

  // The person's own Phil AI settings, same shape and same reason: ingress
  // already bounded these, and narrowing again here is what gives the runner
  // input its type. Undefined means "unset", which the loop reads as the
  // default posture and renders as an empty directive.
  const rawTone = args.ctx.extra?.tone;
  const tone =
    rawTone === 'professional' ||
    rawTone === 'conversational' ||
    rawTone === 'urgent' ||
    rawTone === 'clinical'
      ? rawTone
      : undefined;
  const rawProactivity = args.ctx.extra?.proactivity;
  const proactivity =
    rawProactivity === 'minimal' || rawProactivity === 'moderate' || rawProactivity === 'proactive'
      ? rawProactivity
      : undefined;
  const medium = readPhilMedium(args.ctx.extra?.medium);

  // Collector for a commits_on_approve staging this turn (increment 4). Created
  // per turn, first-wins (one envelope draftAction slot); read after the loop.
  const stagedCollector = createStagedDraftCollector();
  // Cards an opted-in specialist tool built (the live grant lookup's picks),
  // appended after the verified answer blocks; never fed back to the model.
  const cardCollector = createSpecialistCardCollector();
  // Named sub-agents (agents/): the runner offers delegate tools only when the
  // flag is on; each nested run lands here and is folded after the loop.
  const subAgentCollector = createSubAgentCollector();
  // A proposed background task card (C3); offered only when the org flag is on.
  const taskCollector = createBackgroundTaskCollector();
  const privateDraftArgs: SkillRunArgs = {
    ...args,
    onTextDelta: undefined,
    onBlockEvent: undefined,
    onBeat: undefined,
    onProvisionalText: undefined,
    onModelUpdate: undefined,
  };
  // Progress notes between tool calls: the lane core passed, or (on a handback,
  // which forwards the stream's text sink) the one riding that sink.
  const onModelUpdate = args.onModelUpdate ?? modelUpdateLaneOf(args.onTextDelta);
  // Provisional prose (assistProvisionalStream.ts): whole, safety-judged sentences of
  // the CURRENT round shown while the model writes. Verified text replaces it below.
  const provisional = args.onProvisionalText
    ? createProvisionalProseStream(args.onProvisionalText)
    : null;
  const onToolEvent = provisional
    ? (event: AwareToolEvent): void => {
        provisional.onToolEvent(event);
        args.onToolEvent?.(event);
      }
    : args.onToolEvent;

  let result;
  try {
    result = await awareRunner({
      nonprofitId,
      userId: args.message.userId,
      question,
      // Prior conversation turns (bounded at ingress) so the loop answers in
      // context instead of treating every message as a cold first turn.
      history: args.message.history,
      // The conversation id (ingress sets runId to it) so a long chat can carry
      // its own summary. Only read when the thread-summary flag is on.
      conversationId: args.ctx.runId ?? null,
      provider: args.provider,
      baseline,
      locale: typeof args.ctx.extra?.locale === 'string' ? args.ctx.extra.locale : undefined,
      clientTimezone:
        typeof args.ctx.extra?.clientTimezone === 'string'
          ? args.ctx.extra.clientTimezone
          : undefined,
      // The dock's hosting window (sanitized at ingress); situates "here" / "this page".
      pageContext:
        typeof args.ctx.extra?.pageContext === 'string' ? args.ctx.extra.pageContext : undefined,
      // The record open in that window (sanitized at ingress); entity deixis.
      pageEntityId:
        typeof args.ctx.extra?.pageEntityId === 'string' ? args.ctx.extra.pageEntityId : undefined,
      // The program workspace this turn came from (validated at ingress); scopes
      // the per-program read verbs to the program actually on screen.
      programId:
        typeof args.ctx.extra?.programId === 'string' ? args.ctx.extra.programId : undefined,
      // The open-record anchors (opportunityId, transactionId, and the two above),
      // so the loop can say what is open and that the specialist tools target it.
      anchors: readTurnAnchors(args.ctx.extra),
      // Resolved attachments (signed-URL ProviderAttachments) built at ingress.
      attachments: Array.isArray(args.ctx.extra?.attachments)
        ? (args.ctx.extra.attachments as ProviderAttachment[])
        : undefined,
      responseLength,
      tone,
      proactivity,
      ...(medium === 'voice' ? { medium } : {}),
      onToolEvent,
      onModelUpdate,
      recovery: args.recovery,
      // Reviewed prose and blocks are published only after admission below; the
      // provisional lane (when wired) shows unverified sentences meanwhile.
      onTextDelta: provisional?.onTextDelta,
      onBlockEvent: undefined,
      onBeat: args.onBeat,
      // Specialist tools (rewire slice 3): wrapped HERE, from this turn's own
      // run args, so the loop can complete an allowlisted specialist task
      // mid-reasoning. Flag-gated + allowlisted inside the builders; [] when
      // disabled keeps the loop's tool surface byte-identical. The staged set
      // (increment 4) writes captured proposals into the collector above.
      specialistTools: [
        ...createSpecialistTools(specialists, privateDraftArgs, undefined, cardCollector),
        ...createStagedSpecialistTools(stagedSpecialists, privateDraftArgs, stagedCollector),
        createEmitWorkspaceCardTool({
          idPrefix: args.ctx.runId ?? args.message.sessionToken ?? 'turn',
          cardCollector,
          resolveCitation,
        }),
        ...(backgroundTasks ? [createBackgroundTaskTool({ collector: taskCollector })] : []),
        ...turnReadTools.map((make) => make(cardCollector)),
      ],
      subAgents: { collector: subAgentCollector },
    });
  } catch (err) {
    return abstainOnAdapterError(err, ABSTAIN_CAUSE.loop, nonprofitId);
  }

  // A sub-agent's staged actions and reads become part of this turn, so the
  // verifier, the staged-proposal check and the receipt all see them. No-op
  // (same object) when nothing was delegated.
  result = foldSubAgentResult(result, subAgentCollector);
  if (result.stop !== 'provider_error') provisional?.flush();
  const subAgent = subAgentCollector.attribution();

  // (3) A provider error inside the loop degrades to the lookup-failed abstain.
  // Tokens any earlier successful round consumed are still carried on the draft
  // so the turn's real cost is recorded even when the answer degrades.
  if (result.stop === 'provider_error') {
    // The loop already knows WHICH provider failure this was. Until 2026-08-03 that
    // code died here, so a dead key and a 529 overload were the same to a reader.
    console.error(
      `[assist] ${ABSTAIN_CAUSE.provider} nonprofitId=${nonprofitId} ` +
        `code=${result.errorCode ?? 'unknown'} model=${result.modelId ?? 'unknown'}`,
    );
    return {
      ...abstainDraft(ABSTAIN_LOOKUP_FAILED),
      // The cause travels with the draft so the audit sink can record a failed
      // call. Without it this turn is indistinguishable from an honest decline.
      providerError: {
        code: result.errorCode ?? 'unknown',
        kind: result.providerErrorKind ?? 'fatal',
      },
      tokens: result.usage ?? null,
      modelId: result.modelId ?? null,
      toolsOffered: result.toolsOffered,
      recordsConsulted: result.recordsConsulted,
      memoriesRecalled: result.memoriesRecalled,
      memoryRecallStatus: result.memoryRecallStatus,
      observedClock: result.observedClock ?? null,
      // A refused turn still names the sub-agent that ran, so the receipt is honest.
      ...(subAgent ? { subAgent } : {}),
    };
  }

  // (4) Verify the loop's text over everything it retrieved this turn. When
  // `send_to_user` already verified and stripped markers in-loop, reuse its
  // verified result instead of running `verifyTurn` a second time on already
  // stripped text (which would wipe surviving citations and claim counts).
  const rawAnswer = await digestAnswer(result.text);
  const verified = result.sendToUser
    ? verifiedResultFromSendToUser(result.text, result.sendToUser)
    : await verifyTurn({
        text: result.text,
        retrieved: result.retrieved,
        resolveCitation,
        // Action-verify-over-turn (A2/A3): a sentence claiming an action survives only when a
        // matching action was staged this turn. Empty on a read-only turn (no action tools).
        stagedActions: result.stagedActions,
        requireEvidence: !preserveProse,
        preserveProse,
      });

  // Cite-or-strip observability. The verifier is the last thing that edits an answer
  // and nothing watched it: a rising strip rate is indistinguishable from Phil simply
  // being terse. On 2026-08-04 a production answer read "Five programs are running...
  // That's more than the other four programs combined", because the sentence naming
  // the top program carried a marker that did not resolve and was dropped, while the
  // sentence REFERRING to it carried no marker and was kept by design. Diagnosing that
  // took an hour of reading source; this makes it one line.
  //
  // Logged only when something was actually stripped, so a clean turn stays silent.
  // Marker KEYS only, never sentence text: a dropped sentence can name a donor, its
  // citation key cannot.
  if (verified.dropped.droppedUnresolved > 0 || verified.dropped.droppedUnstagedAction > 0) {
    const byReason = verified.dropped.droppedMarkers
      .map((d) => `${d.marker}=${d.reason}`)
      .join(' ');
    console.error(
      `[assist] cite-or-strip dropped ${verified.dropped.droppedUnresolved} unresolved + ` +
        `${verified.dropped.droppedUnstagedAction} unstaged-action of ` +
        `${verified.dropped.sentencesIn} sentence(s), ` +
        `inherited=${verified.dropped.keptByBlockAttribution}, ` +
        `stripRatio=${verified.dropped.stripRatio.toFixed(2)}: ${byReason}`,
    );
  }
  // The same accounting, as data: threaded to `meta.verify` and persisted on
  // `phil_turns.verify_stats` by the turn sink, so a strip-rate regression is a
  // query rather than a log search (the 2026-09-11 file answer lost both of its
  // figures here and nothing about the turn recorded it).
  const verify = verifyStatsOf(verified.dropped, rawAnswer);

  // (5) No surviving text -> abstain (the anti-fabrication guard). The model
  // calls still consumed tokens; carry them so the cost is recorded honestly.
  // EXCEPTION: a structured-clarify turn asks instead of answers; its lead-in
  // makes no org claims, so cite-or-strip may leave nothing; the questions ARE
  // the response and the fixed lead-in below keeps the text non-empty.
  // A navigation (open_record / navigate) moves the user; it proposes nothing.
  // Counting it made a fully stripped answer read "I staged a draft for your
  // review" and record as completed, hiding the refusal from the abstain rate.
  const isDonorPortal = args.ctx.extra?.callerScope === 'donor_portal';
  // prettier-ignore
  const actionState = extractTurnActionState({ connectorStatusText: baseline.connectorStatusText, retrieved: result.retrieved, extra: args.ctx.extra, runId: args.ctx.runId, sessionToken: args.message.sessionToken, historyCount: args.message.history?.length, question });
  const stagedConnectorSetup = extractConnectorSetupDraftAction(
    result.retrieved,
    verified.text || result.text,
    question,
    actionState.connectedProviders,
  );
  const carriedCards = cardCollector.cards;
  const hasCarriedCards = carriedCards.length > 0;
  const hasStagedProposal =
    Boolean(stagedCollector.staged) ||
    Boolean(stagedConnectorSetup) ||
    result.stagedActions.some((action) => action.actionKind !== 'navigate');
  // prettier-ignore
  const preSurface = resolveAssistPostVerifySurface({ question, history: args.message.history, answerText: verified.text, existingQuestions: result.questions, hasStagedProposal, hasCarriedCards, citations: verified.citations, recordsConsulted: result.recordsConsulted, ...actionState, suppressWorkspaceActions: isDonorPortal || Boolean(stagedConnectorSetup) || shouldSkipWorkspacePrefetch(question) });
  if (
    verified.text.length === 0 &&
    !hasStagedProposal &&
    !hasCarriedCards &&
    preSurface.clarifyQuestions.length === 0
  ) {
    // (5b) A capability / orientation question ("what would you help our team
    // with today?") asks what PHIL can do, not what the org's records say, so
    // "I could not back an answer with your workspace records" is the wrong
    // reply. Since ea0c36cbf every aware answer must be cited or labelled, and a
    // model that answers a capability question in plain prose has every sentence
    // stripped. Answer from the curated capability manifest instead: FIXED copy,
    // never model text, asserting no org fact (zero citations, zero claims), so
    // no keyword exempts a model-authored claim from admission. modelId stays
    // null because no model produced these words; tokens are still carried.
    if (isCapabilityQuestion(question)) {
      const manifestText = capabilityFallbackReply();
      const capActions = isDonorPortal
        ? []
        : buildHybridWorkspaceActions({ question, answerText: manifestText, ...actionState });
      args.onTextDelta?.(manifestText);
      emitProseBlock(args.onBlockEvent, 0, manifestText);
      return {
        text: manifestText,
        reasoningSummary: null,
        citations: [],
        assertedClaims: [],
        taskActions: [],
        draftAction: null,
        blocks: boundBlocks(blocksFromAnswer(manifestText, [])),
        ...(capActions.length > 0 ? { workspaceActions: capActions } : {}),
        abstained: null,
        tokens: result.usage ?? null,
        modelId: null,
        toolsOffered: result.toolsOffered,
        recordsConsulted: result.recordsConsulted,
        memoriesRecalled: result.memoriesRecalled,
        memoryRecallStatus: result.memoryRecallStatus,
        observedClock: result.observedClock ?? null,
        verify,
        ...(subAgent ? { subAgent } : {}),
      };
    }
    return {
      ...abstainDraft(ABSTAIN_UNGROUNDED),
      tokens: result.usage ?? null,
      modelId: result.modelId ?? null,
      toolsOffered: result.toolsOffered,
      recordsConsulted: result.recordsConsulted,
      memoriesRecalled: result.memoriesRecalled,
      memoryRecallStatus: result.memoryRecallStatus,
      observedClock: result.observedClock ?? null,
      // Everything was stripped: the one case the telemetry exists for.
      verify,
      ...(subAgent ? { subAgent } : {}),
    };
  }

  // A clarify turn whose lead-in was fully stripped still needs visible text.
  // On plain prose replies (no clarify options, cards, or staged proposals below),
  // drop any trailing dangling colon lead-in whose list was removed by cite-or-strip.
  const isPlainProseReply =
    preSurface.clarifyQuestions.length === 0 && !hasStagedProposal && !hasCarriedCards;
  const cleanedSurfaceText =
    isPlainProseReply && preSurface.answerText.length > 0
      ? stripDanglingColonLeadIn(preSurface.answerText) || preSurface.answerText
      : preSurface.answerText;
  const answerText =
    cleanedSurfaceText.length > 0
      ? cleanedSurfaceText
      : hasStagedProposal
        ? 'I staged a draft for your review.'
        : hasCarriedCards
          ? 'Review the workspace card below.'
          : 'A couple of quick choices before I start:';
  const { clarifyQuestions, followUps, workspaceActions } = preSurface;

  const baseResolvedCards = resolveCarriedOrProjectedCards(
    carriedCards,
    result.stagedActions,
    verified.citations,
    env,
  );
  const existingDraftAction = stagedCollector.staged
    ? stagedCollector.staged.draftAction
    : (promoteStagedProgramCreateToDraftAction(result.stagedActions, args.message.text) ??
      stagedConnectorSetup ??
      null);
  const { draftAction: resolvedDraftAction, cards: resolvedCards } = resolveAssistDraftArtifacts({
    question: args.message.text,
    answerText,
    citations: verified.citations,
    resolvedCards: baseResolvedCards,
    existingDraftAction,
    idPrefix: args.ctx.runId ?? args.message.sessionToken ?? 'turn',
    nonprofitId: org?.id ?? nonprofitId,
    isDonorPortal,
  });
  const instinctActive = isPhilInstinctV1Enabled(env, undefined, nonprofitId);
  const baseAnswerBlocks = boundBlocks([
    ...blocksFromAnswer(answerText, verified.citations, result.recordsConsulted),
    ...cardBlocksForEnvelope(cardCollector.blocks, resolvedCards),
    ...taskCollector.blocks,
    ...cardCollector.inlineBlocks,
  ]);
  const includeTurnPlanBlock =
    !instinctActive && Boolean(result.turnPlan && result.turnPlan.length > 0);
  const answerBlocks = includeTurnPlanBlock
    ? prependTurnPlanBlocks(
        result.turnPlan,
        baseAnswerBlocks,
        args.ctx.runId ?? args.message.sessionToken,
      )
    : baseAnswerBlocks;

  // The stream stays a single prose reveal of the answer. When a turn plan
  // card occupies block 0 (first frame of a multi-step turn), prose starts at
  // index 1 so the client does not overwrite the plan on reconcile.
  const proseIndex = includeTurnPlanBlock ? 1 : 0;
  args.onTextDelta?.(answerText);
  emitProseBlock(args.onBlockEvent, proseIndex, answerText);

  // (6) The verified draft. `draftAction` carries staged proposals or governed drafts.
  return {
    text: answerText,
    reasoningSummary: null,
    citations: verified.citations,
    assertedClaims: verified.assertedClaims,
    // Governed actions the aware loop STAGED this turn (A3) flow to the envelope's
    // artifacts.taskActions for the approval card; the loop executed nothing. Empty on a
    // read-only turn (no action tools offered), so this is byte-identical in that case.
    taskActions: result.stagedActions,
    // A commits_on_approve proposal or governed draft staged this turn owns
    // the envelope's single draftAction slot; the cited-count marker yields.
    draftAction: resolvedDraftAction,
    ...(resolvedCards.length > 0 ? { cards: [...resolvedCards] } : {}),
    blocks: answerBlocks,
    // Structured clarifying questions the loop captured (flag-gated producer).
    // The core folds them onto artifacts.questions; absent on answering turns.
    ...(clarifyQuestions.length > 0 ? { clarifyQuestions: [...clarifyQuestions] } : {}),
    ...(followUps.length > 0 ? { followUps } : {}),
    ...(workspaceActions.length > 0 ? { workspaceActions } : {}),
    // Multi-beat `send_to_user` deliveries (2+ beats) ride to `message.sendToUser`.
    ...(result.sendToUser?.beats && result.sendToUser.beats.length > 1
      ? { sendToUser: { beats: result.sendToUser.beats } }
      : {}),
    abstained: null,
    // Provider token usage the aware loop accumulated across its model rounds,
    // plus the concrete model that answered. The core threads these onto
    // `meta.tokens` and the audit event; absent usage stays null (never guessed).
    tokens: result.usage ?? null,
    modelId: result.modelId ?? null,
    // The tool surface the loop OFFERED this turn (slice 3 increment 2), for the
    // audit trail's offered-vs-called tool-choice telemetry.
    toolsOffered: result.toolsOffered,
    recordsConsulted: result.recordsConsulted,
    // How many durable memories the pre-loop recall surfaced into the turn, for
    // the audit trail's recall-funnel telemetry (hit rate in the wild).
    memoriesRecalled: result.memoriesRecalled,
    memoryRecallStatus: result.memoryRecallStatus,
    // The org clock the turn started reading at (docs/engineering/ADR_ORG_CLOCK.md),
    // for `meta.orgClock` and `phil_turns.observed_clock`. Null when unknown.
    observedClock: result.observedClock ?? null,
    // What the verifier did to this answer, for `meta.verify` and
    // `phil_turns.verify_stats`. Counts, marker keys and a digest; never text.
    verify,
    // The named sub-agent that handled the work, for `meta.subAgent`.
    ...(subAgent ? { subAgent } : {}),
  };
}

export function createAssistSkill(
  perceive: AssistPerceivePort,
  retrieval: AssistRetrievalPort,
  options: CreateAssistSkillOptions = {},
): Skill {
  const resolveCitation: ResolveCitation = options.resolveCitation ?? (() => true);

  return {
    contract: ASSIST_SKILL_CONTRACT,

    match(_message: SkillMessage, _session: SkillSession): boolean {
      return true;
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const question = clipQuestion(args.message.text);

      if (options.awareRunner) {
        return runAwarePath(
          options.awareRunner,
          perceive,
          retrieval,
          resolveCitation,
          args,
          question,
          options.specialists ?? [],
          options.stagedSpecialists ?? [],
          options.preserveProse === true,
          options.env,
          options.backgroundTasks === true,
          options.turnReadTools ?? [],
        );
      }

      return runClassifierPath(
        perceive,
        retrieval,
        resolveCitation,
        args,
        question,
        options.sectorRetrieval,
      );
    },

    commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      return Promise.resolve({
        text: draft.text,
        citations: draft.citations,
        taskActions: draft.taskActions ?? [],
        draftAction: draft.draftAction ?? null,
        ...(draft.cards && draft.cards.length > 0 ? { cards: draft.cards } : {}),
        blocks: draft.blocks,
      });
    },
  };
}
