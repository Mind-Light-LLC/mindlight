/**
 * Phil campaign_draft skill (Edge / Deno runtime).
 *
 * A READ-ONLY skill that drafts a fundraising campaign as a native `PhilCard`,
 * grounded in the org's perceived world model (mission / pillars / programs /
 * outcomes / knowledge chunks) plus the campaign row's own framing fields. It
 * mirrors `grant_draft`'s draft discipline (cite-or-strip, abstain over fabricate)
 * and `build_card`'s card emission (one validated, bounded card on
 * `artifacts.cards`), but it WRITES NOTHING: no money path, no publish, no
 * campaign-status change, no DB write in the chat turn. The injected
 * `CampaignDraftPort` has NO `writeDraft` method, so a write is structurally
 * impossible.
 *
 * `match()` is the campaign-draft predicate with a negative guard so a grant /
 * funding-opportunity phrasing does NOT capture (that routes to grant_draft, which
 * is registered earlier). Registered AFTER the grant / mission / strategize skills
 * and BEFORE build_card + assist, so a campaign-draft intent is captured here, a
 * card intent still reaches build_card, and every other general question still
 * falls through to the reactive assist fallback.
 *
 * `run()` orchestration (pure logic lives in `campaignDraft.io.ts` + `cardBuilder.ts`):
 *   1. Read `campaignId` from `ctx.extra`; abstain if absent (no provider call).
 *   2. `port.loadSourcePack` the campaign framing + ledger / program / outcome /
 *      chunk grounding; abstain when no citable source grounds an org claim.
 *   3. Build the campaign prompt and call `provider.generate` once (Anthropic via
 *      the seam, `jsonMode: true`, `modelForTier`). A failed / errored / thrown
 *      call falls back to `deterministicCampaignDraft` (grounded in the framing +
 *      in-pack citable snippets, so it survives cite-or-strip with real citations),
 *      NOT abstain. Abstain is reserved for no-grounding.
 *   4. Parse + sentence-level cite-or-strip the narrative so the summary is built
 *      from surviving cited sentences only; assemble the `CardProposal` with the
 *      narrative in `summary` (the factual gate keys off `summary`).
 *   5. `buildCards` constructs + validates + bounds + LIVE cite-or-strips the card
 *      with the injected `resolveCitation`; a card with zero surviving live
 *      citations is DROPPED. No surviving card -> abstain.
 *   6. Otherwise return a `SkillDraft` carrying `cards: [card]`, asserting the one
 *      `campaign_draft_grounded` claim with the surviving citations.
 *
 * read_only: `commit()` is a no-op; it writes NOTHING and carries the card through
 * (the `build_card` pattern). The card asserts a factual claim (non-empty
 * `summary`), so the loop validator enforces >= 1 surviving allowed-kind citation;
 * a campaign card with no live citation is BLOCKED, never emitted as a fabricated
 * `completed`. Anthropic-only via the seam. No Gemini.
 *
 * Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No
 * em dashes.
 */

import { modelForTier } from '../mod.ts';
import type {
  PhilV3Card,
  PhilV3Citation,
  Skill,
  SkillCommit,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import { buildCards } from '../cardBuilder.ts';
import type { ResolveCitation } from '../validator.ts';
import { CAMPAIGN_DRAFT_CONTRACT } from './contracts.generated.ts';
import {
  buildCampaignCard,
  buildCampaignDraftBlocks,
  buildCampaignPrompt,
  buildCitedNarrative,
  deterministicCampaignDraft,
  hasCitableSource,
  indexCampaignCitations,
  lastAssistantTurnText,
  matchesCampaignDraftIntent,
  parseCampaignReply,
  type CampaignDraftPort,
  type CampaignDraftSourcePack,
} from './campaignDraft.io.ts';
import { applyDraftHygiene, extractExplicitDates, hygieneActionFields } from './draftHygiene.ts';

/**
 * The single declared factual claim: "this campaign draft is grounded in cited
 * sources". The skill asserts this one claim whenever a grounded, cited campaign
 * card survives, and the validator enforces that >= 1 allowed-kind citation
 * survives, mirroring the grant_draft single-claim pattern.
 */
const CAMPAIGN_DRAFT_CLAIM = 'campaign_draft_grounded';

/** Bound on the tier-resolved model call so a long-form draft stays bounded. */
const CAMPAIGN_MAX_TOKENS = 1200;

/** Abstain copy. Makes no factual claim about the org; names no domain, URL, or email. */
const ABSTAIN_NO_CAMPAIGN =
  'I cannot draft a campaign yet because no campaign is selected. ' +
  'Open or create a campaign first, then ask me to draft it.';
const ABSTAIN_EMPTY_LEDGER =
  'I cannot draft a grounded campaign yet because this organization has no mission ' +
  'profile, programs, or outcomes to cite. Add your mission and program details, then ask again.';
const ABSTAIN_UNGROUNDED =
  'I could not ground a campaign draft in your data. ' +
  'Add the relevant programs, outcomes, or mission details so I can cite them, then ask again.';

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/** Options the factory accepts: the optional live citation resolver + the env seam. */
export interface CreateCampaignDraftSkillOptions {
  /**
   * Live citation resolver (the validator seam). When provided, a campaign card's
   * citations must each resolve live to survive cite-or-strip. Defaults to the
   * injected port's `resolveCitation` (the loaded pack proves liveness).
   */
  resolveCitation?: ResolveCitation;
  /** Env reader seam for `modelForTier` (tests inject a fake). Defaults to Deno.env.get. */
  env?: (key: string) => string | undefined;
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

/** Default env reader (Deno.env.get) used when the factory is given no env seam. */
const defaultEnv = (key: string): string | undefined => Deno.env.get(key);

/** Read the campaign id from the resolved turn context (ingress resolves it). */
function readCampaignId(args: SkillRunArgs): string | null {
  const fromExtra = args.ctx.extra?.campaignId;
  if (typeof fromExtra === 'string' && fromExtra.trim().length > 0) return fromExtra.trim();
  return null;
}

/** Read the optional style hint from the resolved turn context. */
function readStyle(args: SkillRunArgs): string | undefined {
  const raw = args.ctx.extra?.campaignStyle;
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : undefined;
}

/**
 * The single provider-calling step: build the prompt, call `provider.generate`
 * once, and fall back to the deterministic draft on a provider error / empty text
 * / thrown call (NOT abstain). Returns the raw reply text the skill parses. The
 * pure prompt build + deterministic fallback live in `campaignDraft.io.ts`.
 */
async function generateCampaignReply(args: {
  provider: SkillRunArgs['provider'];
  model: string;
  pack: CampaignDraftSourcePack;
  style?: string;
}): Promise<string> {
  const prompt = buildCampaignPrompt({
    pack: args.pack,
    style: args.style,
    voice: args.pack.voice ?? null,
  });
  try {
    const response = await args.provider.generate({
      model: args.model,
      system: prompt.system,
      messages: [{ role: 'user', content: prompt.user }],
      maxTokens: CAMPAIGN_MAX_TOKENS,
      jsonMode: true,
    });
    return response.errorCode || response.text.trim().length === 0
      ? deterministicCampaignDraft(args.pack)
      : response.text;
  } catch (_err) {
    return deterministicCampaignDraft(args.pack);
  }
}

/**
 * The campaign_draft read-only skill, parameterized by an injected port. The port
 * owns ALL I/O (and has NO write method); this body is pure assembly + the one
 * provider call.
 */
export function createCampaignDraftSkill(
  port: CampaignDraftPort,
  options: CreateCampaignDraftSkillOptions = {},
): Skill {
  const env = options.env;
  // Default resolver: the port's in-pack membership check (the loaded pack proves
  // liveness). The deps layer can inject a stricter live resolver.
  const resolveCitation: ResolveCitation =
    options.resolveCitation ?? ((citation: PhilV3Citation) => port.resolveCitation(citation));

  return {
    contract: CAMPAIGN_DRAFT_CONTRACT,

    // Specific campaign-draft predicate with a negative guard; pure, no I/O, no
    // provider. A grant / funding-opportunity phrasing stands down here and routes
    // to grant_draft (registered earlier). The previous assistant turn resolves
    // anaphora ("draft one" after a campaign reply).
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesCampaignDraftIntent(message.text, lastAssistantTurnText(message.history));
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;

      // (1) No campaign selected: abstain BEFORE any provider call.
      const campaignId = readCampaignId(args);
      if (!campaignId) return abstainDraft(ABSTAIN_NO_CAMPAIGN);

      const pack = await port.loadSourcePack(nonprofitId, campaignId);

      // (2) Nothing to cite: the org has no Ledger / program / outcome / chunk
      // source. The campaign framing alone is never a basis for org-impact claims.
      if (!hasCitableSource(pack)) return abstainDraft(ABSTAIN_EMPTY_LEDGER);

      // (3) Provider call (Anthropic via the seam). A failed / errored / thrown
      // call falls back to the deterministic draft (NOT abstain).
      const model = modelForTier(CAMPAIGN_DRAFT_CONTRACT.tier, env ?? defaultEnv);
      const replyText = await generateCampaignReply({
        provider: args.provider,
        model,
        pack,
        style: readStyle(args),
      });

      // (4) Parse + sentence-level cite-or-strip so the summary is built from
      // surviving cited narrative sentences only (mirrors assist's first gate).
      const parsed = parseCampaignReply(replyText);
      const packIndex = indexCampaignCitations(pack);
      const cited = await buildCitedNarrative({
        rawNarrative: parsed.narrative,
        declaredKeys: parsed.citationKeys,
        packIndex,
        resolveCitation,
      });

      // (4b) Hygiene on the cited narrative: this is a POLISHED card surface, so
      // sentences carrying an unresolved bracket placeholder or an explicit date
      // no pack snippet backs are STRIPPED and counted (the same posture the
      // amount surface already has), never shipped looking finished.
      const packDates = extractExplicitDates(
        [
          ...[...indexCampaignCitations(pack).values()].map((entry) => entry.snippet),
          pack.campaign.description ?? '',
          pack.campaign.impactStatement ?? '',
        ].join('\n'),
      );
      const hygiene = applyDraftHygiene({
        text: cited.narrative,
        requireSignoff: false,
        identity: { orgName: null },
        groundedDates: packDates,
        unfillable: 'strip',
      });
      const narrative = hygiene.text;
      // A narrative the strip emptied has nothing grounded left to say.
      if (narrative.length === 0) return abstainDraft(ABSTAIN_UNGROUNDED);

      // (5) Assemble the card and run it through buildCards (the second, in-pack
      // liveness gate). The card asserts a factual claim (non-empty summary), so a
      // card with zero surviving live citations is DROPPED.
      const proposal = buildCampaignCard({
        title: parsed.title,
        narrative,
        ask: parsed.ask,
        ctas: parsed.ctas,
        citations: cited.citations,
        campaignId,
      });
      const cards: PhilV3Card[] = await buildCards([proposal], {
        idPrefix: args.ctx.runId ?? args.message.sessionToken,
        resolveCitation,
      });

      // (6) No surviving card -> abstain (the anti-fabrication guard).
      if (cards.length === 0) return abstainDraft(ABSTAIN_UNGROUNDED);

      const card = cards[0];
      const citations: PhilV3Citation[] = card.citations ?? [];
      // The narrative itself, at full length, in a document surface. It is built
      // from the CITED narrative and the card's surviving citations, so the
      // document can never carry a sentence cite-or-strip removed from the card.
      const blocks = buildCampaignDraftBlocks({
        narrative,
        ask: parsed.ask,
        ctas: parsed.ctas,
        citations,
      });
      return {
        text: renderCampaignText(parsed.title),
        reasoningSummary: null,
        citations,
        assertedClaims: [CAMPAIGN_DRAFT_CLAIM],
        taskActions: [],
        draftAction: {
          kind: 'campaign_draft',
          campaignId,
          cardCount: cards.length,
          ...hygieneActionFields(hygiene),
        },
        blocks,
        cards,
        abstained: null,
      };
    },

    // No-op commit: `read_only` writes nothing. Carries the built card through.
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

/** User-visible completed-turn copy. Names no domain, URL, or email; no em dash. */
function renderCampaignText(title: string): string {
  const named = title.trim().length > 0 ? ` "${title.trim()}"` : '';
  return `I drafted a fundraising campaign${named} from your data. Review it before you publish.`;
}
