import { describe, expect, it } from 'vitest';
import { parsePhilReasoningSummary } from './philReasoningSummary';

describe('parsePhilReasoningSummary', () => {
  it('keeps the v3 envelope shape, a plain string', () => {
    expect(parsePhilReasoningSummary('read the grant ledger')).toBe('read the grant ledger');
  });

  it('drops a string that is empty or only whitespace', () => {
    expect(parsePhilReasoningSummary('')).toBeNull();
    expect(parsePhilReasoningSummary('   \n ')).toBeNull();
  });

  it('keeps the legacy structured shape, field by field', () => {
    expect(
      parsePhilReasoningSummary({
        title: 'What I checked',
        summary: 'Grounded in 3 sources.',
        bullets: ['read the ledger', 'read the grants'],
      }),
    ).toEqual({
      title: 'What I checked',
      summary: 'Grounded in 3 sources.',
      sections: undefined,
      bullets: ['read the ledger', 'read the grants'],
    });
  });

  it('keeps sections and their items', () => {
    const parsed = parsePhilReasoningSummary({
      sections: [{ key: 'grants', title: 'Grants', items: ['two open', 'one due Friday'] }],
    });
    expect(parsed).toEqual({
      title: undefined,
      summary: undefined,
      sections: [{ key: 'grants', title: 'Grants', items: ['two open', 'one due Friday'] }],
      bullets: undefined,
    });
  });

  it('drops non-string entries rather than rendering them', () => {
    const parsed = parsePhilReasoningSummary({
      title: 42,
      bullets: ['kept', 7, null, { nope: true }],
      sections: ['not an object', { title: 'Kept', items: ['a', 3] }],
    });
    expect(parsed).toEqual({
      title: undefined,
      summary: undefined,
      sections: [{ key: undefined, title: 'Kept', items: ['a'] }],
      bullets: ['kept'],
    });
  });

  it('drops values that are neither a string nor a plain object', () => {
    // These are the shapes the old `any` prop accepted silently: an array or a
    // number reached the card, made `hasReasoning` true, and rendered a
    // "What I checked" button over an empty box.
    expect(parsePhilReasoningSummary(null)).toBeNull();
    expect(parsePhilReasoningSummary(undefined)).toBeNull();
    expect(parsePhilReasoningSummary(42)).toBeNull();
    expect(parsePhilReasoningSummary(['a', 'b'])).toBeNull();
  });
});
