/**
 * The field-fact projection planner (build-plan 4.2): the write-time engine.
 *
 * Spec: docs/engineering/MEMORY_ARCHITECTURE.md section 5 step 3 (bi-temporal conflict resolution),
 * section 9 step 2 (wire the verified-data resolver), section 10 decision 4 (UNIFIED scope).
 *
 * Given a NEW / updated assertion for a field plus the CURRENT live winner (the open `nonprofit_field_facts`
 * row, if any), recompute the winner and produce the exact bi-temporal upsert PLAN to apply:
 *   - close the prior winner's `valid_to` (invalidate-don't-delete) and point its `superseded_by` at the
 *     new row, and
 *   - insert the new winning field-fact row,
 * OR, on a HARD conflict, an arbitration directive to enqueue a `phil_suggested_edits` row.
 *
 * PURE. This module computes the plan; it performs NO I/O and never deletes. Two reasons it is a planner
 * rather than a writer:
 *   1. `nonprofit_field_facts` is RLS default-deny for app roles (members read; writes are service-role /
 *      Edge only, per the migration). The browser client cannot write it, by design.
 *   2. Keeping the precedence + bi-temporal logic pure makes it exhaustively testable with an injected clock
 *      and lets the actual mutation live behind a single governed service-role seam (the documented wiring
 *      point in `verifiedData.ts`).
 *
 * SCORE-INTEGRITY: the winner is chosen ONLY by `resolveFieldFact` (provided>inferred, then ladder, then
 * recency, then content-hash). Nothing here consults tier / payment / partner.
 *
 * No `any`.
 */

import {
  resolveFieldFact,
  type FieldFactCandidate,
  type FieldFactResolution,
} from './fieldFactResolver';

/** The current live winner row, reduced to what the planner needs (the open `nonprofit_field_facts` row). */
export type LiveFieldFact = {
  /** Primary key of the open winning row (valid_to IS NULL). */
  id: string;
  /** The candidate form of the current winner, so it competes against the incoming assertion. */
  candidate: FieldFactCandidate;
};

/** Input to a projection: one incoming assertion for a field, plus the current live winner (or null). */
export type FieldFactProjectionInput = {
  nonprofitId: string;
  field: string;
  /** The new / updated assertion to fold in. */
  incoming: FieldFactCandidate;
  /** The current open winner for (nonprofitId, field), or null when the field has none yet. */
  currentWinner: LiveFieldFact | null;
};

/** Close the prior winner bi-temporally: set its `valid_to` and `superseded_by`. Never a delete. */
export type CloseWinnerOp = {
  op: 'close_winner';
  /** The row to close (the prior open winner). */
  id: string;
  /** valid_to to stamp (the supersession instant). UTC ISO 8601. */
  validTo: string;
};

/** Insert the new winning field-fact row (valid_to NULL = it becomes the live winner). */
export type InsertWinnerOp = {
  op: 'insert_winner';
  row: NewFieldFactRow;
};

/** The row the projection inserts. Column-shaped for the `nonprofit_field_facts` table. */
export type NewFieldFactRow = {
  nonprofit_id: string;
  field_key: string;
  value: string;
  value_structured: unknown;
  provenance: unknown;
  verification_level: FieldFactCandidate['verificationLevel'];
  provided_or_inferred: FieldFactCandidate['providedOrInferred'];
  confidence: number;
  valid_from: string;
  observed_at: string;
  recorded_at: string;
  content_hash: string;
};

/** Enqueue a hard conflict for the `phil_suggested_edits` arbiter (a human decision). */
export type EnqueueArbitrationOp = {
  op: 'enqueue_arbitration';
  nonprofitId: string;
  field: string;
  provisionalWinner: FieldFactCandidate;
  conflictingWith: FieldFactCandidate;
};

/** A plan that changes the projection: close the old winner (if the new assertion wins) then insert. */
export type AppliedProjectionPlan = {
  status: 'applied';
  field: string;
  resolution: FieldFactResolution;
  /** Ordered ops the writer applies in one transaction: close-then-insert, or just insert (first winner). */
  ops: Array<CloseWinnerOp | InsertWinnerOp>;
};

/** A plan where the incoming assertion did NOT beat the current winner; nothing changes. */
export type NoChangeProjectionPlan = {
  status: 'no_change';
  field: string;
  resolution: FieldFactResolution;
  /** Why the projection is unchanged. */
  reason: 'current winner retained' | 'no candidates';
};

/** A plan that needs human arbitration before any write settles the field. */
export type ArbitrationProjectionPlan = {
  status: 'needs_arbitration';
  field: string;
  resolution: FieldFactResolution;
  /** The provisional winner is written so the projection shows a value; the conflict is still queued. */
  ops: Array<CloseWinnerOp | InsertWinnerOp | EnqueueArbitrationOp>;
};

export type FieldFactProjectionPlan =
  AppliedProjectionPlan | NoChangeProjectionPlan | ArbitrationProjectionPlan;

/** Injected clock so the supersession / recorded-at instants are deterministic in tests. */
export type ProjectionClock = () => string;

/** Build the insert row for a winning candidate at a given recorded-at instant. */
function toNewRow(
  nonprofitId: string,
  field: string,
  winner: FieldFactCandidate,
  recordedAt: string,
): NewFieldFactRow {
  return {
    nonprofit_id: nonprofitId,
    field_key: field,
    value: winner.value,
    value_structured: winner.valueStructured ?? {},
    provenance: winner.provenance ?? {},
    verification_level: winner.verificationLevel,
    provided_or_inferred: winner.providedOrInferred,
    confidence: winner.confidence,
    valid_from: winner.validFrom,
    observed_at: winner.observedAt,
    recorded_at: recordedAt,
    content_hash: winner.contentHash,
  };
}

/**
 * True when the resolved winner is the SAME assertion as the current live winner. In that case the incoming
 * assertion did not displace anything and the projection is unchanged (no write). Identity is by
 * `assertionId` so re-folding the same assertion is a no-op even if a duplicate value arrives.
 */
function winnerIsCurrent(winnerId: string, currentWinner: LiveFieldFact | null): boolean {
  return currentWinner !== null && currentWinner.candidate.assertionId === winnerId;
}

/**
 * Plan the projection upsert for one incoming assertion.
 *
 * The candidate set handed to the resolver is the incoming assertion plus the current live winner (when
 * present), so the new value only wins if it actually outranks the incumbent under the precedence rule.
 *
 * Outcomes:
 *   - `no_change`         : the current winner still wins (or there is nothing to resolve).
 *   - `applied`           : the incoming assertion wins; emit close-prior (if any) then insert-new.
 *   - `needs_arbitration` : a hard conflict; emit the provisional close/insert AND an arbitration enqueue.
 */
export function planFieldFactProjection(
  input: FieldFactProjectionInput,
  clock: ProjectionClock,
): FieldFactProjectionPlan {
  const { nonprofitId, field, incoming, currentWinner } = input;

  const candidates: FieldFactCandidate[] = currentWinner
    ? [incoming, currentWinner.candidate]
    : [incoming];

  const resolution = resolveFieldFact(field, candidates);

  if (resolution.status === 'empty') {
    return { status: 'no_change', field, resolution, reason: 'no candidates' };
  }

  const now = clock();

  if (resolution.status === 'needs_arbitration') {
    const winner = resolution.provisionalWinner;
    const ops: Array<CloseWinnerOp | InsertWinnerOp | EnqueueArbitrationOp> = [];
    // Only write the provisional winner when it actually displaces the incumbent; if the incumbent is the
    // provisional winner, the projection already shows it and we only enqueue the conflict.
    if (!winnerIsCurrent(winner.assertionId, currentWinner)) {
      if (currentWinner) ops.push({ op: 'close_winner', id: currentWinner.id, validTo: now });
      ops.push({ op: 'insert_winner', row: toNewRow(nonprofitId, field, winner, now) });
    }
    ops.push({
      op: 'enqueue_arbitration',
      nonprofitId,
      field,
      provisionalWinner: winner,
      conflictingWith: resolution.conflictingWith,
    });
    return { status: 'needs_arbitration', field, resolution, ops };
  }

  // resolution.status === 'resolved'
  const winner = resolution.winner;
  if (winnerIsCurrent(winner.assertionId, currentWinner)) {
    return { status: 'no_change', field, resolution, reason: 'current winner retained' };
  }

  const ops: Array<CloseWinnerOp | InsertWinnerOp> = [];
  if (currentWinner) ops.push({ op: 'close_winner', id: currentWinner.id, validTo: now });
  ops.push({ op: 'insert_winner', row: toNewRow(nonprofitId, field, winner, now) });
  return { status: 'applied', field, resolution, ops };
}
