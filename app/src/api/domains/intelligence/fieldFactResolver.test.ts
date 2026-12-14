import { describe, it, expect } from 'vitest';
import { resolveFieldFact, type FieldFactCandidate } from './fieldFactResolver';

/**
 * Precedence tests for the field-fact survivorship resolver (build-plan 4.2).
 * Spec: docs/engineering/MEMORY_ARCHITECTURE.md section 5 step 3.
 *
 * Precedence under test (in order): provided>inferred, then the L0..L4 ladder, then recency
 * (observed_at then valid_from), then a deterministic content-hash / assertion-id tiebreak. A hard
 * conflict (two equally-ranked provided sources that disagree) routes to arbitration, never a silent pick.
 * SCORE-INTEGRITY: there is no tier / payment / partner signal anywhere in these inputs or the engine.
 */

const FIELD = 'mission.primary_population';

/** Build a candidate with sensible defaults; override only the dimension under test. */
function candidate(overrides: Partial<FieldFactCandidate> = {}): FieldFactCandidate {
  return {
    assertionId: 'a',
    value: 'transition-age foster youth',
    valueStructured: {},
    providedOrInferred: 'provided',
    verificationLevel: 'L0',
    confidence: 0.5,
    observedAt: '2026-01-01T00:00:00Z',
    validFrom: '2026-01-01T00:00:00Z',
    contentHash: 'hash-a',
    provenance: {},
    ...overrides,
  };
}

describe('resolveFieldFact - empty and single', () => {
  it('returns empty for no candidates', () => {
    const r = resolveFieldFact(FIELD, []);
    expect(r.status).toBe('empty');
    expect(r.field).toBe(FIELD);
  });

  it('returns the sole candidate as the winner', () => {
    const only = candidate({ assertionId: 'solo' });
    const r = resolveFieldFact(FIELD, [only]);
    expect(r.status).toBe('resolved');
    if (r.status === 'resolved') {
      expect(r.winner.assertionId).toBe('solo');
      expect(r.reason).toBe('only candidate');
    }
  });
});

describe('resolveFieldFact - rank 1: provided beats inferred', () => {
  it('provided wins over inferred even when inferred has a HIGHER verification level', () => {
    const providedLow = candidate({
      assertionId: 'provided-L0',
      providedOrInferred: 'provided',
      verificationLevel: 'L0',
    });
    const inferredHigh = candidate({
      assertionId: 'inferred-L4',
      providedOrInferred: 'inferred',
      verificationLevel: 'L4',
    });
    const r = resolveFieldFact(FIELD, [inferredHigh, providedLow]);
    expect(r.status).toBe('resolved');
    if (r.status === 'resolved') {
      expect(r.winner.assertionId).toBe('provided-L0');
      expect(r.reason).toBe('provided beats inferred');
    }
  });
});

describe('resolveFieldFact - rank 2: verification ladder', () => {
  it('higher ladder level wins among same-label candidates (L4 > L3 > L2 > L1 > L0)', () => {
    const levels: FieldFactCandidate['verificationLevel'][] = ['L0', 'L1', 'L2', 'L3', 'L4'];
    const candidates = levels.map((level) =>
      candidate({
        assertionId: `inf-${level}`,
        providedOrInferred: 'inferred',
        verificationLevel: level,
      }),
    );
    const r = resolveFieldFact(FIELD, candidates);
    expect(r.status).toBe('resolved');
    if (r.status === 'resolved') {
      expect(r.winner.assertionId).toBe('inf-L4');
      expect(r.reason).toBe('higher verification ladder level');
    }
  });

  it('an inferred L0 (heuristic) loses to an inferred L3 (third-party)', () => {
    const heuristic = candidate({
      assertionId: 'heuristic',
      providedOrInferred: 'inferred',
      verificationLevel: 'L0',
    });
    const thirdParty = candidate({
      assertionId: 'irs',
      providedOrInferred: 'inferred',
      verificationLevel: 'L3',
    });
    const r = resolveFieldFact(FIELD, [heuristic, thirdParty]);
    expect(r.status === 'resolved' && r.winner.assertionId).toBe('irs');
  });
});

describe('resolveFieldFact - rank 3: recency', () => {
  it('more recent observed_at wins at equal label and level', () => {
    const older = candidate({ assertionId: 'older', observedAt: '2026-01-01T00:00:00Z' });
    const newer = candidate({ assertionId: 'newer', observedAt: '2026-06-01T00:00:00Z' });
    const r = resolveFieldFact(FIELD, [older, newer]);
    expect(r.status).toBe('resolved');
    if (r.status === 'resolved') {
      expect(r.winner.assertionId).toBe('newer');
      expect(r.reason).toBe('more recently observed at equal label and level');
    }
  });

  it('falls back to valid_from when observed_at ties', () => {
    const older = candidate({
      assertionId: 'vf-older',
      observedAt: '2026-06-01T00:00:00Z',
      validFrom: '2025-01-01T00:00:00Z',
    });
    const newer = candidate({
      assertionId: 'vf-newer',
      observedAt: '2026-06-01T00:00:00Z',
      validFrom: '2026-01-01T00:00:00Z',
    });
    const r = resolveFieldFact(FIELD, [older, newer]);
    expect(r.status).toBe('resolved');
    if (r.status === 'resolved') {
      expect(r.winner.assertionId).toBe('vf-newer');
      expect(r.reason).toBe('more recent valid_from at equal observation time');
    }
  });
});

describe('resolveFieldFact - rank 4: deterministic tiebreak', () => {
  it('breaks a full tie of INFERRED equals by content hash (lexicographically smaller wins)', () => {
    // Both inferred (so not a hard conflict), same level, same timestamps -> deterministic hash tiebreak.
    const a = candidate({
      assertionId: 'z-id',
      providedOrInferred: 'inferred',
      contentHash: 'aaa',
      value: 'value-1',
    });
    const b = candidate({
      assertionId: 'a-id',
      providedOrInferred: 'inferred',
      contentHash: 'bbb',
      value: 'value-2',
    });
    const r = resolveFieldFact(FIELD, [b, a]);
    expect(r.status).toBe('resolved');
    if (r.status === 'resolved') {
      expect(r.winner.contentHash).toBe('aaa');
      expect(r.reason).toBe('deterministic content-hash tiebreak');
    }
  });

  it('is order-independent: shuffling the input yields the same winner', () => {
    const c1 = candidate({
      assertionId: '1',
      providedOrInferred: 'inferred',
      verificationLevel: 'L2',
    });
    const c2 = candidate({
      assertionId: '2',
      providedOrInferred: 'inferred',
      verificationLevel: 'L4',
    });
    const c3 = candidate({
      assertionId: '3',
      providedOrInferred: 'provided',
      verificationLevel: 'L0',
    });
    const a = resolveFieldFact(FIELD, [c1, c2, c3]);
    const b = resolveFieldFact(FIELD, [c3, c1, c2]);
    const c = resolveFieldFact(FIELD, [c2, c3, c1]);
    expect(a.status === 'resolved' && a.winner.assertionId).toBe('3');
    expect(b.status === 'resolved' && b.winner.assertionId).toBe('3');
    expect(c.status === 'resolved' && c.winner.assertionId).toBe('3');
  });

  it('does not mutate the caller-supplied candidates array', () => {
    const input = [
      candidate({ assertionId: 'x', verificationLevel: 'L0' }),
      candidate({ assertionId: 'y', verificationLevel: 'L4' }),
    ];
    const snapshot = input.map((c) => c.assertionId);
    resolveFieldFact(FIELD, input);
    expect(input.map((c) => c.assertionId)).toEqual(snapshot);
  });
});

describe('resolveFieldFact - hard conflict routes to arbitration', () => {
  it('two equally-ranked PROVIDED sources that disagree need arbitration (no silent pick)', () => {
    const adminA = candidate({
      assertionId: 'admin-a',
      providedOrInferred: 'provided',
      verificationLevel: 'L0',
      value: 'foster youth',
      contentHash: 'hash-foster',
    });
    const adminB = candidate({
      assertionId: 'admin-b',
      providedOrInferred: 'provided',
      verificationLevel: 'L0',
      value: 'unhoused adults',
      contentHash: 'hash-unhoused',
    });
    const r = resolveFieldFact(FIELD, [adminA, adminB]);
    expect(r.status).toBe('needs_arbitration');
    if (r.status === 'needs_arbitration') {
      // Provisional winner is the deterministic pick; the conflict is still surfaced for the arbiter.
      expect(r.provisionalWinner.contentHash).toBe('hash-foster');
      expect(r.conflictingWith.contentHash).toBe('hash-unhoused');
      expect(r.reason).toBe('two equally-ranked provided sources disagree');
    }
  });

  it('two PROVIDED sources that AGREE (same hash) are NOT a conflict', () => {
    const a = candidate({ assertionId: 'a', providedOrInferred: 'provided', contentHash: 'same' });
    const b = candidate({ assertionId: 'b', providedOrInferred: 'provided', contentHash: 'same' });
    const r = resolveFieldFact(FIELD, [a, b]);
    expect(r.status).toBe('resolved');
  });

  it('a provided-vs-inferred disagreement is NOT a hard conflict (provided settles it)', () => {
    const provided = candidate({
      assertionId: 'provided',
      providedOrInferred: 'provided',
      contentHash: 'hash-1',
    });
    const inferred = candidate({
      assertionId: 'inferred',
      providedOrInferred: 'inferred',
      contentHash: 'hash-2',
    });
    const r = resolveFieldFact(FIELD, [provided, inferred]);
    expect(r.status).toBe('resolved');
    if (r.status === 'resolved') expect(r.winner.assertionId).toBe('provided');
  });

  it('two provided sources at DIFFERENT levels are NOT a hard conflict (ladder settles it)', () => {
    const low = candidate({
      assertionId: 'low',
      providedOrInferred: 'provided',
      verificationLevel: 'L1',
      contentHash: 'h1',
    });
    const high = candidate({
      assertionId: 'high',
      providedOrInferred: 'provided',
      verificationLevel: 'L3',
      contentHash: 'h2',
    });
    const r = resolveFieldFact(FIELD, [low, high]);
    expect(r.status).toBe('resolved');
    if (r.status === 'resolved') expect(r.winner.assertionId).toBe('high');
  });
});
