// prettier-ignore
import type { ApplicationRubricGrade, GrantDraftEvidenceRef, GrantDraftGuidanceFacets, GrantDraftSourcePack, HiddenRequirement, NofoQuestion, PackEntry, ScoringCriterion } from './grantDraft.types.ts';
/**
 * Phil grant_draft skill typed io + pure helpers (Edge / Deno runtime).
 *
 * The first Phil WRITE skill's type surface and side-effect-free helpers. Per the
 * distillation `<skill>.io.ts` pattern this module is pure: no I/O, no provider,
 * no DB, no `any`. It declares:
 *   - the draft input `GrantDraftInput`,
 *   - the bounded, id-tagged source pack `GrantDraftSourcePack` (each entry
 *     carrying its resolvable `PhilV3Citation`),
 *   - the per-section model io (`GrantDraftSectionRequest` / `...Result`),
 *   - the `GrantDraftPort` interface (the injectable seam: load sources, resolve
 *     a citation, write the draft + audit),
 *   - the write payload `GrantDraftWritePayload` (the EXACT columns the upsert
 *     touches; status / approval columns are deliberately absent),
 *   - the source-pack caps (the single edit point), and
 *   - the parse / guard / assembly helpers the skill body and tests share (intent
 *     match, em-dash strip, sentence split, payload assembly, the source-pack
 *     serialization, the per-section prompt build, the reply parse, and the pure
 *     cite-or-strip step). The provider-calling section loop stays in `grantDraft.ts`;
 *     everything here is side-effect-free (no provider, no DB).
 *
 * The write payload omits `status`, `approved_by_user`, and `approved_at` by
 * construction so the port can never move the grant status (which would fire
 * `trigger_grant_status_change` and touch money). That invariant is a TYPE
 * invariant here, not just a runtime check.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import { isPhilV3Citation, pipelineRefId, type PhilV3Citation } from '../citation.ts';
import { isStateQuestion } from './writeIntentGuards.io.ts';
import { composeSystemPrompt, PHIL_IDENTITY } from '../identity.ts';
import { fenceUntrusted, PROVENANCE_DIRECTIVE } from '../provenance.ts';
import { foldForKeyword } from './keywordFold.ts';
import { namesReportArtifact } from './reportArtifact.ts';
import { renderGrantVoiceDirective } from './grantDraft.voice.ts';
import { SECTION_CONTENT_MAX } from './grantDraftPlaceholders.ts';
import { formatCriteriaForPrompt } from './grantRubricGrader.ts';
import {
  buildFinancialSectionDirective,
  FINANCIAL_ABSTENTION_NOTE,
  FINANCIAL_MISSING_FACT_LABEL,
  FINANCIAL_MISSING_FACT_PLACEHOLDER,
  FINANCIAL_REVIEW_NOTE,
  packHasConfirmedFinancialSource,
  requiresBooksBackedFinancials,
} from './grantDraftFinancialGuard.io.ts';

export type * from './grantDraft.types.ts';
// prettier-ignore
export { buildCitedAnswer, countWords, EM_DASH, markerToKey, SECTION_CONTENT_MAX, stripEmDash } from './grantDraftPlaceholders.ts';
export { formatCriteriaForPrompt } from './grantRubricGrader.ts';
export {
  buildFinancialSectionDirective,
  FINANCIAL_ABSTENTION_NOTE,
  FINANCIAL_MISSING_FACT_LABEL,
  FINANCIAL_MISSING_FACT_PLACEHOLDER,
  FINANCIAL_REVIEW_NOTE,
  packHasConfirmedFinancialSource,
  requiresBooksBackedFinancials,
};

// ─── Source-pack caps (the single edit point) ───────────────────────────────

/** Per-source-class caps keep the prompt token assembly bounded (spec Q3). */
export const SOURCE_PACK_CAPS = {
  programs: 8,
  outcomes: 12,
  chunks: 12,
  sector: 6,
  pastAnswers: 6,
  snippetMax: 480,
} as const;

/** Cap on explicitly supplied sections per turn (mirrors the ingress bound). */
export const INLINE_SECTIONS_MAX = 8;

/**
 * Normalize explicitly supplied sections into the SAME `NofoQuestion` shape the
 * drafting loop already consumes, so `packWithGuidance` / `draftSection` need no
 * change. Trims, drops entries missing an id or text, and keeps at most
 * `INLINE_SECTIONS_MAX`. Returns [] for absent or unusable input so the caller
 * falls back to the parsed-question path rather than drafting nothing.
 *
 * `wordLimit` / `requirements` stay null: the caller does not supply them, and
 * inventing a limit would silently shape an answer the funder never bounded.
 */
export function normalizeInlineSections(raw: unknown): NofoQuestion[] {
  if (!Array.isArray(raw)) return [];
  const out: NofoQuestion[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as {
      id?: unknown;
      text?: unknown;
      section?: unknown;
      wordLimit?: unknown;
      charLimit?: unknown;
    };
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    const text = typeof rec.text === 'string' ? rec.text.trim().slice(0, SECTION_CONTENT_MAX) : '';
    const label = typeof rec.section === 'string' ? rec.section.trim() : '';
    const wordLimit =
      typeof rec.wordLimit === 'number' && rec.wordLimit > 0 ? Math.floor(rec.wordLimit) : null;
    const charLimit =
      typeof rec.charLimit === 'number' && rec.charLimit > 0 ? Math.floor(rec.charLimit) : null;
    if (id && text) {
      out.push({
        id,
        text,
        section: label || null,
        type: null,
        wordLimit,
        charLimit,
        requirements: null,
      });
    }
    if (out.length >= INLINE_SECTIONS_MAX) break;
  }
  return out;
}

// ─── Source pack (id-tagged, resolvable) ────────────────────────────────────

// ─── Pure helpers (shared by the skill body and the tests) ──────────────────

/**
 * Grant-draft DRAFTING-VERB phrases the routing predicate recognizes. VERBS ONLY:
 * `application`/`proposal` were removed here because they are NOUNS that also live
 * in GRANT_CONTEXT_KEYWORDS below, so their presence in both lists let an everyday
 * "volunteer application" or "membership proposal" self-satisfy BOTH gates and get
 * stolen by the grant-writing write-skill (which then abstains, wasting a route).
 * A real grant draft still matches: "draft a proposal", "write our application"
 * pair a verb here with the noun in the context list.
 */
export const GRANT_DRAFT_INTENT_KEYWORDS: readonly string[] =
  'draft,write,fill out,fill in,answer,narrative'.split(',');

/**
 * Weak construction verbs. These are ordinary ways to ask for grant application content
 * ("build a form for grant applications"), which otherwise matched no skill at all and
 * fell through to `assist`.
 *
 * They are deliberately NOT in the list above, because they only count alongside an
 * EXPLICIT grant noun. 'application' and 'proposal' are generic: 'build our membership
 * application' and 'help me with our volunteer application form' are everyday form
 * requests, and an earlier fix (see the regression test of the same name) already had to
 * stop grant_draft stealing them and then abstaining. Requiring 'grant' / 'nofo' / 'rfp'
 * keeps that fix intact while still catching a real grant request.
 */
const GRANT_DRAFT_WEAK_VERBS: readonly string[] = ['build', 'create'];

/** The unambiguous grant nouns a weak construction verb must co-occur with. */
const EXPLICIT_GRANT_CONTEXT: readonly string[] = ['grant', 'nofo', 'rfp', 'solicitation'];

/** A grant-context phrase that must co-occur with a drafting verb for a draft intent. */
const GRANT_CONTEXT_KEYWORDS: readonly string[] =
  'grant,nofo,rfp,application,proposal,funding,funder,opportunit'.split(',');

/**
 * Non-grant artifacts (dashboards, custom UI views, participant/client/volunteer
 * intake or signup forms, in-workspace surface module edits, and program creation
 * commands) belong to `build_surface`, `build_card`, `surface_edit`, and
 * `program_intake`. Because `grant_draft` registers at index 1, it must stand
 * down when a prompt mentions a grant award or grant target while commanding one
 * of those non-grant artifacts.
 */
const NON_GRANT_ARTIFACT_STANDDOWN_RE =
  /\b(?:dashboard|at a glance|custom ui|ui screen|(?:intake|sign[- ]?up|registration|enrollment|referral|waiver)\s+(?:form|card)|(?:to|on|in)\s+this\s+program\b|(?:create|start|set\s*up|setup|spin\s*up|launch)\b[^.?!;\n]{0,80}\bprograms?\b)/i;

/**
 * The `match()` intent predicate: true only when the message asks to DRAFT/WRITE
 * in a GRANT context. Requiring both a drafting verb and a grant-context word
 * keeps grant_draft from stealing a plain grant-search ("find grants") intent, and
 * the report guard keeps it from stealing a report the recipes own.
 * Pure; no I/O.
 */
export function matchesGrantDraftIntent(text: string): boolean {
  if (namesReportArtifact(text)) return false;
  if (NON_GRANT_ARTIFACT_STANDDOWN_RE.test(text)) return false;
  // A question about state is not a command to draft. Without this, "How many
  // grant applications are in draft right now?" matched the draft verb inside
  // "draft", entered the DRAFTING skill, and tried to compose a narrative for a
  // counting question. Same standdown grantSubmit, grantOutcome and missionEdit
  // already use; grant_draft sits at registration index 1, ahead of every read
  // skill, so it captures first.
  if (isStateQuestion(text)) return false;
  const folded = foldForKeyword(text);
  if (GRANT_DRAFT_INTENT_KEYWORDS.some((kw) => folded.includes(kw))) {
    return GRANT_CONTEXT_KEYWORDS.some((kw) => folded.includes(kw));
  }
  // A weak construction verb needs an explicit grant noun, never a generic
  // 'application' / 'proposal' (which are everyday non-grant forms).
  if (GRANT_DRAFT_WEAK_VERBS.some((kw) => folded.includes(kw))) {
    return EXPLICIT_GRANT_CONTEXT.some((kw) => folded.includes(kw));
  }
  return false;
}

/** Bound a snippet to the pack snippet cap without an ellipsis character. */
export function boundSnippet(value: string): string {
  const trimmed = value.trim();
  return trimmed.length > SOURCE_PACK_CAPS.snippetMax
    ? trimmed.slice(0, SOURCE_PACK_CAPS.snippetMax)
    : trimmed;
}

export {
  joinSentenceSegments,
  splitSentences,
  splitSentenceSegments,
} from './sentenceSegments.io.ts';
export type { SentenceSegment } from './sentenceSegments.io.ts';

/**
 * Map a surviving `PhilV3Citation` to the `cited_evidence` ref shape, pulling the
 * snippet from the matching pack entry. `confidence` is a fixed in-pack value
 * (the pack already proves liveness; there is no model-confidence signal here).
 */
export function citationToEvidenceRef(
  citation: PhilV3Citation,
  snippet: string,
): GrantDraftEvidenceRef {
  return {
    kind: citation.kind,
    ref_id: citationRefId(citation),
    snippet: boundSnippet(snippet),
    confidence: 1,
  };
}

const SPECIAL_ID_MAP = Object.fromEntries(
  'ledger:rowId,chunk:chunkId,sector:chunkId,user:messageId,financial:transactionId,transaction:transactionId,web:sourceId,past_answer:entryId,team:memberId,grant_allocation:allocationId'
    .split(',')
    .map((p) => p.split(':')),
) as Record<string, string>;
const KIND_PREFIXED_IDS = new Set(
  'program,outcome,opportunity,foundation,donation,event,campaign,nonprofit,assertion,grant'.split(
    ',',
  ),
);

/** The row id a citation addresses, by kind. Used as the `cited_evidence.ref_id`. */
export function citationRefId(citation: PhilV3Citation): string {
  const prop =
    SPECIAL_ID_MAP[citation.kind] ??
    (KIND_PREFIXED_IDS.has(citation.kind) ? `${citation.kind}Id` : null);
  return prop
    ? String((citation as unknown as Record<string, unknown>)[prop] ?? '')
    : pipelineRefId(citation);
}

/** Stable string key for a citation, for de-duping a section's surviving citations. */
export function citationKey(citation: PhilV3Citation): string {
  return citation.kind === 'opportunity'
    ? `opportunity:${citation.opportunityId}:${citation.field ?? ''}`
    : `${citation.kind}:${citationRefId(citation)}`;
}

// ─── Source-pack + section helpers (pure; shared by the skill body and tests) ─

/**
 * True when the pack has at least one citable Ledger / program / outcome / chunk
 * source. Sector sources are deliberately EXCLUDED (like `guidance`): global
 * sector guidance never makes an org with no own sources draftable.
 */
export function isDealbreaker(req: HiddenRequirement): boolean {
  return (req.severity ?? '').trim().toLowerCase() === 'dealbreaker';
}

/** The set of `dealbreaker` requirement texts, lower-cased, for section gating. */
export function dealbreakerTexts(hiddenRequirements: HiddenRequirement[]): string[] {
  return hiddenRequirements
    .filter(isDealbreaker)
    .map((r) => r.requirement.trim().toLowerCase())
    .filter(Boolean);
}

/** True when a `dealbreaker` requirement overlaps the question text / section / id. */
export function sectionIsDealbreaker(question: NofoQuestion, dealbreakers: string[]): boolean {
  if (dealbreakers.length === 0) return false;
  const haystack = `${question.text} ${question.section ?? ''}`.toLowerCase();
  return dealbreakers.some((d) => haystack.includes(d) || d.includes(question.id.toLowerCase()));
}

/** Select target questions, supporting `sectionFocusId` and `oneSectionAtATime`. */
export function selectTargetQuestions(args: {
  questions: NofoQuestion[];
  requestedSections?: string[];
  sectionFocusId?: string | null;
  oneSectionAtATime?: boolean;
}): NofoQuestion[] {
  const focus = args.sectionFocusId?.trim();
  if (focus) {
    const low = focus.toLowerCase();
    const hit =
      args.questions.find((q) => q.id === focus) ??
      args.questions.find((q) => (q.section ?? '').trim().toLowerCase() === low);
    return hit ? [hit] : [];
  }
  const wanted = args.requestedSections?.length ? new Set(args.requestedSections) : null;
  const filtered = wanted ? args.questions.filter((q) => wanted.has(q.id)) : args.questions;
  return args.oneSectionAtATime && filtered.length > 1 ? [filtered[0]] : filtered;
}

/** Resolve which sections to draft (explicit inline sections win over parsed NOFO questions). */
export function resolveSections(
  pack: GrantDraftSourcePack,
  requested: string[] | undefined,
  explicit?: NofoQuestion[],
  focus?: { sectionFocusId?: string | null; oneSectionAtATime?: boolean },
): NofoQuestion[] {
  return selectTargetQuestions({
    questions: explicit?.length ? explicit : pack.opportunity.questions,
    requestedSections: explicit?.length ? undefined : requested,
    sectionFocusId: focus?.sectionFocusId,
    oneSectionAtATime: focus?.oneSectionAtATime,
  });
}

export function hasCitableSource(pack: GrantDraftSourcePack): boolean {
  return [pack.ledger, pack.programs, pack.outcomes, pack.chunks, pack.pastAnswers ?? []].some(
    (list) => list.length > 0,
  );
}

function formatLedgerLine(l: GrantDraftSourcePack['ledger'][number]): string {
  const tag = l.domain ? `[${l.domain}] ` : '';
  const c = l.citation;
  if (c.kind === 'ledger') return `[ledger:${c.table}:${c.rowId}] ${tag}${l.snippet}`;
  return c.kind === 'past_answer'
    ? `[past_answer:${c.entryId}] ${tag}${l.snippet}`
    : `[chunk:${c.chunkId}] ${tag}${l.snippet}`;
}

/**
 * Serialize the bounded source pack as a compact, id-tagged list the model can
 * cite from. The model is told it may ONLY cite ids that appear here, which is
 * exactly what `resolveCitation` then verifies. No raw dump: snippets are bounded
 * upstream by `loadSourcePack`.
 */
export function serializeSourcePack(pack: GrantDraftSourcePack): string {
  return [
    ...pack.ledger.map(formatLedgerLine),
    ...pack.programs.map((p) => `[program:${p.programId}] ${p.name}. ${p.snippet}`),
    ...pack.outcomes.map((o) => `[outcome:${o.outcomeId}] ${o.snippet}`),
    ...(pack.opportunitySources ?? []).map(
      (o) =>
        `[opportunity:${o.citation.opportunityId}:${o.citation.field ?? o.field}] ${o.snippet}`,
    ),
    ...pack.chunks.map((c) => `[chunk:${c.chunkId}] ${c.snippet}`),
    ...(pack.pastAnswers ?? []).map(
      (a) => `[past_answer:${a.entryId}] ${a.label} asked "${a.question}": ${a.snippet}`,
    ),
    ...(pack.sector ?? []).map((s) => `[sector:${s.chunkId}] ${s.label}: ${s.snippet}`),
  ].join('\n');
}

/**
 * Render the NON-citable structure and wording guidance block: the optional org
 * voice facet (tone) and, only when a caller supplies one, a methodology section.
 * The drafting skills no longer supply methodology or lexicon (2026-10-13
 * distillation cut; see `distilled` entries in `scripts/audit/shim_registry.json`).
 * The block is explicitly labelled NOT citable and the instruction states it does
 * NOT count as a source, so the model cannot turn guidance into a citation.
 * Returns an empty string when there is nothing to render. Pure; never throws.
 */
export function renderGuidanceBlock(guidance: GrantDraftGuidanceFacets | undefined): string {
  if (!guidance) return '';
  const lines: string[] = [];
  const methodology = guidance.methodology;
  if (methodology) {
    lines.push(`Section structure for "${methodology.title}": ${methodology.purpose}`);
    methodology.structure.forEach((step, i) => lines.push(`  ${i + 1}. ${step}`));
    if (methodology.pitfalls.length > 0) {
      lines.push('Reviewers penalise these in this section. Avoid them:');
      for (const pitfall of methodology.pitfalls) lines.push(`  - ${pitfall}`);
    }
  }
  // Voice renders through the SHARED helper (`orgVoice.io.ts`), the one every other
  // drafting skill uses, rather than the hand-rolled paragraph that used to sit here.
  // The old version emitted the org's captured samples as "prefer this phrasing" with
  // nothing saying they are cadence samples and not facts, which invites a model to
  // reuse a stale figure out of an example. Bounding comes with the helper.
  const voiceDirective = renderGrantVoiceDirective(guidance.voice);
  if (voiceDirective.length > 0) lines.push(voiceDirective);
  if (lines.length === 0) return '';
  return [
    'STRUCTURE AND WORDING GUIDANCE (NOT citable, NOT a source, do not cite any of this):',
    ...lines,
  ].join('\n');
}

export function buildSectionPrompt(args: {
  pack: GrantDraftSourcePack;
  question: NofoQuestion;
  priorText: string | null;
  lengthNote?: string | null;
  reviseNote?: string | null;
  scoringCriteria?: readonly ScoringCriterion[];
}): { system: string; user: string } {
  const financialDirective = buildFinancialSectionDirective(args.pack, args.question);
  const system =
    'You draft grant-application answers for a nonprofit. You may state ONLY facts that ' +
    'a source in the provided SOURCE PACK supports, and after every factual sentence you ' +
    'MUST cite the id of the source that backs it, in square brackets, exactly as it ' +
    'appears in the pack (for example [program:abc], [ledger:nonprofit_mission:xyz], or ' +
    '[opportunity:opp1:eligibility]). Do not invent sources or ids. The STRUCTURE AND WORDING ' +
    'GUIDANCE block and the GRANT STRATEGY CONTEXT block shape how you organize, word, and emphasize ' +
    'the answer, but NEITHER is a source: never cite either, and neither satisfies the citation ' +
    'requirement for any factual sentence. If a required org fact is absent, emit ' +
    '[MISSING FACT: <concise description of needed org fact>] and never invent numbers. ' +
    'Use commas or periods, not dashes. Reply as JSON ' +
    '{"content": string, "citations": [{...}]} where each citation matches a pack id.' +
    financialDirective +
    `\n${PROVENANCE_DIRECTIVE}`;
  const sourcePack = serializeSourcePack(args.pack);
  const guidanceBlock = renderGuidanceBlock(args.pack.guidance);
  const guidance = guidanceBlock ? `\n\n${guidanceBlock}` : '';
  const strategy = args.pack.strategyNote ? `\n\n${args.pack.strategyNote}` : '';
  const criteria =
    args.scoringCriteria ??
    args.pack.applicationContext?.scoringCriteria ??
    args.pack.opportunity.scoringCriteria ??
    [];
  const criteriaBlock = formatCriteriaForPrompt(criteria);
  const opportunityText = criteriaBlock
    ? `${args.question.text}\n\n${criteriaBlock}`
    : args.question.text;
  const wordLimit = args.question.wordLimit
    ? ` Aim for ${args.question.wordLimit} words and never exceed it.`
    : '';
  const charLimit = args.question.charLimit
    ? ` Keep under ${args.question.charLimit} characters and never exceed it.`
    : '';
  const missingRule =
    '\nIf verified org facts are absent, insert [MISSING FACT: <concise description of needed org fact>] instead of inventing any numbers.';
  const retry = args.priorText
    ? args.reviseNote
      ? `\n\nREVISE the draft below as instructed. Change only what the instruction asks for and keep every other sentence as it is. Every factual sentence in the result, changed or not, must still cite a pack id.\n\nInstruction: ${args.reviseNote}\n\nThe draft to revise:\n${args.priorText}`
      : args.lengthNote
        ? `\n\n${args.lengthNote}\n\nYour previous draft:\n${args.priorText}`
        : `\n\nYour previous draft had uncited claims that were removed. Re-draft so EVERY factual sentence cites a pack id. Prior (stripped) draft:\n${args.priorText}`
    : '';
  const user =
    `SOURCE PACK:\n${fenceUntrusted('SOURCE PACK', sourcePack)}${guidance}${strategy}\n\n` +
    `QUESTION (${args.question.id}):\n${fenceUntrusted('GRANT OPPORTUNITY TEXT', opportunityText)}${wordLimit}${charLimit}${missingRule}${retry}`;
  return { system: composeSystemPrompt(PHIL_IDENTITY, system), user };
}

/**
 * Parse the provider's text into `{ content, citationKeys }`. The model is asked
 * for JSON `{ content, citations: [...] }`; each declared citation is SHAPE-CHECKED
 * with `isPhilV3Citation` and reduced to its stable key, forming the set of
 * model-declared citations the cite-or-strip loop will honor. A non-JSON or
 * malformed reply yields the raw text with an EMPTY key set, so every sentence is
 * then treated as uncited and stripped. Pure; never throws.
 */
export function parseSectionReply(text: string): { content: string; citationKeys: Set<string> } {
  const trimmed = text.trim();
  const citationKeys = new Set<string>();
  const empty = { content: trimmed, citationKeys };
  if (!trimmed) return { content: '', citationKeys };
  try {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end <= start) return empty;
    const parsed = JSON.parse(trimmed.slice(start, end + 1)) as unknown;
    if (!parsed || typeof parsed !== 'object') return empty;
    const obj = parsed as Record<string, unknown>;
    for (const raw of Array.isArray(obj.citations) ? obj.citations : []) {
      if (isPhilV3Citation(raw)) citationKeys.add(citationKey(raw));
    }
    return { content: typeof obj.content === 'string' ? obj.content : '', citationKeys };
  } catch {
    return empty;
  }
}

/** Index the pack's citations by stable key so a model marker can be matched + snippet-resolved. */
export function indexPackCitations(pack: GrantDraftSourcePack): Map<string, PackEntry> {
  const index = new Map<string, PackEntry>();
  for (const list of [
    pack.ledger,
    pack.programs,
    pack.outcomes,
    pack.opportunitySources,
    pack.chunks,
    pack.sector,
    pack.pastAnswers,
  ]) {
    for (const item of list ?? [])
      index.set(citationKey(item.citation), { citation: item.citation, snippet: item.snippet });
  }
  return index;
}

const reviewSuffix = (sections: readonly string[]): string =>
  sections.length > 0 ? ` ${FINANCIAL_REVIEW_NOTE}` : '';

/** User-visible result copy. Names no domain, URL, or email; no em dash. */
export function renderDraftText(
  citedCount: number,
  droppedCount: number,
  financialReviewSections: readonly string[] = [],
): string {
  const tail =
    droppedCount > 0
      ? ` I left ${droppedCount} section(s) blank because I had no source to ground them.`
      : '';
  return `I drafted ${citedCount} ${citedCount === 1 ? 'cited answer' : 'cited answers'} for this application.${tail} Review and approve it before submission.${reviewSuffix(financialReviewSections)}`;
}

/** Reasoning summary: which sections grounded, which were dropped. No em dash. */
export function buildReasoningSummary(
  citedCount: number,
  dropped: string[],
  financialReviewSections: readonly string[] = [],
  rubricGrade?: ApplicationRubricGrade | null,
): string {
  const drop = dropped.length > 0 ? ` Could not ground section(s): ${dropped.join(', ')}.` : '';
  const rubric = rubricGrade ? ` Rubric score: ${rubricGrade.overallScore}/100.` : '';
  return `Grounded ${citedCount} section(s) with cited sources.${drop}${rubric}${reviewSuffix(financialReviewSections)}`;
}
