/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ENTITY RESOLUTION API (reconcile cascade)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * The engine behind the reconcile skill. NON-PII entities only: programs,
 * grants, funders. The cascade runs candidate generation (blocking) ->
 * deterministic exact-key -> probabilistic fuzzy name-key scoring -> LLM
 * adjudication on the ambiguous band, with confidence thresholds that split each
 * pair into auto-merge (high) / human-merge queue (ambiguous) / distinct (low).
 *
 * A merge is a governed write: auto-merge records survivorship provenance and an
 * audit entry; ambiguous pairs become a `phil_work_items` human-merge queue
 * entry through the existing `assistantActions` governed path. Uncertain pairs
 * are NEVER silently merged, and no merge is written from a model loop without a
 * work item. Donor / beneficiary dedup is the held PII wave and is refused.
 *
 * Usage:
 *   import { entityResolutionApi } from '@/api';
 *   const result = await entityResolutionApi.reconcileEntities({
 *     kind: 'program',
 *     records,
 *     context: { nonprofitId },
 *   });
 *
 * No `any`.
 */

import {
  reconcileEntities,
  classifyByThreshold,
  DEFAULT_THRESHOLDS,
} from './entityResolution/cascade';
import { generateCandidatePairs, scoreEntityPair } from './entityResolution/matching';
import { mergeWithSurvivorship } from './entityResolution/survivorship';
import { defaultGovernanceGateway } from './entityResolution/governanceGateway';

export type {
  AdjudicationResult,
  EntityAdjudicator,
  GovernanceGateway,
  GovernanceOutcome,
  MergeBand,
  MergeDecision,
  ReconcileContext,
  ReconcileInput,
  ReconcileResult,
  ReconcileThresholds,
  ResolvableEntity,
  ResolvableEntityKind,
  RequestedEntityKind,
  SurvivorshipResult,
} from './entityResolution/types';

/** Public entity-resolution surface. Pure cascade primitives plus the runner. */
export const entityResolutionApi = {
  /** Run the full cascade over a NON-PII record set. */
  reconcileEntities,
  /** Blocking candidate generation. */
  generateCandidatePairs,
  /** Deterministic + fuzzy score for a single pair. */
  scoreEntityPair,
  /** Per-field survivorship merge using the provenance contract. */
  mergeWithSurvivorship,
  /** Route a combined score into a confidence band. */
  classifyByThreshold,
  /** Default governance gateway (work-item path). Override per call when testing. */
  defaultGovernanceGateway,
  /** Safe default thresholds. */
  DEFAULT_THRESHOLDS,
};

export {
  reconcileEntities,
  generateCandidatePairs,
  scoreEntityPair,
  mergeWithSurvivorship,
  classifyByThreshold,
  defaultGovernanceGateway,
  DEFAULT_THRESHOLDS,
};
