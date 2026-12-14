import { describe, expect, it } from 'vitest';
import { figureLine, provenanceOf } from './faceModel';

describe('faceModel', () => {
  it('writes a figure with its denominator', () => {
    expect(figureLine({ value: 0, of: 3, unit: 'met' })).toBe('0 of 3 met');
  });

  it('treats anything not exactly provided as needing confirmation', () => {
    expect(provenanceOf('provided', 'mindlight')).toEqual({
      source: 'Provided',
      needsConfirmation: false,
    });
    for (const marker of ['inferred', 'Provided', '', 'unknown']) {
      expect(provenanceOf(marker, 'irs_bmf')).toEqual({
        source: 'Inferred · irs_bmf',
        needsConfirmation: true,
      });
    }
  });
});
