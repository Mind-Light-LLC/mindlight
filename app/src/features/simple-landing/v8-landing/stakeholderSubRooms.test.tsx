import { describe, expect, it } from 'vitest';
import { buildCorporateProfile } from './stakeholderCorporateProfile';
import { buildStakeholderSubRoom } from './stakeholderSubRooms';

describe('buildStakeholderSubRoom', () => {
  it('builds distinct cards for Corporate Team Shifts instead of reusing CSR Impact Hub cards', () => {
    const base = buildCorporateProfile().rooms[0];
    const teamShifts = buildStakeholderSubRoom('corporate', 'volunteers', '#0284c7', base);
    expect(teamShifts).not.toBeNull();
    expect(teamShifts?.title).toBe('Team Shifts');
    expect(teamShifts?.modules.map((m) => m.card.title)).toContain('Saturday Pantry Hold');
    expect(teamShifts?.modules.map((m) => m.card.title)).not.toContain('501(c)(3) Receipts');
  });
});
