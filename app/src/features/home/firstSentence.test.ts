import { describe, expect, it } from 'vitest';
import { firstSentence } from './firstSentence';

describe('firstSentence', () => {
  it('returns the first sentence and drops the rest', () => {
    expect(
      firstSentence('Create a grant row. Then draft the application. And notify the team.'),
    ).toBe('Create a grant row.');
  });

  it('keeps the terminating punctuation (., !, ?)', () => {
    expect(firstSentence('Save this draft! It can wait.')).toBe('Save this draft!');
    expect(firstSentence('Ready to run? Approve when set.')).toBe('Ready to run?');
  });

  it('returns the whole string when there is no sentence break', () => {
    expect(firstSentence('Draft a grant application for the Ford Foundation')).toBe(
      'Draft a grant application for the Ford Foundation',
    );
  });

  it('does not split on a decimal or abbreviation mid-number', () => {
    // No whitespace after the period, so it is not treated as a sentence end.
    expect(firstSentence('Allocate $1.5M to the youth program')).toBe(
      'Allocate $1.5M to the youth program',
    );
  });

  it('clamps an over-long single sentence on a word boundary with an ellipsis', () => {
    const long =
      'This is a single very long sentence with no early break that keeps going well past the limit so we need a clean clamp';
    const result = firstSentence(long, 40);
    expect(result.endsWith('…')).toBe(true);
    expect(result.length).toBeLessThanOrEqual(41);
    expect(result).not.toContain('  ');
    // Clamps on a whole word, never mid-word.
    expect(long.startsWith(result.replace(/…$/, ''))).toBe(true);
  });

  it('trims surrounding whitespace', () => {
    expect(firstSentence('   Save the draft.   ')).toBe('Save the draft.');
  });

  it('returns empty string for null, undefined, or blank input', () => {
    expect(firstSentence(null)).toBe('');
    expect(firstSentence(undefined)).toBe('');
    expect(firstSentence('   ')).toBe('');
  });
});
