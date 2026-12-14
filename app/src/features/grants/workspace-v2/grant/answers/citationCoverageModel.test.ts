import { describe, it, expect } from 'vitest';
import { buildCitationCoverage } from './citationCoverageModel';

/**
 * The pure coverage model computes, per question, whether it is answered and
 * whether it carries at least one citation, plus the overall coverage percent
 * (cited answered / answered) and the answered-but-uncited ids. It reuses the
 * answerModel readbacks, tolerates malformed input, and never throws.
 */

const cite = (refId: string) => [{ kind: 'program', ref_id: refId, snippet: 's' }];

describe('buildCitationCoverage', () => {
  it('computes mixed answered/cited coverage with percent and uncited ids', () => {
    const answers = {
      a: { content: 'answered and cited' },
      b: { content: 'answered no source' },
      c: { content: '' },
    };
    const evidence = { a: cite('r1') };
    const cov = buildCitationCoverage(answers, evidence, ['a', 'b', 'c']);
    expect(cov.answeredCount).toBe(2);
    expect(cov.citedAnsweredCount).toBe(1);
    expect(cov.totalCount).toBe(3);
    expect(cov.coveragePercent).toBe(50);
    expect(cov.uncitedAnsweredIds).toEqual(['b']);
    expect(cov.perQuestion).toEqual([
      { questionId: 'a', answered: true, cited: true },
      { questionId: 'b', answered: true, cited: false },
      { questionId: 'c', answered: false, cited: false },
    ]);
  });

  it('reports 0 percent and an empty list when nothing is answered', () => {
    const cov = buildCitationCoverage({ a: { content: '' } }, {}, ['a']);
    expect(cov.answeredCount).toBe(0);
    expect(cov.coveragePercent).toBe(0);
    expect(cov.uncitedAnsweredIds).toEqual([]);
  });

  it('reports 100 percent and an empty list when all answered are cited', () => {
    const answers = { a: { content: 'x' }, b: { content: 'y' } };
    const evidence = { a: cite('r1'), b: cite('r2') };
    const cov = buildCitationCoverage(answers, evidence, ['a', 'b']);
    expect(cov.coveragePercent).toBe(100);
    expect(cov.uncitedAnsweredIds).toEqual([]);
  });

  it('reports 0 percent with answeredCount > 0 when none of the answered are cited', () => {
    const answers = { a: { content: 'x' }, b: { content: 'y' } };
    const cov = buildCitationCoverage(answers, {}, ['a', 'b']);
    expect(cov.answeredCount).toBe(2);
    expect(cov.coveragePercent).toBe(0);
    expect(cov.uncitedAnsweredIds).toEqual(['a', 'b']);
  });

  it('tolerates malformed cited_evidence and never throws (cited false)', () => {
    const answers = { a: { content: 'x' }, b: { content: 'y' } };
    const evidence = {
      a: 'not an array',
      b: [{ kind: 'x' }, {}],
      c: [],
    };
    const cov = buildCitationCoverage(answers, evidence, ['a', 'b']);
    // b has entries but they are missing ref_id; readCitedEvidence keeps them
    // with an empty refId, so b still counts as cited (has a ref). a is a string
    // so it is dropped and reads uncited.
    expect(cov.perQuestion.find((q) => q.questionId === 'a')?.cited).toBe(false);
    expect(cov.perQuestion.find((q) => q.questionId === 'b')?.cited).toBe(true);
  });

  it('does not throw on null or non-object inputs', () => {
    expect(() => buildCitationCoverage(null, null)).not.toThrow();
    expect(() => buildCitationCoverage(42, 'nope')).not.toThrow();
    const cov = buildCitationCoverage(null, null);
    expect(cov.answeredCount).toBe(0);
    expect(cov.totalCount).toBe(0);
  });

  it('does not count whitespace-only or empty-content answers as answered', () => {
    const answers = { a: { content: '   ' }, b: { content: '' }, c: '\n\t' };
    const cov = buildCitationCoverage(answers, {}, ['a', 'b', 'c']);
    expect(cov.answeredCount).toBe(0);
    expect(cov.uncitedAnsweredIds).toEqual([]);
  });

  it('ignores a stale citation on an unanswered question', () => {
    const answers = { a: { content: '' } };
    const evidence = { a: cite('r1') };
    const cov = buildCitationCoverage(answers, evidence, ['a']);
    expect(cov.perQuestion).toEqual([{ questionId: 'a', answered: false, cited: true }]);
    expect(cov.answeredCount).toBe(0);
    expect(cov.citedAnsweredCount).toBe(0);
    expect(cov.uncitedAnsweredIds).toEqual([]);
  });

  it('rounds 1 of 3 cited answered to 33', () => {
    const answers = { a: { content: 'x' }, b: { content: 'y' }, c: { content: 'z' } };
    const evidence = { a: cite('r1') };
    const cov = buildCitationCoverage(answers, evidence, ['a', 'b', 'c']);
    expect(cov.coveragePercent).toBe(33);
  });

  it('respects questionOrder in perQuestion order and appends unlisted answered ids', () => {
    const answers = { b: { content: 'x' }, a: { content: 'y' }, z: { content: 'w' } };
    const cov = buildCitationCoverage(answers, {}, ['a', 'b']);
    expect(cov.perQuestion.map((q) => q.questionId)).toEqual(['a', 'b', 'z']);
  });

  it('uses answered-map key order when questionOrder is omitted', () => {
    const answers = { first: { content: 'x' }, second: { content: 'y' } };
    const cov = buildCitationCoverage(answers, {});
    expect(cov.perQuestion.map((q) => q.questionId)).toEqual(['first', 'second']);
  });
});
