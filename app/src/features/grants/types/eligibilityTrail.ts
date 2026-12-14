/**
 * The typed eligibility-trail contract plus a tolerant normalizer.
 *
 * The trail is the auditable record of an eligibility analysis: the overall
 * verdict, and one criterion per requirement with a pass / blocker / unknown
 * status, a plain-language reason, and an optional citation pointing back to the
 * NOFO passage it came from. It is persisted as the loosely-typed jsonb column
 * `nonprofit_grant_applications.eligibility_trail`.
 *
 * `readEligibilityTrail` mirrors `answerModel.readCitedEvidence`: it never
 * throws, tolerates shape drift from an older writer, coerces unknown enums to
 * their honest `'unknown'` default, and drops malformed criterion entries
 * rather than fabricating data. No `any`, no em dashes.
 */

/** Per-criterion verdict. Defaults to 'unknown' on malformed input. */
export type EligibilityStatus = 'pass' | 'blocker' | 'unknown';

/** Overall verdict. 'unknown' is a first-class honest state, never forced. */
export type EligibilityVerdict = 'eligible' | 'likely_eligible' | 'unknown' | 'ineligible';

const STATUS_VALUES: ReadonlySet<string> = new Set<EligibilityStatus>([
  'pass',
  'blocker',
  'unknown',
]);

const VERDICT_VALUES: ReadonlySet<string> = new Set<EligibilityVerdict>([
  'eligible',
  'likely_eligible',
  'unknown',
  'ineligible',
]);

/**
 * One normalized citation ref. Exactly the existing `cited_evidence` ref shape
 * (`{ kind, ref_id, snippet }`), so `CitationChip` and the rest of the grants
 * workspace read it without a parallel format.
 */
export interface EligibilityCitation {
  /** Source kind, e.g. 'nofo'. */
  kind: string;
  /** Page or section anchor; may be '' when the model gives no anchor. */
  refId: string;
  /** Exact NOFO passage the criterion was derived from. */
  snippet: string;
}

/** One normalized eligibility criterion. */
export interface EligibilityCriterion {
  label: string;
  status: EligibilityStatus;
  reason: string;
  /** Null when the model could point to no passage. Never a fabricated snippet. */
  citation: EligibilityCitation | null;
}

/** Provenance of the analysis, stamped at write time by the parser. */
export interface EligibilitySource {
  parser: string;
  parserVersion: string;
  ref: string;
}

/** The full auditable trail persisted on the application row. */
export interface EligibilityTrail {
  version: number;
  verdict: EligibilityVerdict;
  analyzedAt: string | null;
  source: EligibilitySource | null;
  criteria: EligibilityCriterion[];
}

/** True for a non-null object (arrays included; callers narrow further). */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Trimmed string field, or a fallback when absent or not a string. */
function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/** Coerce an arbitrary value to a known status, defaulting to 'unknown'. */
function readStatus(value: unknown): EligibilityStatus {
  return typeof value === 'string' && STATUS_VALUES.has(value)
    ? (value as EligibilityStatus)
    : 'unknown';
}

/** Coerce an arbitrary value to a known verdict, defaulting to 'unknown'. */
function readVerdict(value: unknown): EligibilityVerdict {
  return typeof value === 'string' && VERDICT_VALUES.has(value)
    ? (value as EligibilityVerdict)
    : 'unknown';
}

/**
 * Normalize a citation ref. Returns null when there is nothing citable (no
 * object, or every field blank) so an un-cited criterion renders no chip rather
 * than an empty one. Reads the on-disk `ref_id` key.
 */
function readCitation(value: unknown): EligibilityCitation | null {
  if (!isObject(value)) return null;
  const kind = readString(value.kind, 'source');
  const refId = readString(value.ref_id);
  const snippet = readString(value.snippet);
  if (refId.trim().length === 0 && snippet.trim().length === 0) return null;
  return { kind, refId, snippet };
}

/**
 * Normalize one criterion entry. Returns null (dropped by the caller) when the
 * entry is not an object or carries no usable label, so shape drift never
 * surfaces an empty row.
 */
function readCriterion(value: unknown): EligibilityCriterion | null {
  if (!isObject(value)) return null;
  const label = readString(value.label).trim();
  if (label.length === 0) return null;
  return {
    label,
    status: readStatus(value.status),
    reason: readString(value.reason).trim(),
    citation: readCitation(value.citation),
  };
}

/** Normalize the source provenance block, or null when absent or malformed. */
function readSource(value: unknown): EligibilitySource | null {
  if (!isObject(value)) return null;
  const parser = readString(value.parser).trim();
  if (parser.length === 0) return null;
  return {
    parser,
    parserVersion: readString(value.parser_version ?? value.parserVersion),
    ref: readString(value.ref),
  };
}

/**
 * Tolerant reader for the `eligibility_trail` jsonb column. Returns null for
 * null / non-object input; otherwise returns a safe trail with a coerced
 * verdict, a normalized (possibly empty) criteria array, and normalized source.
 * Never throws.
 */
export function readEligibilityTrail(value: unknown): EligibilityTrail | null {
  if (!isObject(value) || Array.isArray(value)) return null;

  const versionRaw = value.version;
  const version = typeof versionRaw === 'number' && Number.isFinite(versionRaw) ? versionRaw : 1;

  const analyzedAtRaw = value.analyzed_at ?? value.analyzedAt;
  const analyzedAt = typeof analyzedAtRaw === 'string' ? analyzedAtRaw : null;

  const criteria: EligibilityCriterion[] = [];
  if (Array.isArray(value.criteria)) {
    for (const entry of value.criteria) {
      const criterion = readCriterion(entry);
      if (criterion) criteria.push(criterion);
    }
  }

  return {
    version,
    verdict: readVerdict(value.verdict),
    analyzedAt,
    source: readSource(value.source),
    criteria,
  };
}
