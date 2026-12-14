/**
 * The field-fact survivorship resolver (build-plan 4.2).
 *
 * Spec: docs/engineering/MEMORY_ARCHITECTURE.md section 5 step 3 ("Update: bi-temporal conflict
 * resolution ... provided/stated by an admin > IRS/official > AI-extracted > heuristic. This WIRES
 * survivorship.ts ... Hard conflicts go to an arbiter, a Phil suggested-edit").
 *
 * Given the set of COMPETING assertions for one (nonprofit, field), pick the winning value by
 * precedence. This is the pure precedence engine behind the `nonprofit_field_facts` projection
 * (migration 20260618063257_nonprofit_field_facts.sql). No I/O; deterministic.
 *
 * PRECEDENCE (in order; SCORE-INTEGRITY NON-NEGOTIABLE):
 *   1. provided > inferred                  (the org stated it beats an AI inferring it).
 *   2. higher verification level             (L4 official / independent > ... > L0 self-attested / heuristic).
 *   3. most-recent                           (bi-temporal: observed_at, then valid_from).
 *   4. deterministic content-hash tiebreak   (lexicographically smaller hash wins; total order, no Date.now).
 * NEVER by tier, payment, or partnership. There is no tier / plan / partner signal in this module by design.
 *
 * HARD CONFLICT: when the top two contenders tie on rank 1 (both `provided`) AND rank 2 (same level) AND
 * disagree on the value (different content hash), the resolver does NOT silently pick the hash-tiebreak
 * winner. It returns `status: 'needs_arbitration'` so the caller enqueues a `phil_suggested_edits` row for a
 * human (the arbiter). A provisional winner (the deterministic pick) is still returned so the projection has
 * a value to show, but the caller MUST surface the conflict rather than treat it as settled.
 *
 * Reuses the existing verification ladder primitive (`levelRank` over `VerificationLevel` from
 * `@/types/provenance`) so this resolver and `entityResolution/survivorship.ts` share one ladder. It does
 * NOT duplicate survivorship.ts: that module merges two record-merge sides keyed by attribute; this one
 * ranks N per-field assertions for the verified-data projection. They are the same precedence philosophy
 * (ladder, then recency, then a deterministic incumbent rule) over different inputs.
 *
 * No `any`.
 */

import { levelRank, type VerificationLevel } from '@/types/provenance';
import type { ProvidedOrInferred } from './memoryAssertion';

/**
 * One competing assertion for a single field, reduced to exactly the signals precedence needs. Callers
 * build these from `MemoryAssertion`s (or raw provenance) for the same `field_key`.
 */
export type FieldFactCandidate = {
  /** Stable id of the underlying assertion (used as the final, fully-deterministic tiebreak). */
  assertionId: string;
  /** The candidate value (natural-language / scalar source of truth). */
  value: string;
  /** The typed projection of `value`; carried through to the winning fact row. */
  valueStructured?: unknown;
  /** Precedence rank 1: did the org PROVIDE it or did an AI INFER it. */
  providedOrInferred: ProvidedOrInferred;
  /** Precedence rank 2: the L0..L4 verification ladder level. */
  verificationLevel: VerificationLevel;
  /** Resolver confidence (0..1). A dampening signal only; it does NOT outrank the ladder. */
  confidence: number;
  /** Bi-temporal: when the source observed / stated it (precedence rank 3a). UTC ISO 8601. */
  observedAt: string;
  /** Bi-temporal: when the fact became true in the world (precedence rank 3b). UTC ISO 8601. */
  validFrom: string;
  /** sha256 hex of `value`; precedence rank 4 (lexicographic) and the value-equality key. */
  contentHash: string;
  /** Opaque provenance to thread onto the winning fact (source, method, actor, evidence). */
  provenance?: unknown;
};

/** Why one candidate beat the field. Mirrors `SurvivorshipFieldResolution.reason` in spirit. */
export type FieldFactWinReason =
  | 'provided beats inferred'
  | 'higher verification ladder level'
  | 'more recently observed at equal label and level'
  | 'more recent valid_from at equal observation time'
  | 'deterministic content-hash tiebreak'
  | 'deterministic assertion-id tiebreak'
  | 'only candidate';

/** A resolved field with a single live winner (no unresolved hard conflict). */
export type FieldFactResolved = {
  status: 'resolved';
  field: string;
  winner: FieldFactCandidate;
  reason: FieldFactWinReason;
};

/**
 * A field with a HARD conflict: the top two contenders are equally-ranked PROVIDED sources that disagree.
 * `provisionalWinner` is the deterministic pick (so the projection has something to show), but the caller
 * MUST route `conflictingWith` to the `phil_suggested_edits` arbiter and not treat the value as settled.
 */
export type FieldFactNeedsArbitration = {
  status: 'needs_arbitration';
  field: string;
  provisionalWinner: FieldFactCandidate;
  conflictingWith: FieldFactCandidate;
  reason: 'two equally-ranked provided sources disagree';
};

/** A field with no candidates at all (nothing to resolve). */
export type FieldFactEmpty = {
  status: 'empty';
  field: string;
};

export type FieldFactResolution = FieldFactResolved | FieldFactNeedsArbitration | FieldFactEmpty;

/** provided ranks above inferred. */
const PROVIDED_RANK: Record<ProvidedOrInferred, number> = {
  inferred: 0,
  provided: 1,
};

/** Millis since epoch of an ISO timestamp; an unparseable value sorts oldest (-Infinity). */
function isoMillis(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : Number.NEGATIVE_INFINITY;
}

/**
 * Total order over candidates: returns a negative number when `a` outranks `b` (so the smallest under this
 * comparator is the winner), positive when `b` outranks `a`, and 0 only for the same candidate. Every tier
 * is a strict comparison and the final `assertionId` tier guarantees a total order, so the sort is fully
 * deterministic with no reliance on input order, Date.now, or Math.random.
 *
 * Order: provided>inferred, then ladder, then observedAt desc, then validFrom desc, then contentHash asc,
 * then assertionId asc.
 */
function compareCandidates(a: FieldFactCandidate, b: FieldFactCandidate): number {
  const providedDelta = PROVIDED_RANK[b.providedOrInferred] - PROVIDED_RANK[a.providedOrInferred];
  if (providedDelta !== 0) return providedDelta;

  const ladderDelta = levelRank(b.verificationLevel) - levelRank(a.verificationLevel);
  if (ladderDelta !== 0) return ladderDelta;

  const observedDelta = isoMillis(b.observedAt) - isoMillis(a.observedAt);
  if (observedDelta !== 0) return observedDelta;

  const validFromDelta = isoMillis(b.validFrom) - isoMillis(a.validFrom);
  if (validFromDelta !== 0) return validFromDelta;

  if (a.contentHash !== b.contentHash) return a.contentHash < b.contentHash ? -1 : 1;
  if (a.assertionId !== b.assertionId) return a.assertionId < b.assertionId ? -1 : 1;
  return 0;
}

/** The reason the winner beat the runner-up, read off the first tier on which they differ. */
function winReason(winner: FieldFactCandidate, runnerUp: FieldFactCandidate): FieldFactWinReason {
  if (winner.providedOrInferred !== runnerUp.providedOrInferred) return 'provided beats inferred';
  if (winner.verificationLevel !== runnerUp.verificationLevel) {
    return 'higher verification ladder level';
  }
  if (isoMillis(winner.observedAt) !== isoMillis(runnerUp.observedAt)) {
    return 'more recently observed at equal label and level';
  }
  if (isoMillis(winner.validFrom) !== isoMillis(runnerUp.validFrom)) {
    return 'more recent valid_from at equal observation time';
  }
  if (winner.contentHash !== runnerUp.contentHash) return 'deterministic content-hash tiebreak';
  return 'deterministic assertion-id tiebreak';
}

/**
 * True when the top two contenders are a HARD conflict: both `provided`, the same verification level, but
 * different values (different content hash). Equal-value duplicates are NOT a conflict (they agree). An
 * inferred-vs-anything or a level difference is NOT a hard conflict (precedence settles it cleanly).
 */
function isHardConflict(winner: FieldFactCandidate, runnerUp: FieldFactCandidate): boolean {
  return (
    winner.providedOrInferred === 'provided' &&
    runnerUp.providedOrInferred === 'provided' &&
    winner.verificationLevel === runnerUp.verificationLevel &&
    winner.contentHash !== runnerUp.contentHash
  );
}

/**
 * Resolve the winning value for one field from its competing assertions.
 *
 * Pure and deterministic: the candidate array is copied before sorting (the caller's array is not mutated),
 * the comparator is a total order, and no wall-clock or randomness is consulted.
 */
export function resolveFieldFact(
  field: string,
  candidates: FieldFactCandidate[],
): FieldFactResolution {
  if (candidates.length === 0) {
    return { status: 'empty', field };
  }

  const ranked = [...candidates].sort(compareCandidates);
  const winner = ranked[0];

  if (ranked.length === 1) {
    return { status: 'resolved', field, winner, reason: 'only candidate' };
  }

  const runnerUp = ranked[1];

  if (isHardConflict(winner, runnerUp)) {
    return {
      status: 'needs_arbitration',
      field,
      provisionalWinner: winner,
      conflictingWith: runnerUp,
      reason: 'two equally-ranked provided sources disagree',
    };
  }

  return { status: 'resolved', field, winner, reason: winReason(winner, runnerUp) };
}
