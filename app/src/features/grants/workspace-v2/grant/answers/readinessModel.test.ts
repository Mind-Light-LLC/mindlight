import { describe, it, expect } from 'vitest';
import { buildReadinessResult } from './readinessModel';

/**
 * The readiness model is pure and ADVISORY. These tests cover a known section, an
 * unknown section (safe empty), advisory-check derivation, lexicon chips, and the
 * critical honest-framing invariant: NO check is phrased as a factual claim about
 * the answer.
 */

describe('buildReadinessResult', () => {
  it('covers a known section and derives advisory checks', () => {
    const result = buildReadinessResult(
      'Statement of Need: describe the problem and who it affects',
      'Our community faces a documented gap in services.',
    );
    expect(result.covered).toBe(true);
    expect(result.section.title).toBe('Statement of Need');
    expect(result.checks.length).toBeGreaterThan(0);
    // a check whose keywords overlap the answer ("gap") is marked present (soft hint)
    expect(result.checks.some((c) => c.present)).toBe(true);
  });

  it('returns a safe empty result for an unknown / uncovered section', () => {
    const result = buildReadinessResult('Please upload your logo file', '');
    expect(result.covered).toBe(false);
    expect(result.checks).toHaveLength(0);
  });

  it('returns a safe empty result for an empty question', () => {
    const result = buildReadinessResult('', '');
    expect(result.covered).toBe(false);
    expect(result.checks).toHaveLength(0);
    expect(result.chips).toHaveLength(0);
  });

  it('marks a check present only when a topical keyword appears in the answer', () => {
    const empty = buildReadinessResult('Goals and Objectives for the project', '');
    expect(empty.covered).toBe(true);
    // with no answer text, no check should be marked present
    expect(empty.checks.every((c) => c.present === false)).toBe(true);
  });

  it('derives lexicon chips, marking terms in the answer as present', () => {
    const result = buildReadinessResult(
      'Budget narrative: justify each cost',
      'Indirect costs are recovered using our negotiated indirect cost rate.',
    );
    const present = result.chips.filter((c) => c.present);
    expect(present.length).toBeGreaterThan(0);
    expect(present.some((c) => c.term.toLowerCase().includes('indirect'))).toBe(true);
  });

  it('suggests section terms not yet in the answer as not-present chips', () => {
    const result = buildReadinessResult('Budget narrative and indirect cost rate', '');
    expect(result.chips.length).toBeGreaterThan(0);
    expect(result.chips.every((c) => c.present === false)).toBe(true);
  });

  it('phrases NO check as a factual assertion about the answer (honest framing)', () => {
    // Cover all curated sections to exercise every suggestion line.
    const questions = [
      'Statement of Need',
      'Goals and Objectives',
      'Approach and Methods',
      'Evaluation and Outcomes',
      'Organizational Capacity',
      'Budget narrative',
      'Sustainability plan',
    ];
    const assertivePrefixes = [
      'you have',
      'your answer',
      'this answer',
      'you did',
      'you correctly',
      'is complete',
      'is fundable',
      'meets the',
      'you named',
      'you cited',
    ];
    for (const q of questions) {
      const result = buildReadinessResult(q, 'Some answer text with data and outcomes.');
      for (const check of result.checks) {
        const lower = check.suggestion.toLowerCase();
        // every suggestion is framed as guidance ("a strong section tends to ...")
        expect(lower.startsWith('a strong section tends to')).toBe(true);
        for (const prefix of assertivePrefixes) {
          expect(lower.includes(prefix)).toBe(false);
        }
      }
    }
  });
});
