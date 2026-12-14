import { describe, expect, it } from 'vitest';
import { SOLUTION_FAQS } from './solutionFaqData';

describe('solutionFaqData', () => {
  it('defines non-empty questions and answers for every solution slug', () => {
    for (const items of Object.values(SOLUTION_FAQS)) {
      expect(items.length).toBeGreaterThanOrEqual(5);
      for (const item of items) {
        expect(item.question.endsWith('?')).toBe(true);
        expect(item.answer.length).toBeGreaterThan(40);
      }
    }
  });
});
