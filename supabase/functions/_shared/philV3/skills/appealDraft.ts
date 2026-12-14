/**
 * Phil appeal_draft skill (Edge / Deno runtime).
 *
 * A `read_only`, strong-tier, GENERATIVE skill that composes a warm general
 * fundraising appeal grounded in the org's cited mission / pillars / outcomes. It
 * reads NO donor PII and NO giving totals in this wave; it composes, it never sends.
 *
 * Cite-or-strip: the provider is instructed to make only org claims backed by a
 * provided source and to declare the source keys it used; the skill then keeps only
 * citations whose key resolved, and if NOTHING grounded survives it abstains rather
 * than emit an unsupported org claim. Empty grounding, a provider error, or an empty
 * completion each abstain cleanly (never a fabricated draft).
 *
 * The composed appeal is STAGED on `draftAction` (a draft the human reviews and
 * sends); `commit()` is a no-op that carries the citations through. No nonprofit row
 * is written. All I/O is behind the injected `AppealDraftPort` (grounding) and the
 * provider. Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No
 * `any`. No em dashes. Copy uses "giving / support / gift", never "money".
 */

import { modelForTier } from '../providers/routing.ts';
import { APPEAL_DRAFT_CONTRACT } from './contracts.generated.ts';
import { emitAppealDraftCards } from './appealDraft.card.ts';
import { buildAppealDraftBlocks } from './appealDraft.blocks.ts';
import type {
  Skill,
  SkillCommit,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import {
  APPEAL_EMPTY_TEXT,
  APPEAL_MAX_TOKENS,
  APPEAL_PROVIDER_FAILED_TEXT,
  APPEAL_UNGROUNDED_TEXT,
  applyCiteOrStrip,
  buildAppealPrompt,
  matchesAppealDraftIntent,
  parseAppealReply,
  type AppealDraftResult,
} from './appealDraft.io.ts';
import {
  AppealDraftPortError,
  type AppealDraftPort,
  type AppealGrounding,
} from './appealDraft.port.ts';
import {
  applyDraftHygiene,
  draftCompletionNote,
  extractExplicitDates,
  hygieneActionFields,
} from './draftHygiene.ts';

/** The single factual claim this skill makes: cited claims about the org. */
const APPEAL_ORG_CLAIM = 'org_appeal';

/** Options: an env seam for `modelForTier` (tests inject a fake). */
export interface CreateAppealDraftSkillOptions {
  env?: (key: string) => string | undefined;
}

/** Default env reader (Deno.env.get) used when the factory is given no env seam. */
const defaultEnv = (key: string): string | undefined => Deno.env.get(key);

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/** An abstain draft: zero citations, zero asserted claims; the loop emits `abstained`. */
function abstainDraft(reason: string, recoverable = true): SkillDraft {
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
 * The appeal_draft strong-tier generative skill, parameterized by an injected port.
 * The port owns the grounding read; the body is prompt assembly + the single provider
 * call + cite-or-strip.
 */
export function createAppealDraftSkill(
  port: AppealDraftPort,
  options: CreateAppealDraftSkillOptions = {},
): Skill {
  const env = options.env ?? defaultEnv;
  return {
    contract: APPEAL_DRAFT_CONTRACT,

    // Specific fundraising-appeal predicate; stands down on letter / email. Pure.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesAppealDraftIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;

      let grounding: AppealGrounding;
      try {
        grounding = await port.loadAppealGrounding({ nonprofitId });
      } catch (err) {
        if (err instanceof AppealDraftPortError) return abstainDraft(APPEAL_PROVIDER_FAILED_TEXT);
        throw err;
      }

      // (1) Nothing to cite: abstain rather than compose an ungrounded appeal.
      if (grounding.sources.length === 0) return abstainDraft(APPEAL_EMPTY_TEXT);

      // (2) One provider call at the strong tier. A provider error or empty completion
      // abstains cleanly (never a timeout converted into a fabricated draft).
      const prompt = buildAppealPrompt(grounding);
      const response = await args.provider.generate({
        model: modelForTier(APPEAL_DRAFT_CONTRACT.tier, env),
        system: prompt.system,
        messages: [{ role: 'user', content: prompt.user }],
        maxTokens: APPEAL_MAX_TOKENS,
        jsonMode: true,
      });
      if (response.errorCode || response.text.trim().length === 0) {
        return abstainDraft(APPEAL_PROVIDER_FAILED_TEXT);
      }

      // (3) Cite-or-strip: keep only grounded org claims. An ungrounded draft abstains.
      const reply = parseAppealReply(response.text);
      const result: AppealDraftResult = applyCiteOrStrip(reply, grounding);
      if (result.citations.length === 0 || result.body.length === 0) {
        return abstainDraft(APPEAL_UNGROUNDED_TEXT);
      }

      // (4) Hygiene: this is a LETTER staged for human review. Fill org/sender
      // placeholders from the real org name, strip explicit dates no grounding
      // snippet carries, and complete (or flag) the sign-off. Anything still
      // unresolved ships VISIBLY (a completion note + draftAction.incomplete),
      // never as a clean-looking draft.
      const hygiene = applyDraftHygiene({
        text: result.body,
        requireSignoff: true,
        identity: { orgName: grounding.orgName },
        groundedDates: extractExplicitDates(grounding.sources.map((s) => s.snippet).join('\n')),
        unfillable: 'annotate',
      });
      const note = hygiene.clean ? '' : `\n\n${draftCompletionNote(hygiene)}`;
      const body = `${hygiene.text}${note}`.trim();
      if (body.length === 0) return abstainDraft(APPEAL_UNGROUNDED_TEXT);

      // The letter itself, at full length, in a document surface. The card below
      // is the summary and the doors; it no longer carries the body.
      const blocks = buildAppealDraftBlocks({
        body,
        citations: result.citations,
      });

      const cards = await emitAppealDraftCards({
        body,
        citations: result.citations,
        idPrefix: args.ctx.runId ?? args.message.sessionToken,
        resolveCitation: (citation) =>
          Promise.resolve(
            result.citations.some(
              (kept) =>
                kept.kind === citation.kind && JSON.stringify(kept) === JSON.stringify(citation),
            ),
          ),
      });

      return {
        text: body,
        reasoningSummary: null,
        citations: result.citations,
        assertedClaims: [APPEAL_ORG_CLAIM],
        taskActions: [],
        // Stage the appeal as a draft the human reviews and sends; writing nothing.
        draftAction: { kind: 'appeal_draft', body, ...hygieneActionFields(hygiene) },
        blocks,
        cards,
        abstained: null,
        tokens: response.usage
          ? {
              prompt: response.usage.promptTokens,
              completion: response.usage.completionTokens,
              total: response.usage.totalTokens,
            }
          : null,
        modelId: response.modelId ?? null,
      };
    },

    // No-op commit: `read_only` writes nothing. Carries the validated citations through.
    commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      return Promise.resolve({
        text: draft.text,
        citations: draft.citations,
        taskActions: [],
        draftAction: draft.draftAction ?? null,
        blocks: draft.blocks ?? [],
        cards: draft.cards ?? [],
      });
    },
  };
}
