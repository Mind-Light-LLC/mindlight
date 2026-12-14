/**
 * The typed extracted-requirement contract plus a tolerant normalizer.
 *
 * An extracted requirement is one auditable row the NOFO parser already surfaces
 * during intake: a deadline, a funding limit, an eligibility criterion, a required
 * section, a required attachment, or a review criterion. Each row carries a `kind`
 * discriminator, a label, an optional value, and an optional citation pointing back
 * to the exact NOFO passage it came from. Rows are persisted in the loosely-typed
 * table `grant_extracted_requirements`.
 *
 * `readExtractedRequirement` mirrors `readEligibilityTrail`: it never throws,
 * tolerates shape drift from an older or future writer, coerces a citation to null
 * when nothing is citable, drops rows with an unknown `kind` (rather than misfiling
 * them under a default), and drops rows with a blank label. No `any`, no em dashes.
 */

/**
 * Row discriminator. An unknown value drops the row rather than misfiling it.
 *
 * The first six are application-side: what the org owes before it submits.
 * `reporting` is the one post-award kind, added because a grant an org is
 * actively operating has obligations the other six cannot express, and because
 * its timing is usually a rule ("90 days after the budget period ends") rather
 * than a date. Kept distinct from `deadline` for exactly that reason: a
 * `deadline` row is expected to carry a date, and a reporting rule must never be
 * flattened into a fabricated one. Mirrors the CHECK constraint in
 * `20260811172740_grant_requirement_kind_reporting.sql`.
 */
export type RequirementKind =
  | 'deadline'
  | 'funding'
  | 'eligibility'
  | 'section'
  | 'attachment'
  | 'review_criterion'
  | 'reporting';

const KIND_VALUES: ReadonlySet<string> = new Set<RequirementKind>([
  'deadline',
  'funding',
  'eligibility',
  'section',
  'attachment',
  'review_criterion',
  'reporting',
]);

/**
 * One normalized citation ref. Reads the on-disk `doc_id` / `page` / `snippet`
 * keys. Coerced to null by the caller when every field is blank, so an un-cited
 * row renders no chip rather than an empty one.
 */
export interface RequirementCitation {
  /** Source doc anchor; '' when the parser gave no anchor. */
  docId: string;
  /** Page or section anchor; '' when absent. */
  page: string;
  /** Exact NOFO passage the requirement was derived from. Never fabricated. */
  snippet: string;
}

/** One normalized extracted requirement row. */
export interface ExtractedRequirement {
  id: string;
  applicationId: string;
  kind: RequirementKind;
  label: string;
  /** Free-text value (an ISO date, a dollar amount, a note); null when absent. */
  value: string | null;
  /** Null when the parser could point to no passage. Never a fabricated snippet. */
  citation: RequirementCitation | null;
  /** Parser confidence when present; null otherwise. */
  confidence: number | null;
  source: string;
  /** Provenance stamp; null when the parser did not stamp one. */
  modelVersion: string | null;
  orderIndex: number;
  createdAt: string;
}

/**
 * Insert shape written by the intake path. `id` and `created_at` are DB-defaulted,
 * `tenant_id` is a generated column, so neither is supplied here. Keys are the
 * on-disk snake_case column names.
 */
export interface ExtractedRequirementInsert {
  application_id: string;
  nonprofit_id: string;
  kind: RequirementKind;
  label: string;
  value?: string | null;
  citation?: { doc_id: string; page: string; snippet: string } | null;
  confidence?: number | null;
  source?: string;
  model_version?: string | null;
  order_index?: number;
}

/** True for a non-null object (arrays included; callers narrow further). */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Trimmed-tolerant string field, or a fallback when absent or not a string. */
function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/**
 * Coerce a value to a finite number, or null. Tolerates a numeric string (parser
 * drift) by parsing it; a non-finite result nulls the field.
 */
function readNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Normalize a citation ref. Returns null when there is nothing citable (no object,
 * or every field blank). Reads the on-disk `doc_id` / `page` / `snippet` keys and
 * coerces missing keys to ''.
 */
function readCitation(value: unknown): RequirementCitation | null {
  if (!isObject(value)) return null;
  const docId = readString(value.doc_id ?? value.docId);
  const page = readString(value.page);
  const snippet = readString(value.snippet);
  if (docId.trim().length === 0 && page.trim().length === 0 && snippet.trim().length === 0) {
    return null;
  }
  return { docId, page, snippet };
}

/** Coerce a value to a known kind, or null (dropped by the caller) when unknown. */
function readKind(value: unknown): RequirementKind | null {
  return typeof value === 'string' && KIND_VALUES.has(value) ? (value as RequirementKind) : null;
}

/**
 * Tolerant reader for one `grant_extracted_requirements` row. Returns null (dropped
 * by the caller) when the entry is not an object, carries an unknown kind, or has a
 * blank label, so shape drift never surfaces a misfiled or empty row. Never throws.
 */
export function readExtractedRequirement(value: unknown): ExtractedRequirement | null {
  if (!isObject(value) || Array.isArray(value)) return null;

  const kind = readKind(value.kind);
  if (kind === null) return null;

  const label = readString(value.label).trim();
  if (label.length === 0) return null;

  const valueRaw = value.value;
  const normalizedValue =
    typeof valueRaw === 'string' && valueRaw.trim().length > 0 ? valueRaw : null;

  const orderIndexRaw = value.order_index ?? value.orderIndex;
  const orderIndex =
    typeof orderIndexRaw === 'number' && Number.isFinite(orderIndexRaw) ? orderIndexRaw : 0;

  return {
    id: readString(value.id),
    applicationId: readString(value.application_id ?? value.applicationId),
    kind,
    label,
    value: normalizedValue,
    citation: readCitation(value.citation),
    confidence: readNumberOrNull(value.confidence),
    source: readString(value.source, 'nofo-parser'),
    modelVersion:
      typeof value.model_version === 'string'
        ? value.model_version
        : typeof value.modelVersion === 'string'
          ? value.modelVersion
          : null,
    orderIndex,
    createdAt: readString(value.created_at ?? value.createdAt),
  };
}

/**
 * Tolerant reader for an array of rows. Returns [] for null / non-array input and
 * drops any entry the single-row reader rejects. Never throws.
 */
export function readExtractedRequirements(value: unknown): ExtractedRequirement[] {
  if (!Array.isArray(value)) return [];
  const rows: ExtractedRequirement[] = [];
  for (const entry of value) {
    const row = readExtractedRequirement(entry);
    if (row) rows.push(row);
  }
  return rows;
}
