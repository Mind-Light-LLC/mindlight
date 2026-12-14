import { describe, expect, it } from 'vitest';
import { parsePhilUserHints } from './parsePhilUserHints';

describe('parsePhilUserHints', () => {
  it('extracts gala + next month', () => {
    expect(parsePhilUserHints('Plan our annual gala next month')).toMatchObject({
      roughDate: 'next_month',
      suggestedTitle: 'annual gala',
    });
  });

  it('parses $10k goal', () => {
    expect(parsePhilUserHints('Year-end campaign with $10k goal')).toMatchObject({
      goalAmountUsd: 10000,
    });
  });

  it('captures City after "in"', () => {
    expect(parsePhilUserHints('Event in Austin next week')).toMatchObject({
      roughDate: 'next_week',
      locationSnippet: 'Austin',
    });
  });
});
