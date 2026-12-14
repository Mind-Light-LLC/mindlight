/**
 * Phil build_card skill (Edge / Deno runtime).
 *
 * The "card developer": a `read_only` skill that turns a card-building request
 * ("create an intake form", "build a form to collect ...", "make a card for ...")
 * into one or more validated, bounded `PhilCard`s on `artifacts.cards`. It
 * replaces v2's hardcoded intakeForm / workBuilder / workflow CTA with one
 * extensible, generative structure.
 *
 * `match()` is the card-building predicate with a negative guard so a grant /
 * mission / strategic phrase does NOT capture (those route to their own skills,
 * registered earlier). Registered BEFORE `assist`, so a card request is captured
 * here and every OTHER general question still falls through to the reactive
 * `assist` fallback.
 *
 * `run()` orchestration (pure logic lives in `buildCard.io.ts` + `cardBuilder.ts`):
 *   1. Build a prompt + the `CARD_PROPOSAL_SCHEMA` and call `provider.generate`
 *      with `jsonMode: true` + `responseSchema` (Anthropic via the seam). A failed
 *      / errored / empty call falls back to a DETERMINISTIC structural intake-form
 *      proposal (a blank form asserts no fact, so it survives with no citation),
 *      keeping the skill answerable with no live LLM in CI.
 *   2. `parseCardProposals` parses the strict JSON into raw proposals.
 *   3. `buildCards` constructs + validates + bounds + cite-or-strips each card
 *      (factual-claim cards need >= 1 live citation; structural cards need none;
 *      counts / lengths bounded by CARD_CAPS; an invalid card is dropped).
 *   4. >= 1 surviving card -> a `completed` draft carrying `cards`; else abstain.
 *
 * read_only: `commit()` is a no-op; the skill writes NOTHING (no `assistantActions`,
 * no `phil_work_item`, no governance write gate touched). A card is a PROPOSAL the
 * UI renders; any embedded `actions` are governed LAM `TaskActionV1` executed
 * through the existing approval path, NOT by emitting the card. No money path. The
 * skill declares NO factual message claims (the per-card evidence discipline lives
 * in the card-builder), so the loop validator is a no-op for the message text.
 * Anthropic-only via the seam. No Gemini.
 *
 * Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No
 * em dashes.
 */

import type {
  PhilV3Card,
  Skill,
  SkillCommit,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import { modelForTier } from '../mod.ts';
import { buildCards } from '../cardBuilder.ts';
import {
  buildCardPrompt,
  CARD_PROPOSAL_SCHEMA,
  deterministicFormProposal,
  matchesBuildCardIntent,
  parseCardProposals,
} from './buildCard.io.ts';
import type { ResolveCitation } from '../validator.ts';
import { BUILD_CARD_CONTRACT } from './contracts.generated.ts';

/** Abstain copy. Makes no factual claim about the org; names no domain, URL, or email. */
const ABSTAIN_NO_CARD =
  'I could not build a usable card for that request. ' +
  'Try describing the form or card you want, for example the fields to collect.';

/** The completed-turn message: a short structural acknowledgment, not an org claim. */
const CARD_READY_TEXT = 'Here is what I built for that.';

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/** Options for the build_card skill: the optional live citation resolver for cite-or-strip. */
export interface CreateBuildCardSkillOptions {
  /**
   * Live citation resolver (the validator seam). When provided, a factual card's
   * citations must each resolve live to survive cite-or-strip. Without a
   * resolver, generated citations are unconfirmed and rejected.
   */
  resolveCitation?: ResolveCitation;
}

/** An abstain draft: zero cards, zero citations, zero asserted claims. */
function abstainDraft(reason: string): SkillDraft {
  return {
    text: reason,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    cards: [],
    abstained: { reason },
  };
}

import { generateReviewed } from './generationReview.ts';

/**
 * The build_card read-only skill, parameterized by an optional live citation
 * resolver. The body owns orchestration; all pure logic lives in `buildCard.io.ts`
 * and `cardBuilder.ts`.
 */
export function createBuildCardSkill(options: CreateBuildCardSkillOptions = {}): Skill {
  const resolveCitation: ResolveCitation = options.resolveCitation ?? (() => false);

  return {
    contract: BUILD_CARD_CONTRACT,

    // Card-building predicate with a negative guard. Pure, no I/O, no provider.
    // Registered BEFORE assist, so a card intent routes here and every other
    // general question falls through to assist; a grant / mission phrase is
    // excluded by the guard and routes to its own (earlier) skill.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesBuildCardIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const request = args.message.text;

      const prompt = buildCardPrompt(request);
      const context = { idPrefix: args.ctx.runId ?? args.message.sessionToken, resolveCitation };
      const reviewed = await generateReviewed<PhilV3Card[]>({
        provider: args.provider,
        request: {
          model: modelForTier(BUILD_CARD_CONTRACT.tier),
          system: prompt.system,
          messages: [{ role: 'user', content: prompt.user }],
          jsonMode: true,
          responseSchema: CARD_PROPOSAL_SCHEMA,
          maxTokens: 1024,
        },
        review: async (text) => {
          const proposals = parseCardProposals(text);
          if (proposals.length === 0) return { value: null, issues: ['card_json_missing'] };
          if (proposals.some((proposal) => proposal.kind?.trim().toLowerCase() === 'plan'))
            return { value: null, issues: ['card_plan_kind_is_reserved_for_verified_turn_plans'] };
          const cards = await buildCards(proposals, context);
          if (cards.some((card) => card.kind === 'plan'))
            return { value: null, issues: ['card_plan_kind_is_reserved_for_verified_turn_plans'] };
          const citationsResolved = await Promise.all(
            cards.flatMap((card) => card.citations ?? []).map(resolveCitation),
          );
          const unsupportedDefault = cards.some(
            (card) =>
              !card.citations?.length &&
              card.fields?.some(
                (field) => field.value !== undefined && field.value !== null && field.value !== '',
              ),
          );
          if (
            cards.length !== proposals.length ||
            unsupportedDefault ||
            citationsResolved.some((resolved) => !resolved)
          )
            return {
              value: null,
              issues: [
                'card_fields_or_citations_failed: use blank editable fields unless actual evidence supports a default',
              ],
            };
          return { value: cards, issues: [] };
        },
      });
      const useBlankFallback =
        reviewed.status === 'provider_error' || reviewed.issues.includes('card_json_missing');
      const cards =
        reviewed.value ??
        (useBlankFallback ? await buildCards([deterministicFormProposal(request)], context) : []);

      // (4) No surviving card -> abstain (never emit an empty / malformed card).
      if (cards.length === 0) {
        return {
          ...abstainDraft(ABSTAIN_NO_CARD),
          tokens: reviewed.tokens,
          modelId: reviewed.modelId,
        };
      }

      return {
        text: CARD_READY_TEXT,
        reasoningSummary: null,
        tokens: reviewed.tokens,
        modelId: reviewed.modelId,
        citations: [],
        assertedClaims: [],
        taskActions: [],
        draftAction: { cardCount: cards.length },
        cards,
        abstained: null,
      };
    },

    // No-op commit: `read_only` writes nothing. Carries the built cards through.
    commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      return Promise.resolve({
        text: draft.text,
        citations: draft.citations,
        taskActions: [],
        draftAction: draft.draftAction ?? null,
        cards: draft.cards ?? [],
      });
    },
  };
}
