/**
 * Phil recipe skill factory (Edge / Deno runtime).
 *
 * Turns a validated `PhilSkillRecipe` (pure data) into a standard Phil `Skill`.
 * ONE factory serves both the built-in wave (static recipes in
 * `recipeCatalog.ts`) and org-built skills (recipes stored in
 * `phil_org_skills`), so a custom skill runs the SAME
 * route -> gather -> draft -> verify -> deliver spine as a hand-written one
 * and can never bypass the evidence gate.
 *
 * run() orchestration (pure logic lives in `recipe.io.ts`):
 *   1. `port.loadPack` restricted to the recipe's declared source classes.
 *   2. `requiresGrounding` recipes abstain (recoverable) on an empty pack;
 *      letter-shaped recipes proceed and simply assert no factual claim.
 *   3. One `provider.generate` call (jsonMode, tier-resolved model). A failed /
 *      errored / thrown call falls back to `deterministicRecipeReply`, NOT
 *      abstain (the fallback survives cite-or-strip on its own real citations).
 *   4. `buildCitedImpact` cite-or-strips the impact surface ONLY; the body's
 *      non-factual prose survives. Dropped sentences are COUNTED and surfaced
 *      on `draftAction.strippedImpactSentences` (the honesty counter the trace
 *      renders as "removed N sentences I could not back with your data").
 *   5. `assembleRecipeDocument` splices surviving impact at the body's
 *      `[IMPACT]` token and the draft asserts `recipe_impact_grounded` ONLY
 *      when >= 1 impact sentence survived.
 *   6. `applyDraftHygiene` (draftHygiene.ts) fills org/sender placeholders from
 *      the real org identity, strips leaked outline headings and ungrounded
 *      explicit dates, and completes or flags a letter's sign-off; anything
 *      left for the human is delivered VISIBLY incomplete (a completion note in
 *      the text plus `draftAction.incomplete`), never as a clean-looking draft.
 *
 * read_only by construction: the injected `RecipeGroundingPort` has no write
 * method, and `commit()` is a carry-through no-op. Consumes the spine only via
 * sibling modules. No cross-runtime import. No `any`. No em dashes.
 */

import { modelForTier } from '../mod.ts';
import type {
  PhilV3Citation,
  Skill,
  SkillCommit,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import {
  assembleRecipeDocument,
  buildCitedImpact,
  buildRecipePrompt,
  deterministicRecipeReply,
  indexRecipePack,
  isLetterShapedRecipe,
  matchesRecipeIntent,
  packHasCitableSource,
  parseRecipeReply,
  recipeContract,
  RECIPE_IMPACT_CLAIM,
  serializeRecipePack,
  stripLeadingSlashToken,
  type PhilSkillRecipe,
  type RecipeGroundingPack,
  type RecipeGroundingPort,
} from './recipe.io.ts';
import {
  applyDraftHygiene,
  draftCompletionNote,
  extractExplicitDates,
  hygieneActionFields,
} from './draftHygiene.ts';
import { generateProgressReportDocument } from './progressReportDocument.ts';

/** Bound on the tier-resolved model call so a long-form document stays bounded. */
const RECIPE_MAX_TOKENS = 1400;

/** Options the factory accepts: the env seam for `modelForTier` (tests inject a fake). */
export interface CreateRecipeSkillOptions {
  env?: (key: string) => string | undefined;
}

/** Default env reader used when the factory is given no env seam. */
const defaultEnv = (key: string): string | undefined => Deno.env.get(key);

/** An abstain draft: zero citations, zero asserted claims. */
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

/**
 * The single provider-calling step: one bounded generate; any provider error /
 * empty reply degrades to the deterministic structural reply (NOT abstain).
 */
async function generateRecipeReply(args: {
  provider: SkillRunArgs['provider'];
  model: string;
  recipe: PhilSkillRecipe;
  request: string;
  pack: RecipeGroundingPack;
}): Promise<string> {
  const prompt = buildRecipePrompt({
    recipe: args.recipe,
    request: args.request,
    pack: args.pack,
  });
  try {
    const response = await args.provider.generate({
      model: args.model,
      system: prompt.system,
      messages: [{ role: 'user', content: prompt.user }],
      maxTokens: RECIPE_MAX_TOKENS,
      jsonMode: true,
    });
    return response.errorCode || response.text.trim().length === 0
      ? deterministicRecipeReply(args.recipe, args.pack)
      : response.text;
  } catch (_err) {
    return deterministicRecipeReply(args.recipe, args.pack);
  }
}

/** Who a workspace's letters are addressed to. A donors letter goes to supporters. */
function letterAudience(workspace: string): string {
  return workspace === 'donors' ? 'supporters' : workspace;
}

/**
 * Build a Phil `Skill` from a validated recipe. The recipe IS the contract; the
 * only runtime is this shared body, so every recipe (built-in or org-built)
 * inherits the identical evidence discipline.
 */
export function createRecipeSkill(
  recipe: PhilSkillRecipe,
  port: RecipeGroundingPort,
  options: CreateRecipeSkillOptions = {},
): Skill {
  const contract = recipeContract(recipe);
  const env = options.env ?? defaultEnv;

  return {
    contract,

    // Slash token routes deterministically to exactly this slug; keyword route
    // requires a drafting verb plus a SPECIFIC context phrase and stands down
    // on the guard vocabulary. Pure, no I/O, no provider.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesRecipeIntent(recipe, message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      // (1) Gather: the pack restricted to the recipe's declared source classes.
      const pack = await port.loadPack(args.message.nonprofitId, recipe.sources);

      // (2) Report-shaped recipes need evidence to exist at all; letter-shaped
      // recipes can still deliver a useful document that asserts no org fact.
      if (recipe.requiresGrounding && !packHasCitableSource(pack)) {
        return abstainDraft(
          `I cannot produce ${recipe.title.toLowerCase()} yet because there is no ` +
            'cited data in your workspace to ground it. Add your mission, programs, ' +
            'or outcomes, then ask again.',
          true,
        );
      }

      // (3) Draft: one bounded provider call; provider failure degrades to the
      // deterministic structural reply, never a fabricated document.
      const model = modelForTier(contract.tier, env);
      const request = stripLeadingSlashToken(args.message.text);
      if (recipe.slug === 'progress-report') {
        const report = await generateProgressReportDocument({
          provider: args.provider,
          model,
          request,
          pack,
          resolveCitation: (citation: PhilV3Citation) => port.resolveCitation(citation),
        });
        if (!report.document) {
          const reason =
            report.status === 'provider_error'
              ? 'The drafting or citation-review service was unavailable.'
              : 'At least one required report section could not be fully supported by its cited source.';
          return abstainDraft(
            `I could not produce a citation-safe grant progress report. ${reason} ` +
              'Review the program and outcome records, then try again.',
            true,
          );
        }
        return {
          text: report.document,
          reasoningSummary: null,
          citations: report.citations,
          assertedClaims: [RECIPE_IMPACT_CLAIM],
          taskActions: [],
          draftAction: {
            kind: 'recipe_output',
            slug: recipe.slug,
            origin: recipe.origin,
            title: recipe.title,
            groundedSentences: report.claims.length,
            strippedImpactSentences: 0,
            citationReview: 'passed',
            generationAttempts: report.attempts,
            citationClaims: report.claims,
          },
          abstained: null,
        };
      }
      const replyText = await generateRecipeReply({
        provider: args.provider,
        model,
        recipe,
        request,
        pack,
      });

      // (4) Verify: cite-or-strip the impact surface only, counting drops.
      const parsed = parseRecipeReply(replyText);
      const impact = await buildCitedImpact({
        rawImpact: parsed.impact,
        declaredKeys: parsed.citationKeys,
        packIndex: indexRecipePack(pack),
        resolveCitation: (citation: PhilV3Citation) => port.resolveCitation(citation),
      });

      // (5) Deliver: splice surviving impact into the body. A reply with no
      // usable body at all (malformed JSON twice over) abstains rather than
      // emitting an empty message.
      const document = assembleRecipeDocument({ body: parsed.body, impact: impact.sentences });
      if (document.length === 0) {
        return abstainDraft(
          `I could not produce ${recipe.title.toLowerCase()} this time. Please try again.`,
          true,
        );
      }

      // (6) Hygiene: fill org/sender placeholders from the REAL org identity,
      // strip leaked outline headings and ungrounded explicit dates, and
      // complete (or flag) a letter's sign-off. A draft with anything left for
      // the human is delivered VISIBLY incomplete, never as a clean letter.
      const identity = port.loadOrgIdentity
        ? await port.loadOrgIdentity(args.message.nonprofitId)
        : { orgName: null };
      const letter = isLetterShapedRecipe(recipe);
      const hygiene = applyDraftHygiene({
        text: document,
        requireSignoff: letter,
        identity,
        outline: letter ? recipe.outline : [],
        groundedDates: extractExplicitDates(serializeRecipePack(pack)),
        unfillable: 'annotate',
      });
      const note = hygiene.clean ? '' : `\n\n${draftCompletionNote(hygiene)}`;
      const delivered = `${hygiene.text}${note}`.trim();
      if (delivered.length === 0) {
        return abstainDraft(
          `I could not produce ${recipe.title.toLowerCase()} this time. Please try again.`,
          true,
        );
      }

      const grounded = impact.citations.length > 0;
      return {
        text: delivered,
        reasoningSummary: null,
        citations: impact.citations,
        assertedClaims: grounded ? [RECIPE_IMPACT_CLAIM] : [],
        taskActions: [],
        draftAction: {
          kind: 'recipe_output',
          slug: recipe.slug,
          origin: recipe.origin,
          title: parsed.title.length > 0 ? parsed.title : recipe.title,
          groundedSentences: impact.sentences.length,
          strippedImpactSentences: impact.strippedCount,
          ...hygieneActionFields(hygiene),
          // Who a letter is to and whose it is, for the artifact eval gate's
          // identity check. The sender is the REAL org record, never model text;
          // null when the org has no name, which the gate then holds back.
          ...(letter
            ? { sender: identity.orgName ?? null, audience: letterAudience(recipe.workspace) }
            : {}),
        },
        abstained: null,
      };
    },

    // No-op commit: `read_only` writes nothing. Carries the document through.
    commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      return Promise.resolve({
        text: draft.text,
        citations: draft.citations,
        taskActions: [],
        draftAction: draft.draftAction ?? null,
        blocks: draft.blocks,
      });
    },
  };
}
