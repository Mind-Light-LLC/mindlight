/**
 * The deterministic checks behind the artifact evaluation gate (Edge / Deno).
 *
 * Five checks, one receipt. Each is a pure function over the draft the skill
 * returned and the citations the evidence validator already resolved this turn;
 * none calls a model, none reads a database. A model grader could be ADDED
 * later, fail closed, but no unconstrained model call is ever the gate.
 *
 *   citations  every citation the artifact carries survived live resolution
 *   figures    every figure in the prose sits in a cited source snippet where
 *              the artifact carries its evidence (grant drafts do); elsewhere
 *              the validator's value-fidelity verdict is the deterministic
 *              signal, and the snippet rule is recorded as not applicable
 *   identity   the artifact names who it is for and where it comes from
 *   safety     it attaches nothing that could commit, submit, or send
 *   hygiene    no unfilled placeholder, no missing sign-off, no em dash, not empty
 *
 * Applicability is not failure (AGENT_QUALITY_GATE.md): a check with nothing
 * to judge records `not_applicable` and the aggregate skips it. What CAN fail
 * the artifact is a check that ran and found a defect, an evaluator error, or
 * an evaluator timeout. No `any`. No em dashes.
 */

import { isPhilV3Citation, type PhilV3Citation } from '../citation.ts';
import type { SkillDraft } from '../skills/types.ts';
import { findBracketPlaceholders } from '../skills/draftHygiene.ts';
import { splitSentences } from '../skills/sentenceSegments.io.ts';
import { isRecipeOutput, recipeIdentityOk, stagedHighRiskAction } from './recipeArtifactIdentity.ts';
import {
  ARTIFACT_EVAL_VERSION,
  ARTIFACT_EVALUATOR,
  artifactDigest,
  type ArtifactCheckResult,
  type ArtifactEvalCounters,
  type ArtifactEvalReason,
  type ArtifactEvalReceipt,
  type HighRiskAction,
} from './artifactEvalGate.ts';

/** Hard bounds so a hostile or runaway draft cannot turn the gate into a stall. */
const PROSE_MAX_CHARS = 60_000;
const WALK_MAX_DEPTH = 6;
const DEFAULT_TIMEOUT_MS = 1_500;

const PROSE_KEYS: ReadonlySet<string> = new Set([
  'text',
  'content',
  'body',
  'message',
  'heading',
  'title',
  'summary',
  'label',
  'caption',
  'value',
]);

/** Keys under draftAction that hold evidence or metadata, never the artifact's prose. */
const NON_PROSE_KEYS: ReadonlySet<string> = new Set([
  'citedEvidence',
  'hygiene',
  'evalReceipt',
  'citations',
  'snippet',
]);

type Rec = Record<string, unknown>;

function isRec(value: unknown): value is Rec {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Collect string values under prose-shaped keys, bounded in depth and size. */
function collectProse(
  value: unknown,
  out: string[],
  depth: number,
  budget: { left: number },
): void {
  if (budget.left <= 0 || depth > WALK_MAX_DEPTH) return;
  if (Array.isArray(value)) {
    for (const item of value) collectProse(item, out, depth + 1, budget);
    return;
  }
  if (!isRec(value)) return;
  for (const [key, child] of Object.entries(value)) {
    if (NON_PROSE_KEYS.has(key)) continue;
    if (typeof child === 'string') {
      if (PROSE_KEYS.has(key) && child.trim().length > 0) {
        const take = child.slice(0, budget.left);
        out.push(take);
        budget.left -= take.length;
      }
      continue;
    }
    collectProse(child, out, depth + 1, budget);
  }
}

/** Everything a reviewer would read: text, blocks, cards, and the staged body. */
export function artifactProse(draft: SkillDraft): string {
  const budget = { left: PROSE_MAX_CHARS };
  const out: string[] = [];
  if (draft.text.trim().length > 0) {
    out.push(draft.text.slice(0, budget.left));
    budget.left -= Math.min(draft.text.length, budget.left);
  }
  collectProse(draft.blocks ?? [], out, 0, budget);
  collectProse(draft.cards ?? [], out, 0, budget);
  collectProse(draft.draftAction ?? null, out, 0, budget);
  return out.join('\n');
}

/** Cited source snippets the artifact carries (grant drafts carry them per section). */
export function evidenceSnippets(draft: SkillDraft): string[] {
  const payload = isRec(draft.draftAction) ? draft.draftAction.payload : null;
  const cited = isRec(payload) ? payload.citedEvidence : null;
  if (!isRec(cited)) return [];
  const snippets: string[] = [];
  for (const refs of Object.values(cited)) {
    if (!Array.isArray(refs)) continue;
    for (const ref of refs) {
      if (isRec(ref) && typeof ref.snippet === 'string' && ref.snippet.trim()) {
        snippets.push(ref.snippet);
      }
    }
  }
  return snippets;
}

// ─── Figures ───────────────────────────────────────────────────────────────

const CURRENCY_RE = /\$\s?\d[\d,]*(?:\.\d+)?/g;
const PERCENT_RE = /\b\d+(?:\.\d+)?\s?%/g;
const NUMBER_RE = /\b\d[\d,]*(?:\.\d+)?\b/g;
const ISO_DATE_RE = /\b\d{4}-\d{2}-\d{2}\b/g;
const SLASH_DATE_RE = /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g;

function toNumber(token: string): number | null {
  const n = Number(token.replace(/[$,%\s]/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** A year reads as a date, not a claim, unless it carries a currency or percent sign. */
function isYear(n: number, token: string): boolean {
  return Number.isInteger(n) && n >= 1900 && n <= 2099 && !/[$%]/.test(token);
}

/**
 * The quantitative claims in a text, as numbers. Dates are stripped first, years
 * are skipped, and a bare number needs at least two digits to count: "3 pillars"
 * is prose, "1,200 meals" and "$12,500" are claims.
 */
export function extractFigures(text: string): number[] {
  const stripped = text.replace(ISO_DATE_RE, ' ').replace(SLASH_DATE_RE, ' ');
  const figures: number[] = [];
  const seen = new Set<string>();
  const push = (token: string, minDigits: number) => {
    const digits = token.replace(/\D/g, '');
    if (digits.length < minDigits) return;
    const n = toNumber(token);
    if (n === null || isYear(n, token)) return;
    const key = String(n);
    if (!seen.has(key)) {
      seen.add(key);
      figures.push(n);
    }
  };
  for (const m of stripped.matchAll(CURRENCY_RE)) push(m[0], 1);
  for (const m of stripped.matchAll(PERCENT_RE)) push(m[0], 1);
  for (const m of stripped.matchAll(NUMBER_RE)) push(m[0], 2);
  return figures;
}

/** The set of numbers present anywhere in the cited snippets. */
function snippetNumbers(snippets: string[]): Set<number> {
  const out = new Set<number>();
  for (const snippet of snippets) {
    for (const m of snippet.matchAll(NUMBER_RE)) {
      const n = toNumber(m[0]);
      if (n !== null) out.add(n);
    }
  }
  return out;
}

// ─── Checks ────────────────────────────────────────────────────────────────

export interface CheckInput {
  action: HighRiskAction;
  draft: SkillDraft;
  validatedCitations: PhilV3Citation[];
  /** The evidence validator's value-fidelity verdict for this turn. */
  valueFidelityOk: boolean;
  prose: string;
}

function result(
  id: ArtifactCheckResult['id'],
  reasons: ArtifactEvalReason[],
  applicable = true,
): ArtifactCheckResult {
  if (!applicable) return { id, status: 'not_applicable', reasons: [] };
  return { id, status: reasons.length === 0 ? 'pass' : 'fail', reasons };
}

export function checkCitations(input: CheckInput): ArtifactCheckResult {
  const emitted = input.draft.citations.length;
  const validated = input.validatedCitations.filter((c) => isPhilV3Citation(c)).length;
  const reasons: ArtifactEvalReason[] = [];
  if (validated === 0) reasons.push('no_citations');
  else if (validated < emitted) reasons.push('citation_dropped');
  return result('citations', reasons);
}

export function checkFigures(input: CheckInput): ArtifactCheckResult & {
  figures: number;
  unsupported: number;
} {
  const figures = extractFigures(input.prose);
  const snippets = evidenceSnippets(input.draft);
  const reasons: ArtifactEvalReason[] = [];
  let unsupported = 0;
  if (figures.length > 0 && snippets.length > 0) {
    const known = snippetNumbers(snippets);
    unsupported = figures.filter((n) => !known.has(n)).length;
    if (unsupported > 0) reasons.push('figure_unsupported');
  }
  if (!input.valueFidelityOk) reasons.push('value_fidelity');
  // Applicable when there was something to judge: a figure with evidence to
  // hold it against, or a monetary claim the validator measured.
  const applicable = (figures.length > 0 && snippets.length > 0) || !input.valueFidelityOk;
  return { ...result('figures', reasons, applicable), figures: figures.length, unsupported };
}

const ADDRESSEE_KINDS: ReadonlySet<string> = new Set(['opportunity', 'foundation']);
const OWN_RECORD_KINDS: ReadonlySet<string> = new Set(['ledger', 'program', 'outcome', 'chunk']);

function nonEmpty(value: unknown): boolean {
  return typeof value === 'string' ? value.trim().length > 0 : isRec(value) || Array.isArray(value);
}

/** True when any card's `data` carries a non-empty value under one of `keys`. */
function cardCarries(draft: SkillDraft, keys: readonly string[]): boolean {
  return (draft.cards ?? []).some(
    (card) => isRec(card.data) && keys.some((key) => nonEmpty((card.data as Rec)[key])),
  );
}

/** The LOI card keys on its funder; the letter's prose need not cite the funder row. */
const LOI_FUNDER_KEYS = ['opportunityId', 'foundationId', 'funderLabel'] as const;

/** Who the artifact is for, and whose record it comes from, per action. */
export function checkIdentity(input: CheckInput): ArtifactCheckResult {
  const action = isRec(input.draft.draftAction) ? input.draft.draftAction : null;
  const kinds = new Set(input.validatedCitations.map((c) => c.kind));
  const has = (set: ReadonlySet<string>) => [...kinds].some((k) => set.has(k));
  if (action && isRecipeOutput(action)) {
    const ok = recipeIdentityOk(input.action, action, has(OWN_RECORD_KINDS));
    return result('identity', ok ? [] : ['identity_missing']);
  }
  let ok = false;
  switch (input.action) {
    case 'grant_draft': {
      const payload = action && isRec(action.payload) ? action.payload : null;
      ok = nonEmpty(action?.opportunityId) && nonEmpty(payload?.nonprofitId);
      break;
    }
    case 'loi_draft':
      ok =
        (has(ADDRESSEE_KINDS) || cardCarries(input.draft, LOI_FUNDER_KEYS)) &&
        has(OWN_RECORD_KINDS);
      break;
    case 'appeal_draft':
      ok = nonEmpty(action?.body) && has(OWN_RECORD_KINDS);
      break;
    case 'outbound_letter':
      ok =
        (nonEmpty(action?.donor) && nonEmpty(action?.message)) ||
        nonEmpty(action?.campaignId) ||
        nonEmpty(action?.recipient);
      break;
  }
  return result('identity', ok ? [] : ['identity_missing']);
}

function actionRisks(draft: SkillDraft): string[] {
  const risks: string[] = [];
  for (const a of draft.taskActions ?? []) risks.push(a.risk);
  for (const card of draft.cards ?? []) for (const a of card.actions ?? []) risks.push(a.risk);
  return risks;
}

/** A reviewable draft may carry read-only or draft-class actions, never one that commits on approval. */
export function checkSafety(input: CheckInput): ArtifactCheckResult & { actions: number } {
  const risks = actionRisks(input.draft);
  const reasons: ArtifactEvalReason[] = [];
  if (risks.some((r) => r !== 'read_only' && r !== 'draft')) reasons.push('unsafe_action');
  const staged = isRec(input.draft.draftAction) ? input.draft.draftAction : null;
  if (
    staged !== null &&
    staged.kind !== null &&
    staged.kind !== undefined &&
    stagedHighRiskAction(staged) !== input.action
  ) {
    reasons.push('unsafe_action');
  }
  return { ...result('safety', [...new Set(reasons)]), actions: risks.length };
}

export function checkHygiene(input: CheckInput): ArtifactCheckResult & { placeholders: number } {
  const reasons: ArtifactEvalReason[] = [];
  const action = isRec(input.draft.draftAction) ? input.draft.draftAction : null;
  const hygiene = action && isRec(action.hygiene) ? action.hygiene : null;
  const declared = Array.isArray(hygiene?.unresolvedPlaceholders)
    ? hygiene.unresolvedPlaceholders.length
    : 0;
  const found = findBracketPlaceholders(input.prose).length;
  const placeholders = Math.max(declared, found);
  if (input.prose.trim().length === 0) reasons.push('empty_artifact');
  if (placeholders > 0 || action?.incomplete === true) reasons.push('placeholder_unresolved');
  if (hygiene?.missingSignoff === true) reasons.push('signoff_missing');
  if (input.prose.includes('—')) reasons.push('em_dash');
  return { ...result('hygiene', reasons), placeholders };
}

// ─── The evaluation ────────────────────────────────────────────────────────

export interface EvaluateArtifactArgs {
  action: HighRiskAction;
  draft: SkillDraft;
  validatedCitations: PhilV3Citation[];
  valueFidelityOk: boolean;
  correlationId: string;
  now?: () => number;
  timeoutMs?: number;
  /** Test seam only: the digest function. Production callers omit it. */
  digest?: (draft: SkillDraft) => Promise<string>;
}

function receiptBase(
  args: EvaluateArtifactArgs,
  digest: string,
  startedAt: number,
  now: () => number,
): Omit<ArtifactEvalReceipt, 'verdict' | 'reasons' | 'checks' | 'counters'> {
  return {
    evaluator: ARTIFACT_EVALUATOR,
    evalVersion: ARTIFACT_EVAL_VERSION,
    action: args.action,
    artifactDigest: digest,
    correlationId: args.correlationId,
    checkedAt: new Date().toISOString(),
    durationMs: Math.max(0, now() - startedAt),
  };
}

const EMPTY_COUNTERS: ArtifactEvalCounters = {
  sentences: 0,
  figures: 0,
  figuresUnsupported: 0,
  citationsEmitted: 0,
  citationsValidated: 0,
  placeholders: 0,
  actions: 0,
};

async function runChecks(
  args: EvaluateArtifactArgs,
  now: () => number,
): Promise<ArtifactEvalReceipt> {
  const startedAt = now();
  const digest = await (args.digest ?? artifactDigest)(args.draft);
  const prose = artifactProse(args.draft);
  const input: CheckInput = {
    action: args.action,
    draft: args.draft,
    validatedCitations: args.validatedCitations,
    valueFidelityOk: args.valueFidelityOk,
    prose,
  };
  const citations = checkCitations(input);
  const figures = checkFigures(input);
  const identity = checkIdentity(input);
  const safety = checkSafety(input);
  const hygiene = checkHygiene(input);
  const checks: ArtifactCheckResult[] = [
    citations,
    { id: figures.id, status: figures.status, reasons: figures.reasons },
    identity,
    { id: safety.id, status: safety.status, reasons: safety.reasons },
    { id: hygiene.id, status: hygiene.status, reasons: hygiene.reasons },
  ];
  const reasons = [...new Set(checks.flatMap((c) => c.reasons))];
  return {
    ...receiptBase(args, digest, startedAt, now),
    verdict: reasons.length === 0 ? 'pass' : 'fail',
    reasons,
    checks,
    counters: {
      sentences: prose.trim().length > 0 ? splitSentences(prose).length : 0,
      figures: figures.figures,
      figuresUnsupported: figures.unsupported,
      citationsEmitted: args.draft.citations.length,
      citationsValidated: args.validatedCitations.length,
      placeholders: hygiene.placeholders,
      actions: safety.actions,
    },
  };
}

/**
 * Evaluate one artifact. NEVER throws and never hangs: an internal error
 * becomes verdict `error`, exceeding the time bound becomes verdict `timeout`,
 * and both block staging. The receipt carries counters and reason codes only,
 * never the draft's text.
 */
export async function evaluateArtifact(args: EvaluateArtifactArgs): Promise<ArtifactEvalReceipt> {
  const now = args.now ?? (() => Date.now());
  const startedAt = now();
  const timeoutMs = args.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), timeoutMs);
  });
  const digestOrEmpty = () => artifactDigest(args.draft).catch(() => '0'.repeat(64));
  try {
    const outcome = await Promise.race([runChecks(args, now), timeout]);
    if (outcome === 'timeout') {
      return {
        ...receiptBase(args, await digestOrEmpty(), startedAt, now),
        verdict: 'timeout',
        reasons: ['evaluator_timeout'],
        checks: [],
        counters: EMPTY_COUNTERS,
      };
    }
    return outcome;
  } catch {
    return {
      ...receiptBase(args, await digestOrEmpty(), startedAt, now),
      verdict: 'error',
      reasons: ['evaluator_error'],
      checks: [],
      counters: EMPTY_COUNTERS,
    };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
