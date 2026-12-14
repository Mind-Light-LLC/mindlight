/**
 * Phil grant_outcome skill typed io + pure helpers (Edge / Deno runtime).
 *
 * The `commits_on_approve` decision-recording skill's type surface and
 * side-effect-free helpers. Per the distillation `<skill>.io.ts` pattern this module
 * is pure: no I/O, no provider, no DB, no `any`. It declares:
 *   - the human-confirmed decision input (`GrantOutcomeConfirmedInput`,
 *     `GrantOutcomeMetricInput`) and the addressed `GrantOutcomeInput`,
 *   - the loaded gate row `GrantOutcomeRow` (the gate columns: `status`,
 *     `submitted_date`),
 *   - the `GrantOutcomeWritePayload` (the EXACT decision columns the UPDATE touches
 *     plus the program-outcome insert rows, a TYPE invariant that CANNOT carry
 *     `status='awarded'`),
 *   - the `GrantOutcomePort` interface,
 *   - the `OutcomeGateDecision` discriminated result and the pure
 *     `evaluateOutcomeGate(row)`,
 *   - the funded/declined -> non-`'awarded'` status mapping, and
 *   - the bounded, em-dash-free user-visible copy.
 *
 * THE MONEY-SAFETY INVARIANT, expressed in the type system: the decision status the
 * write may set is the union `'declined' | 'submitted'` only. The literal `'awarded'`
 * is UNREPRESENTABLE in `OutcomeDecisionStatus`, so the write payload type itself
 * forbids the value that fires `public.on_grant_status_change`
 * (`baseline.sql:1799`). Recording a decision can never move money.
 *   - FUNDED: leave `status` UNCHANGED at `'submitted'`; record the fact in
 *     `decision_date` + `amount_awarded` (human-confirmed) + `notes`.
 *   - DECLINED: set `status='declined'` (an existing decided status; member of
 *     `DECIDED_STATUSES`), plus `decision_date` + `notes`; `amount_awarded` left
 *     untouched.
 *
 * The decision verdict and the awarded amount are pure HUMAN inputs threaded through
 * the entrypoint body; the model produces NEITHER. No cross-runtime import. No
 * `any`. No em dashes.
 */

import { DECIDED_STATUSES } from './grantReview.io.ts';

// ─── The status the recorded decision uses (the load-bearing money guarantee) ──

/**
 * The status a grant-application is in when a decision may be recorded. The gate
 * only records a decision for a `submitted` application.
 */
export const SUBMITTED_STATUS = 'submitted' as const;

/**
 * The decision status the write may set. `'awarded'` is UNREPRESENTABLE by
 * construction, so the port cannot fire the money trigger even if a caller tried.
 *   - `'declined'`  for a declined outcome (an existing decided status),
 *   - `'submitted'` for a funded outcome (status LEFT UNCHANGED; the decision is
 *     recorded in the decision columns, never via a status advance to `'awarded'`).
 */
export type OutcomeDecisionStatus = 'declined' | typeof SUBMITTED_STATUS;

/** The declined outcome sets this status. */
export const OUTCOME_STATUS_DECLINED = 'declined' as const;
/** The funded outcome leaves the status at `submitted` (it does NOT advance to awarded). */
export const OUTCOME_STATUS_FUNDED_UNCHANGED = SUBMITTED_STATUS;

/** The two outcomes a human may record. */
export type GrantOutcomeKind = 'funded' | 'declined';

// ─── Human-confirmed input (never model-supplied) ──────────────────────────────

/**
 * One measured program-outcome the human supplies. The model produces none of
 * these; they are human-entered measured results the continual loop later consumes.
 * `metricName` is the only required field; the rest is optional measurement detail.
 */
export interface GrantOutcomeMetricInput {
  /** FK to nonprofit_programs.id (UUID) or null. */
  programId?: string | null;
  /** Required, trimmed, non-empty. */
  metricName: string;
  /** Finite or null. */
  metricTarget?: number | null;
  /** Finite or null. */
  metricAchieved?: number | null;
  /** Free-form unit string. */
  metricUnit?: string | null;
  /** A daterange literal string or null. */
  measurementPeriod?: string | null;
  notes?: string | null;
}

/**
 * The HUMAN-CONFIRMED decision payload. The model produces NONE of these fields:
 * the verdict and the amount arrive on the entrypoint request body (human input).
 */
export interface GrantOutcomeConfirmedInput {
  /** Human-chosen: funded | declined. */
  outcome: GrantOutcomeKind;
  /** Human-entered; finite >= 0; ONLY meaningful for funded. */
  awardedAmount?: number | null;
  /** Human-entered; the provider MAY rephrase tone in a later enhancement, never invent. */
  decisionNotes?: string | null;
  /** Human-entered measured outcomes. */
  programOutcomes?: GrantOutcomeMetricInput[];
}

/** The skill input: the addressed application plus the human-confirmed decision. */
export interface GrantOutcomeInput {
  applicationId: string;
  confirmed: GrantOutcomeConfirmedInput;
}

// ─── Loaded row (the gate columns only) ────────────────────────────────────────

/**
 * The gate columns the decision read needs. A decision is recordable only when the
 * row is in `submitted` (and not already carrying a decision date / decided status).
 */
export interface GrantOutcomeRow {
  applicationId: string;
  status: string;
  submittedDate: string | null;
}

// ─── Program-outcome insert row ────────────────────────────────────────────────

/**
 * One row the port INSERTs into `public.nonprofit_program_outcomes`. Carries the
 * human-supplied measurement plus the mandatory `source_attribution` provenance the
 * port stamps as `phil:grant_outcome:<run_id>`. `attestation_id` is NOT set here
 * (attestation is a later, separate trust step), so the row stays org-private.
 */
export interface GrantOutcomeProgramRow {
  programId: string | null;
  metricName: string;
  metricTarget: number | null;
  metricAchieved: number | null;
  metricUnit: string | null;
  measurementPeriod: string | null;
  notes: string | null;
}

// ─── Write payload (the EXACT columns the UPDATE touches) ──────────────────────

/**
 * The decision write payload. The port UPDATEs ONLY the decision columns on the
 * identified row and INSERTs the program-outcome rows. `decisionStatus` is the
 * `'declined' | 'submitted'` union, so the literal `'awarded'` is absent BY
 * CONSTRUCTION. This is a TYPE invariant: the money trigger's `status='awarded'`
 * conjunct can never be satisfied from this path.
 */
export interface GrantOutcomeWritePayload {
  applicationId: string;
  nonprofitId: string;
  /** For source_attribution = 'phil:grant_outcome:<run_id>'. */
  runId: string;
  /** 'declined' | 'submitted', NEVER 'awarded'. */
  decisionStatus: OutcomeDecisionStatus;
  /** The outcome kind, retained for the audit digest. */
  outcome: GrantOutcomeKind;
  /** new Date().toISOString() at record time. */
  decisionDate: string;
  /** Human input; null for declined (the declined path never awards). */
  amountAwarded: number | null;
  /** Human input. */
  notes: string | null;
  /** Rows to INSERT into nonprofit_program_outcomes. */
  programOutcomes: GrantOutcomeProgramRow[];
}

/** The port's record result: whether the gated UPDATE matched a row + the audit row id. */
export interface GrantOutcomeWriteResult {
  /** True when the gated decision UPDATE actually matched a `submitted` row. */
  recorded: boolean;
  applicationId: string | null;
  /** How many program-outcome rows were inserted (0 when none supplied or on a race). */
  programOutcomesInserted: number;
  auditId: string | null;
}

// ─── The injectable port ───────────────────────────────────────────────────────

/**
 * The injectable DB seam. The skill depends only on this interface; tests inject a
 * fake (no live DB), and the entrypoint injects the real service-role port.
 */
export interface GrantOutcomePort {
  /** Read the gate columns for this org + application. Null when absent. */
  loadApplication(nonprofitId: string, applicationId: string): Promise<GrantOutcomeRow | null>;
  /**
   * Run the SINGLE gated decision UPDATE (decision columns only, NEVER
   * `status='awarded'`) with the gate re-asserted in SQL (`status='submitted'`),
   * INSERT the program-outcome rows with `source_attribution`, then write EXACTLY
   * ONE audit row on a successful decision. Audit-after-successful-write.
   */
  recordOutcome(payload: GrantOutcomeWritePayload): Promise<GrantOutcomeWriteResult>;
}

// ─── The outcome gate (pure) ───────────────────────────────────────────────────

/**
 * The decision gate result. `recordable` is the ONLY decision that authorizes a
 * write; every other decision is a refuse (no write).
 */
export type OutcomeGateDecision =
  | { kind: 'recordable' }
  | { kind: 'not_submitted' }
  | { kind: 'already_decided' }
  | { kind: 'missing' };

/** True when a status is decided (terminal) per the shared `DECIDED_STATUSES` list. */
export function isDecidedStatus(status: string): boolean {
  return DECIDED_STATUSES.includes(status.trim().toLowerCase());
}

/**
 * The pure decision gate. Order is load-bearing:
 *   1. a missing row is `missing`,
 *   2. a row already in a decided status (`submitted` is editable here, but
 *      `awarded` / `declined` / `dismissed` are terminal) OR already carrying a
 *      `submitted_date`-plus-decided status is `already_decided`,
 *   3. a row in `submitted` is `recordable`,
 *   4. any other (still-editable: `discovered`, `in_progress`, `saved`) status is
 *      `not_submitted`.
 *
 * `submitted` is the single recordable state: a decision is recorded only after the
 * application was submitted to the funder. A terminal status already carries a
 * decision, so recording again is refused (abstain over fabricate).
 */
export function evaluateOutcomeGate(row: GrantOutcomeRow | null): OutcomeGateDecision {
  if (!row) return { kind: 'missing' };
  const status = row.status.trim().toLowerCase();
  // A terminal status (awarded / declined / dismissed) is already decided. `submitted`
  // is a member of DECIDED_STATUSES too, but it is the recordable state, so it is
  // checked first and excluded from the terminal branch.
  if (status !== SUBMITTED_STATUS && isDecidedStatus(status)) {
    return { kind: 'already_decided' };
  }
  if (status === SUBMITTED_STATUS) return { kind: 'recordable' };
  return { kind: 'not_submitted' };
}

/**
 * Map a human-confirmed outcome to the non-`'awarded'` decision status the write
 * sets. FUNDED leaves the status at `submitted` (unchanged); DECLINED sets
 * `'declined'`. `'awarded'` is unrepresentable in the return type.
 */
export function outcomeDecisionStatus(outcome: GrantOutcomeKind): OutcomeDecisionStatus {
  return outcome === 'declined' ? OUTCOME_STATUS_DECLINED : OUTCOME_STATUS_FUNDED_UNCHANGED;
}

// ─── Input normalization (pure) ────────────────────────────────────────────────

/** Trim a string-or-nullish to a non-empty string, or null. */
export function trimOrNull(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** A finite number, or null (defensive against NaN / Infinity / non-number). */
export function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Normalize the human-supplied program-outcome inputs into the insert rows. Skips
 * an entry with no `metricName` (the only required field). Pure; never throws.
 */
export function normalizeProgramOutcomes(
  inputs: GrantOutcomeMetricInput[] | undefined,
): GrantOutcomeProgramRow[] {
  if (!Array.isArray(inputs)) return [];
  const rows: GrantOutcomeProgramRow[] = [];
  for (const input of inputs) {
    if (!input || typeof input !== 'object') continue;
    const metricName = trimOrNull(input.metricName);
    if (!metricName) continue;
    rows.push({
      programId: trimOrNull(input.programId),
      metricName,
      metricTarget: finiteOrNull(input.metricTarget),
      metricAchieved: finiteOrNull(input.metricAchieved),
      metricUnit: trimOrNull(input.metricUnit),
      measurementPeriod: trimOrNull(input.measurementPeriod),
      notes: trimOrNull(input.notes),
    });
  }
  return rows;
}

// ─── User-visible copy (bounded, em-dash-free, no domain) ──────────────────────

/** Bound on a single user-visible string. */
export const OUTCOME_TEXT_MAX = 240;

/** The em dash this copy must never contain (defensive bound; codepoint form so no raw glyph appears in source). */
const EM_DASH = String.fromCharCode(0x2014);

/** Bound a user-visible string to the cap and strip any em dash. Pure; never throws. */
export function boundOutcomeText(value: string): string {
  const stripped = value.includes(EM_DASH) ? value.split(EM_DASH).join(', ') : value;
  const trimmed = stripped.trim();
  return trimmed.length > OUTCOME_TEXT_MAX ? trimmed.slice(0, OUTCOME_TEXT_MAX) : trimmed;
}

/**
 * The record / refuse copy per gate decision. Names no domain, URL, or email, and
 * never claims the grant moved money (recording a decision never books income).
 */
export function renderOutcomeText(
  decision: OutcomeGateDecision,
  outcome?: GrantOutcomeKind,
): string {
  switch (decision.kind) {
    case 'recordable':
      return boundOutcomeText(
        outcome === 'declined'
          ? 'I recorded this grant decision as declined. No money was moved; the books are unchanged.'
          : 'I recorded this grant decision as funded. No money was moved; booking the income stays a separate accounting step.',
      );
    case 'not_submitted':
      return boundOutcomeText(
        'I cannot record a decision yet because this application has not been submitted. Submit it first, then record the decision.',
      );
    case 'already_decided':
      return boundOutcomeText(
        'This application already has a recorded decision, so there is nothing to record.',
      );
    case 'missing':
      return boundOutcomeText('I could not find that grant application to record a decision for.');
  }
}

/** The reason string the loop surfaces on an abstain (the non-recordable gate cases). */
export function outcomeAbstainReason(decision: OutcomeGateDecision): string | null {
  if (decision.kind === 'recordable') return null;
  return renderOutcomeText(decision);
}

/** The source_attribution prefix every program-outcome row carries (the migration's documented format). */
export const OUTCOME_SOURCE_PREFIX = 'phil:grant_outcome:' as const;

/** Build the documented `phil:grant_outcome:<run_id>` source_attribution string. */
export function outcomeSourceAttribution(runId: string): string {
  return `${OUTCOME_SOURCE_PREFIX}${runId}`;
}
