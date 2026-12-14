/**
 * The typed eligibility-decision contract plus a tolerant normalizer.
 *
 * An eligibility decision is one auditable row layered on top of the
 * `eligibility_trail` the NOFO parser already writes. Each row records a
 * criterion label, a definite status (`pass | fail | needs_review`), the method
 * that produced it (`deterministic` field check, the `model`'s own verdict, or a
 * future `human` override), a plain-language reason, an optional citation carried
 * forward from the trail (never fabricated), and the org field ids the
 * deterministic check consulted. Rows live in the loosely-typed table
 * `grant_eligibility_decisions`.
 *
 * `readEligibilityDecision` mirrors `readExtractedRequirement`: it never throws,
 * tolerates shape drift from an older or future writer, coerces an unknown
 * `status` to the honest `needs_review` default, coerces an unknown `method` to
 * the trail-derived `model` default, coerces a citation to null when nothing is
 * citable, and drops rows with a blank label. No `any`, no em dashes.
 */

/** Decision status. An unknown value coerces to `needs_review`. */
export type DecisionStatus = 'pass' | 'fail' | 'needs_review';

/** Decision method. An unknown value coerces to `model`. */
export type DecisionMethod = 'deterministic' | 'model' | 'human';

const STATUS_VALUES: ReadonlySet<string> = new Set<DecisionStatus>([
  'pass',
  'fail',
  'needs_review',
]);

const METHOD_VALUES: ReadonlySet<string> = new Set<DecisionMethod>([
  'deterministic',
  'model',
  'human',
]);

/**
 * One normalized citation ref carried forward from the trail. Shape matches
 * EligibilityCitation (`{ kind, ref_id, snippet }`). Coerced to null by the
 * caller when nothing is citable, so an un-cited row renders no chip.
 */
export interface DecisionCitation {
  /** Source kind, e.g. 'nofo'. */
  kind: string;
  /** Page or section anchor; '' when the trail gave no anchor. */
  refId: string;
  /** Exact NOFO passage the decision was derived from. Never fabricated. */
  snippet: string;
}

/** One normalized decision row (read shape). */
export interface EligibilityDecision {
  id: string;
  applicationId: string;
  criterionLabel: string;
  /** Unknown value coerced to 'needs_review'. */
  status: DecisionStatus;
  /** Unknown value coerced to 'model'. */
  method: DecisionMethod;
  reason: string;
  /** Null when nothing citable. Never a fabricated snippet. */
  citation: DecisionCitation | null;
  /** [] when absent; the org field ids the deterministic check consulted. */
  fieldRefs: string[];
  orderIndex: number;
  createdAt: string;
}

/**
 * Insert shape written by the intake path. `id`, `created_at`, `updated_at` are
 * DB-defaulted and `tenant_id` is a generated column, so none is supplied here.
 * Keys are the on-disk snake_case column names.
 */
export interface EligibilityDecisionInsert {
  application_id: string;
  nonprofit_id: string;
  criterion_label: string;
  status: DecisionStatus;
  method: DecisionMethod;
  reason?: string;
  citation?: { kind: string; ref_id: string; snippet: string } | null;
  field_refs?: string[] | null;
  order_index?: number;
}

/** True for a non-null object (arrays included; callers narrow further). */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** String field, or a fallback when absent or not a string. */
function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/** Coerce a value to a known status, defaulting to the honest 'needs_review'. */
function readStatus(value: unknown): DecisionStatus {
  return typeof value === 'string' && STATUS_VALUES.has(value)
    ? (value as DecisionStatus)
    : 'needs_review';
}

/** Coerce a value to a known method, defaulting to the trail-derived 'model'. */
function readMethod(value: unknown): DecisionMethod {
  return typeof value === 'string' && METHOD_VALUES.has(value)
    ? (value as DecisionMethod)
    : 'model';
}

/**
 * Normalize a citation ref. Returns null when there is nothing citable (no
 * object, or `ref_id` and `snippet` both blank). Reads the on-disk `kind` /
 * `ref_id` / `snippet` keys and never fabricates a snippet.
 */
function readCitation(value: unknown): DecisionCitation | null {
  if (!isObject(value)) return null;
  const kind = readString(value.kind, 'source');
  const refId = readString(value.ref_id ?? value.refId);
  const snippet = readString(value.snippet);
  if (refId.trim().length === 0 && snippet.trim().length === 0) return null;
  return { kind, refId, snippet };
}

/**
 * Normalize the `field_refs` array. Returns [] for a non-array or missing value,
 * and keeps only the string entries.
 */
function readFieldRefs(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const refs: string[] = [];
  for (const entry of value) {
    if (typeof entry === 'string' && entry.trim().length > 0) refs.push(entry);
  }
  return refs;
}

/**
 * Tolerant reader for one `grant_eligibility_decisions` row. Returns null
 * (dropped by the caller) when the entry is not an object or has a blank label,
 * so shape drift never surfaces a misfiled or empty row. Never throws.
 */
export function readEligibilityDecision(value: unknown): EligibilityDecision | null {
  if (!isObject(value) || Array.isArray(value)) return null;

  const criterionLabel = readString(value.criterion_label ?? value.criterionLabel).trim();
  if (criterionLabel.length === 0) return null;

  const orderIndexRaw = value.order_index ?? value.orderIndex;
  const orderIndex =
    typeof orderIndexRaw === 'number' && Number.isFinite(orderIndexRaw) ? orderIndexRaw : 0;

  return {
    id: readString(value.id),
    applicationId: readString(value.application_id ?? value.applicationId),
    criterionLabel,
    status: readStatus(value.status),
    method: readMethod(value.method),
    reason: readString(value.reason).trim(),
    citation: readCitation(value.citation),
    fieldRefs: readFieldRefs(value.field_refs ?? value.fieldRefs),
    orderIndex,
    createdAt: readString(value.created_at ?? value.createdAt),
  };
}

/**
 * Tolerant reader for an array of rows. Returns [] for null / non-array input and
 * drops any entry the single-row reader rejects. Never throws.
 */
export function readEligibilityDecisions(value: unknown): EligibilityDecision[] {
  if (!Array.isArray(value)) return [];
  const rows: EligibilityDecision[] = [];
  for (const entry of value) {
    const row = readEligibilityDecision(entry);
    if (row) rows.push(row);
  }
  return rows;
}
