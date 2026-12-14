/**
 * Phil loi_draft skill (Edge / Deno runtime).
 *
 * The payoff of grant discovery. From a discovered grant `opportunityId` OR a
 * matched `foundationId` (resolved from the turn ctx) plus the org context, it
 * drafts a cited, structured, 1-2 page Letter of Inquiry: fit-with-funder, the
 * community need, the program summary, the request, and org credibility/capacity.
 *
 * Modeled on `grant_draft` (structure, port injection, per-section provider call,
 * cite-or-strip, honest abstain) with ONE deliberate difference: it WRITES NOTHING
 * and SENDS NOTHING. An LOI goes to the funder, not through the org's own comms,
 * so this is `read_only`: the skill returns the cited letter as text for the human
 * to review, edit, copy, and send themselves. There is no write payload, no
 * `draftAction`, and no send path by construction, which is the strongest possible
 * guarantee that a model loop never emits a nonprofit-facing side effect here.
 *
 * The provider drafts each fixed LOI section (`provider.generate`, whole-section).
 * A bounded cite-or-strip loop (REUSED verbatim from grant_draft via
 * `buildCitedAnswer`) keeps ONLY sentences whose inline `[kind:id]` marker resolves
 * to a live pack row through the injected `resolveCitation`; uncited sentences are
 * stripped and the section is re-prompted up to `maxRepromptAttempts`. A section
 * that grounds nothing is DROPPED; if NO section grounds, the whole draft ABSTAINS
 * (recoverable) rather than emit ungrounded prose. Deterministic where grant_draft
 * is: same pack + same scripted replies produce the same letter.
 *
 * Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em dashes.
 */

import { modelForTier } from '../providers/routing.ts';
import type {
  PhilV3Citation,
  Provider,
  Skill,
  SkillCommit,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import {
  buildCitedAnswer,
  parseSectionReply,
  SECTION_CONTENT_MAX,
  stripEmDash,
  type PackEntry,
} from './grantDraft.io.ts';
import {
  assembleLoiLetter,
  buildLoiGuidanceFacets,
  buildLoiReasoningSummary,
  buildLoiSectionPrompt,
  indexLoiPackCitations,
  loiHasCitableSource,
  LOI_SECTION_MAX_TOKENS,
  LOI_SECTIONS,
  matchesLoiIntent,
  renderLoiText,
  type LoiDraftSourcePack,
  type LoiResolvedSection,
  type LoiSectionKey,
  type LoiSectionSpec,
} from './loiDraft.io.ts';
import type { LoiDraftPort, LoiFunderRef } from './loiDraft.port.ts';
import { LOI_DRAFT_CONTRACT } from './contracts.generated.ts';
import { emitLoiDraftCards } from './loiDraft.card.ts';
import { buildLoiDraftBlocks } from './loiDraft.blocks.ts';

/**
 * The single declared factual claim: "this LOI's specifics are grounded in cited
 * sources". Asserted whenever the skill emits >= 1 grounded, cited section; the
 * validator then enforces that >= 1 allowed-kind citation survives (mirroring the
 * grant_draft single-claim pattern).
 */
const LOI_DRAFT_CLAIM = 'loi_grounded';

/** Default re-prompts after the initial generate (matches grant_draft's bound). */
const DEFAULT_MAX_REPROMPT_ATTEMPTS = 1;

/** Abstain copy. Names the missing anchor / Ledger area; no domain, URL, or email. */
const ABSTAIN_NO_FUNDER =
  'I cannot draft a Letter of Inquiry without a specific grant or funder to write to. ' +
  'Open a grant opportunity or a matched funder, then ask me to generate the LOI.';
const ABSTAIN_EMPTY_LEDGER =
  'I cannot draft a grounded Letter of Inquiry yet because this organization has no mission ' +
  'profile, programs, or outcomes to cite. Add your mission and program details, then ask again.';

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/** Options the factory accepts. `maxRepromptAttempts` is bounded for tests. */
export interface CreateLoiDraftSkillOptions {
  maxRepromptAttempts?: number;
  /** Env reader seam for `modelForTier` (tests inject a fake). Defaults to Deno.env.get. */
  env?: (key: string) => string | undefined;
}

/** Default env reader (Deno.env.get) used when the factory is given no env seam. */
const defaultEnv = (key: string): string | undefined => Deno.env.get(key);

/**
 * Run the bounded cite-or-strip loop for ONE LOI section. Returns the resolved
 * section (empty content when nothing grounded). Never throws; a provider error is
 * treated as "no answer this attempt". The only provider-calling step.
 */
async function draftLoiSection(args: {
  provider: Provider;
  model: string;
  pack: LoiDraftSourcePack;
  packIndex: Map<string, PackEntry>;
  section: LoiSectionSpec;
  maxRepromptAttempts: number;
  resolveCitation: (citation: PhilV3Citation) => Promise<boolean>;
}): Promise<LoiResolvedSection> {
  const surviving = new Map<string, PackEntry>();
  let priorText: string | null = null;
  let bestContent = '';

  for (let attempt = 0; attempt <= args.maxRepromptAttempts; attempt += 1) {
    const prompt = buildLoiSectionPrompt({ pack: args.pack, section: args.section, priorText });
    const response = await args.provider.generate({
      model: args.model,
      system: prompt.system,
      messages: [{ role: 'user', content: prompt.user }],
      maxTokens: LOI_SECTION_MAX_TOKENS,
      jsonMode: true,
    });

    if (response.errorCode || response.text.trim().length === 0) {
      priorText = priorText ?? '';
      continue;
    }

    const reply = parseSectionReply(response.text);
    const built = await buildCitedAnswer({
      rawContent: reply.content,
      declaredKeys: reply.citationKeys,
      packIndex: args.packIndex,
      surviving,
      resolveCitation: args.resolveCitation,
    });
    if (built.content.length > bestContent.length) bestContent = built.content;

    if (!built.uncited && built.content.length > 0) {
      bestContent = built.content;
      break;
    }
    priorText = stripEmDash(reply.content).slice(0, SECTION_CONTENT_MAX);
  }

  const citations = [...surviving.values()].map((entry) => entry.citation);
  return {
    key: args.section.key,
    heading: args.section.heading,
    content: bestContent,
    citations,
  };
}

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
 * The loi_draft read-only skill, parameterized by an injected port. The port owns
 * ALL I/O; this body is pure assembly + the provider call. Returns the cited letter
 * as text; it never writes a nonprofit row and never stages a send.
 */
export function createLoiDraftSkill(
  port: LoiDraftPort,
  options: CreateLoiDraftSkillOptions = {},
): Skill {
  const maxRepromptAttempts = Math.max(
    0,
    options.maxRepromptAttempts ?? DEFAULT_MAX_REPROMPT_ATTEMPTS,
  );
  const env = options.env;

  return {
    contract: LOI_DRAFT_CONTRACT,

    // Specific LOI-intent predicate; pure, no I/O, no provider.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesLoiIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;
      const funderRef = readFunderRef(args);
      if (!funderRef) return abstainDraft(ABSTAIN_NO_FUNDER);

      const pack = await port.loadSourcePack(nonprofitId, funderRef);

      // (1) Nothing to write to: the funder anchor did not resolve to a live row.
      if (!pack.funder) return abstainDraft(ABSTAIN_NO_FUNDER);
      // (2) Nothing to cite: the org has no Ledger / program / outcome / chunk source.
      if (!loiHasCitableSource(pack)) return abstainDraft(ABSTAIN_EMPTY_LEDGER);

      const model = modelForTier(LOI_DRAFT_CONTRACT.tier, env ?? defaultEnv);
      const packIndex = indexLoiPackCitations(pack);
      const voice = port.loadVoiceProfile ? await port.loadVoiceProfile(nonprofitId) : null;

      const grounded: LoiResolvedSection[] = [];
      const groundedKeys: LoiSectionKey[] = [];
      const dropped: LoiSectionKey[] = [];
      const allCitations: PhilV3Citation[] = [];

      for (const section of LOI_SECTIONS) {
        // Attach the NON-citable structure + wording guidance for THIS section. The
        // packIndex is built from the UNCHANGED citable facets, so guidance never
        // becomes an indexable (citable) source.
        const guidedPack: LoiDraftSourcePack = {
          ...pack,
          guidance: buildLoiGuidanceFacets(voice),
        };
        const resolved = await draftLoiSection({
          provider: args.provider,
          model,
          pack: guidedPack,
          packIndex,
          section,
          maxRepromptAttempts,
          resolveCitation: (citation) => port.resolveCitation(citation),
        });

        if (resolved.content.trim().length > 0 && resolved.citations.length > 0) {
          grounded.push({ ...resolved, content: stripEmDash(resolved.content) });
          groundedKeys.push(section.key);
          allCitations.push(...resolved.citations);
        } else {
          dropped.push(section.key);
        }
      }

      // Nothing grounded across all sections: abstain rather than emit ungrounded prose.
      if (grounded.length === 0) return abstainDraft(ABSTAIN_EMPTY_LEDGER);

      const letter = assembleLoiLetter({
        organizationName: readOrganizationName(args),
        funderLabel: pack.funder.label,
        sections: grounded,
      });

      // The letter itself, at full length, in a document surface with a header,
      // a download name, and the citations riding the thing being read. The card
      // below is the summary and the doors; it never carries the letter.
      const blocks = buildLoiDraftBlocks({ letter, citations: allCitations });

      // A cited draft card for the renderer. Dropped cards stay `[]`; the letter
      // still returns. Card actions are read-only navigate, never send.
      const cards = await emitLoiDraftCards({
        opportunityId: 'opportunityId' in funderRef ? funderRef.opportunityId : undefined,
        foundationId: 'foundationId' in funderRef ? funderRef.foundationId : undefined,
        funderLabel: pack.funder.label,
        groundedCount: grounded.length,
        droppedCount: dropped.length,
        body: letter,
        citations: allCitations,
        idPrefix: args.ctx.runId ?? args.message.sessionToken,
        resolveCitation: (citation) => port.resolveCitation(citation),
      });

      // `text` is the clean, self-framed letter (the UI renders it directly in an
      // editable field). The "this is a draft, review and send it yourself" honesty
      // note plus the grounding summary ride on `reasoningSummary`.
      return {
        text: letter,
        reasoningSummary: `${renderLoiText(grounded.length, dropped.length)} ${buildLoiReasoningSummary(
          groundedKeys,
          dropped,
        )}`,
        citations: allCitations,
        assertedClaims: [LOI_DRAFT_CLAIM],
        taskActions: [],
        draftAction: null,
        blocks,
        cards,
        abstained: null,
      };
    },

    // read_only: no write, no send. commit() returns the draft untouched.
    commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      return Promise.resolve({
        text: draft.text,
        citations: draft.citations,
        taskActions: draft.taskActions ?? [],
        draftAction: draft.draftAction ?? null,
        blocks: draft.blocks ?? [],
        cards: draft.cards ?? [],
      });
    },
  };
}

/** Read the funder anchor from the resolved turn ctx (ingress resolves it). Opportunity wins. */
function readFunderRef(args: SkillRunArgs): LoiFunderRef | null {
  const opp = args.ctx.extra?.opportunityId;
  if (typeof opp === 'string' && opp.trim().length > 0) return { opportunityId: opp.trim() };
  const foundation = args.ctx.extra?.foundationId;
  if (typeof foundation === 'string' && foundation.trim().length > 0) {
    return { foundationId: foundation.trim() };
  }
  return null;
}

/** Read the org display name from the turn ctx (framing only; never a citeable claim). */
function readOrganizationName(args: SkillRunArgs): string {
  const name = args.ctx.extra?.organizationName;
  return typeof name === 'string' ? name.trim() : '';
}
