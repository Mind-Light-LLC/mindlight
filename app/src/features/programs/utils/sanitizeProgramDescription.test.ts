import { describe, expect, it } from 'vitest';
import { sanitizeProgramDescription } from './sanitizeProgramDescription';

describe('sanitizeProgramDescription', () => {
  it('strips the leading bootstrap marker and the space after it', () => {
    expect(
      sanitizeProgramDescription(
        '[Synthetic Profile] Mobile screening clinic providing physicals.',
      ),
    ).toBe('Mobile screening clinic providing physicals.');
  });

  it('matches regardless of case or internal spacing', () => {
    expect(sanitizeProgramDescription('[synthetic  profile]Urban tree canopy restoration')).toBe(
      'Urban tree canopy restoration',
    );
  });

  it('removes the marker wherever it appears, not only at the front', () => {
    expect(sanitizeProgramDescription('Wilderness trips [Synthetic Profile] for LA youth')).toBe(
      'Wilderness trips for LA youth',
    );
  });

  it('leaves a clean description untouched', () => {
    const clean =
      'An eight-week cohort in resume building, interview practice, and digital skills.';
    expect(sanitizeProgramDescription(clean)).toBe(clean);
  });

  it('leaves unrelated bracketed text alone', () => {
    expect(sanitizeProgramDescription('Grades 6-12 [Title I schools only]')).toBe(
      'Grades 6-12 [Title I schools only]',
    );
  });

  it('returns an empty string for non-string input', () => {
    expect(sanitizeProgramDescription(null)).toBe('');
    expect(sanitizeProgramDescription(undefined)).toBe('');
    expect(sanitizeProgramDescription(42)).toBe('');
  });
});
