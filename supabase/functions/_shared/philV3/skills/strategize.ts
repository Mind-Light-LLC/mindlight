/**
 * Phil strategize skill (Edge / Deno runtime).
 *
 * The first PROACTIVE skill: a `read_only` skill that turns Phil from a reactive
 * answerer into a proposer. On a strategic-suggestion intent ("what should I
 * focus on", "what do you suggest", "how are we doing") it perceives the org's
 * world-model snapshot, cognizes a BOUNDED strategic outlook (the shipped
 * `planning.generatePlan` + `dynamics.predictAll` via the cognize port), and
 * returns the top suggested next-actions plus key predictions, each GROUNDED to
 * the snapshot field(s) that drove it via cite-or-strip. It abstains when the
 * snapshot is too empty to suggest.
 *
 * `match()` is the strategic-suggestion predicate with a negative guard so a pure
 * grant or mission verb does NOT capture (that routes to its own skill).
 * Registered BEFORE `assist`, so a strategic intent is captured here and every
 * OTHER general question still falls through to the reactive `assist` fallback;
 * every specific grant / mission skill (registered earlier) still wins.
 *
 * `run()` orchestration (pure logic lives in `strategize.io.ts`):
 *   1. Perceive the snapshot + Mission Ledger snippets, and cognize the outlook,
 *      both behind injected ports. A perceive / cognize failure abstains with
 *      fixed copy (no leaked DB text).
 *   2. Empty-snapshot abstain BEFORE any provider call: no org, no programs, no
 *      ledger, or an outlook with no groundable suggestion -> abstain.
 *   3. Assemble a BOUNDED, id-tagged strategy context (`buildStrategyContext`):
 *      every CITABLE suggestion line carries its live driver handle(s);
 *      predictions are honestly framed (sector baseline vs personalized) and
 *      non-citable.
 *   4. OPTIONAL provider call (Anthropic via the seam) to rephrase the already
 *      grounded suggestion lines. A failed / errored call falls back to the
 *      deterministic serialized outlook text (it does NOT abstain, because the
 *      suggestions are deterministic from the world model), so the skill stays
 *      answerable with no live LLM in CI.
 *   5. Cite-or-strip: keep only suggestion sentences whose `[kind:ref]` marker
 *      resolves to an in-context, live driver handle; build the surviving
 *      citation list.
 *   6. No surviving cited suggestion -> abstain (the anti-fabrication guard).
 *      Otherwise a `SkillDraft` asserting `strategic_suggestion` with the
 *      surviving citations; `read_only` `commit()` is a no-op.
 *
 * The loop's validator then enforces that `strategic_suggestion` carries at least
 * one allowed-kind (`ledger | program | outcome`) citation; a suggestion with
 * zero surviving citations is BLOCKED by the loop, never emitted as a fabricated
 * `completed`. SECTOR PRIORS ONLY: cognize passes no outcomes, so the learned
 * posterior is out of scope. read_only: writes NOTHING. Anthropic-only via the
 * seam; the provider only optionally phrases. No Gemini.
 *
 * Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No
 * em dashes.
 */

import type {
  PhilV3Citation,
  Skill,
  SkillCommit,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import { modelForTier } from '../mod.ts';
import {
  buildStrategyContext,
  indexStrategyCitations,
  matchesStrategizeIntent,
  parseStrategizeReply,
  serializeStrategyContext,
  stripUncitedSuggestions,
  type CognizePort,
  type StrategicOutlook,
  type StrategizePerceived,
  type StrategizePerceivePort,
  type StrategyContext,
} from './strategize.io.ts';
import type { ResolveCitation } from '../validator.ts';
import { composeSystemPrompt, PHIL_IDENTITY } from '../identity.ts';
import { STRATEGIZE_CONTRACT } from './contracts.generated.ts';

/** The single factual claim this skill makes: "this is a grounded next-action for the org". */
const STRATEGIC_SUGGESTION_CLAIM = 'strategic_suggestion';

/**
 * Abstain copy. Makes no factual claim about the org; names no domain, URL, or
 * email. Active voice: each names the one concrete step and what Phil does with
 * it, never "add details, then ask again".
 */
const ABSTAIN_NO_BASIS =
  'Your workspace does not hold enough yet for me to suggest what to focus on. ' +
  'Tell me in a sentence what your organization does, or say "set up my mission ' +
  'profile" and I will draft your profile for your approval and plan from there.';
const ABSTAIN_UNGROUNDED =
  'I could not tie a recommendation to your workspace records, so I am not going ' +
  'to guess. Ask about a specific program, grant, or goal and I will ground the ' +
  'plan in what is recorded there.';
const ABSTAIN_LOOKUP_FAILED =
  'I could not work out a recommendation right now. Please try again in a moment.';

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/** Options for the strategize skill: the optional live citation resolver for cite-or-strip. */
export interface CreateStrategizeSkillOptions {
  /**
   * Live citation resolver (the validator seam). When provided, a suggestion's
   * driver citation must also resolve live to survive cite-or-strip. Defaults to
   * permissive (the perceive read just surfaced the driver row, so in-context
   * membership already proves liveness).
   */
  resolveCitation?: ResolveCitation;
}

/**
 * An abstain draft: zero citations, zero asserted claims; the loop emits
 * `abstained`. `recoverable` marks an abstain whose cause is a thin / ungroundable
 * snapshot the general `assist` aware loop might still answer (the loop then hands
 * the turn back to assist once). Default false keeps the abstain a terminal stop.
 */
function abstainDraft(reason: string, recoverable = false): SkillDraft {
  return {
    text: reason,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: { reason, recoverable },
  };
}

/** True when the snapshot carries nothing to ground a suggestion on. */
function snapshotTooEmpty(perceived: StrategizePerceived): boolean {
  const noOrg = perceived.snapshot.organization === null;
  const noPrograms = perceived.snapshot.programs.length === 0;
  const noLedger =
    perceived.ledgerSnippets.ledger.length === 0 && perceived.ledgerSnippets.outcomes.length === 0;
  return noOrg && noPrograms && noLedger;
}

/** Build the system + user prompt instructing a strict cite-from-context JSON rephrase. */
function buildStrategizePrompt(context: StrategyContext): { system: string; user: string } {
  const system =
    'You are Phil, a grounded strategic advisor for one nonprofit. Rephrase ONLY the suggestions ' +
    'in the provided CONTEXT into one short paragraph. After every suggestion sentence you MUST ' +
    'cite the id of the driver that backs it, in square brackets, exactly as it appears in the ' +
    'context (for example [program:abc], [ledger:nonprofit_mission:xyz], or [outcome:def]). Do not ' +
    'invent suggestions, ids, programs, or metrics. You may restate a prediction as honest framing ' +
    'but do not cite it. If the context lists no citable suggestion, reply with the single sentence ' +
    '"I do not have a grounded suggestion." and no citations. Use commas or periods, not dashes. Reply as JSON ' +
    '{"summary": string, "citations": [{...}]} where each citation matches a context driver id.';
  const serialized = serializeStrategyContext(context);
  const user = `CONTEXT:\n${serialized}\n\nTASK: Suggest what this organization should focus on next.`;
  return { system: composeSystemPrompt(PHIL_IDENTITY, system), user };
}

/**
 * Deterministic fallback reply built directly from the grounded context. Used
 * when no provider is present or the provider errors. Each suggestion sentence
 * keeps its inline `[kind:ref]` marker AND the reply DECLARES every driver
 * citation, so the SAME cite-or-strip pass keeps the sentences. That is why a
 * provider error does NOT abstain: the suggestions are deterministic from the
 * world model and survive the gate on their own.
 */
function deterministicReply(context: StrategyContext): string {
  const sentences = context.suggestions.map((s) => s.text);
  const citations: PhilV3Citation[] = [];
  for (const suggestion of context.suggestions) {
    for (const driver of suggestion.drivers) citations.push(driver);
  }
  return JSON.stringify({ summary: sentences.join(' '), citations });
}

/**
 * The strategize read-only skill, parameterized by injected perceive + cognize
 * ports (the only I/O). The body owns orchestration; all pure logic lives in
 * `strategize.io.ts`.
 */
export function createStrategizeSkill(
  perceive: StrategizePerceivePort,
  cognize: CognizePort,
  options: CreateStrategizeSkillOptions = {},
): Skill {
  // Default resolver: permissive. The perceive read just surfaced the driver row,
  // so in-context membership already proves liveness; the deps layer can inject a
  // stricter live resolver.
  const resolveCitation: ResolveCitation = options.resolveCitation ?? (() => true);

  return {
    contract: STRATEGIZE_CONTRACT,

    // Strategic-suggestion predicate with a negative guard. Pure, no I/O, no
    // provider. Registered BEFORE assist, so a strategic intent routes here and
    // every other general question falls through to assist; a pure grant /
    // mission phrase is excluded by the guard and routes to its own skill.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesStrategizeIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;

      // (1) Perceive + cognize behind the ports; any port failure abstains with
      // fixed copy (no leaked DB text), mirroring assist / grant_search.
      let perceived: StrategizePerceived;
      let outlook: StrategicOutlook;
      try {
        perceived = await perceive.perceive(nonprofitId);
        outlook = await cognize.cognize(nonprofitId);
      } catch (_err) {
        return abstainDraft(ABSTAIN_LOOKUP_FAILED);
      }

      // (2) Empty-snapshot abstain BEFORE the provider call. No basis to ground
      // a strategic suggestion, but the general aware loop may still answer the
      // underlying question (e.g. "how are our programs doing"), so RECOVERABLE.
      if (snapshotTooEmpty(perceived)) {
        return abstainDraft(ABSTAIN_NO_BASIS, true);
      }

      // (3) Assemble the BOUNDED, id-tagged strategy context.
      const context = buildStrategyContext({
        outlook,
        ledgerSnippets: perceived.ledgerSnippets,
        snapshot: perceived.snapshot,
      });

      // No groundable suggestion made it in -> abstain rather than call the model.
      // RECOVERABLE: the strategist cannot ground a suggestion, but assist may
      // still answer the broader question from the snapshot it retrieves itself.
      if (!context.hasCitableSource) {
        return abstainDraft(ABSTAIN_UNGROUNDED, true);
      }

      // (4) OPTIONAL provider call. A failed / errored call falls back to the
      // deterministic serialized outlook (it does NOT abstain). This keeps the
      // skill answerable with no live LLM in CI.
      const prompt = buildStrategizePrompt(context);
      let replyText: string;
      try {
        const response = await args.provider.generate({
          model: modelForTier(STRATEGIZE_CONTRACT.tier),
          system: prompt.system,
          messages: [{ role: 'user', content: prompt.user }],
          jsonMode: true,
          maxTokens: 1024,
        });
        replyText =
          response.errorCode || response.text.trim().length === 0
            ? deterministicReply(context)
            : response.text;
      } catch (_err) {
        replyText = deterministicReply(context);
      }

      // (5) Cite-or-strip: keep only in-context, live-cited suggestion sentences.
      const parsed = parseStrategizeReply(replyText);
      const contextIndex = indexStrategyCitations(context);
      const answer = await stripUncitedSuggestions({
        rawContent: parsed.content,
        declaredKeys: parsed.declaredKeys,
        contextIndex,
        resolveCitation,
      });

      // (6) No surviving cited suggestion -> abstain (the anti-fabrication guard).
      // RECOVERABLE: nothing survived cite-or-strip here, but the general aware
      // loop may still ground an answer from what it retrieves in-turn.
      if (answer.text.length === 0 || answer.citations.length === 0) {
        return abstainDraft(ABSTAIN_UNGROUNDED, true);
      }

      const citations: PhilV3Citation[] = answer.citations;
      return {
        text: answer.text,
        reasoningSummary: null,
        citations,
        assertedClaims: [STRATEGIC_SUGGESTION_CLAIM],
        draftAction: { citedCount: citations.length },
        taskActions: [],
        abstained: null,
      };
    },

    // No-op commit: `read_only` writes nothing. Carries the validated citations through.
    commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      return Promise.resolve({
        text: draft.text,
        citations: draft.citations,
        taskActions: [],
        draftAction: draft.draftAction ?? null,
      });
    },
  };
}
