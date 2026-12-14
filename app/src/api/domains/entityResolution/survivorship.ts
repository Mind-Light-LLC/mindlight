/**
 * Entity resolution - survivorship.
 *
 * When two NON-PII records merge, decide which source wins each field using the
 * Wave 0 provenance contract (`@/types/provenance`): higher ladder level wins;
 * ties break by categorical confidence, then recency, then incumbent (left).
 * The result records the winner and reason per field for the audit trail.
 *
 * No `any`.
 */

import {
  deriveVerificationLevel,
  levelRank,
  type SourceAttribution,
  type SourceAttributionMap,
  type SourceConfidence,
} from '@/types/provenance';
import type { ResolvableEntity, SurvivorshipFieldResolution, SurvivorshipResult } from './types';

type FieldValue = string | number | boolean | null;
type AttributeMap = Record<string, FieldValue>;

const CONFIDENCE_RANK: Record<SourceConfidence, number> = {
  low: 0,
  medium: 1,
  high: 2,
};

/** Resolve the ladder rank of an attribution (deriving the level when absent). */
function attributionRank(attribution: SourceAttribution | undefined): number {
  if (!attribution) return -1;
  const level =
    attribution.verification_level ??
    deriveVerificationLevel({
      source: attribution.source,
      evidence: attribution.evidence,
      source_confidence: attribution.source_confidence,
    });
  return levelRank(level);
}

/** Numeric confidence rank; missing attribution sorts lowest. */
function confidenceRank(attribution: SourceAttribution | undefined): number {
  if (!attribution) return -1;
  return CONFIDENCE_RANK[attribution.source_confidence];
}

/** Millis since epoch of an attribution's ingestion; missing sorts oldest. */
function ingestedAtMillis(attribution: SourceAttribution | undefined): number {
  if (!attribution) return -1;
  const ms = Date.parse(attribution.ingested_at);
  return Number.isFinite(ms) ? ms : -1;
}

/**
 * Decide the winning side for one field. Order: ladder rank, then confidence,
 * then recency, then incumbent (left). Returns the winner and a human reason.
 */
function resolveField(
  field: string,
  leftAttribution: SourceAttribution | undefined,
  rightAttribution: SourceAttribution | undefined,
): SurvivorshipFieldResolution {
  const leftLadder = attributionRank(leftAttribution);
  const rightLadder = attributionRank(rightAttribution);
  if (leftLadder !== rightLadder) {
    const winner = leftLadder > rightLadder ? 'left' : 'right';
    return { field, winner, reason: 'higher verification ladder level' };
  }

  const leftConfidence = confidenceRank(leftAttribution);
  const rightConfidence = confidenceRank(rightAttribution);
  if (leftConfidence !== rightConfidence) {
    const winner = leftConfidence > rightConfidence ? 'left' : 'right';
    return { field, winner, reason: 'higher source confidence at equal ladder level' };
  }

  const leftIngested = ingestedAtMillis(leftAttribution);
  const rightIngested = ingestedAtMillis(rightAttribution);
  if (leftIngested !== rightIngested) {
    const winner = leftIngested > rightIngested ? 'left' : 'right';
    return { field, winner, reason: 'more recently ingested at equal confidence' };
  }

  return { field, winner: 'left', reason: 'incumbent retained on full tie' };
}

/** Collect the union of attribute field names across both records. */
function fieldUnion(left: AttributeMap, right: AttributeMap): string[] {
  const fields = new Set<string>();
  for (const key of Object.keys(left)) fields.add(key);
  for (const key of Object.keys(right)) fields.add(key);
  return [...fields].sort();
}

/**
 * Merge two NON-PII records with per-field survivorship. The `name` is treated
 * as a survivorship field alongside `attributes`. Returns the merged values,
 * the winning side's attribution per field, and the per-field decisions.
 */
export function mergeWithSurvivorship(
  left: ResolvableEntity,
  right: ResolvableEntity,
  leftAttributions: SourceAttributionMap = left.attributions ?? {},
  rightAttributions: SourceAttributionMap = right.attributions ?? {},
): SurvivorshipResult {
  const leftValues: AttributeMap = { name: left.name, ...(left.attributes ?? {}) };
  const rightValues: AttributeMap = { name: right.name, ...(right.attributes ?? {}) };

  const merged: AttributeMap = {};
  const attributions: SourceAttributionMap = {};
  const resolutions: SurvivorshipFieldResolution[] = [];

  for (const field of fieldUnion(leftValues, rightValues)) {
    const hasLeft = Object.prototype.hasOwnProperty.call(leftValues, field);
    const hasRight = Object.prototype.hasOwnProperty.call(rightValues, field);

    // When only one side has the field, that side wins by default.
    if (hasLeft && !hasRight) {
      merged[field] = leftValues[field];
      if (leftAttributions[field]) attributions[field] = leftAttributions[field];
      resolutions.push({ field, winner: 'left', reason: 'only the left record has this field' });
      continue;
    }
    if (hasRight && !hasLeft) {
      merged[field] = rightValues[field];
      if (rightAttributions[field]) attributions[field] = rightAttributions[field];
      resolutions.push({ field, winner: 'right', reason: 'only the right record has this field' });
      continue;
    }

    const resolution = resolveField(field, leftAttributions[field], rightAttributions[field]);
    resolutions.push(resolution);
    if (resolution.winner === 'left') {
      merged[field] = leftValues[field];
      if (leftAttributions[field]) attributions[field] = leftAttributions[field];
    } else {
      merged[field] = rightValues[field];
      if (rightAttributions[field]) attributions[field] = rightAttributions[field];
    }
  }

  return { merged, attributions, resolutions };
}
