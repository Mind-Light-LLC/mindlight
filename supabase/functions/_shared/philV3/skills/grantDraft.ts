/**
 * Phil grant_draft skill (Edge / Deno runtime).
 *
 * The first Phil WRITE skill and the proof of the governed, evidence-bound write
 * path. Given a nonprofit + an opportunity it drafts a grant application grounded
 * in the org's Mission Ledger, programs, outcomes, and knowledge chunks, then
 * (on `commit()`) writes the cited draft into the EXISTING
 * `public.nonprofit_grant_applications` row via the injected `GrantDraftPort`.
 *
 * The provider drafts per-section answers (`provider.generate`, whole-section, no
 * streaming this slice). A bounded cite-or-strip loop enforces that every factual
 * sentence cites a real source from the bounded source pack: each returned
 * citation is shape-checked (`isPhilV3Citation`) and resolved via
 * `port.resolveCitation`; surviving citations are kept and the sentences they
 * back stay, uncited sentences are stripped, and the section is re-prompted up to
 * `maxRepromptAttempts`. After exhaustion a section with some cited content is
 * KEPT (degraded); a section with zero cited content is DROPPED and noted; a
 * `dealbreaker` NOFO requirement that cannot be grounded ABSTAINS the whole draft
 * (no write). The write lands as a Phil-authored DRAFT (`phil_drafted_at = now()`,
 * `approved_*` NULL, status unchanged) so a later approval gate controls submission.
 *
 * Anthropic-only via the seam (slice 3): the skill calls `provider.generate` and
 * never names a model or vendor. `read_only` skills no-op `commit`; this is a
 * `draft`-class skill, so `commit()` performs the governed write. All I/O is
 * behind the injected port; the skill body is pure assembly. Consumes the spine
 * ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em dashes.
 */

import { modelForTier } from '../providers/routing.ts';
// prettier-ignore
import type { PhilV3Citation, Provider, Skill, SkillCommit, SkillDraft, SkillMessage, SkillRunArgs, SkillSession } from '../mod.ts';
// prettier-ignore
import { buildCitedAnswer, buildReasoningSummary, buildSectionPrompt, citationKey, citationToEvidenceRef, countWords, dealbreakerTexts, FINANCIAL_ABSTENTION_NOTE, FINANCIAL_MISSING_FACT_LABEL, FINANCIAL_REVIEW_NOTE, hasCitableSource, indexPackCitations, matchesGrantDraftIntent, normalizeInlineSections, packHasConfirmedFinancialSource, parseSectionReply, renderDraftText, requiresBooksBackedFinancials, resolveSections, SECTION_CONTENT_MAX, sectionIsDealbreaker, stripEmDash, type ApplicationRubricGrade, type GrantDraftAnswerValue, type GrantDraftEvidenceRef, type GrantDraftPort, type GrantDraftSourcePack, type GrantDraftWritePayload, type NofoQuestion, type PackEntry } from './grantDraft.io.ts';
import { assessLength, isBetterLength, lengthRepromptInstruction } from './draftLength.ts';
import { gradeApplicationAgainstRubric, type GradeSectionArgs } from './grantRubricGrader.ts';
import { GRANT_DRAFT_CONTRACT } from './contracts.generated.ts';
import { emitGrantDraftCards } from './grantDraft.card.ts';
// prettier-ignore
import { assembleGrantNarrative, buildGrantDraftBlocks, type GrantNarrativeSection } from './grantDraft.blocks.ts';

/**
 * The single declared factual claim: "this application's answers are grounded in
 * cited sources". The validator's declared-claims list is FROZEN metadata, so the
 * dynamic per-section NOFO ids cannot be declared statically; instead the skill
 * asserts this one claim whenever it emits >= 1 grounded, cited section, and the
 * validator enforces that >= 1 allowed-kind citation survives (mirroring the
 * grant_search single `grant_fit` claim pattern). Per-section evidence lives in
 * `cited_evidence[question_id]`, keyed by the real section id, on the write payload.
 */
const GRANT_DRAFT_CLAIM = 'grant_draft_grounded';

/** Default re-prompts after the initial generate (spec Q2: up to 3 generate calls). */
const DEFAULT_MAX_REPROMPT_ATTEMPTS = 2;

/** Bound on the tier-resolved model call so a long-form draft stays bounded. */
const SECTION_MAX_TOKENS = 1200;

/**
 * Abstain copy. Each string names its OWN cause and the next action, because a
 * user cannot act on an error that does not say what went wrong. Three distinct
 * conditions used to share one string, so "no grant is in context" was
 * indistinguishable from "this NOFO was never enriched" and sent people to fix a
 * thing that was not broken.
 */
const ABSTAIN_NO_OPPORTUNITY =
  'I do not have a grant opportunity in context. ' +
  'Open the grant you want me to draft, then ask again.';
const ABSTAIN_NO_QUESTIONS =
  'I cannot draft this application yet because its questions have not been parsed. ' +
  'Run grant enrichment on this opportunity first, then ask me to draft it.';
const ABSTAIN_EMPTY_LEDGER =
  'I cannot draft a grounded application yet because this organization has no mission ' +
  'profile, programs, or outcomes to cite. Add your mission and program details, then ask again.';
const ABSTAIN_ALL_SECTIONS_DRAFTED =
  'Every section of this application already has a draft, and I will not overwrite ' +
  'written work. Open the section you want reworked and ask me there.';
const ABSTAIN_DEALBREAKER_PREFIX = 'I stopped rather than fabricate a required answer. ';
const ABSTAIN_FINANCIAL_REVIEW = FINANCIAL_ABSTENTION_NOTE;

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/** Options the factory accepts. `maxRepromptAttempts` is bounded for tests. */
export interface CreateGrantDraftSkillOptions {
  maxRepromptAttempts?: number;
  /** Env reader seam for `modelForTier` (tests inject a fake). Defaults to Deno.env.get. */
  env?: (key: string) => string | undefined;
}

/** One section's resolved result: the kept text + the surviving cited-evidence refs. */
interface ResolvedSection {
  content: string;
  citations: PhilV3Citation[];
  evidence: GrantDraftEvidenceRef[];
  missingFactPlaceholders: string[];
}

/**
 * Run the bounded cite-or-strip loop for ONE section. Returns the resolved
 * section (possibly empty content when nothing could be grounded). Never throws;
 * a provider error is treated as "no answer this attempt". The pure prompt build,
 * reply parse, and cite-or-strip helpers live in `grantDraft.io.ts`; this function
 * is the only provider-calling step.
 */
async function draftSection(args: {
  provider: Provider;
  model: string;
  pack: GrantDraftSourcePack;
  packIndex: Map<string, PackEntry>;
  question: NofoQuestion;
  maxRepromptAttempts: number;
  resolveCitation: (citation: PhilV3Citation) => Promise<boolean>;
  /**
   * A revise of THIS section: the draft the person is reading plus what they
   * asked to change. The first generate starts from that draft under the
   * instruction; the cite-or-strip loop then treats the result exactly like a
   * fresh draft, so a revision can never carry an uncited claim.
   */
  revise?: GrantDraftRevise | null;
}): Promise<ResolvedSection> {
  const surviving = new Map<string, PackEntry>();
  const charLimit = args.question.charLimit ?? null;
  let priorText: string | null = args.revise?.priorText ?? null;
  let lengthNote: string | null = null;
  let reviseNote: string | null = args.revise?.instruction ?? null;
  let bestContent = '';
  let bestLength = assessLength('', args.question.wordLimit, charLimit);
  let bestMissing: string[] = [];
  let fallbackMissing: string[] = [];

  for (let attempt = 0; attempt <= args.maxRepromptAttempts; attempt += 1) {
    const prompt = buildSectionPrompt({
      pack: args.pack,
      question: args.question,
      priorText,
      lengthNote,
      reviseNote,
    });
    // The instruction applies to the first generate only. A re-prompt after it
    // is about citations or length, and is framed as such below.
    reviseNote = null;
    const response = await args.provider.generate({
      model: args.model,
      system: prompt.system,
      messages: [{ role: 'user', content: prompt.user }],
      maxTokens: SECTION_MAX_TOKENS,
      jsonMode: true,
    });

    // Provider error (slice 3 contract: never throws; empty text + errorCode).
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
      questionText: args.question.text,
    });
    if (built.missingFactPlaceholders.length > 0) fallbackMissing = built.missingFactPlaceholders;

    if (!built.usedFallback && built.content.length > 0 && surviving.size > 0) {
      const length = assessLength(built.content, args.question.wordLimit, charLimit);
      if (!built.uncited || bestContent.length === 0 || isBetterLength(length, bestLength)) {
        bestContent = built.content;
        bestLength = length;
        bestMissing = built.missingFactPlaceholders;
      }
      if (!built.uncited) {
        const note = lengthRepromptInstruction(length);
        if (!note) break;
        // Re-prompt for LENGTH, not for citations: this draft has none uncited.
        lengthNote = note;
        priorText = stripEmDash(built.content).slice(0, SECTION_CONTENT_MAX);
        continue;
      }
    }
    // Uncited claims outrank length: ground it first.
    lengthNote = null;
    priorText = stripEmDash(reply.content).slice(0, SECTION_CONTENT_MAX);
  }

  // Assemble surviving cited-evidence refs (de-duplicated by key).
  const citations = [...surviving.values()].map((entry) => entry.citation);
  const evidence: GrantDraftEvidenceRef[] = [...surviving.values()].map((entry) =>
    citationToEvidenceRef(entry.citation, entry.snippet),
  );
  return {
    content: bestContent,
    citations,
    evidence,
    missingFactPlaceholders: bestContent ? bestMissing : fallbackMissing,
  };
}

/**
 * An abstain draft: zero citations, zero asserted claims; the loop emits
 * `abstained`. Data/context misses (no opportunity, empty ledger, no questions)
 * are recoverable so the loop can hand back to assist instead of dead-ending.
 */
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

/** The committed draft payload the skill stages on `draftAction` for `commit()` to write. */
interface StagedDraft {
  payload: GrantDraftWritePayload;
  citedQuestionCount: number;
  rubricGrade?: ApplicationRubricGrade;
  missingFactPlaceholders?: Record<string, string[]>;
}

/**
 * The grant_draft write skill, parameterized by an injected port. The port owns
 * ALL I/O; this body is pure assembly + the provider call.
 */
export function createGrantDraftSkill(
  port: GrantDraftPort,
  options: CreateGrantDraftSkillOptions = {},
): Skill {
  const maxRepromptAttempts = Math.max(
    0,
    options.maxRepromptAttempts ?? DEFAULT_MAX_REPROMPT_ATTEMPTS,
  );
  const env = options.env;

  return {
    contract: GRANT_DRAFT_CONTRACT,

    // Specific draft-for-opportunity predicate; pure, no I/O, no provider.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesGrantDraftIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;
      const opportunityId = readOpportunityId(args);
      // (0) No anchor at all. Naming the real cause matters: this used to report a
      // parsing failure, which sent the user to re-run enrichment on a NOFO that
      // had parsed perfectly.
      if (!opportunityId) return abstainDraft(ABSTAIN_NO_OPPORTUNITY);

      const pack = await port.loadSourcePack(nonprofitId, opportunityId);

      // Sections the caller supplied explicitly (the writing surface naming the
      // deliverable the user has open). Normalized into `NofoQuestion` shape so
      // the drafting loop below is identical on both paths.
      const inlineSections = normalizeInlineSections(args.ctx.extra?.inlineSections);

      // (0b) CHAT-PATH PARITY with the editor path, and the reason this exists:
      // the editor supplies the workspace's real sections above, so its answer keys ARE
      // `grant_application_sections.id` and the draft writes through to the document.
      // The chat path supplies nothing, so it used to fall to the parsed NOFO questions,
      // whose ids join no section row. The workspace resolver switches to `draft_content`
      // the moment sections exist, so those answers were stranded on arrival: invisible
      // to Review, to the PDF export, and to the Answer Library. When this application
      // already has a workspace, draft against THAT, exactly as the editor does.
      const workspace =
        inlineSections.length === 0 && port.loadApplicationSections
          ? await port.loadApplicationSections(nonprofitId, opportunityId)
          : null;

      // (0c) A workspace that is fully written. Falling through to the parsed questions
      // here would re-strand the answer under ids that join nothing, so name the real
      // state instead. Reworking written text stays a per-section action in the editor,
      // which is also what keeps the through-write from overwriting anybody.
      if (workspace && workspace.all.length > 0 && workspace.empty.length === 0) {
        return abstainDraft(ABSTAIN_ALL_SECTIONS_DRAFTED);
      }

      // Whichever set the caller effectively named. Both are already `NofoQuestion`
      // shaped, so the drafting loop below is identical on every path.
      const supplied = inlineSections.length > 0 ? inlineSections : (workspace?.empty ?? []);

      // (1) Nothing to draft: no supplied section AND no parsed NOFO questions.
      // The parsed set is deliberately NOT required when a section was supplied:
      // it holds the clarifications meant for the program officer, a different
      // set that is legitimately empty on a valid opportunity.
      if (supplied.length === 0 && pack.opportunity.questions.length === 0) {
        return abstainDraft(ABSTAIN_NO_QUESTIONS);
      }

      // (2) Nothing to cite: the org has no Ledger / program / outcome / chunk source.
      // A HARD gate on BOTH paths. An explicit section does not license fabrication;
      // refusing to invent an organization's record is the point of this skill.
      if (!hasCitableSource(pack)) return abstainDraft(ABSTAIN_EMPTY_LEDGER);

      const requested = readRequestedSections(args);
      const revise = readRevise(args);
      const sections = resolveSections(pack, requested, supplied, readSectionFocus(args));
      if (sections.length === 0) return abstainDraft(ABSTAIN_NO_QUESTIONS);

      const model = modelForTier(GRANT_DRAFT_CONTRACT.tier, env ?? defaultEnv);
      const packIndex = indexPackCitations(pack);
      const dealbreakers = dealbreakerTexts(pack.opportunity.hiddenRequirements);

      // Layer 2 voice facet (read-only; null when no profile, or the port omits the
      // seam). NON-citable: it shapes wording only and never satisfies a citation.
      const voice = port.loadVoiceProfile ? await port.loadVoiceProfile(nonprofitId) : null;

      const questionAnswers: Record<string, GrantDraftAnswerValue> = {};
      const citedEvidence: Record<string, GrantDraftEvidenceRef[]> = {};
      const allCitations: PhilV3Citation[] = [];
      const groundedSections: string[] = [];
      const dropped: string[] = [];
      const financialReviewSections: string[] = [];
      const missingFactPlaceholders: Record<string, string[]> = {};
      const gradeInputs: GradeSectionArgs[] = [];
      const hasConfirmedFinancialSource = packHasConfirmedFinancialSource(pack);
      const criteria = pack.applicationContext?.scoringCriteria ?? pack.opportunity.scoringCriteria;
      // The narrative the reader gets, in drafting order. Collected alongside the
      // write payload rather than derived from it afterwards, because the payload
      // is keyed by section id and carries no heading, and reconstructing headings
      // from ids is how a document ends up labelled `sec_4f2a`.
      const narrative: GrantNarrativeSection[] = [];

      for (const question of sections) {
        const needsBooksBacked = requiresBooksBackedFinancials(question);
        // Attach the NON-citable structure and wording guidance for THIS section.
        // `packIndex` is built from the UNCHANGED citable arrays, so guidance never
        // becomes an indexable (citable) source; it only shapes the section prompt.
        const guidedPack: GrantDraftSourcePack = { ...pack, guidance: { voice } };
        const resolved = await draftSection({
          provider: args.provider,
          model,
          pack: guidedPack,
          packIndex,
          question,
          maxRepromptAttempts,
          resolveCitation: (citation) => port.resolveCitation(citation),
          revise: revise && revise.sectionId === question.id ? revise : null,
        });
        if (resolved.missingFactPlaceholders.length > 0) {
          missingFactPlaceholders[question.id] = resolved.missingFactPlaceholders;
        }

        const citedPack: GrantDraftSourcePack = {
          ...pack,
          ledger: pack.ledger.filter((l) =>
            resolved.citations.some((c) => citationKey(c) === citationKey(l.citation)),
          ),
          chunks: pack.chunks.filter((ch) =>
            resolved.citations.some((c) => c.kind === 'chunk' && c.chunkId === ch.chunkId),
          ),
        };
        if (
          needsBooksBacked &&
          (!hasConfirmedFinancialSource || !packHasConfirmedFinancialSource(citedPack))
        ) {
          financialReviewSections.push(question.id);
          missingFactPlaceholders[question.id] = [FINANCIAL_MISSING_FACT_LABEL];
          if (sectionIsDealbreaker(question, dealbreakers)) {
            return abstainDraft(
              `${ABSTAIN_DEALBREAKER_PREFIX}Add missing Mission Ledger or financial records for "${question.id}". ${FINANCIAL_ABSTENTION_NOTE}`,
            );
          }
          dropped.push(question.id);
          continue;
        }

        const grounded = resolved.content.length > 0 && resolved.citations.length > 0;
        if (grounded) {
          const content = stripEmDash(resolved.content);
          questionAnswers[question.id] = {
            content,
            word_count: countWords(resolved.content),
            ai_assisted: true,
            last_saved: new Date().toISOString(),
          };
          citedEvidence[question.id] = resolved.evidence;
          groundedSections.push(question.id);
          allCitations.push(...resolved.citations);
          // The section name when the NOFO gave one, else the question itself. The
          // id is the last resort: it is a key, not a heading a human asked for.
          narrative.push({
            heading: question.section?.trim() || question.text.trim() || question.id,
            content,
          });
          // prettier-ignore
          gradeInputs.push({ sectionId: question.id, content, wordLimit: question.wordLimit, charLimit: question.charLimit ?? null, citations: resolved.citations, missingFactPlaceholders: resolved.missingFactPlaceholders, inlineCitationsStripped: true });
          continue;
        }

        // Ungrounded section. A dealbreaker-gated section abstains the whole draft.
        if (sectionIsDealbreaker(question, dealbreakers)) {
          return abstainDraft(
            ABSTAIN_DEALBREAKER_PREFIX +
              `Question "${question.id}" is a required item and I have no cited source to ground it. ` +
              'Add the missing program or outcome detail to your Mission Ledger, then ask me to draft again.',
          );
        }
        dropped.push(question.id);
      }

      // Nothing survived grounding across all sections: abstain rather than write nothing.
      if (groundedSections.length === 0) {
        return abstainDraft(
          financialReviewSections.length > 0 ? ABSTAIN_FINANCIAL_REVIEW : ABSTAIN_EMPTY_LEDGER,
        );
      }

      // One asserted claim: "the application is grounded in cited sources". The
      // validator enforces >= 1 surviving allowed-kind citation; per-section
      // evidence is keyed by the real section id on the write payload.
      const assertedClaims = [GRANT_DRAFT_CLAIM];
      const rubricGrade = gradeApplicationAgainstRubric({
        sections: gradeInputs,
        scoringCriteria: criteria,
      });

      const payload: GrantDraftWritePayload = {
        nonprofitId,
        opportunityId,
        questionAnswers,
        citedEvidence,
        philDraftedAt: new Date().toISOString(),
      };
      const staged: StagedDraft = {
        payload,
        citedQuestionCount: groundedSections.length,
        rubricGrade,
        ...(Object.keys(missingFactPlaceholders).length > 0 ? { missingFactPlaceholders } : {}),
      };

      const reasoningSummary = buildReasoningSummary(
        groundedSections.length,
        dropped,
        financialReviewSections,
        rubricGrade,
      );

      // The answers themselves, at full length, in a document surface. Until this
      // block existed the composed application reached the chat turn nowhere at
      // all: `text` is one structural sentence and the answers went straight onto
      // the write payload, so the person who asked for the draft had to leave the
      // conversation to read it. The write path below is unchanged.
      const blocks = buildGrantDraftBlocks({
        sections: narrative,
        citations: allCitations,
      });

      // A cited draft card for the renderer. Dropped cards stay `[]`; the write
      // still commits below. Card actions are read-only navigate, never Apply.
      const cards = await emitGrantDraftCards({
        opportunityId,
        citedQuestionCount: groundedSections.length,
        droppedCount: dropped.length,
        body: assembleGrantNarrative(narrative),
        citations: allCitations,
        idPrefix: args.ctx.runId ?? args.message.sessionToken,
        resolveCitation: (citation) => port.resolveCitation(citation),
      });

      return {
        text: renderDraftText(groundedSections.length, dropped.length, financialReviewSections),
        reasoningSummary,
        citations: allCitations,
        assertedClaims,
        taskActions: [],
        draftAction: stagedToDraftAction(staged),
        blocks,
        cards,
        abstained: null,
      };
    },

    // Governed write: upsert the draft row + write EXACTLY ONE audit row via the port.
    async commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      const staged = draftActionToStaged(draft.draftAction);
      if (staged) {
        await port.writeDraft(staged.payload);
      }
      return {
        text: draft.text,
        citations: draft.citations,
        taskActions: draft.taskActions ?? [],
        draftAction: draft.draftAction ?? null,
        blocks: draft.blocks ?? [],
        cards: draft.cards ?? [],
      };
    },
  };
}

/** Default env reader (Deno.env.get) used when the factory is given no env seam. */
const defaultEnv = (key: string): string | undefined => Deno.env.get(key);

/** Read the opportunity id from the resolved turn context (ingress resolves it). */
function readOpportunityId(args: SkillRunArgs): string | null {
  const fromExtra = args.ctx.extra?.opportunityId;
  if (typeof fromExtra === 'string' && fromExtra.trim().length > 0) return fromExtra.trim();
  return null;
}

/** A revise request as ingress forwards it on `ctx.extra.revise` (already bounded there). */
interface GrantDraftRevise {
  sectionId: string;
  priorText: string;
  instruction: string;
}

/**
 * Read the revise request from the resolved turn context, if any. Ingress has
 * already trimmed and bounded the three fields and dropped a partial request;
 * this only re-checks the shape so a hand-built context cannot half-apply.
 */
function readRevise(args: SkillRunArgs): GrantDraftRevise | null {
  const raw = args.ctx.extra?.revise;
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as { sectionId?: unknown; priorText?: unknown; instruction?: unknown };
  const sectionId = typeof rec.sectionId === 'string' ? rec.sectionId.trim() : '';
  const priorText = typeof rec.priorText === 'string' ? rec.priorText.trim() : '';
  const instruction = typeof rec.instruction === 'string' ? rec.instruction.trim() : '';
  if (!sectionId || !priorText || !instruction) return null;
  return { sectionId, priorText: priorText.slice(0, SECTION_CONTENT_MAX), instruction };
}

/** Read the requested-sections subset from the resolved turn context, if any. */
function readRequestedSections(args: SkillRunArgs): string[] | undefined {
  const raw = args.ctx.extra?.requestedSections;
  if (!Array.isArray(raw)) return undefined;
  const ids = raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  return ids.length > 0 ? ids : undefined;
}

function readSectionFocus(args: SkillRunArgs) {
  const extra = args.ctx.extra;
  const raw = typeof extra?.sectionFocusId === 'string' ? extra.sectionFocusId.trim() : '';
  return {
    ...(raw ? { sectionFocusId: raw } : {}),
    ...(extra?.oneSectionAtATime === true ? { oneSectionAtATime: true } : {}),
  };
}

/** Encode the staged draft onto the bounded `draftAction` mirror for the envelope + commit. */
function stagedToDraftAction(staged: StagedDraft): Record<string, unknown> {
  return {
    kind: 'grant_draft',
    opportunityId: staged.payload.opportunityId,
    citedQuestionCount: staged.citedQuestionCount,
    payload: staged.payload as unknown as Record<string, unknown>,
    ...(staged.rubricGrade ? { rubricGrade: staged.rubricGrade } : {}),
    ...(staged.missingFactPlaceholders
      ? { missingFactPlaceholders: staged.missingFactPlaceholders }
      : {}),
  };
}

/** Decode the staged draft back from `draftAction` for `commit()`. Returns null when absent. */
function draftActionToStaged(
  draftAction: Record<string, unknown> | null | undefined,
): StagedDraft | null {
  if (!draftAction || draftAction.kind !== 'grant_draft') return null;
  const payload = draftAction.payload;
  if (typeof payload !== 'object' || payload === null) return null;
  const count =
    typeof draftAction.citedQuestionCount === 'number' ? draftAction.citedQuestionCount : 0;
  return { payload: payload as unknown as GrantDraftWritePayload, citedQuestionCount: count };
}
