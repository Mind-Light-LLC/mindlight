import { describe, it, expect } from 'vitest';
import {
  planFieldFactProjection,
  type FieldFactProjectionInput,
  type LiveFieldFact,
  type ProjectionClock,
} from './fieldFactProjection';
import type { FieldFactCandidate } from './fieldFactResolver';

/**
 * Tests for the field-fact projection planner (build-plan 4.2): the write-time engine.
 * Spec: docs/engineering/MEMORY_ARCHITECTURE.md section 5 step 3, section 9 step 2.
 *
 * Asserts the bi-temporal upsert plan: closing the prior winner's valid_to (invalidate-don't-delete) and
 * inserting the new winner, the no-change path when the incumbent still wins, and the hard-conflict path
 * that enqueues the phil_suggested_edits arbiter. Deterministic via an injected clock (no Date.now).
 */

const FIELD = 'mission.primary_population';
const NP = 'np_123';
const NOW = '2026-06-17T12:00:00Z';

/** Fixed clock so the supersession / recorded-at instants are deterministic. */
const fixedClock: ProjectionClock = () => NOW;

function candidate(overrides: Partial<FieldFactCandidate> = {}): FieldFactCandidate {
  return {
    assertionId: 'incoming',
    value: 'transition-age foster youth',
    valueStructured: { primary_population: 'transition-age foster youth' },
    providedOrInferred: 'provided',
    verificationLevel: 'L3',
    confidence: 0.9,
    observedAt: '2026-06-10T00:00:00Z',
    validFrom: '2026-06-10T00:00:00Z',
    contentHash: 'hash-incoming',
    provenance: { source: 'admin_edit' },
    ...overrides,
  };
}

function liveWinner(overrides: Partial<FieldFactCandidate> = {}): LiveFieldFact {
  return {
    id: 'winner-row-1',
    candidate: candidate({
      assertionId: 'current',
      value: 'at-risk youth',
      verificationLevel: 'L1',
      observedAt: '2026-01-01T00:00:00Z',
      validFrom: '2026-01-01T00:00:00Z',
      contentHash: 'hash-current',
      ...overrides,
    }),
  };
}

function input(over: Partial<FieldFactProjectionInput> = {}): FieldFactProjectionInput {
  return {
    nonprofitId: NP,
    field: FIELD,
    incoming: candidate(),
    currentWinner: null,
    ...over,
  };
}

describe('planFieldFactProjection - first winner (no current winner)', () => {
  it('plans a single insert with no close op', () => {
    const plan = planFieldFactProjection(input({ currentWinner: null }), fixedClock);
    expect(plan.status).toBe('applied');
    if (plan.status === 'applied') {
      expect(plan.ops).toHaveLength(1);
      const [insert] = plan.ops;
      expect(insert.op).toBe('insert_winner');
      if (insert.op === 'insert_winner') {
        expect(insert.row.nonprofit_id).toBe(NP);
        expect(insert.row.field_key).toBe(FIELD);
        expect(insert.row.value).toBe('transition-age foster youth');
        expect(insert.row.verification_level).toBe('L3');
        expect(insert.row.provided_or_inferred).toBe('provided');
        // recorded_at is stamped from the injected clock; valid_from/observed_at come from the assertion.
        expect(insert.row.recorded_at).toBe(NOW);
        expect(insert.row.observed_at).toBe('2026-06-10T00:00:00Z');
        expect(insert.row.content_hash).toBe('hash-incoming');
      }
    }
  });
});

describe('planFieldFactProjection - incoming displaces the incumbent', () => {
  it('plans close-prior-winner THEN insert-new-winner (bi-temporal supersede, never delete)', () => {
    // incoming is provided/L3, current is provided/L1 -> incoming wins on the ladder.
    const plan = planFieldFactProjection(input({ currentWinner: liveWinner() }), fixedClock);
    expect(plan.status).toBe('applied');
    if (plan.status === 'applied') {
      expect(plan.ops).toHaveLength(2);
      const [close, insert] = plan.ops;

      expect(close.op).toBe('close_winner');
      if (close.op === 'close_winner') {
        expect(close.id).toBe('winner-row-1');
        expect(close.validTo).toBe(NOW); // the prior winner's valid_to is stamped at the supersession instant
      }

      expect(insert.op).toBe('insert_winner');
      if (insert.op === 'insert_winner') {
        expect(insert.row.value).toBe('transition-age foster youth');
        expect(insert.row.recorded_at).toBe(NOW);
      }
    }
  });

  it("there is no delete op anywhere in the plan (invalidate-don't-delete)", () => {
    const plan = planFieldFactProjection(input({ currentWinner: liveWinner() }), fixedClock);
    const ops = plan.status === 'applied' ? plan.ops : [];
    expect(ops.every((o) => o.op !== ('delete' as unknown))).toBe(true);
    expect(ops.map((o) => o.op)).toEqual(['close_winner', 'insert_winner']);
  });
});

describe('planFieldFactProjection - incumbent retained (no change)', () => {
  it('no-change when the incoming assertion loses to the current winner', () => {
    // incoming is inferred/L0; current is provided/L3 -> current keeps winning.
    const weakIncoming = candidate({
      assertionId: 'weak',
      providedOrInferred: 'inferred',
      verificationLevel: 'L0',
    });
    const strongCurrent = liveWinner({
      providedOrInferred: 'provided',
      verificationLevel: 'L3',
    });
    const plan = planFieldFactProjection(
      input({ incoming: weakIncoming, currentWinner: strongCurrent }),
      fixedClock,
    );
    expect(plan.status).toBe('no_change');
    if (plan.status === 'no_change') expect(plan.reason).toBe('current winner retained');
  });

  it('no-change (and no write) when re-folding the SAME assertion id that is already the winner', () => {
    const same = candidate({
      assertionId: 'current',
      contentHash: 'hash-current',
      value: 'at-risk youth',
    });
    const current = liveWinner(); // its candidate.assertionId is 'current'
    const plan = planFieldFactProjection(
      input({ incoming: same, currentWinner: current }),
      fixedClock,
    );
    expect(plan.status).toBe('no_change');
    if (plan.status === 'no_change') expect(plan.reason).toBe('current winner retained');
  });
});

describe('planFieldFactProjection - hard conflict enqueues arbitration', () => {
  it('emits provisional close+insert AND an enqueue_arbitration op when two provided sources disagree', () => {
    // Both provided, same level, different values -> hard conflict. Incoming is the deterministic
    // provisional winner only if its hash sorts first; pick hashes so incoming wins provisionally.
    const incoming = candidate({
      assertionId: 'admin-incoming',
      providedOrInferred: 'provided',
      verificationLevel: 'L0',
      value: 'foster youth',
      contentHash: 'aaa-foster',
    });
    const current = liveWinner({
      providedOrInferred: 'provided',
      verificationLevel: 'L0',
      value: 'unhoused adults',
      contentHash: 'zzz-unhoused',
    });
    const plan = planFieldFactProjection(input({ incoming, currentWinner: current }), fixedClock);
    expect(plan.status).toBe('needs_arbitration');
    if (plan.status === 'needs_arbitration') {
      const opNames = plan.ops.map((o) => o.op);
      expect(opNames).toContain('enqueue_arbitration');
      // incoming (aaa-foster) sorts before current (zzz-unhoused) -> it provisionally displaces.
      expect(opNames).toEqual(['close_winner', 'insert_winner', 'enqueue_arbitration']);
      const enqueue = plan.ops.find((o) => o.op === 'enqueue_arbitration');
      if (enqueue && enqueue.op === 'enqueue_arbitration') {
        expect(enqueue.nonprofitId).toBe(NP);
        expect(enqueue.field).toBe(FIELD);
        expect(enqueue.provisionalWinner.contentHash).toBe('aaa-foster');
        expect(enqueue.conflictingWith.contentHash).toBe('zzz-unhoused');
      }
    }
  });

  it('when the INCUMBENT is the provisional winner, only enqueue arbitration (no rewrite)', () => {
    // Equal label, level, observed_at AND valid_from -> the deterministic content-hash tiebreak decides.
    // current sorts first (aaa < zzz); incoming is the disagreeing provided source -> incumbent stays the
    // provisional winner, so the only op is the arbitration enqueue (no close/insert churn).
    const sameObserved = '2026-03-01T00:00:00Z';
    const incoming = candidate({
      assertionId: 'admin-incoming',
      providedOrInferred: 'provided',
      verificationLevel: 'L0',
      value: 'unhoused adults',
      contentHash: 'zzz-unhoused',
      observedAt: sameObserved,
      validFrom: sameObserved,
    });
    const current = liveWinner({
      providedOrInferred: 'provided',
      verificationLevel: 'L0',
      value: 'foster youth',
      contentHash: 'aaa-foster',
      observedAt: sameObserved,
      validFrom: sameObserved,
    });
    const plan = planFieldFactProjection(input({ incoming, currentWinner: current }), fixedClock);
    expect(plan.status).toBe('needs_arbitration');
    if (plan.status === 'needs_arbitration') {
      expect(plan.ops.map((o) => o.op)).toEqual(['enqueue_arbitration']);
    }
  });
});

describe('planFieldFactProjection - empty', () => {
  it('is impossible in practice (an incoming assertion is always present) but stays no-change-safe', () => {
    // The resolver only returns empty with zero candidates; the planner always supplies at least the
    // incoming one, so this asserts the planner never throws and yields an applied insert.
    const plan = planFieldFactProjection(input({ currentWinner: null }), fixedClock);
    expect(plan.status).toBe('applied');
  });
});
