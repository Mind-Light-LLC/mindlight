/**
 * Phil assist skill GRACEFUL-FALLBACK path (Edge / Deno runtime).
 *
 * The keyword-classifier orchestration the assist skill runs when NO aware runner
 * is wired (the production primary path is the self-aware ReAct loop in
 * `assist.ts`). Extracted here so the skill shell stays within the modularity cap;
 * the behavior is byte-for-byte the path the skill body ran before slice 2.4, so
 * every existing test that constructs `createAssistSkill(perceive, retrieval)` with
 * no options keeps passing unchanged.
 *
 * Two sub-paths, mirroring the prior `run()`:
 *   - NON-FACTUAL (`runNonFactualAnswer`): a capability / meta question or greeting,
 *     or a general nonprofit-domain how-it-works question, asserts NO org fact, so
 *     it answers with a prompt that FORBIDS inventing org facts, falls back
 *     deterministically on a provider error, strips any smuggled `[kind:ref]`
 *     sentence, and emits a draft with `assertedClaims: []` + `citations: []`. It
 *     never abstains on a missing org.
 *   - ORG-FACTUAL (`runClassifierPath` tail): perceive + recency-retrieve behind the
 *     ports, abstain on an empty / uncitable context, call the provider for a cited
 *     JSON answer, and run cite-or-strip; no surviving sentence abstains.
 *
 * The abstain copy + the abstain / non-factual draft builders live here and are
 * re-exported to `assist.ts` (the aware path reuses `abstainDraft` + the copy), so
 * there is ONE definition of each. Consumes the spine only via `../mod.ts`. No
 * cross-runtime import. No `any`. No em dashes.
 */

import type { PhilV3Citation, SkillDraft, SkillRunArgs } from '../mod.ts';
import { modelForTier } from '../mod.ts';
import { PrivateContextAccessError } from '../access/privateContext.ts';
import {
  boundNonFactualAnswer,
  buildCapabilityPrompt,
  buildGeneralPrompt,
  capabilityFallbackReply,
  classifyAssistTurn,
  generalFallbackReply,
  parseNonFactualReply,
  type AssistTurnClass,
} from '../mod.ts';
import {
  ASSIST_CAPS,
  buildAssistPrompt,
  buildGroundedContext,
  clampTopK,
  indexContextCitations,
  parseAssistReply,
  stripUncitedSentences,
  type AssistPerceivePort,
  type AssistRetrievalArgs,
  type AssistRetrievalPort,
} from './assist.io.ts';
import type { SectorChunkHit, SectorKnowledgePort } from './sectorKnowledge.io.ts';
import type { SkillTier } from './types.ts';
import type { ResolveCitation } from '../validator.ts';

/** The single factual claim assist makes: "this statement about the org is true". */
export const GROUNDED_ANSWER_CLAIM = 'grounded_answer';

/**
 * Abstain copy. Makes no factual claim about the org; names no domain, URL, or
 * email. Active voice by rule (2026-08-11): each names the one concrete step and
 * what Phil will do with it, never "add details, then ask again".
 *
 * TWO PROPERTIES ARE NOW GATED, not merely intended (T120, 2026-09-05). `assist` is
 * the universal fallback, so these strings ARE the answer on every turn the loop
 * could not ground, which is the population the online grader scored zero on BOTH
 * groundedness and actionability across 10 production turns. Run through the
 * calibrated detector instead of read by eye, `ABSTAIN_UNGROUNDED` named no
 * concrete verb-plus-object action at all. `answerActionability.ts` (honest bar,
 * leg 2) now asserts both properties over these constants:
 *
 *   1. ACTIONABLE. Each names at least one action from the calibrated vocabulary in
 *      `blockShapeGrader.ts` (ACTION_VERBS x WORKSPACE_OBJECTS). Use those words.
 *      Do NOT widen that list to admit a synonym: it is shared by every other case,
 *      so widening it there lowers the bar everywhere. That is exactly how the
 *      2026-08-04 `grant_search` rewrite ("confirm", "open", "start") read as
 *      actionable to a human and scored zero on the instrument.
 *   2. PROVENANCE-HONEST. Each says in one sentence that the reply is NOT drawn from
 *      the org's records. A reader cannot otherwise tell an ungrounded answer from a
 *      grounded one, and "no verified workspace data is used" was the grader's whole
 *      groundedness complaint on these turns.
 *
 * `ABSTAIN_LOOKUP_FAILED` IS DELIBERATELY EXEMPT FROM (1) AND MUST NOT BE REWORDED.
 * It is a DEGRADE SENTINEL, not an answer: `grade_pairs.mjs` matches it with
 * `DEGRADE_SENTINEL_RE`, anchored `^...$`, to keep a provider failure out of the
 * preference corpus, and `phil-grader-worker` matches it the same way. Appending an
 * action menu would break that anchor and start laundering failed turns into
 * training data as if they were good answers, which is the defect fixed on
 * 2026-09-05. It also SHOULD score zero: a degraded turn that reads like a helpful
 * answer misinforms the grader. Leg 2 asserts it stays byte-identical to
 * `LOOKUP_FAILED_TEXT` in `agent/loop.ts`, the second hand-written copy of it.
 */
export const ABSTAIN_NO_CONTEXT =
  'Your workspace is empty so far, so I have nothing to work from yet. Tell me in ' +
  'a sentence or two what your organization does and I will take it from there, or ' +
  'say "set up my mission profile" and I will draft your profile for your approval.';
export const ABSTAIN_UNGROUNDED =
  'I could not back an answer to that with your workspace records, so I am not ' +
  'going to guess. Name the record you mean and I will look again, or pick a step ' +
  'I can take from your data: draft a grant answer, prepare a donor brief, ' +
  'categorize your expenses, or update your Mission Ledger.';
export const ABSTAIN_LOOKUP_FAILED =
  'I could not look that up right now. Please try again in a moment.';

/** An abstain draft: zero citations, zero asserted claims; the loop emits `abstained`. */
export function abstainDraft(reason: string): SkillDraft {
  return {
    text: reason,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: { reason },
  };
}

/**
 * A NON-FACTUAL completed draft (the capability / general path). It asserts NO org
 * claim, so it hard-codes `assertedClaims: []` and `citations: []`: the verdict
 * passes the evidence gate honestly with `factualClaimCount: 0`. This is not a
 * fabrication loophole because the only way to assert `grounded_answer` stays the
 * org-factual path that runs full cite-or-strip; here the prompt forbids org facts
 * and `boundNonFactualAnswer` strips any marked sentence.
 */
function nonFactualDraft(text: string): SkillDraft {
  return {
    text,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: null,
  };
}

/**
 * The capability / general (NON-org-factual) answer path. Runs BEFORE any
 * perceive / retrieval read: the answer asserts no org fact, so there is nothing to
 * ground. Builds the class-appropriate prompt, calls `provider.generate`, and on a
 * provider error / empty text / a thrown call falls back to the deterministic reply
 * (it does NOT abstain, mirroring strategize). Runs `parseNonFactualReply` then
 * `boundNonFactualAnswer` (which strips any smuggled `[kind:ref]` sentence); if
 * bounding empties the answer, falls back to the deterministic reply once more. Only
 * if THAT is somehow empty does it abstain with the ungrounded copy. Returns a draft
 * with `assertedClaims: []` and `citations: []`.
 *
 * `tier` defaults to `balanced`, the tier the classifier path has always used. The
 * quick lane (`assistQuickLane.ts`) passes `light`: these answers state no org fact,
 * so the small model is enough and the reply comes back in about a second.
 */
export async function runNonFactualAnswer(
  turnClass: Exclude<AssistTurnClass, 'org_factual'>,
  question: string,
  provider: SkillRunArgs['provider'],
  tier: SkillTier = 'balanced',
): Promise<SkillDraft> {
  const prompt =
    turnClass === 'capability' ? buildCapabilityPrompt(question) : buildGeneralPrompt(question);
  const fallback =
    turnClass === 'capability' ? capabilityFallbackReply() : generalFallbackReply(question);

  let replyText: string;
  // The model that answered, carried onto the draft so the core can put it on
  // `meta.modelId` and `phil_turns.model`. A deterministic fallback reply leaves
  // it null, which is the honest reading: no model produced that text.
  let modelId: string | null = null;
  // Tokens the call consumed, carried even when the text is unusable, so the turn's
  // real cost is recorded. Null when no call returned usage (never guessed).
  let tokens: SkillDraft['tokens'] = null;
  try {
    const response = await provider.generate({
      model: modelForTier(tier),
      system: prompt.system,
      messages: [{ role: 'user', content: prompt.user }],
      jsonMode: true,
      maxTokens: 1024,
    });
    if (response.usage) {
      tokens = {
        prompt: response.usage.promptTokens,
        completion: response.usage.completionTokens,
        total: response.usage.totalTokens,
      };
    }
    const usable = !response.errorCode && response.text.trim().length > 0;
    if (usable) modelId = response.modelId ?? null;
    replyText = usable ? parseNonFactualReply(response.text) : fallback;
  } catch (_err) {
    replyText = fallback;
  }

  let answer = boundNonFactualAnswer(replyText);
  if (answer.length === 0) answer = boundNonFactualAnswer(fallback);
  if (answer.length === 0) return { ...abstainDraft(ABSTAIN_UNGROUNDED), modelId, tokens };
  return { ...nonFactualDraft(answer), modelId, tokens };
}

/**
 * The keyword-classifier assist path (the graceful fallback when no aware runner is
 * wired). Classifies the turn; a non-org-factual turn answers via
 * `runNonFactualAnswer` and never abstains on a missing org; an org-factual turn
 * runs the perceive + retrieve + cite-or-strip orchestration (steps 1-8), abstaining
 * with fixed copy on a port / provider failure, an empty / uncitable context, or a
 * fully stripped answer. Byte-for-byte the path the skill body ran before slice 2.4.
 */
export async function runClassifierPath(
  perceive: AssistPerceivePort,
  retrieval: AssistRetrievalPort,
  resolveCitation: ResolveCitation,
  args: SkillRunArgs,
  question: string,
  sectorRetrieval?: SectorKnowledgePort | null,
): Promise<SkillDraft> {
  const nonprofitId = args.message.nonprofitId;

  // (0) Classify the turn. A capability / meta question or greeting, and a general
  // nonprofit-domain how-it-works question, assert NO org fact, so they take the
  // NON-FACTUAL answer path BEFORE any perceive / retrieval read and never abstain
  // on a missing org. The org-value guard inside the classifier routes ANY request
  // for an org-specific value to org_factual, so the grounded-or-abstain discipline
  // below is byte-untouched for org claims.
  const turnClass = classifyAssistTurn(question);
  if (turnClass !== 'org_factual') {
    return runNonFactualAnswer(turnClass, question, args.provider);
  }

  // (1)+(2) Perceive + retrieve behind the ports; any port failure abstains with
  // fixed copy (no leaked DB text), mirroring grant_search.
  let perceived;
  let chunks;
  try {
    perceived = await perceive.perceive(nonprofitId);
    const retrievalArgs: AssistRetrievalArgs = {
      nonprofitId,
      question,
      k: clampTopK(ASSIST_CAPS.topK),
    };
    chunks = await retrieval.topK(retrievalArgs);
  } catch (_err) {
    return abstainDraft(ABSTAIN_LOOKUP_FAILED);
  }

  // (3) Empty snapshot (no org loaded or no mission) AND no chunks -> the
  // clarify-style degrade. No provider call wasted, no hallucinated facts.
  // Sector guidance is deliberately NOT consulted here: it never rescues an
  // empty org context (org-specific evidence outranks sector).
  const flags = perceived.snapshot.organizationFlags;
  const snapshotEmpty = perceived.snapshot.organization === null || flags?.hasMission !== true;
  const noLedger =
    perceived.ledgerSnippets.ledger.length === 0 && perceived.ledgerSnippets.outcomes.length === 0;
  const noPrograms = perceived.snapshot.programs.length === 0;
  if (snapshotEmpty && noLedger && noPrograms && chunks.length === 0) {
    return abstainDraft(ABSTAIN_NO_CONTEXT);
  }

  // (3b) GLOBAL sector-corpus enrichment, AFTER the org reads and the abstain
  // gate. FAIL-SOFT twice over: the port returns [] on any failure by contract,
  // and this guard swallows an unexpected throw, so sector retrieval can never
  // break a turn. Bounded at the sector cap; merged after the org chunks below.
  let sectorHits: SectorChunkHit[] = [];
  if (sectorRetrieval) {
    try {
      sectorHits = await sectorRetrieval.topK({ query: question, k: ASSIST_CAPS.sectorTopK });
    } catch (_err) {
      sectorHits = [];
    }
  }

  // (4) Assemble the BOUNDED grounded context (org chunks FIRST, sector after).
  // Forward the port's precomputed `dayOneCoverage` so the honest rollup framing
  // the perceive port computed from real connector / 990 hints reaches the model
  // prompt verbatim. Without it `buildGroundedContext` recomputes coverage with the
  // `booksConnected: false` / `publicListedPrograms: false` defaults, injecting a
  // false "Books are not connected." line even when books ARE connected and the
  // transactions table is loaded-but-empty (and the 990-programs gap framing the
  // port minted is replaced with "No programs confirmed in the workspace yet.").
  // When the port (or a test fake) omits the field, the `??` inside the helper
  // still falls back to the recompute, so existing fakes keep their behavior.
  const context = buildGroundedContext({
    snapshot: perceived.snapshot,
    ledgerSnippets: perceived.ledgerSnippets,
    chunks,
    sectorHits,
    dayOneCoverage: perceived.dayOneCoverage,
  });

  // If nothing citable made it into the context, there is nothing to ground a
  // factual answer on -> abstain (clarify-style) rather than call the model.
  if (!context.hasCitableSource) {
    return abstainDraft(ABSTAIN_NO_CONTEXT);
  }

  // (5) Provider call: Anthropic via the seam. A failed / errored call abstains.
  const prompt = buildAssistPrompt(
    context,
    question,
    args.ctx.extra?.locale,
    args.ctx.extra?.pageContext,
  );
  let replyText: string;
  // As above: the concrete model that answered, threaded onto every draft this
  // path can return so a classifier turn is as attributable as an aware one.
  let modelId: string | null = null;
  try {
    const response = await args.provider.generate({
      model: modelForTier('balanced'),
      system: prompt.system,
      messages: [{ role: 'user', content: prompt.user }],
      jsonMode: true,
      maxTokens: 1024,
    });
    modelId = response.modelId ?? null;
    if (response.errorCode || response.text.trim().length === 0) {
      return { ...abstainDraft(ABSTAIN_LOOKUP_FAILED), modelId };
    }
    replyText = response.text;
  } catch (_err) {
    return abstainDraft(ABSTAIN_LOOKUP_FAILED);
  }

  // (6) Cite-or-strip: keep only in-context, live-cited sentences.
  const parsed = parseAssistReply(replyText);
  const contextIndex = indexContextCitations(context);
  const answer = await stripUncitedSentences({
    rawContent: parsed.content,
    declaredKeys: parsed.declaredKeys,
    contextIndex,
    resolveCitation,
  });

  // (7) No surviving sentence -> abstain (the anti-hallucination guard).
  if (answer.text.length === 0 || answer.citations.length === 0) {
    return abstainDraft(ABSTAIN_UNGROUNDED);
  }

  // (8) A grounded, cited draft. The loop validator enforces the citation gate.
  const citations: PhilV3Citation[] = answer.citations;
  return {
    text: answer.text,
    reasoningSummary: null,
    citations,
    assertedClaims: [GROUNDED_ANSWER_CLAIM],
    taskActions: [],
    draftAction: { citedCount: citations.length },
    abstained: null,
    modelId,
  };
}

export function abstainOnAdapterError(
  error: unknown,
  cause: string,
  nonprofitId: string,
): SkillDraft {
  if (error instanceof PrivateContextAccessError) throw error;
  const detail =
    error instanceof Error
      ? `${error.name}: ${error.message}${error.stack ? `\n${error.stack}` : ''}`
      : String(error);
  console.error(`[assist] ${cause} nonprofitId=${nonprofitId} ${detail}`);
  return abstainDraft(ABSTAIN_LOOKUP_FAILED);
}
