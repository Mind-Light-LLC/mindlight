/**
 * Phil outcome event contract (canonical dual-runtime contract).
 *
 * Wave 0 of the continual learning loop. The first-class, append-only,
 * provenance-carrying outcome event for an executed Phil-drafted action, plus
 * the verification-weighted predicted-vs-actual feedback row and pure request
 * validator shared across the web application and Deno Edge functions.
 *
 * Zero external dependencies. No `any`. The validator takes `unknown` and
 * narrows via an explicit type guard; it never throws.
 */

type SourceKind =
  | 'self_attested'
  | 'irs_990'
  | 'irs_bmf'
  | 'candid'
  | 'website_crawl'
  | 'phil_suggestion'
  | 'cross_source'
  | 'independent_eval'
  | 'controlled_capture';

type SourceConfidence = 'low' | 'medium' | 'high';

/**
 * Ordinal verification ladder from self-attested (L0) to independent
 * evaluation (L4).
 */
export type VerificationLevel = 'L0' | 'L1' | 'L2' | 'L3' | 'L4';

/**
 * Per-field provenance record matching the mission_ledger JSONB shape.
 */
export interface SourceAttribution {
  /** Where this claim came from. */
  source: SourceKind;
  /** Stable per-source citation (URL, filing year + id, Candid record id, query hash). */
  source_ref: string;
  /** Categorical confidence; preserved from the existing JSONB shape. */
  source_confidence: SourceConfidence;
  /** UTC ISO 8601 of ingestion / capture. */
  ingested_at: string;
  /** Short verbatim span backing the claim; null when self-attested. */
  evidence: string | null;
  /** Derived ladder level. Optional on input and legacy rows; required on built records. */
  verification_level?: VerificationLevel;
}

/**
 * The kind of Phil action whose outcome is being recorded. Open string alias
 * (forward-compatible with new skills) with a documented near-closed set:
 * 'grant_outcome', 'program_update', 'campaign_result', 'budget_actual'.
 */
export type OutcomeActionKind = string;

/**
 * Divergence shape between a prediction and a realized actual.
 *   - `count`       : integer-ish counts (people served, applications).
 *   - `amount`      : monetary or continuous amounts (dollars, hours).
 *   - `rate`        : proportions (success rate, retention).
 *   - `categorical` : non-numeric outcomes (approved / rejected, tier).
 */
export type DivergenceKind = 'count' | 'amount' | 'rate' | 'categorical';

/**
 * Typed divergence. The grader NEVER invents a number the prediction / actual
 * did not supply: when an input is missing or non-numeric for a numeric kind,
 * `magnitude` and `signed_error` are 0 and `note` records the gap.
 */
export interface Divergence {
  /** Which comparison shape was used. */
  kind: DivergenceKind;
  /** Absolute size of the error. Always >= 0. */
  magnitude: number;
  /** actual - predicted for numeric kinds; 0 for categorical. */
  signed_error: number;
  /**
   * signed_error / |predicted| when predicted is a non-zero number; omitted
   * when undefined (never a divide-by-zero, never a fabricated ratio).
   */
  normalized_error?: number;
  /** Human-readable note (e.g. why inputs were insufficient, match/mismatch). */
  note?: string;
}

/**
 * The append-only outcome event. Mirror of the `phil_action_outcomes` row.
 * `id`, `recorded_at`, `recorded_by` are db-assigned defaults on insert and so
 * are optional on the in-memory event shape used to build an insert.
 */
export interface PhilActionOutcomeEvent {
  id?: string;
  nonprofit_id: string;
  run_id: string | null;
  work_item_id: string | null;
  action_kind: OutcomeActionKind;
  predicted: unknown;
  actual: unknown;
  verification_level: VerificationLevel;
  source_attribution: SourceAttribution;
  measurement_period: string | null;
  recorded_at?: string;
  recorded_by?: string;
}

/**
 * The verification-weighted feedback row. Mirror of the
 * `phil_prediction_feedback` row. `id` and `created_at` are db-assigned.
 */
export interface PhilPredictionFeedback {
  id?: string;
  outcome_id: string;
  nonprofit_id: string;
  run_id: string | null;
  predicted_value: unknown;
  actual_value: unknown;
  divergence: Divergence;
  verification_level: VerificationLevel;
  learning_weight: number;
  created_at?: string;
}

/**
 * Recorder request body. The shape the phil-outcome-recorder Edge function
 * accepts. Every write must carry EXACTLY ONE governance gate: either
 * `work_item_id` (an executed Phil work item) OR `grant_application_id` (a
 * human-approved grant application). Never both, never neither. The recorder
 * refuses to write nonprofit-loop outcomes without a gate. `grant_application_id`
 * is only valid when `action_kind === 'grant_outcome'`.
 */
export interface RecordOutcomeInput {
  nonprofit_id: string;
  work_item_id?: string;
  grant_application_id?: string;
  run_id?: string | null;
  action_kind: OutcomeActionKind;
  actual: unknown;
  predicted?: unknown;
  verification_level: VerificationLevel;
  source_attribution: SourceAttribution;
  measurement_period?: string | null;
  recorded_by?: string;
}

const VERIFICATION_LEVELS: readonly VerificationLevel[] = ['L0', 'L1', 'L2', 'L3', 'L4'];

function isVerificationLevel(value: unknown): value is VerificationLevel {
  return typeof value === 'string' && VERIFICATION_LEVELS.includes(value as VerificationLevel);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Validate an unknown request body as a `RecordOutcomeInput`. Returns a
 * discriminated result; never throws. Enforces the structural contract only;
 * the governance gate (work item must be executed) and source_attribution
 * deep-validation are enforced separately by the recorder.
 */
export function validateRecordOutcomeInput(
  value: unknown,
): { ok: true; value: RecordOutcomeInput } | { ok: false; errors: string[] } {
  const errors: string[] = [];

  if (typeof value !== 'object' || value === null) {
    return { ok: false, errors: ['body must be an object'] };
  }
  const v = value as Record<string, unknown>;

  if (!isNonEmptyString(v.nonprofit_id)) {
    errors.push('nonprofit_id must be a non-empty string');
  }

  // Governance gate: EXACTLY ONE of work_item_id OR grant_application_id.
  if (v.work_item_id !== undefined && typeof v.work_item_id !== 'string') {
    errors.push('work_item_id, when present, must be a string');
  }
  if (v.grant_application_id !== undefined && typeof v.grant_application_id !== 'string') {
    errors.push('grant_application_id, when present, must be a string');
  }
  const hasWorkItem = isNonEmptyString(v.work_item_id);
  const hasGrant = isNonEmptyString(v.grant_application_id);
  if (hasWorkItem && hasGrant) {
    errors.push(
      'exactly one governance gate: provide work_item_id OR grant_application_id, never both',
    );
  }
  if (!hasWorkItem && !hasGrant) {
    errors.push(
      'a governance gate is required: provide work_item_id OR grant_application_id (no write without one)',
    );
  }
  if (hasGrant && v.action_kind !== 'grant_outcome') {
    errors.push("grant_application_id is only valid when action_kind is 'grant_outcome'");
  }

  if (v.run_id !== undefined && v.run_id !== null && typeof v.run_id !== 'string') {
    errors.push('run_id, when present, must be a string or null');
  }
  if (!isNonEmptyString(v.action_kind)) {
    errors.push('action_kind must be a non-empty string');
  }
  if (!isVerificationLevel(v.verification_level)) {
    errors.push('verification_level must be one of L0..L4');
  }
  if (typeof v.source_attribution !== 'object' || v.source_attribution === null) {
    errors.push('source_attribution must be an object (a SourceAttribution record)');
  }
  if (
    v.measurement_period !== undefined &&
    v.measurement_period !== null &&
    typeof v.measurement_period !== 'string'
  ) {
    errors.push('measurement_period, when present, must be a string or null');
  }
  if (v.recorded_by !== undefined && typeof v.recorded_by !== 'string') {
    errors.push('recorded_by, when present, must be a string');
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: v as unknown as RecordOutcomeInput };
}
