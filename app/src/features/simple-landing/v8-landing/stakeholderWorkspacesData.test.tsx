import { describe, expect, it } from 'vitest';
import { getStakeholderWorkspaceProfile } from './stakeholderWorkspacesData';

describe('stakeholderWorkspacesData', () => {
  it('returns cached workspace profiles for every non-staff stakeholder role', () => {
    for (const role of [
      'board',
      'foundations',
      'corporate',
      'donors_volunteers',
      'beneficiaries',
    ] as const) {
      const p1 = getStakeholderWorkspaceProfile(role);
      const p2 = getStakeholderWorkspaceProfile(role);
      expect(p1).toBe(p2);
      expect(p1.railItems.length).toBeGreaterThanOrEqual(4);
      expect(p1.memoryRows.length).toBeGreaterThanOrEqual(3);
    }
  });
});
