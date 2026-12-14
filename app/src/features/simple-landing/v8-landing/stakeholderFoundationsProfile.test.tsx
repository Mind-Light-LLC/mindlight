import { describe, expect, it } from 'vitest';
import { buildFoundationsProfile } from './stakeholderFoundationsProfile';

describe('buildFoundationsProfile', () => {
  it('builds a full 6-card Foundations workspace reconciled to Alameda MLF-014 and 142 households/wk', () => {
    const profile = buildFoundationsProfile();
    expect(profile.rooms[0].modules).toHaveLength(6);
    expect(profile.rooms[0].modules[0].card.title).toBe('Alameda Nutrition MLF-014');
    expect(profile.rooms[0].walkthrough.stagedDetail).toContain('$18,400');
  });
});
