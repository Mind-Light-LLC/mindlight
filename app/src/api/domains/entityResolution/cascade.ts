/**
 * Entity resolution - cascade orchestration and threshold routing.
 *
 * Stages, in order, for NON-PII entities (programs, grants, funders):
 *   1. Candidate generation (blocking).
 *   2. Deterministic exact-key match (EIN / externalId / canonicalUrl).
 *   3. Probabilistic fuzzy name-key scoring.
 *   4. LLM adjudication, ONLY for pairs in the ambiguous band.
 * Confidence thresholds split each pair into auto-merge / human-merge / distinct.
 *
 * Safety: uncertain pairs are never silently merged; on adjudicator error a pair
 * fails safe to the human-merge queue. A merge is a governed write and is routed
 * through the injected `GovernanceGateway` (never a direct row mutation here).
 * Donor / beneficiary kinds are refused (held PII wave).
 *
 * No `any`.
 */

import { generateCandidatePairs, scoreEntityPair } from './matching';
import { mergeWithSurvivorship } from './survivorship';
import { defaultGovernanceGateway } from './governanceGateway';
import type {
  AdjudicationResult,
  EntityCandidatePair,
  EntityPairScore,
  GovernanceOutcome,
  MergeBand,
  MergeDecision,
  ReconcileContext,
  ReconcileDeps,
  ReconcileInput,
  ReconcileResult,
  ReconcileThresholds,
  ResolvableEntityKind,
  RequestedEntityKind,
  SupportedReconcileResult,
  UnsupportedEntityKind,
} from './types';

/** Safe default thresholds (combined score 0..1). Tune against real data. */
export const DEFAULT_THRESHOLDS: ReconcileThresholds = {
  autoMergeAt: 0.92,
  humanMergeAt: 0.72,
};

const SUPPORTED_KINDS: readonly ResolvableEntityKind[] = ['program', 'grant', 'funder'];
const UNSUPPORTED_KINDS: readonly UnsupportedEntityKind[] = ['donor', 'beneficiary'];

/** Above which adjudicator confidence a `same` verdict may auto-merge. */
const ADJUDICATION_AUTO_CONFIDENCE = 0.85;

function isUnsupportedKind(kind: RequestedEntityKind): kind is UnsupportedEntityKind {
  return (UNSUPPORTED_KINDS as readonly string[]).includes(kind);
}

function isSupportedKind(kind: RequestedEntityKind): kind is ResolvableEntityKind {
  return (SUPPORTED_KINDS as readonly string[]).includes(kind);
}

/** Validate thresholds; fall back to defaults when incoherent. */
function resolveThresholds(candidate?: ReconcileThresholds): ReconcileThresholds {
  if (!candidate) return DEFAULT_THRESHOLDS;
  const { autoMergeAt, humanMergeAt } = candidate;
  const coherent =
    Number.isFinite(autoMergeAt) &&
    Number.isFinite(humanMergeAt) &&
    autoMergeAt > humanMergeAt &&
    autoMergeAt <= 1 &&
    humanMergeAt >= 0;
  return coherent ? candidate : DEFAULT_THRESHOLDS;
}

/**
 * Route a combined score into a band. Boundaries lean to the safer band: only a
 * score strictly above `autoMergeAt` auto-merges; at-or-above `humanMergeAt`
 * (and not auto) queues for a human; everything else is distinct.
 */
export function classifyByThreshold(
  combined: number,
  thresholds: ReconcileThresholds = DEFAULT_THRESHOLDS,
): MergeBand {
  const t = resolveThresholds(thresholds);
  if (combined > t.autoMergeAt) return 'auto_merge';
  if (combined >= t.humanMergeAt) return 'human_merge';
  return 'distinct';
}

/**
 * Apply an adjudication verdict to an initial band. A confident `same` may lift
 * an ambiguous pair to auto-merge; `different` drops it to distinct; everything
 * else (including `uncertain`) stays in the human-merge queue. Adjudication
 * never overrides a deterministic auto-merge downward to a silent merge: it only
 * runs on the ambiguous band.
 */
function applyAdjudication(initial: MergeBand, adjudication: AdjudicationResult): MergeBand {
  if (initial !== 'human_merge') return initial;
  if (adjudication.verdict === 'same' && adjudication.confidence >= ADJUDICATION_AUTO_CONFIDENCE) {
    return 'auto_merge';
  }
  if (adjudication.verdict === 'different') return 'distinct';
  return 'human_merge';
}

/** Build the survivorship plan for a pair (left as incumbent). */
function planSurvivorship(pair: EntityCandidatePair) {
  return mergeWithSurvivorship(pair.left, pair.right);
}

/** Run the ambiguous-band adjudicator with fail-safe error handling. */
async function adjudicateSafely(
  pair: EntityCandidatePair,
  score: EntityPairScore,
  deps: ReconcileDeps,
): Promise<AdjudicationResult | null> {
  if (!deps.adjudicator) return null;
  try {
    return await deps.adjudicator(pair, score);
  } catch {
    // Fail safe: a failed adjudication must not promote a merge.
    return {
      verdict: 'uncertain',
      confidence: 0,
      rationale: 'adjudicator unavailable; held for human review',
    };
  }
}

/** Produce the routed decision for one candidate pair. */
async function decidePair(
  pair: EntityCandidatePair,
  thresholds: ReconcileThresholds,
  deps: ReconcileDeps,
): Promise<MergeDecision> {
  const score = scoreEntityPair(pair.left, pair.right);
  const initialBand = classifyByThreshold(score.combined, thresholds);

  // LLM adjudication only on the ambiguous band.
  let band = initialBand;
  let adjudication: AdjudicationResult | undefined;
  if (initialBand === 'human_merge') {
    const verdict = await adjudicateSafely(pair, score, deps);
    if (verdict) {
      adjudication = verdict;
      band = applyAdjudication(initialBand, verdict);
    }
  }

  const survivorship = band === 'distinct' ? undefined : planSurvivorship(pair);
  return { pair, score, band, adjudication, survivorship };
}

/**
 * Run the full cascade over a NON-PII record set. Returns typed decisions plus
 * the governance outcomes for auto-merge and human-merge routing. Donor and
 * beneficiary kinds are refused with a clear not-supported result.
 */
export async function reconcileEntities(
  input: ReconcileInput,
  deps: ReconcileDeps = {},
): Promise<ReconcileResult> {
  if (isUnsupportedKind(input.kind)) {
    return {
      supported: false,
      kind: input.kind,
      reason:
        `Reconciling ${input.kind} records is not supported here. Donor and beneficiary dedup ` +
        'is the held PII wave (privacy-preserving record linkage / Bloom filters) and must be ' +
        'escalated, never run through this NON-PII cascade.',
      heldWave: 'pprl-bloom-filters',
    };
  }
  if (!isSupportedKind(input.kind)) {
    return {
      supported: false,
      kind: 'beneficiary',
      reason: `Unknown entity kind "${String(input.kind)}". Only program, grant, and funder are supported.`,
      heldWave: 'pprl-bloom-filters',
    };
  }

  const gateway = deps.gateway ?? defaultGovernanceGateway;
  const thresholds = resolveThresholds(deps.thresholds ?? input.thresholds);
  const ctx: ReconcileContext = input.context;

  const pairs = generateCandidatePairs(input.records);
  const decisions: MergeDecision[] = [];
  const autoMerged: GovernanceOutcome[] = [];
  const queuedForHuman: GovernanceOutcome[] = [];
  let distinctCount = 0;

  for (const pair of pairs) {
    const decision = await decidePair(pair, thresholds, deps);
    decisions.push(decision);

    if (decision.band === 'auto_merge') {
      autoMerged.push(await gateway.recordAutoMerge(decision, ctx));
    } else if (decision.band === 'human_merge') {
      queuedForHuman.push(await gateway.enqueueHumanMerge(decision, ctx));
    } else {
      distinctCount += 1;
    }
  }

  const result: SupportedReconcileResult = {
    supported: true,
    kind: input.kind,
    thresholds,
    decisions,
    autoMerged,
    queuedForHuman,
    distinctCount,
  };
  return result;
}
