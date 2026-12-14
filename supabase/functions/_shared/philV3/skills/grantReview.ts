/**
 * Phil grant_review skill (Edge / Deno runtime).
 *
 * A `read_only` readiness review: given a nonprofit + one grant-application id it
 * reads the row, re-resolves EVERY `cited_evidence` ref against the LIVE Ledger /
 * programs / outcomes / chunks (drift detection), and returns a structured
 * `{ readiness, blockers, suggestions, evidenceCoverage }` readout. It writes
 * nothing (a `read_only` skill: `commit()` is a no-op) and abstains on a missing or
 * already-submitted / decided row.
 *
 * A readiness report asserts nothing new about the nonprofit (it is meta-commentary
 * on the draft), so the contract carries an EMPTY `factualClaims` list and the loop
 * evidence gate is a no-op for it; drift is surfaced inside the readout, not enforced
 * by the loop gate. The readiness + coverage core is fully DETERMINISTIC, so the
 * skill runs with no live LLM in CI. An OPTIONAL, bounded provider-generated
 * `suggestions` field is OFF by default; when enabled, a provider error falls back to
 * the deterministic suggestion list (never throws, mirroring slice-5 tolerance).
 *
 * All I/O is behind the injected `GrantReviewPort`; the skill body is pure assembly
 * plus (optionally) one provider call. Consumes the spine ONLY via `../mod.ts`. No
 * cross-runtime import. No `any`. No em dashes.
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
  boundReviewText,
  buildBlockers,
  buildDeterministicSuggestions,
  buildReviewQuestions,
  computeCoverage,
  deriveReadiness,
  isDecidedStatus,
  matchesGrantReviewIntent,
  refToCitation,
  renderReviewText,
  stripReviewEmDash,
  SUGGESTION_MAX,
  type GrantReviewPort,
  type GrantReviewReadout,
  type GrantReviewRow,
  type ReviewEvidenceRef,
} from './grantReview.io.ts';
import { citationKey } from './grantDraft.io.ts';
import { evaluateGrantComplianceReview } from './grantComplianceReview.ts';
import { extractMissingFactPlaceholders } from './grantDraftPlaceholders.ts';
import { composeSystemPrompt, PHIL_IDENTITY } from '../identity.ts';
import { GRANT_REVIEW_CONTRACT } from './contracts.generated.ts';
import { type GrantReviewChecksSource, loadGrantReviewChecksCard } from './grantReviewChecks.ts';
import { ambiguousTargetQuestion, resolveReviewTargetFromPort } from './grantReviewTarget.ts';

/** Bound on the optional suggestions provider call so it stays cheap. */
const SUGGESTION_MAX_TOKENS = 320;

/** Abstain copy. Names no domain, URL, or email; no em dash. */
const ABSTAIN_MISSING =
  'I could not find that grant application to review. Open the application and try again.';
const ABSTAIN_DECIDED =
  'This application is already submitted, so there is nothing left to ready. ' +
  'Reviewing historical submissions is a separate view.';

/** Options the factory accepts. The suggestions provider path is OFF by default. */
export interface CreateGrantReviewSkillOptions {
  /** When true, the readout's `suggestions` may be replaced by a bounded provider list. */
  enableProviderSuggestions?: boolean;
  /** Env reader seam for `modelForTier` (tests inject a fake). Defaults to Deno.env.get. */
  env?: (key: string) => string | undefined;
}

/** Read the application id from the resolved turn context (ingress resolves it). */
function readApplicationId(args: SkillRunArgs): string | null {
  const fromExtra = args.ctx.extra?.applicationId;
  if (typeof fromExtra === 'string' && fromExtra.trim().length > 0) return fromExtra.trim();
  return null;
}

/**
 * An abstain draft: zero citations, zero asserted claims; the loop emits
 * `abstained`. `recoverable` marks an abstain whose cause is missing data/context
 * the general `assist` aware loop might still ground (the loop then hands the turn
 * back to assist once). Default false keeps the abstain a terminal hard stop.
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

/**
 * Re-resolve every `cited_evidence` ref against live rows via the port, returning a
 * set of the stable keys that STILL resolve. A ref with an unresolvable shape or a
 * live-resolution miss is simply absent from the set (the classifier treats it as
 * drift). Never throws: the port's resolver is non-throwing, and a thrown resolver
 * is caught and treated as "did not resolve".
 */
async function resolveLiveDriftKeys(args: {
  port: GrantReviewPort;
  nonprofitId: string;
  row: GrantReviewRow;
}): Promise<Set<string>> {
  const resolved = new Set<string>();
  const seen = new Set<string>();
  for (const refs of Object.values(args.row.citedEvidence)) {
    for (const ref of refs) {
      const citation = refToCitation(ref);
      if (!citation) continue;
      const key = citationKey(citation);
      if (seen.has(key)) continue;
      seen.add(key);
      let live = false;
      try {
        live = await args.port.resolveCitation(args.nonprofitId, citation);
      } catch {
        live = false;
      }
      if (live) resolved.add(key);
    }
  }
  return resolved;
}

/**
 * Optionally replace the deterministic suggestions with a bounded provider list.
 * Off by default; on error or empty, returns the deterministic list unchanged
 * (never throws). The provider is asked for a short JSON array of plain strings.
 */
async function maybeProviderSuggestions(args: {
  provider: Provider;
  model: string;
  readout: GrantReviewReadout;
  deterministic: string[];
}): Promise<string[]> {
  try {
    const system =
      'You advise a nonprofit on finishing a grant application. Given a readiness ' +
      'summary, reply with a short JSON array of at most ' +
      `${SUGGESTION_MAX} concise, concrete next-step suggestions as plain strings. ` +
      'Do not invent facts about the organization. Use commas or periods, not dashes. ' +
      'Reply ONLY with the JSON array.';
    const user = JSON.stringify({
      readiness: args.readout.readiness,
      coverage: args.readout.evidenceCoverage,
      blockers: args.readout.blockers.map((b) => ({ code: b.code, questionId: b.questionId })),
    });
    const response = await args.provider.generate({
      model: args.model,
      system: composeSystemPrompt(PHIL_IDENTITY, system),
      messages: [{ role: 'user', content: user }],
      maxTokens: SUGGESTION_MAX_TOKENS,
      jsonMode: true,
    });
    if (response.errorCode || response.text.trim().length === 0) return args.deterministic;
    const parsed = parseSuggestionArray(response.text);
    return parsed.length > 0 ? parsed : args.deterministic;
  } catch {
    return args.deterministic;
  }
}

/** Parse a provider JSON array of strings into a bounded, em-dash-free list. Never throws. */
function parseSuggestionArray(text: string): string[] {
  try {
    const start = text.indexOf('[');
    const end = text.lastIndexOf(']');
    if (start === -1 || end === -1 || end <= start) return [];
    const parsed = JSON.parse(text.slice(start, end + 1)) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item === 'string' && item.trim().length > 0) {
        out.push(boundReviewText(item));
      }
      if (out.length >= SUGGESTION_MAX) break;
    }
    return out;
  } catch {
    return [];
  }
}

/** Encode the readout onto the bounded `draftAction` mirror for the envelope. */
function readoutToDraftAction(readout: GrantReviewReadout): Record<string, unknown> {
  const action: Record<string, unknown> = {
    kind: 'grant_review',
    readiness: readout.readiness,
    blockers: readout.blockers,
    suggestions: readout.suggestions,
    evidenceCoverage: readout.evidenceCoverage,
  };
  if (readout.complianceBlockers) action.complianceBlockers = readout.complianceBlockers;
  if (readout.rubricGrade !== undefined) action.rubricGrade = readout.rubricGrade;
  if (readout.approvalStatus) action.approvalStatus = readout.approvalStatus;
  return action;
}

function hasComplianceContext(row: GrantReviewRow): boolean {
  const hasField = Boolean(
    row.solicitationParsed ||
    (row.sections?.length ?? 0) > 0 ||
    row.documentChecklist != null ||
    row.opportunityDeadline != null ||
    row.awardMin != null ||
    row.awardMax != null ||
    row.requiredDocuments != null ||
    row.amountRequested != null ||
    (row.budgetTables?.length ?? 0) > 0 ||
    row.approvedByUser != null ||
    row.approvedAt != null,
  );
  if (hasField) return true;
  return Object.values(row.questionAnswers).some(
    (v) => typeof v?.content === 'string' && extractMissingFactPlaceholders(v.content).length > 0,
  );
}

/** The `opportunity`-free citation list the review surfaces: the still-resolving refs. */
function survivingCitations(row: GrantReviewRow, resolvedKeys: Set<string>): PhilV3Citation[] {
  const out: PhilV3Citation[] = [];
  const seen = new Set<string>();
  for (const refs of Object.values(row.citedEvidence)) {
    for (const ref of refs) {
      const citation = refToCitation(ref);
      if (!citation) continue;
      const key = citationKey(citation);
      if (!resolvedKeys.has(key) || seen.has(key)) continue;
      seen.add(key);
      out.push(citation);
    }
  }
  return out;
}

/**
 * The grant_review read-only skill, parameterized by an injected port. The port
 * owns ALL I/O; this body is pure assembly plus (optionally) one provider call.
 */
export function createGrantReviewSkill(
  port: GrantReviewPort & GrantReviewChecksSource,
  options: CreateGrantReviewSkillOptions = {},
): Skill {
  const enableProviderSuggestions = options.enableProviderSuggestions === true;
  const env = options.env;

  return {
    contract: GRANT_REVIEW_CONTRACT,

    // Specific review-of-grant predicate; pure, no I/O, no provider.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesGrantReviewIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;
      let applicationId = readApplicationId(args);
      // No application in context: resolve the one the request names (flagged); never guess.
      if (!applicationId) {
        const target = await resolveReviewTargetFromPort(port, nonprofitId, args.message.text);
        if (target.kind === 'ambiguous')
          return abstainDraft(ambiguousTargetQuestion(target.candidates));
        // Still none: RECOVERABLE, the aware loop may answer the broader question.
        if (target.kind === 'none') return abstainDraft(ABSTAIN_MISSING, true);
        applicationId = target.applicationId;
      }

      const row = await port.loadApplication(nonprofitId, applicationId);
      // The named application could not be loaded: RECOVERABLE for the same reason.
      if (!row) return abstainDraft(ABSTAIN_MISSING, true);

      // Already submitted / decided: a submitted application is no longer a draft to
      // be readied; abstain. This is a CORRECT HARD STOP (the request is well-formed
      // but there is nothing left to ready), so it stays TERMINAL, not recoverable.
      if (isDecidedStatus(row.status)) return abstainDraft(ABSTAIN_DECIDED);

      // Re-resolve every cited_evidence ref against LIVE rows (the drift check).
      const resolvedKeys = await resolveLiveDriftKeys({ port, nonprofitId, row });
      const refResolves = (_questionId: string, ref: ReviewEvidenceRef): boolean => {
        const citation = refToCitation(ref);
        if (!citation) return false;
        return resolvedKeys.has(citationKey(citation));
      };

      const units = buildReviewQuestions({ row, refResolves });
      const coverage = computeCoverage(units);
      const evidenceBlockers = buildBlockers(units);
      const compliance = hasComplianceContext(row)
        ? evaluateGrantComplianceReview({
            sections: row.sections,
            questionAnswers: row.questionAnswers,
            documentChecklist: row.documentChecklist,
            solicitationParsed: row.solicitationParsed,
            opportunityDeadline: row.opportunityDeadline,
            awardMin: row.awardMin,
            awardMax: row.awardMax,
            requiredDocuments: row.requiredDocuments,
            amountRequested: row.amountRequested,
            budgetTables: row.budgetTables,
            approvedByUser: row.approvedByUser,
            approvedAt: row.approvedAt,
            nowIso: row.nowIso,
          })
        : null;
      const complianceReviewBlockers = (compliance?.blockers ?? []).map((b) => ({
        code: b.code,
        questionId: b.targetId,
        detail: boundReviewText(b.detail),
      }));
      const blockers = [...evidenceBlockers, ...complianceReviewBlockers];
      const deterministic = buildDeterministicSuggestions(coverage, blockers);
      let readiness = deriveReadiness(coverage, blockers);
      if (
        coverage.totalQuestions === 0 &&
        (row.sections?.length ?? 0) > 0 &&
        compliance &&
        blockers.length === 0
      ) {
        readiness = compliance.rubricGrade?.groundingOk === false ? 'needs_review' : 'ready';
      }

      let suggestions = deterministic;
      if (enableProviderSuggestions) {
        const model = modelForTier(GRANT_REVIEW_CONTRACT.tier, env ?? defaultEnv);
        suggestions = await maybeProviderSuggestions({
          provider: args.provider,
          model,
          readout: { readiness, blockers, suggestions: deterministic, evidenceCoverage: coverage },
          deterministic,
        });
      }

      const readout: GrantReviewReadout = {
        readiness,
        blockers,
        suggestions,
        evidenceCoverage: coverage,
        ...(compliance
          ? {
              complianceBlockers: compliance.blockers,
              rubricGrade: compliance.rubricGrade,
              approvalStatus: compliance.approvalStatus,
            }
          : {}),
      };

      // The surviving (still-resolving) citations ride the envelope as evidence.
      // No factual claim is asserted (the contract declares none), so the validator
      // is a no-op; the citations are informational provenance for the readout.
      const citations = survivingCitations(row, resolvedKeys);
      const text = renderReviewText(readout);
      // prettier-ignore
      const checks = await loadGrantReviewChecksCard(port, { nonprofitId, row, compliance, askerUserId: args.message.userId });

      return {
        text,
        reasoningSummary: stripReviewEmDash(
          `Reviewed ${coverage.totalQuestions} question(s); ${coverage.citedQuestions} carry live citations.`,
        ),
        citations,
        assertedClaims: [],
        taskActions: [],
        draftAction: readoutToDraftAction(readout),
        abstained: null,
        ...(checks ? { cards: [checks.card], toolText: `${text}\n${checks.modelText}` } : {}),
      };
    },

    // No-op commit: `read_only` writes nothing. Carries the readout through.
    commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      return Promise.resolve({
        text: draft.text,
        citations: draft.citations,
        taskActions: [],
        draftAction: draft.draftAction ?? null,
        ...(draft.cards ? { cards: draft.cards } : {}),
      });
    },
  };
}

/** Default env reader (Deno.env.get) used when the factory is given no env seam. */
const defaultEnv = (key: string): string | undefined => Deno.env.get(key);
