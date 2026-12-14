import type { CertificationStatus } from './connectorContract.ts';
import { FIELD_MATCHERS } from './connectorFieldMatchers.ts';
import {
  PROVIDER_ALIASES,
  PROVIDER_DEFINITIONS,
  type ProviderDefinition,
} from './connectorRegistry.ts';

// The provider surface is data and lives in connectorRegistry.ts. It is
// re-exported here so every existing import of this module keeps working.
export {
  CANONICAL_SCHEMA_SPEC,
  DEFAULT_MAPPING_VERSION,
  PROVIDER_ALIASES,
  PROVIDER_DEFINITIONS,
} from './connectorRegistry.ts';
export type { AuthType, ConnectorCategory, ProviderDefinition } from './connectorRegistry.ts';

function normalizeNumericRecord(record: Record<string, any> = {}) {
  return Object.fromEntries(
    Object.entries(record).map(([key, value]) => [key, Number(value || 0)]),
  );
}

function percentDelta(previous: number, current: number) {
  if (!previous && !current) return 0;
  if (!previous) return 1;
  return Math.abs(current - previous) / Math.abs(previous);
}

export function normalizeProviderKey(provider = '') {
  const lowered = String(provider || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  return PROVIDER_ALIASES[lowered] || lowered;
}

export function getProviderDefinition(provider = ''): ProviderDefinition & { provider: string } {
  const normalized = normalizeProviderKey(provider);
  const definition = PROVIDER_DEFINITIONS[normalized] || {
    category: 'crm',
    authType: 'manual',
    primaryEligible: false,
    capabilities: ['discover_schema', 'full_sync', 'incremental_sync', 'reconcile'],
    sourceObjects: [],
  };

  return {
    provider: normalized,
    // An unregistered provider is read-only, and so is a registered one that
    // declares nothing. Never inherit a write capability by omission.
    writeOperations: [],
    ...definition,
  };
}

/**
 * Suggest a canonical target for each source column.
 *
 * `entity` scopes the search to one canonical object, and a delivery connector
 * MUST pass it. Matching is first-wins over a flat list with the donor matchers
 * declared first, so an unscoped `first_name` on a client export resolves to
 * `constituent.first_name`. That is not a near-miss, it is a client row filed as
 * a donor. Omitting `entity` keeps the original behaviour for every existing
 * caller, all of which are donor and money connectors.
 */
export function previewFieldMappings({
  sourceFields = [],
  entity,
}: {
  sourceFields?: string[];
  entity?: string;
}) {
  const pool = entity
    ? FIELD_MATCHERS.filter((candidate) => candidate.canonicalObject === entity)
    : FIELD_MATCHERS;

  return sourceFields.map((sourceField) => {
    const match = pool.find((candidate) =>
      candidate.patterns.some((pattern) => pattern.test(sourceField)),
    );

    return {
      sourceField,
      canonicalObject: match?.canonicalObject || null,
      canonicalField: match?.canonicalField || null,
      confidence: match ? 0.84 : 0.12,
      reason: match ? 'pattern_match' : 'no_match',
    };
  });
}

export function computeReconciliation({
  sourceTotals = {},
  canonicalTotals = {},
  amountTolerance = 0.02,
  countTolerance = 0,
}: {
  sourceTotals?: Record<string, any>;
  canonicalTotals?: Record<string, any>;
  amountTolerance?: number;
  countTolerance?: number;
}) {
  const normalizedSource = normalizeNumericRecord(sourceTotals);
  const normalizedCanonical = normalizeNumericRecord(canonicalTotals);
  const keys = Array.from(
    new Set([...Object.keys(normalizedSource), ...Object.keys(normalizedCanonical)]),
  );

  const comparisons = keys.map((key) => {
    const expected = normalizedSource[key] || 0;
    const actual = normalizedCanonical[key] || 0;
    const difference = actual - expected;
    const isAmountKey = /amount|revenue|total/i.test(key);
    const tolerance = isAmountKey ? amountTolerance : countTolerance;
    const allowedDifference = isAmountKey
      ? Math.abs(expected || actual || 1) * tolerance
      : tolerance;

    return {
      key,
      expected,
      actual,
      difference,
      withinTolerance: Math.abs(difference) <= allowedDifference,
      tolerance,
    };
  });

  const mismatches = comparisons.filter((comparison) => !comparison.withinTolerance);
  const status =
    mismatches.length === 0
      ? 'passed'
      : mismatches.every((item) => /amount|revenue|total/i.test(item.key))
        ? 'degraded'
        : 'failed';

  return {
    status,
    mismatchCount: mismatches.length,
    comparisons,
    sourceTotals: normalizedSource,
    canonicalTotals: normalizedCanonical,
  };
}

export function detectDriftSignals({
  sourceFields = [],
  mappedFields = [],
  previousTotals = {},
  currentTotals = {},
}: {
  sourceFields?: string[];
  mappedFields?: string[];
  previousTotals?: Record<string, any>;
  currentTotals?: Record<string, any>;
}) {
  const normalizedPrevious = normalizeNumericRecord(previousTotals);
  const normalizedCurrent = normalizeNumericRecord(currentTotals);
  const preview = previewFieldMappings({ sourceFields });
  const unmatchedFields = preview
    .filter((mapping) => !mapping.canonicalField)
    .map((mapping) => mapping.sourceField);
  const normalizedMapped = new Set(mappedFields.map((field) => field.toLowerCase()));
  const signals: Array<Record<string, any>> = [];

  if (unmatchedFields.length > 0) {
    signals.push({
      type: 'unmapped_fields',
      severity: unmatchedFields.length > 5 ? 'high' : 'medium',
      message: `${unmatchedFields.length} source fields do not have canonical mappings.`,
      fields: unmatchedFields,
    });
  }

  preview
    .filter(
      (mapping) =>
        mapping.canonicalField && !normalizedMapped.has(mapping.sourceField.toLowerCase()),
    )
    .forEach((mapping) => {
      signals.push({
        type: 'mapping_not_persisted',
        severity: 'low',
        message: `Suggested mapping for ${mapping.sourceField} has not been saved.`,
        field: mapping.sourceField,
        suggestedCanonicalField: mapping.canonicalField,
      });
    });

  Object.entries(normalizedCurrent).forEach(([key, currentValue]) => {
    const previousValue = normalizedPrevious[key] || 0;
    if (!previousValue && !currentValue) return;
    const delta = percentDelta(previousValue, currentValue);
    if (delta >= 0.2) {
      signals.push({
        type: currentValue < previousValue ? 'count_drop' : 'count_spike',
        severity: delta >= 0.5 ? 'high' : 'medium',
        key,
        previousValue,
        currentValue,
        delta,
        message: `${key} changed by ${(delta * 100).toFixed(1)}% compared with the prior run.`,
      });
    }
  });

  return signals;
}

export function deriveCertificationStatus({
  reconciliation,
  driftSignals = [],
  errorCount = 0,
}: {
  reconciliation?: Record<string, any>;
  driftSignals?: Array<Record<string, any>>;
  errorCount?: number;
}): CertificationStatus {
  if (errorCount > 0) return 'degraded';
  if ((reconciliation?.status || 'passed') === 'failed') return 'degraded';
  if (driftSignals.some((signal) => signal.severity === 'high')) return 'degraded';
  return 'internal_verified';
}
