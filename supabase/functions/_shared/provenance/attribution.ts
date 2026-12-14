/**
 * Provenance attribution helpers — Edge (Deno) runtime.
 *
 * Build and validate `SourceAttribution` records. No `any`:
 * `validateAttribution` takes `unknown` and narrows via an explicit type guard;
 * no helper throws on bad input.
 *
 * DUPLICATION IS INTENTIONAL — mirrored in `src/types/provenance.ts`. No
 * cross-runtime import.
 */

import type {
  SourceAttribution,
  SourceConfidence,
  SourceKind,
  VerificationLevel,
} from './types.ts';
import { deriveVerificationLevel } from './ladder.ts';

const SOURCE_KINDS: readonly SourceKind[] = [
  'self_attested',
  'irs_990',
  'irs_bmf',
  'candid',
  'website_crawl',
  'phil_suggestion',
  'cross_source',
  'independent_eval',
  'controlled_capture',
];

const SOURCE_CONFIDENCES: readonly SourceConfidence[] = ['low', 'medium', 'high'];

const VERIFICATION_LEVELS: readonly VerificationLevel[] = ['L0', 'L1', 'L2', 'L3', 'L4'];

/** Per-source default confidence when the caller does not supply one. */
const DEFAULT_CONFIDENCE: Record<SourceKind, SourceConfidence> = {
  self_attested: 'low',
  website_crawl: 'medium',
  phil_suggestion: 'medium',
  cross_source: 'high',
  irs_990: 'high',
  irs_bmf: 'high',
  candid: 'high',
  controlled_capture: 'high',
  independent_eval: 'high',
};

function isSourceKind(value: unknown): value is SourceKind {
  return typeof value === 'string' && SOURCE_KINDS.includes(value as SourceKind);
}

function isSourceConfidence(value: unknown): value is SourceConfidence {
  return typeof value === 'string' && SOURCE_CONFIDENCES.includes(value as SourceConfidence);
}

function isVerificationLevel(value: unknown): value is VerificationLevel {
  return typeof value === 'string' && VERIFICATION_LEVELS.includes(value as VerificationLevel);
}

/** True for a valid UTC ISO 8601 timestamp string. */
function isIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0) return false;
  const ms = Date.parse(value);
  return Number.isFinite(ms);
}

/**
 * Build a fully formed attribution record with `verification_level` derived.
 *
 * Defaults: `source_confidence` per the source floor table; `ingested_at` to
 * `new Date().toISOString()`; `evidence` to `null`. The derived level honors
 * the honest-framing rules in `ladder.ts` (a self-claim or an evidence-less
 * crawl stays at L0).
 */
export function buildAttribution(input: {
  source: SourceKind;
  source_ref: string;
  source_confidence?: SourceConfidence;
  ingested_at?: string;
  evidence?: string | null;
}): SourceAttribution {
  const source_confidence = input.source_confidence ?? DEFAULT_CONFIDENCE[input.source];
  const evidence = input.evidence ?? null;
  const ingested_at = input.ingested_at ?? new Date().toISOString();
  const verification_level = deriveVerificationLevel({
    source: input.source,
    evidence,
    source_confidence,
  });
  return {
    source: input.source,
    source_ref: input.source_ref,
    source_confidence,
    ingested_at,
    evidence,
    verification_level,
  };
}

/**
 * Validate an unknown value as a `SourceAttribution`. Returns a discriminated
 * result; never throws. An unknown / future `source`, a non-ISO `ingested_at`,
 * or a wrong field type yields `{ ok: false, errors }`. A missing
 * `verification_level` is allowed (legacy rows derive it on demand); when
 * present it must be a valid level.
 */
export function validateAttribution(
  value: unknown,
): { ok: true; value: SourceAttribution } | { ok: false; errors: string[] } {
  const errors: string[] = [];

  if (typeof value !== 'object' || value === null) {
    return { ok: false, errors: ['attribution must be an object'] };
  }
  const v = value as Record<string, unknown>;

  if (!isSourceKind(v.source)) {
    errors.push(`source must be a known SourceKind, got ${JSON.stringify(v.source)}`);
  }
  if (typeof v.source_ref !== 'string' || v.source_ref.length === 0) {
    errors.push('source_ref must be a non-empty string');
  }
  if (!isSourceConfidence(v.source_confidence)) {
    errors.push("source_confidence must be 'low' | 'medium' | 'high'");
  }
  if (!isIsoTimestamp(v.ingested_at)) {
    errors.push('ingested_at must be a valid ISO 8601 timestamp');
  }
  if (!(v.evidence === null || typeof v.evidence === 'string')) {
    errors.push('evidence must be a string or null');
  }
  if (v.verification_level !== undefined && !isVerificationLevel(v.verification_level)) {
    errors.push('verification_level, when present, must be L0..L4');
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: v as unknown as SourceAttribution };
}
