import { describe, expect, it } from 'vitest';
import { buildBoardProfile } from './stakeholderBoardProfile';

describe('buildBoardProfile', () => {
  it('builds a full 6-card Board workspace reconciled to Oak Street cash and restricted totals', () => {
    const profile = buildBoardProfile();
    expect(profile.rooms[0].modules).toHaveLength(6);
    expect(profile.rooms[0].modules[0].card.title).toBe('Operating Cash & Runway');
    expect(profile.memoryRows.some(([, val]) => val.includes('$218,400'))).toBe(true);
  });
});
